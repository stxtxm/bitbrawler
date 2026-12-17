import { describe, it, expect, vi, afterEach } from 'vitest'
import { DUAL_XP_CONFIG } from '../../config/dualXPConfig'
import { calculateFightXp } from '../../utils/xpUtils'
import { calculateIdleXp } from '../../utils/idleXpUtils'
import { IDLE_CONFIG } from '../../config/idleConfig'
import { calculateDualXp } from '../../utils/dualXpUtils'
import { simulateCombat } from '../../utils/combatUtils'
import { COMBAT_MS_PER_ROUND, getCombatPerformance } from '../../dualXP/combat'
import { createDualXpSession, recordActiveFightXp } from '../../dualXP/session'
import { calculateFightMastery } from '../../dualXP/synergies'
import type { Character } from '../../types/Character'

const ACTIVE_WIN_XP = 90
const ACTIVE_LOSS_XP = 30

function dualXpForSession(options: {
  level: number
  wins: number
  losses: number
  idleFights: number
  streak?: number
}) {
  const streak = options.streak ?? Math.min(options.wins, DUAL_XP_CONFIG.STREAK_CAP)
  const activeBaseXp =
    options.wins * calculateFightXp(true, options.level) +
    options.losses * calculateFightXp(false, options.level)
  const passiveBaseXp =
    options.idleFights * calculateIdleXp(true, options.level)
  return calculateDualXp({
    activeBaseXp,
    passiveBaseXp,
    activeStreak: streak,
    recentActiveFights: options.wins,
  })
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('Dual XP integration with combat and idle', () => {
  it('keeps the active gain aligned with the real PvP XP source', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    const expectedActive = calculateFightXp(true, 10)
    const result = calculateDualXp({
      activeBaseXp: expectedActive,
      passiveBaseXp: 0,
      activeStreak: 0,
      recentActiveFights: 0,
    })
    expect(result.activeXp).toBe(expectedActive)
    expect(result.passiveXp).toBe(0)
  })

  it('keeps the passive gain aligned with the real idle XP source (XP_MODIFIER applied)', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    const idleXp = calculateIdleXp(true, 10)
    expect(idleXp).toBe(Math.floor(calculateFightXp(true, 10) * IDLE_CONFIG.XP_MODIFIER))
    const result = calculateDualXp({
      activeBaseXp: idleXp * 100,
      passiveBaseXp: idleXp,
      activeStreak: 0,
      recentActiveFights: 0,
    })
    expect(result.passiveXp).toBe(Math.floor(idleXp * DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER))
  })

  it('a mixed session stays under the passive cap (passive never outruns active)', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    for (const level of [1, 10, 25, 50, 90]) {
      const session = dualXpForSession({ level, wins: 3, losses: 2, idleFights: 300 })
      expect(session.passiveRatio).toBeLessThanOrEqual(DUAL_XP_CONFIG.MAX_PASSIVE_RATIO)
      if (session.passiveCapped) {
        expect(session.passiveXp).toBe(Math.floor(session.activeXp * DUAL_XP_CONFIG.MAX_PASSIVE_RATIO))
      }
    }
  })

  it('an idle-only session keeps its passive XP and reports no ratio', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    const idleXp = calculateIdleXp(true, 10)
    const result = calculateDualXp({
      activeBaseXp: 0,
      passiveBaseXp: idleXp,
      activeStreak: 0,
      recentActiveFights: 0,
    })
    expect(result.activeXp).toBe(0)
    expect(result.passiveXp).toBeGreaterThan(0)
    expect(result.passiveRatio).toBe(0)
  })

  it('a winning streak raises the active share of the same session', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    const base = { activeBaseXp: ACTIVE_WIN_XP * 3 + ACTIVE_LOSS_XP, passiveBaseXp: 200 }
    const cold = calculateDualXp({ ...base, activeStreak: 0, recentActiveFights: 0 })
    const hot = calculateDualXp({ ...base, activeStreak: 5, recentActiveFights: 3 })
    expect(hot.activeXp).toBeGreaterThan(cold.activeXp)
    expect(hot.passiveXp).toBeGreaterThan(cold.passiveXp)
    expect(hot.passiveRatio).toBeLessThan(cold.passiveRatio)
  })

  it('garde la part passive sous 90 % sur une session idle-intensive', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    for (const level of [1, 10, 25, 50, 90]) {
      const session = dualXpForSession({ level, wins: 5, losses: 0, idleFights: 300 })
      const total = session.activeXp + session.passiveXp
      expect(total).toBeGreaterThan(0)
      expect(session.passiveXp / total).toBeLessThanOrEqual(0.9)
    }
  })

  it('stays deterministic across levels for the same seeded inputs', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.3)
    const level = 42
    const first = dualXpForSession({ level, wins: 4, losses: 1, idleFights: 12 })
    const second = dualXpForSession({ level, wins: 4, losses: 1, idleFights: 12 })
    expect(first).toEqual(second)
  })
})

function makeFighter(name: string, seed: string, level = 10): Character {
  return {
    name,
    gender: 'male',
    seed,
    level,
    hp: 120,
    maxHp: 120,
    strength: 14,
    vitality: 12,
    dexterity: 11,
    luck: 8,
    intelligence: 9,
    focus: 10,
    experience: 0,
    wins: 0,
    losses: 0,
    fightsLeft: 5,
    lastFightReset: 0,
  }
}

describe('Dual XP integration with the real combat engine', () => {
  it('alimente la session active avec la survie et la vitesse du combat simulé', () => {
    const player = makeFighter('Hero', 'dual-hero')
    const opponent = makeFighter('Villain', 'dual-villain')
    const result = simulateCombat(player, opponent, { seed: 'dual-xp-integration' })
    const won = result.winner === 'attacker'

    const performance = getCombatPerformance(result, player.maxHp ?? player.hp)
    expect(performance.durationMs).toBe(result.rounds * COMBAT_MS_PER_ROUND)
    expect(performance.hpRemainingRatio).toBeGreaterThanOrEqual(0)
    expect(performance.hpRemainingRatio).toBeLessThanOrEqual(1)

    const gain = recordActiveFightXp(createDualXpSession(), {
      won,
      baseXp: 100,
      hpRemainingRatio: performance.hpRemainingRatio,
      durationMs: performance.durationMs,
      playerElement: 'fire',
      opponentElement: 'wind',
      now: 1_000_000,
    })

    expect(gain.xpGained).toBeGreaterThan(0)
    expect(gain.session.activeXp).toBe(gain.xpGained)
    expect(gain.session.synergy.masteryFights).toBe(1)
    expect(gain.session.synergy.masteryScore).toBeCloseTo(
      calculateFightMastery({
        won,
        hpRemainingRatio: performance.hpRemainingRatio,
        durationMs: performance.durationMs,
      }),
    )
    if (won) {
      expect(gain.session.synergy.winStreak).toBe(1)
      expect(gain.session.synergy.comboStacks).toBe(1)
    } else {
      expect(gain.session.synergy.winStreak).toBe(0)
    }
  })
})
