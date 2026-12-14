import { describe, it, expect, vi, afterEach } from 'vitest'
import type { Character } from '../../types/Character'
import { simulateCombat, type CombatResult } from '../../utils/combatUtils'
import { calculateFightXp } from '../../utils/xpUtils'
import {
  DUAL_XP_COMBAT,
  calculateActiveCombatXp,
  getActiveStreakBonus,
  getActiveWinStreak,
  getActiveXpPerformance,
} from '../../utils/dualXpCombat'

const makeCharacter = (overrides?: Partial<Character>): Character => ({
  seed: 'seed',
  name: 'Hero',
  gender: 'male',
  level: 10,
  experience: 0,
  strength: 10,
  vitality: 10,
  dexterity: 10,
  luck: 10,
  intelligence: 10,
  focus: 10,
  hp: 100,
  maxHp: 100,
  wins: 0,
  losses: 0,
  fightsLeft: 5,
  lastFightReset: 0,
  fightHistory: [],
  ...overrides,
})

const history = (results: boolean[]) =>
  results.map((won, index) => ({ date: 1000 - index, opponentName: 'Foe', won }))

const makeResult = (overrides?: Partial<CombatResult>): CombatResult => ({
  winner: 'attacker',
  rounds: 5,
  details: [],
  timeline: [{ attackerHp: 80, defenderHp: 0 }],
  ...overrides,
})

describe('getActiveWinStreak', () => {
  it('returns 0 without fight history', () => {
    expect(getActiveWinStreak(makeCharacter())).toBe(0)
    expect(getActiveWinStreak(makeCharacter({ fightHistory: undefined }))).toBe(0)
  })

  it('counts consecutive wins from the most recent fight', () => {
    expect(getActiveWinStreak(makeCharacter({ fightHistory: history([true, true, false, true]) }))).toBe(2)
  })

  it('resets on the first loss', () => {
    expect(getActiveWinStreak(makeCharacter({ fightHistory: history([false, true, true]) }))).toBe(0)
  })
})

describe('getActiveStreakBonus', () => {
  it('grows by one step per win', () => {
    expect(getActiveStreakBonus(0)).toBe(0)
    expect(getActiveStreakBonus(1)).toBe(DUAL_XP_COMBAT.STREAK.BONUS_PER_WIN)
  })

  it('caps at the configured maximum', () => {
    expect(getActiveStreakBonus(DUAL_XP_COMBAT.STREAK.CAP)).toBe(DUAL_XP_COMBAT.STREAK.MAX_BONUS)
    expect(getActiveStreakBonus(DUAL_XP_COMBAT.STREAK.CAP + 20)).toBe(DUAL_XP_COMBAT.STREAK.MAX_BONUS)
  })

  it('ignores negative or fractional streaks', () => {
    expect(getActiveStreakBonus(-3)).toBe(0)
    expect(getActiveStreakBonus(2.9)).toBe(2 * DUAL_XP_COMBAT.STREAK.BONUS_PER_WIN)
  })
})

describe('getActiveXpPerformance', () => {
  it('returns a zero bonus without a combat result', () => {
    expect(getActiveXpPerformance(undefined, 100, 100)).toEqual({
      damage: 0,
      survival: 0,
      speed: 0,
      bonus: 0,
    })
  })

  it('returns a zero bonus without a timeline', () => {
    const result = makeResult({ timeline: [] })
    expect(getActiveXpPerformance(result, 100, 100).bonus).toBe(0)
  })

  it('scores damage, survival and speed from the final snapshot', () => {
    const performance = getActiveXpPerformance(makeResult(), 100, 100)

    expect(performance.damage).toBe(1)
    expect(performance.survival).toBe(0.8)
    expect(performance.speed).toBe(0.8)
    expect(performance.bonus).toBeCloseTo(0.45, 5)
  })

  it('clamps out-of-range snapshots to [0, 1]', () => {
    const result = makeResult({
      rounds: 0,
      timeline: [{ attackerHp: 250, defenderHp: -40 }],
    })
    const performance = getActiveXpPerformance(result, 100, 100)

    expect(performance.damage).toBe(1)
    expect(performance.survival).toBe(1)
    expect(performance.speed).toBe(1)
    expect(performance.bonus).toBe(DUAL_XP_COMBAT.PERFORMANCE.MAX_BONUS)
  })

  it('gives no speed score on a fight that reached the round limit', () => {
    const result = makeResult({
      rounds: 25,
      winner: 'draw',
      timeline: [{ attackerHp: 50, defenderHp: 50 }],
    })
    expect(getActiveXpPerformance(result, 100, 100).speed).toBe(0)
  })

  it('handles a zero max HP without dividing by zero', () => {
    const performance = getActiveXpPerformance(makeResult(), 0, 0)
    expect(performance.damage).toBe(0)
    expect(performance.survival).toBe(0)
    expect(Number.isFinite(performance.bonus)).toBe(true)
  })
})

describe('calculateActiveCombatXp', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('falls back to the base fight XP without a combat result or streak', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    const char = makeCharacter()
    const breakdown = calculateActiveCombatXp({ character: char, won: true, opponentLevel: 10 })

    expect(breakdown.baseXp).toBe(calculateFightXp(true, 10, 10))
    expect(breakdown.performanceBonus).toBe(0)
    expect(breakdown.streakBonus).toBe(0)
    expect(breakdown.totalXp).toBe(breakdown.baseXp)
  })

  it('applies the performance bonus on top of the base XP', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    const char = makeCharacter()
    const breakdown = calculateActiveCombatXp({
      character: char,
      won: true,
      opponentLevel: 10,
      combatResult: makeResult(),
      opponentMaxHp: 100,
    })

    expect(breakdown.performanceBonus).toBeCloseTo(0.45, 5)
    expect(breakdown.totalXp).toBe(Math.floor(breakdown.baseXp * 1.45))
  })

  it('adds the streak bonus only on a victory', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    const char = makeCharacter({ fightHistory: history([true, true, true, true, true]) })

    const win = calculateActiveCombatXp({ character: char, won: true, opponentLevel: 10 })
    const loss = calculateActiveCombatXp({ character: char, won: false, opponentLevel: 10 })

    expect(win.streak).toBe(5)
    expect(win.streakBonus).toBe(DUAL_XP_COMBAT.STREAK.MAX_BONUS)
    expect(loss.streakBonus).toBe(0)
  })

  it('keeps a win worth more than a loss in the same conditions', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    const char = makeCharacter()
    const input = { character: char, opponentLevel: 10, combatResult: makeResult(), opponentMaxHp: 100 }

    expect(calculateActiveCombatXp({ ...input, won: true }).totalXp)
      .toBeGreaterThan(calculateActiveCombatXp({ ...input, won: false }).totalXp)
  })

  it('never returns a negative total', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    const breakdown = calculateActiveCombatXp({ character: makeCharacter({ level: 1 }), won: false })
    expect(breakdown.totalXp).toBeGreaterThanOrEqual(0)
  })
})

describe('combat system integration', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('derives a bounded, deterministic breakdown from a real seeded fight', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    const hero = makeCharacter({ level: 5 })
    const villain = makeCharacter({ name: 'Villain', seed: 'villain', level: 5 })

    const result = simulateCombat(hero, villain, { seed: 42 })
    const won = result.winner === 'attacker'
    const breakdown = calculateActiveCombatXp({
      character: hero,
      won,
      opponentLevel: villain.level,
      combatResult: result,
      opponentMaxHp: villain.maxHp,
    })

    expect(breakdown.baseXp).toBe(calculateFightXp(won, hero.level, villain.level))
    expect(breakdown.performance.damage).toBeGreaterThanOrEqual(0)
    expect(breakdown.performance.damage).toBeLessThanOrEqual(1)
    expect(breakdown.performance.survival).toBeGreaterThanOrEqual(0)
    expect(breakdown.performance.survival).toBeLessThanOrEqual(1)
    expect(breakdown.performance.speed).toBeGreaterThanOrEqual(0)
    expect(breakdown.performance.speed).toBeLessThanOrEqual(1)
    expect(breakdown.performanceBonus).toBeLessThanOrEqual(DUAL_XP_COMBAT.PERFORMANCE.MAX_BONUS)
    expect(breakdown.totalXp).toBe(
      Math.floor(breakdown.baseXp * (1 + breakdown.performanceBonus + breakdown.streakBonus)),
    )
  })

  it('rewards a flawless fast win more than a long drawn-out timeout', () => {
    const flawless = makeResult({
      rounds: 1,
      timeline: [{ attackerHp: 100, defenderHp: 0 }],
    })
    const timeout = makeResult({
      winner: 'draw',
      rounds: 25,
      timeline: [{ attackerHp: 20, defenderHp: 20 }],
    })

    const fast = getActiveXpPerformance(flawless, 100, 100)
    const slow = getActiveXpPerformance(timeout, 100, 100)

    expect(fast.bonus).toBeGreaterThan(slow.bonus)
  })
})
