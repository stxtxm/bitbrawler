import { describe, it, expect, expectTypeOf } from 'vitest'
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
