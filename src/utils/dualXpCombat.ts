import { COMBAT_BALANCE } from '../config/combatBalance'
import type { Character } from '../types/Character'
import type { CombatResult } from './combatUtils'
import { calculateFightXp } from './xpUtils'

export const DUAL_XP_COMBAT = {
  PERFORMANCE: {
    DAMAGE_WEIGHT: 0.25,
    SURVIVAL_WEIGHT: 0.15,
    SPEED_WEIGHT: 0.1,
    MAX_BONUS: 0.5,
  },
  STREAK: {
    BONUS_PER_WIN: 0.05,
    MAX_BONUS: 0.25,
    CAP: 5,
  },
} as const

export interface ActiveXpPerformance {
  damage: number
  survival: number
  speed: number
  bonus: number
}

export interface ActiveXpBreakdown {
  baseXp: number
  performance: ActiveXpPerformance
  performanceBonus: number
  streak: number
  streakBonus: number
  totalXp: number
}

export interface ActiveCombatXpInput {
  character: Character
  won: boolean
  opponentLevel?: number
  combatResult?: CombatResult
  opponentMaxHp?: number
}

const clamp01 = (value: number): number => {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(1, value))
}

const zeroPerformance = (): ActiveXpPerformance => ({ damage: 0, survival: 0, speed: 0, bonus: 0 })

export function getActiveWinStreak(character: Character): number {
  let streak = 0
  for (const fight of character.fightHistory ?? []) {
    if (!fight.won) break
    streak += 1
  }
  return streak
}

export function getActiveStreakBonus(streak: number): number {
  const safe = Number.isFinite(streak) ? Math.max(0, Math.floor(streak)) : 0
  const capped = Math.min(safe, DUAL_XP_COMBAT.STREAK.CAP)
  return Math.min(DUAL_XP_COMBAT.STREAK.MAX_BONUS, capped * DUAL_XP_COMBAT.STREAK.BONUS_PER_WIN)
}

export function getActiveXpPerformance(
  combatResult: CombatResult | undefined,
  playerMaxHp: number,
  opponentMaxHp: number,
): ActiveXpPerformance {
  if (!combatResult || combatResult.timeline.length === 0) return zeroPerformance()

  const finalSnapshot = combatResult.timeline[combatResult.timeline.length - 1]
  const damage = opponentMaxHp > 0
    ? clamp01((opponentMaxHp - finalSnapshot.defenderHp) / opponentMaxHp)
    : 0
  const survival = playerMaxHp > 0 ? clamp01(finalSnapshot.attackerHp / playerMaxHp) : 0
  const speed = COMBAT_BALANCE.roundLimit > 0
    ? clamp01(1 - combatResult.rounds / COMBAT_BALANCE.roundLimit)
    : 0
  const bonus = Math.min(
    DUAL_XP_COMBAT.PERFORMANCE.MAX_BONUS,
    damage * DUAL_XP_COMBAT.PERFORMANCE.DAMAGE_WEIGHT +
      survival * DUAL_XP_COMBAT.PERFORMANCE.SURVIVAL_WEIGHT +
      speed * DUAL_XP_COMBAT.PERFORMANCE.SPEED_WEIGHT,
  )

  return { damage, survival, speed, bonus }
}

export function calculateActiveCombatXp(input: ActiveCombatXpInput): ActiveXpBreakdown {
  const { character, won, opponentLevel, combatResult, opponentMaxHp } = input
  const baseXp = calculateFightXp(won, character.level, opponentLevel)
  const performance = getActiveXpPerformance(
    combatResult,
    character.maxHp || character.hp,
    opponentMaxHp ?? 0,
  )
  const streak = getActiveWinStreak(character)
  const streakBonus = won ? getActiveStreakBonus(streak) : 0
  const multiplier = 1 + performance.bonus + streakBonus

  return {
    baseXp,
    performance,
    performanceBonus: performance.bonus,
    streak,
    streakBonus,
    totalXp: Math.max(0, Math.floor(baseXp * multiplier)),
  }
}
