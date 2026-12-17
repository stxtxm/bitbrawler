import {
  describe,
  it,
  expect,
  expectTypeOf,
} from 'vitest'
import { DUAL_XP_CONFIG } from '../../config/dualXPConfig'
import {
  isActiveXpResult,
  isPassiveXpResult,
  type ActiveXpCalculationInput,
  type ActiveXpCalculationResult,
  type ActiveXpSource,
  type DualXPConfig,
  type DualXpCalculationResult,
  type PassiveXpCalculationInput,
  type PassiveXpCalculationResult,
  type PassiveXpSource,
  type XpMultiplierBreakdown,
  ACTIVE_XP_PERFORMANCE,
  applyActiveXpGain,
  calculateActiveXpGain,
  createDualXpState,
  getActiveXpPerformanceScore,
  getFightKindMultiplier,
  type ActiveFightPerformance,
  type DualXpState,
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
import { GAME_RULES } from '../../config/gameRules'
import { IDLE_CONFIG } from '../../config/idleConfig'

function buildActiveResult(): ActiveXpCalculationResult {
  return {
    track: 'active',
    source: 'pvp',
    won: true,
    baseXp: 100,
    multiplier: 1.5,
    xpGained: 150,
    multipliers: {
      base: 1,
      streak: 1.1,
      combo: 1,
      harmony: 1,
      mastery: 1,
      total: 1.5,
    },
  }
}

function buildPassiveResult(): PassiveXpCalculationResult {
  return {
    track: 'passive',
    source: 'idle',
    baseXp: 40,
    multiplier: 0.3,
    xpGained: 12,
    capped: false,
    multipliers: {
      base: 0.3,
      streak: 1,
      combo: 1,
      harmony: 1,
      mastery: 1,
      total: 0.3,
    },
  }
}

describe('Dual XP system types', () => {
  it('describes the runtime configuration', () => {
    const config: DualXPConfig = DUAL_XP_CONFIG
    expect(config.MAX_PASSIVE_RATIO).toBe(DUAL_XP_CONFIG.MAX_PASSIVE_RATIO)
    expectTypeOf(config).toEqualTypeOf<DualXPConfig>()
  })

  it('keeps the active result amount coherent', () => {
    const active = buildActiveResult()
    expect(active.xpGained).toBe(Math.floor(active.baseXp * active.multiplier))
    expect(active.multipliers.total).toBe(active.multiplier)
  })

  it('keeps the passive result amount coherent', () => {
    const passive = buildPassiveResult()
    expect(passive.xpGained).toBe(Math.floor(passive.baseXp * passive.multiplier))
    expect(passive.multipliers.total).toBe(passive.multiplier)
  })

  it('discriminates the calculation union on the track field', () => {
    const results: DualXpCalculationResult[] = [buildActiveResult(), buildPassiveResult()]
    expect(results.filter(isActiveXpResult)).toHaveLength(1)
    expect(results.filter(isPassiveXpResult)).toHaveLength(1)
    expect(results.filter(isActiveXpResult)[0].source).toBe('pvp')
    expect(results.filter(isPassiveXpResult)[0].source).toBe('idle')
  })

  it('narrows the union through the track field', () => {
    const describeResult = (result: DualXpCalculationResult): string =>
      result.track === 'active'
        ? `active:${result.source}:${result.won ? 'win' : 'loss'}`
        : `passive:${result.source}:${result.capped ? 'capped' : 'open'}`
    expect(describeResult(buildActiveResult())).toBe('active:pvp:win')
    expect(describeResult(buildPassiveResult())).toBe('passive:idle:open')
  })

  it('exposes the active calculation input contract', () => {
    const input: ActiveXpCalculationInput = { baseXp: 120, won: true }
    expectTypeOf(input).toMatchTypeOf<{ baseXp: number; won: boolean }>()
    expectTypeOf(input.source).toEqualTypeOf<ActiveXpSource | undefined>()
    expect(input.baseXp).toBe(120)
  })

  it('exposes the passive calculation input contract', () => {
    const input: PassiveXpCalculationInput = { baseXp: 30, activeXpReference: 100 }
    expectTypeOf(input).toMatchTypeOf<{ baseXp: number }>()
    expectTypeOf(input.source).toEqualTypeOf<PassiveXpSource | undefined>()
    expect(input.activeXpReference).toBe(100)
  })

  it('describes the multiplier breakdown', () => {
    const breakdown: XpMultiplierBreakdown = buildActiveResult().multipliers
    expect(Object.keys(breakdown)).toEqual(
      expect.arrayContaining(['base', 'streak', 'combo', 'harmony', 'mastery', 'total']),
    )
  })
})

function fullPerformance(overrides: Partial<ActiveFightPerformance> = {}): ActiveFightPerformance {
  return {
    kind: 'pve',
    baseXp: 100,
    won: true,
    damageDealt: 100,
    opponentMaxHp: 100,
    hpRemainingRatio: 1,
    durationMs: 1000,
    ...overrides,
  }
}

function stateWithStreak(activeStreak: number): DualXpState {
  return { activeXp: 0, passiveXp: 0, activeStreak }
}

describe('createDualXpState', () => {
  it('démarre avec un état vide', () => {
    expect(createDualXpState()).toEqual({ activeXp: 0, passiveXp: 0, activeStreak: 0 })
  })
})

describe('getFightKindMultiplier', () => {
  it('ordonne boss > pvp > pve', () => {
    expect(getFightKindMultiplier('boss')).toBeGreaterThan(getFightKindMultiplier('pvp'))
    expect(getFightKindMultiplier('pvp')).toBeGreaterThan(getFightKindMultiplier('pve'))
  })
})

describe('getActiveXpPerformanceScore', () => {
  it('vaut 0 pour une défaite, même avec de bonnes stats', () => {
    expect(getActiveXpPerformanceScore(fullPerformance({ won: false }))).toBe(0)
  })

  it('vaut 0 sans donnée de performance', () => {
    expect(
      getActiveXpPerformanceScore({
        kind: 'pve',
        baseXp: 100,
        won: true,
      }),
    ).toBe(0)
  })

  it('atteint 1 avec dégâts complets, survie totale et combat rapide', () => {
    expect(getActiveXpPerformanceScore(fullPerformance())).toBe(1)
  })

  it('normalise les dégâts sur les PV max de l’adversaire et borne à 1', () => {
    const half = getActiveXpPerformanceScore(
      fullPerformance({ damageDealt: 50, opponentMaxHp: 100, hpRemainingRatio: 0, durationMs: 45000 }),
    )
    const overflow = getActiveXpPerformanceScore(
      fullPerformance({ damageDealt: 250, opponentMaxHp: 100, hpRemainingRatio: 0, durationMs: 45000 }),
    )
    expect(half).toBeCloseTo(ACTIVE_XP_PERFORMANCE.DAMAGE_WEIGHT * 0.5)
    expect(overflow).toBeCloseTo(ACTIVE_XP_PERFORMANCE.DAMAGE_WEIGHT)
  })

  it('borne la survie entre 0 et 1', () => {
    const negative = getActiveXpPerformanceScore(
      fullPerformance({ damageDealt: 0, hpRemainingRatio: -4, durationMs: 45000 }),
    )
    const overflow = getActiveXpPerformanceScore(
      fullPerformance({ damageDealt: 0, hpRemainingRatio: 4, durationMs: 45000 }),
    )
    expect(negative).toBe(0)
    expect(overflow).toBeCloseTo(ACTIVE_XP_PERFORMANCE.SURVIVAL_WEIGHT)
  })

  it('récompense un combat plus rapide', () => {
    const fast = getActiveXpPerformanceScore(
      fullPerformance({ damageDealt: 0, hpRemainingRatio: 0, durationMs: 1000 }),
    )
    const medium = getActiveXpPerformanceScore(
      fullPerformance({ damageDealt: 0, hpRemainingRatio: 0, durationMs: 26500 }),
    )
    const slow = getActiveXpPerformanceScore(
      fullPerformance({ damageDealt: 0, hpRemainingRatio: 0, durationMs: 60000 }),
    )
    expect(fast).toBeGreaterThan(medium)
    expect(medium).toBeGreaterThan(slow)
    expect(slow).toBe(0)
  })
})

describe('calculateActiveXpGain', () => {
  it('sans donnée de performance, accorde l’XP de base sans bonus', () => {
    const gain = calculateActiveXpGain({
      kind: 'pve',
      baseXp: 100,
      won: true,
    })
    expect(gain.performanceScore).toBe(0)
    expect(gain.totalMultiplier).toBe(1)
    expect(gain.xpGained).toBe(100)
  })

  it('applique le bonus de performance maximale', () => {
    const gain = calculateActiveXpGain(fullPerformance({ kind: 'pve' }))
    expect(gain.performanceMultiplier).toBe(1 + ACTIVE_XP_PERFORMANCE.MAX_PERFORMANCE_BONUS)
    expect(gain.totalMultiplier).toBeCloseTo(1 + ACTIVE_XP_PERFORMANCE.MAX_PERFORMANCE_BONUS)
    expect(gain.xpGained).toBe(150)
  })

  it('donne plus d’XP à un boss qu’à un PvE équivalent', () => {
    const pve = calculateActiveXpGain(fullPerformance({ kind: 'pve' }))
    const boss = calculateActiveXpGain(fullPerformance({ kind: 'boss' }))
    expect(boss.xpGained).toBeGreaterThan(pve.xpGained)
  })

  it('augmente le gain avec la série de victoires', () => {
    const first = calculateActiveXpGain(fullPerformance({ kind: 'pve' }), stateWithStreak(0))
    const second = calculateActiveXpGain(fullPerformance({ kind: 'pve' }), stateWithStreak(1))
    expect(second.xpGained).toBeGreaterThan(first.xpGained)
    expect(second.streakMultiplier).toBeGreaterThan(first.streakMultiplier)
  })

  it('plafonne la série au STREAK_CAP', () => {
    const atCap = calculateActiveXpGain(fullPerformance(), stateWithStreak(DUAL_XP_CONFIG.STREAK_CAP))
    const overflow = calculateActiveXpGain(
      fullPerformance(),
      stateWithStreak(DUAL_XP_CONFIG.STREAK_CAP + 20),
    )
    expect(overflow.xpGained).toBe(atCap.xpGained)
    expect(overflow.streakAfter).toBe(DUAL_XP_CONFIG.STREAK_CAP)
  })

  it('plafonne le multiplicateur total', () => {
    const gain = calculateActiveXpGain(fullPerformance({ kind: 'boss' }), stateWithStreak(100))
    expect(gain.totalMultiplier).toBe(ACTIVE_XP_PERFORMANCE.MAX_TOTAL_MULTIPLIER)
  })

  it('accorde l’XP de base et casse la série après une défaite', () => {
    const gain = calculateActiveXpGain(
      fullPerformance({ won: false, baseXp: 60 }),
      stateWithStreak(5),
    )
    expect(gain.xpGained).toBe(60)
    expect(gain.totalMultiplier).toBe(1)
    expect(gain.streakAfter).toBe(0)
  })

  it('incrémente la série après une victoire', () => {
    expect(calculateActiveXpGain(fullPerformance(), stateWithStreak(2)).streakAfter).toBe(3)
  })

  it('retourne 0 pour une XP de base invalide', () => {
    expect(calculateActiveXpGain(fullPerformance({ baseXp: 0 })).xpGained).toBe(0)
    expect(calculateActiveXpGain(fullPerformance({ baseXp: -50 })).xpGained).toBe(0)
    expect(calculateActiveXpGain(fullPerformance({ baseXp: Number.NaN })).xpGained).toBe(0)
  })
})

describe('applyActiveXpGain', () => {
  it('cumule l’XP active, préserve la passive et met à jour la série', () => {
    const state: DualXpState = { activeXp: 100, passiveXp: 20, activeStreak: 1 }
    const result = applyActiveXpGain(state, {
      kind: 'pve',
      baseXp: 100,
      won: true,
    })
    expect(result.gain.xpGained).toBe(110)
    expect(result.state).toEqual({ activeXp: 210, passiveXp: 20, activeStreak: 2 })
  })

  it('ne mute pas l’état d’entrée', () => {
    const state: DualXpState = { activeXp: 10, passiveXp: 5, activeStreak: 3 }
    applyActiveXpGain(state, fullPerformance())
    expect(state).toEqual({ activeXp: 10, passiveXp: 5, activeStreak: 3 })
  })
})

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
