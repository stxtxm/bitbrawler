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
} from '../../dualXP/system'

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
