import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { calculateIdleXp } from '../../utils/idleXpUtils'
import { calculateFightXp } from '../../utils/xpUtils'
import {
  resolveDualXpGain,
  summarizeDualXpBalance,
  type DualXpState,
} from '../../utils/dualXpUtils'

const LEVEL = 10

const makeState = (overrides: Partial<DualXpState> = {}): DualXpState => ({
  activeXp: 0,
  passiveXp: 0,
  activeWins: 0,
  streak: 0,
  ...overrides,
})

describe('Dual XP x combat/idle integration', () => {
  beforeEach(() => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('rewards an active victory more than an idle fight at the same level', () => {
    const gain = resolveDualXpGain({
      activeBaseXp: calculateFightXp(true, LEVEL, LEVEL),
      passiveBaseXp: calculateIdleXp(true, LEVEL),
      state: makeState(),
    })

    expect(gain.active).toBeGreaterThan(gain.passive)
    expect(gain.active).toBeGreaterThan(0)
  })

  it('amplifies active XP with the win streak', () => {
    const base = calculateFightXp(true, LEVEL, LEVEL)
    const noStreak = resolveDualXpGain({ activeBaseXp: base, passiveBaseXp: 0, state: makeState() })
    const hotStreak = resolveDualXpGain({
      activeBaseXp: base,
      passiveBaseXp: 0,
      state: makeState({ streak: 5 }),
    })

    expect(hotStreak.active).toBeGreaterThan(noStreak.active)
    expect(hotStreak.activeMultiplier).toBe(1.5)
  })

  it('amplifies passive XP with active wins', () => {
    const idle = calculateIdleXp(true, LEVEL)
    const noWins = resolveDualXpGain({
      activeBaseXp: 0,
      passiveBaseXp: idle,
      state: makeState({ activeXp: 10_000 }),
    })
    const tenWins = resolveDualXpGain({
      activeBaseXp: 0,
      passiveBaseXp: idle,
      state: makeState({ activeXp: 10_000, activeWins: 10 }),
    })

    expect(tenWins.passive).toBeGreaterThan(noWins.passive)
    expect(tenWins.passiveMultiplier).toBeCloseTo(0.36, 10)
  })

  it('blocks idle XP when no active XP exists in the window', () => {
    const gain = resolveDualXpGain({
      activeBaseXp: 0,
      passiveBaseXp: calculateIdleXp(true, LEVEL),
      state: makeState(),
    })

    expect(gain.passive).toBe(0)
    expect(gain.passiveClamped).toBe(true)
  })

  it('keeps passive XP at or below 2x active XP across a mixed session', () => {
    let state = makeState()
    const activeGain = resolveDualXpGain({
      activeBaseXp: calculateFightXp(true, LEVEL, LEVEL),
      passiveBaseXp: 0,
      state,
    })
    state = { ...state, activeXp: activeGain.active, streak: 1, activeWins: 1 }

    for (let i = 0; i < 50; i++) {
      const gain = resolveDualXpGain({
        activeBaseXp: 0,
        passiveBaseXp: calculateIdleXp(true, LEVEL),
        state,
      })
      state = {
        ...state,
        passiveXp: state.passiveXp + gain.passive,
        activeWins: state.activeWins + (i % 2 === 0 ? 1 : 0),
      }
      expect(state.passiveXp).toBeLessThanOrEqual(2 * state.activeXp)
    }

    expect(state.passiveXp).toBe(2 * state.activeXp)
    const summary = summarizeDualXpBalance(state)
    expect(summary.ratioBreached).toBe(false)
  })

  it('detects the 96.7% passive QA scenario as a breach', () => {
    const summary = summarizeDualXpBalance(makeState({ activeXp: 33, passiveXp: 966 }))

    expect(summary.ratioBreached).toBe(true)
    expect(summary.classification).toBe('passive-dominant')
    expect(summary.passiveShare).toBeGreaterThan(0.96)
  })
})
