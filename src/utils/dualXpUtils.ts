import type { Character } from '../types/Character'
import { DUAL_XP_CONFIG } from '../config/dualXpConfig'

export interface DualXpSnapshot {
  activeXp: number
  passiveXp: number
  passiveRatio: number
  activeStreak: number
}

export interface DualXpMultipliers {
  active: number
  passive: number
  passiveCapFactor: number
  synergyBonus: number
  streakBonus: number
}

export interface DualXpSplit {
  active: string
  passive: string
  passiveShare: number
}

export interface DualXpResult {
  snapshot: DualXpSnapshot
  multipliers: DualXpMultipliers
  split: DualXpSplit
}

type DualXpLedger = Pick<Character, 'experience' | 'idleTotalXp' | 'fightHistory'>

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

export function countActiveWinStreak(history?: Array<{ won?: boolean }>): number {
  let streak = 0
  for (const fight of history ?? []) {
    if (!fight?.won) break
    streak += 1
    if (streak >= DUAL_XP_CONFIG.STREAK_WINDOW) break
  }
  return streak
}

export function getDualXpSnapshot(character: DualXpLedger): DualXpSnapshot {
  const passiveXp = Math.max(0, character.idleTotalXp ?? 0)
  const totalXp = Math.max(0, character.experience ?? 0)
  const activeXp = Math.max(0, totalXp - passiveXp)

  return {
    activeXp,
    passiveXp,
    passiveRatio: activeXp > 0 ? passiveXp / activeXp : passiveXp > 0 ? Infinity : 0,
    activeStreak: countActiveWinStreak(character.fightHistory),
  }
}

export function getPassiveCapFactor(activeXp: number, passiveXp: number): number {
  const allowedPassive = DUAL_XP_CONFIG.MAX_PASSIVE_RATIO * (Math.max(0, activeXp) + DUAL_XP_CONFIG.PASSIVE_GRACE_XP)
  if (passiveXp <= allowedPassive) return 1
  return clamp(allowedPassive / Math.max(1, passiveXp), DUAL_XP_CONFIG.PASSIVE_CAP_FLOOR, 1)
}

export function getStreakBonus(activeStreak: number): number {
  return Math.min(
    Math.max(0, activeStreak) * DUAL_XP_CONFIG.STREAK_BONUS_PER_WIN,
    DUAL_XP_CONFIG.STREAK_BONUS_CAP,
  )
}

export function getDualXpMultipliers(snapshot: DualXpSnapshot): DualXpMultipliers {
  const totalLedger = snapshot.activeXp + snapshot.passiveXp
  const passiveShare = totalLedger > 0 ? snapshot.passiveXp / totalLedger : 0
  const synergyBonus = DUAL_XP_CONFIG.SYNERGY_BONUS * passiveShare
  const streakBonus = getStreakBonus(snapshot.activeStreak)
  const passiveCapFactor = getPassiveCapFactor(snapshot.activeXp, snapshot.passiveXp)

  return {
    active: DUAL_XP_CONFIG.ACTIVE_XP_MULTIPLIER * (1 + synergyBonus),
    passive: passiveCapFactor * (1 + streakBonus),
    passiveCapFactor,
    synergyBonus,
    streakBonus,
  }
}

export function getPassiveXpMultiplierFromLedger(activeXp: number, passiveXp: number, activeStreak: number): number {
  const passiveCapFactor = getPassiveCapFactor(activeXp, passiveXp)
  return passiveCapFactor * (1 + getStreakBonus(activeStreak))
}

export function getPassiveXpMultiplierForLedger(
  character: Pick<Character, 'experience' | 'fightHistory'>,
  passiveXp: number,
): number {
  const passive = Math.max(0, passiveXp)
  const active = Math.max(0, (character.experience ?? 0) - passive)
  return getPassiveXpMultiplierFromLedger(active, passive, countActiveWinStreak(character.fightHistory))
}

export function applyActiveXpMultiplier(baseXp: number, multipliers: DualXpMultipliers): number {
  return Math.max(0, Math.floor(baseXp * multipliers.active))
}

export function applyPassiveXpMultiplier(baseXp: number, multipliers: DualXpMultipliers): number {
  return Math.max(0, Math.floor(baseXp * multipliers.passive))
}

export function formatDualXpSplit(snapshot: DualXpSnapshot): DualXpSplit {
  const totalLedger = snapshot.activeXp + snapshot.passiveXp
  return {
    active: Math.floor(snapshot.activeXp).toLocaleString('en-US'),
    passive: Math.floor(snapshot.passiveXp).toLocaleString('en-US'),
    passiveShare: totalLedger > 0 ? Math.round((snapshot.passiveXp / totalLedger) * 100) : 0,
  }
}

export function getDualXpForCharacter(character: DualXpLedger): DualXpResult {
  const snapshot = getDualXpSnapshot(character)
  return {
    snapshot,
    multipliers: getDualXpMultipliers(snapshot),
    split: formatDualXpSplit(snapshot),
  }
}
