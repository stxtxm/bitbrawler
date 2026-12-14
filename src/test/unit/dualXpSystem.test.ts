import { describe, it, expect } from 'vitest'
import {
  ACTIVE_XP_TUNING,
  buildActivePerformance,
  calculateActiveXp,
  getActiveStreakMultiplier,
  getActiveWinStreak,
  type ActiveCombatPerformance,
} from '../../dualXP/system'
import { DUAL_XP_CONFIG } from '../../config/dualXPConfig'
import { simulateCombat, type CombatEvent, type CombatResult } from '../../utils/combatUtils'
import type { Character, FightHistory } from '../../types/Character'

const makePerformance = (overrides: Partial<ActiveCombatPerformance> = {}): ActiveCombatPerformance => ({
  won: true,
  rounds: 8,
  damageDealt: 50,
  hpLeft: 50,
  maxHp: 100,
  opponentMaxHp: 100,
  ...overrides,
})

const makeEvent = (overrides: Partial<CombatEvent> = {}): CombatEvent => ({
  round: 1,
  side: 'attacker',
  kind: 'hit',
  damage: 10,
  crit: false,
  magic: false,
  superEffective: false,
  counter: false,
  affinityMultiplier: 1,
  attackerHp: 90,
  defenderHp: 80,
  message: 'Round 1: Hero hit 10 DMG',
  ...overrides,
})

const makeResult = (overrides: Partial<CombatResult> = {}): CombatResult => ({
  winner: 'attacker',
  rounds: 3,
  details: ['opening'],
  timeline: [{ attackerHp: 80, defenderHp: 40 }],
  ...overrides,
})

const makeCharacter = (overrides: Partial<Character> = {}): Character => ({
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
  ...overrides,
})

const win = (date: number): FightHistory => ({ date, opponentName: 'Foe', won: true })
const loss = (date: number): FightHistory => ({ date, opponentName: 'Foe', won: false })

describe('dualXP active engine', () => {
  describe('getActiveStreakMultiplier', () => {
    it('returns the base multiplier without a streak', () => {
      expect(getActiveStreakMultiplier(0)).toBe(DUAL_XP_CONFIG.ACTIVE_XP_MULTIPLIER)
    })

    it('grows by the configured streak multiplier per win', () => {
      expect(getActiveStreakMultiplier(1)).toBeCloseTo(DUAL_XP_CONFIG.STREAK_MULTIPLIER)
      expect(getActiveStreakMultiplier(3)).toBeCloseTo(Math.pow(DUAL_XP_CONFIG.STREAK_MULTIPLIER, 3))
    })

    it('caps the streak so the multiplier cannot grow forever', () => {
      expect(getActiveStreakMultiplier(ACTIVE_XP_TUNING.STREAK_CAP + 5)).toBe(
        getActiveStreakMultiplier(ACTIVE_XP_TUNING.STREAK_CAP),
      )
    })

    it('ignores invalid streak values', () => {
      expect(getActiveStreakMultiplier(Number.NaN)).toBe(DUAL_XP_CONFIG.ACTIVE_XP_MULTIPLIER)
      expect(getActiveStreakMultiplier(-4)).toBe(DUAL_XP_CONFIG.ACTIVE_XP_MULTIPLIER)
    })
  })

  describe('getActiveWinStreak', () => {
    it('counts consecutive wins from the most recent fight', () => {
      expect(getActiveWinStreak([win(3), win(2), loss(1), win(0)])).toBe(2)
    })

    it('returns zero when the last fight was a loss', () => {
      expect(getActiveWinStreak([loss(3), win(2), win(1)])).toBe(0)
    })

    it('returns zero without history', () => {
      expect(getActiveWinStreak(undefined)).toBe(0)
      expect(getActiveWinStreak([])).toBe(0)
    })
  })

  describe('buildActivePerformance', () => {
    it('sums damage dealt from combat events and reads the final snapshot', () => {
      const result = makeResult({
        rounds: 4,
        events: [
          makeEvent({ damage: 30 }),
          makeEvent({ side: 'defender', damage: 12, attackerHp: 68 }),
          makeEvent({ side: 'system', kind: 'ko', damage: 0 }),
          makeEvent({ damage: 20, round: 2 }),
        ],
        timeline: [
          { attackerHp: 80, defenderHp: 50 },
          { attackerHp: 68, defenderHp: 0 },
        ],
      })

      const performance = buildActivePerformance(result, makeCharacter({ hp: 68, maxHp: 100 }), makeCharacter({ maxHp: 120 }))

      expect(performance).toEqual({
        won: true,
        rounds: 4,
        damageDealt: 50,
        hpLeft: 68,
        maxHp: 100,
        opponentMaxHp: 120,
      })
    })

    it('falls back to timeline deltas when events are missing', () => {
      const result = makeResult({
        timeline: [
          { attackerHp: 90, defenderHp: 80 },
          { attackerHp: 70, defenderHp: 30 },
        ],
      })

      const performance = buildActivePerformance(result, makeCharacter({ hp: 100, maxHp: 100 }), makeCharacter({ hp: 100, maxHp: 100 }))

      expect(performance.damageDealt).toBe(70)
      expect(performance.hpLeft).toBe(70)
    })

    it('reports a loss for defender or draw outcomes', () => {
      expect(buildActivePerformance(makeResult({ winner: 'defender' }), makeCharacter(), makeCharacter()).won).toBe(false)
      expect(buildActivePerformance(makeResult({ winner: 'draw' }), makeCharacter(), makeCharacter()).won).toBe(false)
    })

    it('works on a real simulated combat', () => {
      const attacker = makeCharacter({ id: 'a', seed: 'a', name: 'A' })
      const defender = makeCharacter({ id: 'b', seed: 'b', name: 'B' })
      const result = simulateCombat(attacker, defender, { seed: 'dual-xp' })

      const performance = buildActivePerformance(result, attacker, defender)

      expect(performance.rounds).toBe(result.rounds)
      expect(performance.damageDealt).toBeGreaterThan(0)
      expect(performance.won).toBe(result.winner === 'attacker')
    })
  })

  describe('calculateActiveXp', () => {
    it('returns only the base XP without performance or streak', () => {
      const breakdown = calculateActiveXp({
        baseXp: 100,
        streak: 0,
        performance: makePerformance({ won: false, damageDealt: 0, hpLeft: 0, rounds: 0 }),
      })

      expect(breakdown.baseXp).toBe(100)
      expect(breakdown.totalXp).toBe(100)
      expect(breakdown.bonuses).toEqual([])
    })

    it('rewards damage dealt proportionally to the opponent HP pool', () => {
      const half = calculateActiveXp({ baseXp: 100, streak: 0, performance: makePerformance({ damageDealt: 50 }) })
      const full = calculateActiveXp({ baseXp: 100, streak: 0, performance: makePerformance({ damageDealt: 100 }) })

      const halfDamage = half.bonuses.find((bonus) => bonus.id === 'damage')
      const fullDamage = full.bonuses.find((bonus) => bonus.id === 'damage')

      expect(halfDamage?.xp).toBe(15)
      expect(fullDamage?.xp).toBe(30)
    })

    it('caps the damage bonus at the opponent HP pool', () => {
      const capped = calculateActiveXp({ baseXp: 100, streak: 0, performance: makePerformance({ damageDealt: 500 }) })
      const exact = calculateActiveXp({ baseXp: 100, streak: 0, performance: makePerformance({ damageDealt: 100 }) })

      expect(capped.totalXp).toBe(exact.totalXp)
    })

    it('grants the survival bonus on victory only, scaled by remaining HP', () => {
      const fullHp = calculateActiveXp({ baseXp: 100, streak: 0, performance: makePerformance({ hpLeft: 100 }) })
      const lowHp = calculateActiveXp({ baseXp: 100, streak: 0, performance: makePerformance({ hpLeft: 10 }) })
      const defeat = calculateActiveXp({ baseXp: 100, streak: 0, performance: makePerformance({ won: false, hpLeft: 100 }) })

      expect(fullHp.bonuses.find((bonus) => bonus.id === 'survival')?.xp).toBe(20)
      expect(lowHp.bonuses.find((bonus) => bonus.id === 'survival')?.xp).toBe(2)
      expect(defeat.bonuses.find((bonus) => bonus.id === 'survival')).toBeUndefined()
    })

    it('rewards faster victories over slow ones', () => {
      const fast = calculateActiveXp({ baseXp: 100, streak: 0, performance: makePerformance({ rounds: ACTIVE_XP_TUNING.FAST_ROUNDS }) })
      const slow = calculateActiveXp({ baseXp: 100, streak: 0, performance: makePerformance({ rounds: ACTIVE_XP_TUNING.SLOW_ROUNDS }) })

      expect(fast.bonuses.find((bonus) => bonus.id === 'speed')?.xp).toBe(15)
      expect(slow.bonuses.find((bonus) => bonus.id === 'speed')).toBeUndefined()
      expect(fast.totalXp).toBeGreaterThan(slow.totalXp)
    })

    it('applies the streak multiplier on victory only', () => {
      const victory = calculateActiveXp({ baseXp: 100, streak: 2, performance: makePerformance() })
      const defeat = calculateActiveXp({ baseXp: 100, streak: 2, performance: makePerformance({ won: false }) })

      expect(victory.multiplier).toBeCloseTo(Math.pow(DUAL_XP_CONFIG.STREAK_MULTIPLIER, 2))
      expect(defeat.multiplier).toBe(1)
      expect(victory.bonuses.some((bonus) => bonus.id === 'streak')).toBe(true)
      expect(defeat.bonuses.some((bonus) => bonus.id === 'streak')).toBe(false)
    })

    it('keeps the breakdown consistent with the total', () => {
      const breakdown = calculateActiveXp({
        baseXp: 137,
        streak: 4,
        performance: makePerformance({ damageDealt: 73, hpLeft: 41, rounds: 6 }),
      })

      const bonusTotal = breakdown.bonuses.reduce((sum, bonus) => sum + bonus.xp, 0)
      expect(breakdown.totalXp).toBe(breakdown.baseXp + bonusTotal)
    })

    it('sanitizes invalid inputs', () => {
      const breakdown = calculateActiveXp({
        baseXp: Number.NaN,
        streak: Number.NaN,
        performance: makePerformance({
          damageDealt: Number.NaN,
          hpLeft: -10,
          maxHp: Number.NaN,
          opponentMaxHp: Number.NaN,
          rounds: Number.NaN,
        }),
      })

      expect(breakdown.baseXp).toBe(0)
      expect(breakdown.totalXp).toBe(0)
      expect(breakdown.bonuses).toEqual([])
    })

    it('is deterministic for identical inputs', () => {
      const input = { baseXp: 90, streak: 1, performance: makePerformance() }
      expect(calculateActiveXp(input)).toEqual(calculateActiveXp(input))
    })
  })
})
