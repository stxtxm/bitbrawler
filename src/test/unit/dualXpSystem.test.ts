import { describe, it, expect } from 'vitest'
import { DUAL_XP_CONFIG } from '../../config/dualXPConfig'
import { GAME_RULES } from '../../config/gameRules'
import { IDLE_CONFIG } from '../../config/idleConfig'
import {
  PASSIVE_XP_SYSTEM,
  applyPassiveXpGain,
  calculateOfflinePassiveXp,
  calculatePassiveXpPerFight,
  getEquipmentXpMultiplier,
  getLevelXpMultiplier,
  getOfflineFights,
  getPassiveXpCap,
  getPassiveXpRateMultiplier,
  getPassiveXpRoom,
} from '../../dualXP/system'

const BASE_PER_FIGHT =
  GAME_RULES.COMBAT.XP_WIN * IDLE_CONFIG.XP_MODIFIER * DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER

describe('getLevelXpMultiplier', () => {
  it('vaut 1 au niveau 1', () => {
    expect(getLevelXpMultiplier(1)).toBe(1)
  })

  it('croît de LEVEL_XP_STEP par niveau', () => {
    expect(getLevelXpMultiplier(10)).toBeCloseTo(1 + 9 * PASSIVE_XP_SYSTEM.LEVEL_XP_STEP, 10)
    expect(getLevelXpMultiplier(10)).toBeGreaterThan(getLevelXpMultiplier(9))
  })

  it('ramène les niveaux invalides au niveau 1', () => {
    for (const invalid of [0, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(getLevelXpMultiplier(invalid)).toBe(1)
    }
  })

  it('tronque un niveau fractionnaire', () => {
    expect(getLevelXpMultiplier(10.9)).toBe(getLevelXpMultiplier(10))
  })
})

describe('getEquipmentXpMultiplier', () => {
  it('vaut 1 sans équipement', () => {
    expect(getEquipmentXpMultiplier()).toBe(1)
    expect(getEquipmentXpMultiplier(null)).toBe(1)
    expect(getEquipmentXpMultiplier({})).toBe(1)
  })

  it('somme les statistiques équipées', () => {
    expect(getEquipmentXpMultiplier({ strength: 5, intelligence: 5 })).toBeCloseTo(
      1 + 10 * PASSIVE_XP_SYSTEM.EQUIPMENT_XP_PER_POINT,
      10,
    )
  })

  it('plafonne le bonus équipement', () => {
    const maxed = getEquipmentXpMultiplier({
      strength: 1000,
      vitality: 1000,
      dexterity: 1000,
      luck: 1000,
      intelligence: 1000,
      focus: 1000,
    })
    expect(maxed).toBeCloseTo(1 + PASSIVE_XP_SYSTEM.EQUIPMENT_XP_CAP, 10)
  })

  it('ignore les valeurs négatives, non finies et le bonus HP', () => {
    expect(getEquipmentXpMultiplier({ strength: -5, hp: 500 })).toBe(1)
    expect(getEquipmentXpMultiplier({ intelligence: Number.NaN })).toBe(1)
  })
})

describe('getPassiveXpRateMultiplier', () => {
  it('combine niveau et équipement', () => {
    expect(getPassiveXpRateMultiplier({ playerLevel: 10, equipment: { focus: 10 } })).toBeCloseTo(
      getLevelXpMultiplier(10) * getEquipmentXpMultiplier({ focus: 10 }),
      10,
    )
  })
})

describe('calculatePassiveXpPerFight', () => {
  it('part de la XP idle de base au niveau 1', () => {
    expect(calculatePassiveXpPerFight({ playerLevel: 1 })).toBeCloseTo(BASE_PER_FIGHT, 10)
  })

  it('conserve les gains fractionnaires', () => {
    const xp = calculatePassiveXpPerFight({ playerLevel: 1 })
    expect(Number.isInteger(xp)).toBe(false)
  })

  it('augmente avec le niveau et l’équipement', () => {
    const base = calculatePassiveXpPerFight({ playerLevel: 1 })
    const leveled = calculatePassiveXpPerFight({ playerLevel: 20 })
    const equipped = calculatePassiveXpPerFight({ playerLevel: 20, equipment: { luck: 12 } })
    expect(leveled).toBeGreaterThan(base)
    expect(equipped).toBeGreaterThan(leveled)
  })
})

describe('getPassiveXpCap / getPassiveXpRoom', () => {
  it('plafonne à MAX_PASSIVE_RATIO fois l’XP active', () => {
    expect(getPassiveXpCap(100)).toBe(100 * DUAL_XP_CONFIG.MAX_PASSIVE_RATIO)
  })

  it('ne plafonne pas sans XP active', () => {
    expect(getPassiveXpCap(0)).toBe(Number.POSITIVE_INFINITY)
    expect(getPassiveXpCap(-10)).toBe(Number.POSITIVE_INFINITY)
    expect(getPassiveXpRoom({ activeXp: 0, passiveXp: 500 })).toBe(Number.POSITIVE_INFINITY)
  })

  it('calcule la place restante', () => {
    expect(getPassiveXpRoom({ activeXp: 100, passiveXp: 150 })).toBe(50)
    expect(getPassiveXpRoom({ activeXp: 100, passiveXp: 200 })).toBe(0)
    expect(getPassiveXpRoom({ activeXp: 100, passiveXp: 250 })).toBe(0)
  })
})

describe('applyPassiveXpGain', () => {
  it('reporte la fraction au tick suivant', () => {
    const first = applyPassiveXpGain({ baseXp: 1.4, activeXp: 0, passiveXp: 0 })
    expect(first.xpGained).toBe(1)
    expect(first.fractionalXp).toBeCloseTo(0.4, 10)
    expect(first.passiveXp).toBe(1)
    expect(first.capped).toBe(false)

    const second = applyPassiveXpGain({
      baseXp: 1.4,
      activeXp: 0,
      passiveXp: first.passiveXp,
      fractionalXp: first.fractionalXp,
    })
    expect(second.xpGained).toBe(1)
    expect(second.fractionalXp).toBeCloseTo(0.8, 10)
    expect(second.passiveXp).toBe(2)
  })

  it('applique un multiplicateur optionnel', () => {
    const gain = applyPassiveXpGain({ baseXp: 10, multiplier: 1.5, activeXp: 0, passiveXp: 0 })
    expect(gain.rawXp).toBeCloseTo(15, 10)
    expect(gain.xpGained).toBe(15)
  })

  it('respecte le plafond MAX_PASSIVE_RATIO', () => {
    const gain = applyPassiveXpGain({ baseXp: 10_000, activeXp: 100, passiveXp: 0 })
    expect(gain.xpGained).toBe(200)
    expect(gain.capped).toBe(true)
    expect(gain.passiveXp).toBe(200)
  })

  it('crédite la place restante exacte et jette la fraction au plafond', () => {
    const gain = applyPassiveXpGain({ baseXp: 1.4, activeXp: 1, passiveXp: 1.5 })
    expect(gain.xpGained).toBe(0)
    expect(gain.fractionalXp).toBeCloseTo(0.5, 10)
    expect(gain.capped).toBe(true)
    expect(gain.passiveXp).toBe(1.5)

    const full = applyPassiveXpGain({
      baseXp: 1.4,
      activeXp: 1,
      passiveXp: 2,
      fractionalXp: 0.5,
    })
    expect(full.xpGained).toBe(0)
    expect(full.fractionalXp).toBe(0)
    expect(full.capped).toBe(true)
  })

  it('ignore une XP de base ou un multiplicateur invalide', () => {
    expect(applyPassiveXpGain({ baseXp: Number.NaN, activeXp: 0, passiveXp: 0 }).xpGained).toBe(0)
    expect(applyPassiveXpGain({ baseXp: -10, activeXp: 0, passiveXp: 0 }).xpGained).toBe(0)
    expect(
      applyPassiveXpGain({ baseXp: 10, multiplier: Number.NaN, activeXp: 0, passiveXp: 0 }).xpGained,
    ).toBe(10)
  })
})

describe('getOfflineFights', () => {
  it('convertit le temps hors-ligne en combats idle', () => {
    expect(getOfflineFights(IDLE_CONFIG.TIMER_INTERVAL)).toBe(1)
    expect(getOfflineFights(3_600_000)).toBe(3_600_000 / IDLE_CONFIG.TIMER_INTERVAL)
  })

  it('borne la fenêtre hors-ligne à MAX_OFFLINE_HOURS', () => {
    const maxFights = (IDLE_CONFIG.MAX_OFFLINE_HOURS * 3_600_000) / IDLE_CONFIG.TIMER_INTERVAL
    expect(getOfflineFights(24 * 3_600_000)).toBe(maxFights)
    expect(getOfflineFights(Number.POSITIVE_INFINITY)).toBe(maxFights)
  })

  it('ignore un temps invalide', () => {
    for (const invalid of [-1, 0, Number.NaN, Number.NEGATIVE_INFINITY]) {
      expect(getOfflineFights(invalid)).toBe(0)
    }
  })
})

describe('calculateOfflinePassiveXp', () => {
  it('génère de la XP passif en continu hors-ligne', () => {
    const result = calculateOfflinePassiveXp({
      elapsedMs: 3_600_000,
      playerLevel: 1,
      activeXp: 0,
      passiveXp: 0,
    })
    const fights = 3_600_000 / IDLE_CONFIG.TIMER_INTERVAL
    expect(result.fights).toBe(fights)
    expect(result.rawXp).toBeCloseTo(
      fights * BASE_PER_FIGHT * IDLE_CONFIG.OFFLINE_XP_MODIFIER,
      10,
    )
    expect(result.xpGained).toBe(Math.floor(result.rawXp))
    expect(result.passiveXp).toBe(result.xpGained)
    expect(result.capped).toBe(false)
  })

  it('respecte le plafond MAX_PASSIVE_RATIO sur le total hors-ligne', () => {
    const result = calculateOfflinePassiveXp({
      elapsedMs: 24 * 3_600_000,
      playerLevel: 30,
      activeXp: 100,
      passiveXp: 0,
    })
    expect(result.xpGained).toBe(100 * DUAL_XP_CONFIG.MAX_PASSIVE_RATIO)
    expect(result.capped).toBe(true)
    expect(result.passiveXp).toBe(100 * DUAL_XP_CONFIG.MAX_PASSIVE_RATIO)
  })

  it('conserve la fraction non créditée', () => {
    const result = calculateOfflinePassiveXp({
      elapsedMs: IDLE_CONFIG.TIMER_INTERVAL,
      playerLevel: 1,
      activeXp: 0,
      passiveXp: 0,
    })
    const raw = BASE_PER_FIGHT * IDLE_CONFIG.OFFLINE_XP_MODIFIER
    expect(result.xpGained).toBe(Math.floor(raw))
    expect(result.fractionalXp).toBeCloseTo(raw - Math.floor(raw), 10)
  })

  it('tient compte de l’équipement et du niveau', () => {
    const base = calculateOfflinePassiveXp({
      elapsedMs: 3_600_000,
      playerLevel: 1,
      activeXp: 0,
      passiveXp: 0,
    })
    const boosted = calculateOfflinePassiveXp({
      elapsedMs: 3_600_000,
      playerLevel: 25,
      equipment: { intelligence: 20 },
      activeXp: 0,
      passiveXp: 0,
    })
    expect(boosted.rawXp).toBeGreaterThan(base.rawXp)
  })

  it('retourne un résultat vide pour un temps invalide', () => {
    const result = calculateOfflinePassiveXp({
      elapsedMs: Number.NaN,
      playerLevel: 10,
      activeXp: 0,
      passiveXp: 5,
    })
    expect(result.fights).toBe(0)
    expect(result.xpGained).toBe(0)
    expect(result.passiveXp).toBe(5)
  })
})
