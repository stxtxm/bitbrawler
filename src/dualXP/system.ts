import { DUAL_XP_CONFIG } from '../config/dualXPConfig'
import type { Character, FightHistory } from '../types/Character'
import type { CombatResult } from '../utils/combatUtils'

export const ACTIVE_XP_TUNING = {
  DAMAGE_BONUS_RATIO: 0.3,
  SURVIVAL_BONUS_RATIO: 0.2,
  SPEED_BONUS_RATIO: 0.15,
  FAST_ROUNDS: 4,
  SLOW_ROUNDS: 12,
  STREAK_CAP: 10,
} as const

export interface ActiveCombatPerformance {
  won: boolean
  rounds: number
  damageDealt: number
  hpLeft: number
  maxHp: number
  opponentMaxHp: number
}

export interface ActiveXpInput {
  baseXp: number
  streak: number
  performance: ActiveCombatPerformance
}

export type ActiveXpBonusId = 'damage' | 'survival' | 'speed' | 'streak'

export interface ActiveXpBonus {
  id: ActiveXpBonusId
  label: string
  xp: number
}

export interface ActiveXpBreakdown {
  baseXp: number
  totalXp: number
  multiplier: number
  bonuses: ActiveXpBonus[]
}

const sanitize = (value: number): number => (Number.isFinite(value) && value > 0 ? value : 0)

const clampRatio = (value: number): number => Math.max(0, Math.min(1, value))

export function getActiveStreakMultiplier(streak: number): number {
  const wins = Math.min(Math.floor(sanitize(streak)), ACTIVE_XP_TUNING.STREAK_CAP)
  return DUAL_XP_CONFIG.ACTIVE_XP_MULTIPLIER * Math.pow(DUAL_XP_CONFIG.STREAK_MULTIPLIER, wins)
}

export function getActiveWinStreak(history: FightHistory[] | undefined): number {
  let streak = 0
  for (const fight of history ?? []) {
    if (!fight.won) break
    streak++
  }
  return streak
}

export function buildActivePerformance(
  result: CombatResult,
  player: Pick<Character, 'hp' | 'maxHp'>,
  opponent: Pick<Character, 'hp' | 'maxHp'>,
): ActiveCombatPerformance {
  const lastSnapshot = result.timeline[result.timeline.length - 1]
  let damageDealt = 0

  if (result.events && result.events.length > 0) {
    for (const event of result.events) {
      if (event.side === 'attacker' && event.damage > 0) damageDealt += event.damage
    }
  } else {
    let previousDefenderHp = opponent.hp || opponent.maxHp
    for (const snapshot of result.timeline) {
      damageDealt += Math.max(0, previousDefenderHp - snapshot.defenderHp)
      previousDefenderHp = snapshot.defenderHp
    }
  }

  return {
    won: result.winner === 'attacker',
    rounds: result.rounds,
    damageDealt,
    hpLeft: Math.max(0, lastSnapshot?.attackerHp ?? player.hp),
    maxHp: player.maxHp,
    opponentMaxHp: opponent.maxHp,
  }
}

export function calculateActiveXp({ baseXp, streak, performance }: ActiveXpInput): ActiveXpBreakdown {
  const base = Math.floor(sanitize(baseXp))
  const opponentMaxHp = sanitize(performance.opponentMaxHp)
  const damageRatio = opponentMaxHp > 0 ? clampRatio(sanitize(performance.damageDealt) / opponentMaxHp) : 0
  const damageXp = Math.floor(base * ACTIVE_XP_TUNING.DAMAGE_BONUS_RATIO * damageRatio)

  const survivalRatio = performance.won
    ? clampRatio(sanitize(performance.hpLeft) / Math.max(1, sanitize(performance.maxHp)))
    : 0
  const survivalXp = Math.floor(base * ACTIVE_XP_TUNING.SURVIVAL_BONUS_RATIO * survivalRatio)

  const rounds = Math.floor(sanitize(performance.rounds))
  const speedWindow = ACTIVE_XP_TUNING.SLOW_ROUNDS - ACTIVE_XP_TUNING.FAST_ROUNDS
  const speedRatio = performance.won && rounds > 0
    ? clampRatio((ACTIVE_XP_TUNING.SLOW_ROUNDS - rounds) / speedWindow)
    : 0
  const speedXp = Math.floor(base * ACTIVE_XP_TUNING.SPEED_BONUS_RATIO * speedRatio)

  const multiplier = performance.won ? getActiveStreakMultiplier(streak) : 1
  const beforeStreak = base + damageXp + survivalXp + speedXp
  const totalXp = Math.floor(beforeStreak * multiplier)
  const streakXp = totalXp - beforeStreak

  const allBonuses: ActiveXpBonus[] = [
    { id: 'damage', label: 'DAMAGE', xp: damageXp },
    { id: 'survival', label: 'SURVIVAL', xp: survivalXp },
    { id: 'speed', label: 'SPEED', xp: speedXp },
    { id: 'streak', label: `STREAK x${multiplier.toFixed(2)}`, xp: streakXp },
  ]
  const bonuses = allBonuses.filter((bonus) => bonus.xp > 0)

  return { baseXp: base, totalXp, multiplier, bonuses }
}
