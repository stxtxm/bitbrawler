/**
 * QA Bot Config Tests
 *
 * Tests for the PvE fight type decision logic used by the QA bot
 * to alternate between PvP and PvE fights based on config.
 *
 * Also verifies that qa/qa-bot.config.js stays synchronized with the
 * game's PROGRESSION_GATES (src/config/progressionConfig.ts).
 */
import { describe, it, expect } from 'vitest'
import qaBotConfig from '../../../qa/qa-bot.config.js'
import {
  PERSISTENT_RESET_LEVEL_HEADROOM,
  parseLevelFromText,
  persistentNameForGeneration,
  resolveShopCohort,
  shouldForcePersistentReset,
} from '../../utils/qa-bot-helpers'
import { PROGRESSION_GATES } from '../../config/progressionConfig'
import { SHOP_OFFERS } from '../../data/shopConstants'

// ── Fight type decision function (mirrors qa-bot.mjs logic) ──

interface FightTypeResult {
  type: 'pvp' | 'pve'
  pvpSinceLastPve: number
}

function determineNextFightType(
  pvpSinceLastPve: number,
  pveRatio: number,
  pveOnly: boolean,
  characterLevel: number | null = null,
  pvpUnlockLevel = qaBotConfig.pvpUnlockLevel
): FightTypeResult {
  if (characterLevel !== null && characterLevel < pvpUnlockLevel) {
    return { type: 'pve', pvpSinceLastPve: 0 }
  }
  if (pveOnly) {
    return { type: 'pve', pvpSinceLastPve: 0 }
  }
  if (pveRatio <= 0) {
    return { type: 'pvp', pvpSinceLastPve: pvpSinceLastPve + 1 }
  }
  const pvpPerPve = Math.max(1, Math.round(1 / pveRatio) - 1)
  if (pvpSinceLastPve >= pvpPerPve) {
    return { type: 'pve', pvpSinceLastPve: 0 }
  }
  return { type: 'pvp', pvpSinceLastPve: pvpSinceLastPve + 1 }
}

/**
 * Build a full fight plan of `count` fights using the decision function.
 */
function buildFightPlan(count: number, pveRatio: number, pveOnly: boolean): string[] {
  const plan: string[] = []
  let pvpSinceLastPve = 0
  for (let i = 0; i < count; i++) {
    const result = determineNextFightType(pvpSinceLastPve, pveRatio, pveOnly)
    plan.push(result.type)
    pvpSinceLastPve = result.pvpSinceLastPve
  }
  return plan
}

// ── Tests ──

describe('QA Bot Fight Type Decision', () => {
  describe('determineNextFightType', () => {
    it('returns pvp when pveRatio is 0', () => {
      const result = determineNextFightType(0, 0, false)
      expect(result.type).toBe('pvp')
      expect(result.pvpSinceLastPve).toBe(1)
    })

    it('returns pvp when pveRatio is negative', () => {
      const result = determineNextFightType(0, -1, false)
      expect(result.type).toBe('pvp')
    })

    it('returns pve when pveOnly is true', () => {
      const result = determineNextFightType(0, 0.33, true)
      expect(result.type).toBe('pve')
      expect(result.pvpSinceLastPve).toBe(0)
    })

    it('resets counter after a pve fight', () => {
      let state = determineNextFightType(2, 0.33, false) // should be pve
      expect(state.type).toBe('pve')
      expect(state.pvpSinceLastPve).toBe(0)

      state = determineNextFightType(state.pvpSinceLastPve, 0.33, false)
      expect(state.type).toBe('pvp')
      expect(state.pvpSinceLastPve).toBe(1)
    })
  })

  describe('buildFightPlan with pveRatio=0.33 (every 3rd fight PvE)', () => {
    it('produces correct 5-fight plan', () => {
      const plan = buildFightPlan(5, 0.33, false)
      expect(plan).toEqual(['pvp', 'pvp', 'pve', 'pvp', 'pvp'])
    })

    it('produces correct 10-fight plan', () => {
      const plan = buildFightPlan(10, 0.33, false)
      expect(plan).toEqual([
        'pvp', 'pvp', 'pve',
        'pvp', 'pvp', 'pve',
        'pvp', 'pvp', 'pve',
        'pvp',
      ])
    })

    it('starts with pvp when counter is at 0', () => {
      const result = determineNextFightType(0, 0.33, false)
      expect(result.type).toBe('pvp')
    })

    it('triggers pve after 2 pvp fights', () => {
      let state = determineNextFightType(0, 0.33, false)
      expect(state.type).toBe('pvp')
      state = determineNextFightType(state.pvpSinceLastPve, 0.33, false)
      expect(state.type).toBe('pvp')
      state = determineNextFightType(state.pvpSinceLastPve, 0.33, false)
      expect(state.type).toBe('pve')
    })
  })

  describe('buildFightPlan with pveRatio=0.5 (every 2nd fight PvE)', () => {
    it('produces correct 5-fight plan', () => {
      const plan = buildFightPlan(5, 0.5, false)
      expect(plan).toEqual(['pvp', 'pve', 'pvp', 'pve', 'pvp'])
    })

    it('triggers pve after 1 pvp fight', () => {
      let state = determineNextFightType(0, 0.5, false)
      expect(state.type).toBe('pvp')
      state = determineNextFightType(state.pvpSinceLastPve, 0.5, false)
      expect(state.type).toBe('pve')
    })
  })

  describe('buildFightPlan with pveRatio=0.2 (every 5th fight PvE)', () => {
    it('produces correct 6-fight plan', () => {
      const plan = buildFightPlan(6, 0.2, false)
      expect(plan).toEqual(['pvp', 'pvp', 'pvp', 'pvp', 'pve', 'pvp'])
    })
  })

  describe('buildFightPlan with pveOnly=true', () => {
    it('produces all pve fights', () => {
      const plan = buildFightPlan(5, 0.33, true)
      expect(plan).toEqual(['pve', 'pve', 'pve', 'pve', 'pve'])
    })
  })

  describe('calculatePveRatio', () => {
    it('calculates PvE fight ratio correctly for 0.33', () => {
      const plan = buildFightPlan(100, 0.33, false)
      const pveCount = plan.filter(t => t === 'pve').length
      // ~33% should be PvE
      expect(pveCount).toBeGreaterThanOrEqual(30)
      expect(pveCount).toBeLessThanOrEqual(36)
    })

    it('calculates PvE fight ratio correctly for 0.5', () => {
      const plan = buildFightPlan(100, 0.5, false)
      const pveCount = plan.filter(t => t === 'pve').length
      // ~50% should be PvE
      expect(pveCount).toBeGreaterThanOrEqual(45)
      expect(pveCount).toBeLessThanOrEqual(55)
    })

    it('calculates PvE fight ratio correctly for pveOnly', () => {
      const plan = buildFightPlan(100, 0.33, true)
      const pveCount = plan.filter(t => t === 'pve').length
      expect(pveCount).toBe(100)
    })

    it('calculates PvE fight ratio correctly for ratio 0', () => {
      const plan = buildFightPlan(100, 0, false)
      const pveCount = plan.filter(t => t === 'pve').length
      expect(pveCount).toBe(0)
    })
  })

  describe('monsterNameFromResult extraction patterns', () => {
    function parseMonsterFromResultText(text: string): string | null {
      // Matches "Victory over Goblin", "Defeated by Ogre", "Stalemate vs Wraith"
      const patterns = [
        /(?:Victory over|Defeated by|Stalemate vs)\s+(\w+)/i,
      ]
      for (const pattern of patterns) {
        const match = text.match(pattern)
        if (match) return match[1]
      }
      return null
    }

    it('extracts monster name from Victory over pattern', () => {
      expect(parseMonsterFromResultText('Victory over Goblin')).toBe('Goblin')
    })

    it('extracts monster name from Defeated by pattern', () => {
      expect(parseMonsterFromResultText('Defeated by Ogre')).toBe('Ogre')
    })

    it('extracts monster name from Stalemate vs pattern', () => {
      expect(parseMonsterFromResultText('Stalemate vs Wraith')).toBe('Wraith')
    })

    it('extracts monster names with numbers', () => {
      expect(parseMonsterFromResultText('Victory over Dragon Spawn')).toBe('Dragon')
    })

    it('returns null when no monster pattern matches', () => {
      expect(parseMonsterFromResultText('Just some random text')).toBeNull()
    })

    it('returns null for empty text', () => {
      expect(parseMonsterFromResultText('')).toBeNull()
    })
  })

  describe('MonsterId to display name mapping', () => {
    // Mirror the MONSTER_DISPLAY_NAMES mapping from qa-bot.mjs
    const MONSTER_DISPLAY_NAMES: Record<string, string> = {
      goblin: 'Goblin',
      ogre: 'Ogre',
      wraith: 'Wraith',
      slime: 'Slime',
      wolf: 'Wolf',
      skeleton: 'Skeleton',
      chimera: 'Chimera',
      dragon_spawn: 'Dragon Spawn',
    }

    it('maps goblin to Goblin', () => {
      expect(MONSTER_DISPLAY_NAMES.goblin).toBe('Goblin')
    })

    it('maps ogre to Ogre', () => {
      expect(MONSTER_DISPLAY_NAMES.ogre).toBe('Ogre')
    })

    it('maps wraith to Wraith', () => {
      expect(MONSTER_DISPLAY_NAMES.wraith).toBe('Wraith')
    })

    it('maps slime to Slime', () => {
      expect(MONSTER_DISPLAY_NAMES.slime).toBe('Slime')
    })

    it('maps wolf to Wolf', () => {
      expect(MONSTER_DISPLAY_NAMES.wolf).toBe('Wolf')
    })

    it('maps skeleton to Skeleton', () => {
      expect(MONSTER_DISPLAY_NAMES.skeleton).toBe('Skeleton')
    })

    it('maps chimera to Chimera', () => {
      expect(MONSTER_DISPLAY_NAMES.chimera).toBe('Chimera')
    })

    it('maps dragon_spawn to Dragon Spawn', () => {
      expect(MONSTER_DISPLAY_NAMES.dragon_spawn).toBe('Dragon Spawn')
    })

    it('returns undefined for unknown monster id', () => {
      expect(MONSTER_DISPLAY_NAMES.unknown).toBeUndefined()
    })

    it('fallback formatting capitalizes first letter and replaces underscores', () => {
      const fallbackFormat = (id: string): string =>
        id.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase())
      expect(fallbackFormat('dragon_spawn')).toBe('Dragon spawn')
      expect(fallbackFormat('goblin')).toBe('Goblin')
      expect(fallbackFormat('fire_elemental')).toBe('Fire elemental')
    })
  })

  describe('qa-bot.config sync with PROGRESSION_GATES', () => {
    it('pvpUnlockLevel matches game PVP_UNLOCK_LEVEL', () => {
      expect(qaBotConfig.pvpUnlockLevel).toBe(PROGRESSION_GATES.PVP_UNLOCK_LEVEL)
    })

    it('forgeUnlockLevel matches the max forge tab gate (FUSION/UPGRADE)', () => {
      // The bot's forge test exercises Salvage (LVL 1), Fusion and Upgrade tabs.
      // It must only run once ALL forge tabs are unlocked, so the gate is the max
      // forge gate across FUSION and UPGRADE (not FORGE_UNLOCK_LEVEL) (#685, #606).
      const maxForgeGate = Math.max(
        PROGRESSION_GATES.FUSION_UNLOCK_LEVEL,
        PROGRESSION_GATES.UPGRADE_UNLOCK_LEVEL,
      )
      expect(qaBotConfig.forgeUnlockLevel).toBe(maxForgeGate)
    })

    it('shopUnlockLevel matches game SHOP_UNLOCK_LEVEL', () => {
      expect(qaBotConfig.shopUnlockLevel).toBe(PROGRESSION_GATES.SHOP_UNLOCK_LEVEL)
    })

    it('pvpUnlockLevel is 1 (unlocked from level 1)', () => {
      expect(qaBotConfig.pvpUnlockLevel).toBe(1)
    })

    it('fightTimeout default is 90000ms (covers tanky 45-90s fights, #702)', () => {
      // Tanky lvl 12-14 fights reach ~95s (median 15.7s); the old 45s budget
      // caused ~44% of runs to hit "timeout waiting for result".
      expect(qaBotConfig.fightTimeout).toBe(90000)
    })
  })

  describe('qa-bot.config persistent character (#731)', () => {
    it('persistentCharacter defaults to true (longitudinal QA data)', () => {
      // The QA bot must reuse a dedicated character between runs so equipment,
      // streak, essence and mid-game levels accumulate (equipment_analysis,
      // streak_analysis, shop purchase_rate, level distribution beyond LVL 5).
      expect(qaBotConfig.persistentCharacter).toBe(true)
    })

    it('persistentCharacterName defaults to QA-PERSIST', () => {
      expect(qaBotConfig.persistentCharacterName).toBe('QA-PERSIST')
    })

    it('freshCharacterDay defaults to Monday (1) for the weekly first-session calibration run', () => {
      // Mitigation from #731: one fresh-character run per week (Monday) keeps
      // first-session calibration data (#473) alive alongside the persistent char.
      expect(qaBotConfig.freshCharacterDay).toBe(1)
    })

    it('persistentCharacterMaxLevel defaults to 36 (controlled reset above the boss unlock)', () => {
      expect(qaBotConfig.persistentCharacterMaxLevel).toBe(36)
    })

    it('keeps the cap above the LVL 30 boss unlock so boss metrics stay live (#1323)', () => {
      expect(qaBotConfig.persistentCharacterMaxLevel).toBeGreaterThan(30)
      expect(qaBotConfig.persistentCharacterMaxLevel - PERSISTENT_RESET_LEVEL_HEADROOM).toBeGreaterThan(30)
    })

    it('persistentCharacterMaxAgeDays defaults to 30 (controlled reset by age)', () => {
      expect(qaBotConfig.persistentCharacterMaxAgeDays).toBe(30)
    })
  })

  describe('qa-bot.config cohort budgets (#1469)', () => {
    const budgetFor = (name: string): number | undefined =>
      qaBotConfig.cohorts.find(c => c.name === name)?.essenceBudget

    it('sets QA-FRESH budget to 50', () => {
      expect(budgetFor('QA-FRESH')).toBe(50)
    })

    it('sets QA-MID budget to 40', () => {
      expect(budgetFor('QA-MID')).toBe(40)
    })

    it('sets QA-END budget to 60', () => {
      expect(budgetFor('QA-END')).toBe(60)
    })

    it('keeps every cohort budget below the priciest offer so the cap can bite', () => {
      const maxOfferPrice = Math.max(...SHOP_OFFERS.map(offer => offer.price))
      for (const cohort of qaBotConfig.cohorts) {
        expect(cohort.essenceBudget).toBeLessThan(maxOfferPrice)
      }
    })

    it('spreads budgets across SHOP_OFFERS price points so each cohort caps a different offer', () => {
      const offerPrices = SHOP_OFFERS.map(offer => offer.price).sort((a, b) => a - b)
      const budgets = qaBotConfig.cohorts.map(cohort => cohort.essenceBudget)
      const minBudget = Math.min(...budgets)
      const maxBudget = Math.max(...budgets)
      const crossedPrices = offerPrices.filter(price => price > minBudget && price <= maxBudget)

      expect(new Set(budgets).size).toBe(qaBotConfig.cohorts.length)
      expect(crossedPrices.length).toBeGreaterThan(0)
      for (const price of crossedPrices) {
        expect(budgets.some(budget => budget >= price)).toBe(true)
        expect(budgets.some(budget => budget < price)).toBe(true)
      }
    })

    it('defines one budget per cohort with no missing value', () => {
      expect(qaBotConfig.cohorts.length).toBe(3)
      for (const cohort of qaBotConfig.cohorts) {
        expect(typeof cohort.essenceBudget).toBe('number')
        expect(cohort.essenceBudget).toBeGreaterThan(0)
      }
    })
  })

  describe('qa-bot.config baseUrl (production host)', () => {
    it('defaults to the Cloudflare Pages production host', () => {
      expect(qaBotConfig.baseUrl).toBe('https://bitbrawler.pages.dev')
    })

    it('uses https so the service worker and geolocation keep working', () => {
      // A plain-http default would break SW registration and secure-context APIs.
      expect(qaBotConfig.baseUrl.startsWith('https://')).toBe(true)
    })

    it('does not point at a decommissioned host (netlify/vercel)', () => {
      // Both former hosts are retired; a regression here silently breaks all runs.
      expect(qaBotConfig.baseUrl.toLowerCase().includes('netlify')).toBe(false)
      expect(qaBotConfig.baseUrl.toLowerCase().includes('vercel')).toBe(false)
    })

    it('has no trailing slash (paths are built by string concatenation)', () => {
      // Bot paths use `baseUrl + '/login'`, so a trailing slash would produce '//'.
      expect(qaBotConfig.baseUrl.endsWith('/')).toBe(false)
    })
  })

  describe('persistent character reuse level guard (#820, #830)', () => {
    it('never reuses a persistent character whose current level reached the cap', () => {
      const cap = qaBotConfig.persistentCharacterMaxLevel
      expect(shouldForcePersistentReset(cap)).toBe(true)
      expect(shouldForcePersistentReset(cap + 3)).toBe(true)
      expect(shouldForcePersistentReset(100)).toBe(true)
    })

    it('triggers early inside the anticipation window (cap - headroom)', () => {
      const cap = qaBotConfig.persistentCharacterMaxLevel
      expect(shouldForcePersistentReset(cap - PERSISTENT_RESET_LEVEL_HEADROOM)).toBe(true)
      expect(shouldForcePersistentReset(cap - PERSISTENT_RESET_LEVEL_HEADROOM + 1)).toBe(true)
    })

    it('keeps reusing below the anticipation window', () => {
      const cap = qaBotConfig.persistentCharacterMaxLevel
      expect(shouldForcePersistentReset(cap - PERSISTENT_RESET_LEVEL_HEADROOM - 1)).toBe(false)
      expect(shouldForcePersistentReset(16)).toBe(false)
      expect(shouldForcePersistentReset(1)).toBe(false)
    })

    it('fails open when the arena level cannot be parsed', () => {
      expect(shouldForcePersistentReset(null)).toBe(false)
      expect(shouldForcePersistentReset(undefined)).toBe(false)
      expect(shouldForcePersistentReset(Number.NaN)).toBe(false)
    })

    it('headroom stays strictly below the cap so cap-1 is still caught', () => {
      expect(PERSISTENT_RESET_LEVEL_HEADROOM).toBeGreaterThan(0)
      expect(PERSISTENT_RESET_LEVEL_HEADROOM).toBeLessThan(qaBotConfig.persistentCharacterMaxLevel)
      expect(shouldForcePersistentReset(qaBotConfig.persistentCharacterMaxLevel - 1)).toBe(true)
    })
  })

  describe('persistentNameForGeneration (#830)', () => {
    it('returns the base name unchanged for generation 0', () => {
      expect(persistentNameForGeneration('QA-PERSIST', 0)).toBe('QA-PERSIST')
    })

    it('appends a "-N" suffix where N is generation + 1', () => {
      expect(persistentNameForGeneration('QA-PERSIST', 1)).toBe('QA-PERSI-2')
      expect(persistentNameForGeneration('QA-PERSIST', 2)).toBe('QA-PERSI-3')
    })

    it('keeps names within the game 10-character limit', () => {
      for (let generation = 1; generation <= 8; generation++) {
        const name = persistentNameForGeneration('QA-PERSIST', generation)
        expect(name.length).toBeLessThanOrEqual(10)
        expect(name.endsWith(`-${generation + 1}`)).toBe(true)
      }
    })

    it('does not truncate short base names', () => {
      const name = persistentNameForGeneration('BOT', 1)
      expect(name).toBe('BOT-2')
    })
  })

  describe('parseLevelFromText (#830)', () => {
    it('parses LVL followed by digits', () => {
      expect(parseLevelFromText('FIGHTER QA-PERSIST LVL 12 READY')).toBe(12)
    })

    it('is case-insensitive and tolerates missing space', () => {
      expect(parseLevelFromText('lvl 7')).toBe(7)
      expect(parseLevelFromText('LVL7')).toBe(7)
    })

    it('parses multiple-space separators', () => {
      expect(parseLevelFromText('LVL   8')).toBe(8)
    })

    it('returns null when no level marker is present', () => {
      expect(parseLevelFromText('BATTLE ENERGY 5/5 AVAILABLE')).toBeNull()
    })

    it('returns null for empty text', () => {
      expect(parseLevelFromText('')).toBeNull()
    })
  })

  describe('determineNextFightType with pvpUnlockLevel=1', () => {
    it('allows PvP at level 1 (unlocked immediately)', () => {
      const result = determineNextFightType(0, 0.33, false, 1)
      expect(result.type).toBe('pvp')
    })

    it('does not force PvE for level 1 characters', () => {
      const plan = buildFightPlan(5, 0.33, false)
      expect(plan).toEqual(['pvp', 'pvp', 'pve', 'pvp', 'pvp'])
    })

    it('forces PvE when level is below the pvp unlock level', () => {
      const result = determineNextFightType(0, 0.33, false, 0, 1)
      expect(result.type).toBe('pve')
    })
  })
})

describe('qa-bot.config fleet (QA Combat Fleet, Phase 1 of #1387)', () => {
  it('defines 3 persistent members with level brackets: QA-FRESH, QA-MID, QA-END', () => {
    expect(qaBotConfig.fleet.map(m => m.name)).toEqual(['QA-FRESH', 'QA-MID', 'QA-END'])
    expect(qaBotConfig.fleet[0].minLevel).toBe(1)
    expect(qaBotConfig.fleet[0].maxLevel).toBe(5)
    expect(qaBotConfig.fleet[1].minLevel).toBe(15)
    expect(qaBotConfig.fleet[1].maxLevel).toBe(25)
    expect(qaBotConfig.fleet[2].minLevel).toBe(30)
    expect(qaBotConfig.fleet[2].maxLevel).toBe(99)
  })
})

describe('qa-bot.config cohort resolution across fleet bands', () => {
  it('keeps an out-of-band fleet member unsegmented', () => {
    expect(resolveShopCohort(qaBotConfig.cohorts, 40, null, 'QA-FRESH')).toBeNull()
    expect(resolveShopCohort(qaBotConfig.cohorts, 10, null, 'QA-MID')).toBeNull()
    expect(resolveShopCohort(qaBotConfig.cohorts, 20, null, 'QA-END')).toBeNull()
  })

  it('resolves a fleet member inside its band', () => {
    expect(resolveShopCohort(qaBotConfig.cohorts, 3, null, 'QA-FRESH')?.name).toBe('QA-FRESH')
    expect(resolveShopCohort(qaBotConfig.cohorts, 20, null, 'QA-MID')?.name).toBe('QA-MID')
    expect(resolveShopCohort(qaBotConfig.cohorts, 35, null, 'QA-END')?.name).toBe('QA-END')
  })
})
