import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useIdleCombat } from '../../hooks/useIdleCombat'
import { Character } from '../../types/Character'
import { DUAL_XP_CONFIG } from '../../config/dualXPConfig'
import { applyEquipmentToCharacter } from '../../utils/equipmentUtils'
import { calculateCombatStats } from '../../utils/combatUtils'
import { getReferenceMonster } from '../../utils/monsterUtils'
import { computeEfficiency, computeDisplayData } from '../../utils/idleEfficiencyUtils'
import { calculateIdleXp } from '../../utils/idleXpUtils'
import { getBiomeForCharacter, getBiomeRewardMultiplier } from '../../data/biomes'
import { awardActiveFight, getDualXpSession, initDualXpStore, resetDualXpStore } from '../../dualXP/store'
import { calculateSynergyMultiplier } from '../../dualXP/synergies'

vi.mock('../../data/liveOps', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../data/liveOps')>()
  return {
    ...actual,
    isBurstActive: () => false,
  }
})

vi.mock('../../utils/biomeRushUtils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../utils/biomeRushUtils')>()
  return {
    ...actual,
    isRushActive: () => false,
  }
})

const makeCharacter = (overrides: Partial<Character> = {}): Character => ({
  id: 'hero-id',
  seed: 'hero-seed',
  name: 'Test Hero',
  gender: 'male',
  level: 25,
  experience: 0,
  strength: 10,
  vitality: 10,
  dexterity: 10,
  luck: 10,
  intelligence: 10,
  focus: 10,
  hp: 200,
  maxHp: 200,
  wins: 0,
  losses: 0,
  fightsLeft: 5,
  lastFightReset: 0,
  lastActive: 0,
  equippedItems: { weapon: null, armor: null, accessory: null },
  ...overrides,
})

function expectedXpPerMinute(character: Character, passiveMultiplier: number): number {
  const effectiveChar = applyEquipmentToCharacter(character)
  const playerStats = calculateCombatStats(effectiveChar)
  const refMonster = getReferenceMonster(effectiveChar.level, effectiveChar.ascensionLevel ?? 0)
  const monsterStats = calculateCombatStats(refMonster)
  const eff = computeEfficiency(playerStats, monsterStats, effectiveChar.dexterity)
  const biomeReward = getBiomeRewardMultiplier(getBiomeForCharacter(character).id)
  const avgXp = calculateIdleXp(true, effectiveChar.level) * biomeReward
  const display = computeDisplayData(eff.effectiveInterval, avgXp, 0, 0)
  return Math.round(display.xpPerMinute * eff.xpBonusMultiplier * passiveMultiplier)
}

describe('useIdleCombat Dual XP', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-14T12:00:00Z'))
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    initDualXpStore(null)
    resetDualXpStore()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  function setup(character: Character = makeCharacter()) {
    return renderHook(() =>
      useIdleCombat({
        character,
        isPaused: true,
        onCharacterUpdate: vi.fn(),
        onSyncCharacter: vi.fn(),
        onLevelUp: vi.fn(),
      }),
    )
  }

  it('affiche lXP/min réellement créditée, multiplicateur passif inclus', () => {
    const character = makeCharacter()
    const { result } = setup(character)
    expect(result.current.efficiencyData?.xpPerMinute).toBe(
      expectedXpPerMinute(character, DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER),
    )
  })

  it('rafraîchit lXP/min quand un combat actif augmente la synergie passive', () => {
    const character = makeCharacter()
    const { result } = setup(character)
    const before = result.current.efficiencyData?.xpPerMinute ?? 0

    act(() => {
      awardActiveFight(100, { won: true }, character.id)
    })

    const boostedMultiplier =
      DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER *
      calculateSynergyMultiplier(getDualXpSession().synergy)
    expect(result.current.efficiencyData?.xpPerMinute).toBe(
      expectedXpPerMinute(character, boostedMultiplier),
    )
    expect(result.current.efficiencyData?.xpPerMinute ?? 0).toBeGreaterThan(before)
  })
})
