import { describe, it, expect } from 'vitest'
import { DUAL_XP_CONFIG } from '../../config/dualXpConfig'
import {
  calculateActiveXp,
  calculatePassiveXp,
  classifyDualXpBalance,
  getPassiveCap,
  getPassiveShare,
  getPassiveToActiveRatio,
  getStreakMultiplier,
  getSynergyBonus,
  isPassiveRatioBreached,
  resolveDualXpGain,
  summarizeDualXpBalance,
  type DualXpState,
} from '../../utils/dualXpUtils'

const makeState = (overrides: Partial<DualXpState> = {}): DualXpState => ({
  activeXp: 0,
  passiveXp: 0,
  activeWins: 0,
  streak: 0,
  ...overrides,
})

describe('DUAL_XP_CONFIG', () => {
  it('dampens passive XP to 30% and caps it at 2x active XP', () => {
    expect(DUAL_XP_CONFIG.ACTIVE_XP_MULTIPLIER).toBe(1)
    expect(DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER).toBe(0.3)
    expect(DUAL_XP_CONFIG.MAX_PASSIVE_RATIO).toBe(2)
  })

  it('caps streak and synergy bonuses', () => {
    expect(DUAL_XP_CONFIG.STREAK_MULTIPLIER_PER_WIN).toBe(0.1)
    expect(DUAL_XP_CONFIG.STREAK_MULTIPLIER_CAP).toBe(1.5)
    expect(DUAL_XP_CONFIG.SYNERGY_BONUS_PER_ACTIVE_WIN).toBe(0.02)
    expect(DUAL_XP_CONFIG.SYNERGY_BONUS_MAX).toBe(0.2)
  })

  it('requires enough runs before monitoring fires', () => {
    expect(DUAL_XP_CONFIG.MIN_BALANCE_RUNS).toBe(5)
  })
})

describe('getStreakMultiplier', () => {
  it('starts at 1 without a streak', () => {
    expect(getStreakMultiplier(0)).toBe(1)
  })

  it('adds 10% per win', () => {
    expect(getStreakMultiplier(1)).toBeCloseTo(1.1, 10)
    expect(getStreakMultiplier(3)).toBeCloseTo(1.3, 10)
  })

  it('caps at +50% from 5 wins', () => {
    expect(getStreakMultiplier(5)).toBe(1.5)
    expect(getStreakMultiplier(10)).toBe(1.5)
  })

  it('ignores negative, fractional and invalid streaks', () => {
    expect(getStreakMultiplier(-3)).toBe(1)
    expect(getStreakMultiplier(2.9)).toBeCloseTo(1.2, 10)
    expect(getStreakMultiplier(Number.NaN)).toBe(1)
    expect(getStreakMultiplier(Number.POSITIVE_INFINITY)).toBe(1)
  })
})

describe('getSynergyBonus', () => {
  it('is zero without active wins', () => {
    expect(getSynergyBonus(0)).toBe(0)
  })

  it('adds 2% per active win', () => {
    expect(getSynergyBonus(5)).toBeCloseTo(0.1, 10)
  })

  it('caps at 20% from 10 wins', () => {
    expect(getSynergyBonus(10)).toBeCloseTo(0.2, 10)
    expect(getSynergyBonus(50)).toBeCloseTo(0.2, 10)
  })

  it('ignores negative and invalid values', () => {
    expect(getSynergyBonus(-2)).toBe(0)
    expect(getSynergyBonus(Number.NaN)).toBe(0)
  })
})

describe('calculateActiveXp', () => {
  it('keeps the base XP without a streak', () => {
    expect(calculateActiveXp(120, 0)).toBe(120)
  })

  it('applies the streak multiplier', () => {
    expect(calculateActiveXp(120, 3)).toBe(156)
    expect(calculateActiveXp(120, 10)).toBe(180)
  })

  it('floors the result', () => {
    expect(calculateActiveXp(100.9, 0)).toBe(100)
  })

  it('returns 0 for negative or invalid base XP', () => {
    expect(calculateActiveXp(-5, 0)).toBe(0)
    expect(calculateActiveXp(Number.NaN, 0)).toBe(0)
  })
})

describe('getPassiveCap', () => {
  it('allows 2x the active XP', () => {
    expect(getPassiveCap(500)).toBe(1000)
  })

  it('is zero without active XP', () => {
    expect(getPassiveCap(0)).toBe(0)
    expect(getPassiveCap(-10)).toBe(0)
    expect(getPassiveCap(Number.NaN)).toBe(0)
  })
})

describe('calculatePassiveXp', () => {
  it('applies the 30% passive multiplier under the cap', () => {
    const result = calculatePassiveXp(100, makeState({ activeXp: 1000 }))
    expect(result).toEqual({ xp: 30, clamped: false })
  })

  it('adds the active-win synergy bonus', () => {
    const result = calculatePassiveXp(100, makeState({ activeXp: 1000, activeWins: 10 }))
    expect(result).toEqual({ xp: 36, clamped: false })
  })

  it('clamps to the remaining allowance', () => {
    const result = calculatePassiveXp(100, makeState({ activeXp: 100, passiveXp: 190 }))
    expect(result).toEqual({ xp: 10, clamped: true })
  })

  it('blocks passive XP once the cap is reached', () => {
    const result = calculatePassiveXp(100, makeState({ activeXp: 100, passiveXp: 200 }))
    expect(result).toEqual({ xp: 0, clamped: true })
  })

  it('blocks passive XP without any active XP', () => {
    const result = calculatePassiveXp(100, makeState())
    expect(result).toEqual({ xp: 0, clamped: true })
  })

  it('returns 0 for negative or invalid base XP', () => {
    expect(calculatePassiveXp(-100, makeState({ activeXp: 1000 }))).toEqual({ xp: 0, clamped: false })
    expect(calculatePassiveXp(Number.NaN, makeState({ activeXp: 1000 }))).toEqual({ xp: 0, clamped: false })
  })
})

describe('resolveDualXpGain', () => {
  it('exposes both gains and their multipliers', () => {
    const gain = resolveDualXpGain({
      activeBaseXp: 120,
      passiveBaseXp: 100,
      state: makeState({ activeXp: 1000, activeWins: 5, streak: 2 }),
    })
    expect(gain.active).toBe(144)
    expect(gain.passive).toBe(33)
    expect(gain.activeMultiplier).toBeCloseTo(1.2, 10)
    expect(gain.passiveMultiplier).toBeCloseTo(0.33, 10)
    expect(gain.passiveClamped).toBe(false)
  })

  it('flags a clamped passive gain', () => {
    const gain = resolveDualXpGain({
      activeBaseXp: 10,
      passiveBaseXp: 100,
      state: makeState({ activeXp: 10, passiveXp: 20 }),
    })
    expect(gain.passive).toBe(0)
    expect(gain.passiveClamped).toBe(true)
  })
})

describe('summarizeDualXpBalance', () => {
  it('reports an empty window', () => {
    expect(summarizeDualXpBalance(makeState())).toEqual({
      activeXp: 0,
      passiveXp: 0,
      passiveShare: 0,
      passiveToActiveRatio: 0,
      ratioBreached: false,
      classification: 'empty',
    })
  })

  it('flags the QA 96.7% passive scenario', () => {
    const summary = summarizeDualXpBalance(makeState({ activeXp: 33, passiveXp: 966 }))
    expect(summary.passiveShare).toBeCloseTo(0.96699, 4)
    expect(summary.passiveToActiveRatio).toBeCloseTo(29.2727, 3)
    expect(summary.ratioBreached).toBe(true)
    expect(summary.classification).toBe('passive-dominant')
  })

  it('accepts exactly 2x passive as balanced', () => {
    const summary = summarizeDualXpBalance(makeState({ activeXp: 100, passiveXp: 200 }))
    expect(summary.ratioBreached).toBe(false)
    expect(summary.classification).toBe('balanced')
  })

  it('classifies active-dominant and balanced windows', () => {
    expect(classifyDualXpBalance(makeState({ activeXp: 100, passiveXp: 10 }))).toBe('active-dominant')
    expect(classifyDualXpBalance(makeState({ activeXp: 100, passiveXp: 100 }))).toBe('balanced')
    expect(classifyDualXpBalance(makeState({ activeXp: 100 }))).toBe('active-dominant')
  })

  it('treats passive XP without active XP as a breach', () => {
    const summary = summarizeDualXpBalance(makeState({ passiveXp: 50 }))
    expect(summary.passiveToActiveRatio).toBe(Number.POSITIVE_INFINITY)
    expect(summary.ratioBreached).toBe(true)
    expect(summary.classification).toBe('passive-dominant')
  })

  it('sanitizes negative and invalid values', () => {
    const summary = summarizeDualXpBalance(makeState({ activeXp: -10, passiveXp: Number.NaN }))
    expect(summary).toEqual({
      activeXp: 0,
      passiveXp: 0,
      passiveShare: 0,
      passiveToActiveRatio: 0,
      ratioBreached: false,
      classification: 'empty',
    })
  })

  it('exposes the helpers used by the summary', () => {
    const state = makeState({ activeXp: 100, passiveXp: 300 })
    expect(getPassiveShare(state)).toBe(0.75)
    expect(getPassiveToActiveRatio(state)).toBe(3)
    expect(isPassiveRatioBreached(state)).toBe(true)
  })
})
