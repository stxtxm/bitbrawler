import { DUAL_XP_CONFIG } from '../config/dualXPConfig'

export interface DualXpInput {
  activeBaseXp: number
  passiveBaseXp: number
  activeStreak: number
  recentActiveFights: number
}

export interface DualXpResult {
  activeXp: number
  passiveXp: number
  passiveRatio: number
  passiveCapped: boolean
}

function sanitize(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0
}

export function getActiveXpMultiplier(activeStreak: number): number {
  const streak = Math.min(sanitize(activeStreak), DUAL_XP_CONFIG.STREAK_CAP)
  return DUAL_XP_CONFIG.ACTIVE_XP_MULTIPLIER * Math.pow(DUAL_XP_CONFIG.STREAK_MULTIPLIER, streak)
}

export function getPassiveXpMultiplier(recentActiveFights: number): number {
  const fights = Math.min(sanitize(recentActiveFights), DUAL_XP_CONFIG.SYNERGY_FIGHTS_CAP)
  const synergy = Math.min(
    fights * DUAL_XP_CONFIG.SYNERGY_PER_ACTIVE_FIGHT,
    DUAL_XP_CONFIG.SYNERGY_BONUS,
  )
  return DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER * (1 + synergy)
}

export function getPassiveRatio(activeXp: number, passiveXp: number): number {
  const active = sanitize(activeXp)
  if (active === 0) return 0
  return sanitize(passiveXp) / active
}

export function clampPassiveXp(passiveXp: number, activeXp: number): number {
  const passive = sanitize(passiveXp)
  const active = sanitize(activeXp)
  if (active === 0) return Math.floor(passive)
  return Math.floor(Math.min(passive, active * DUAL_XP_CONFIG.MAX_PASSIVE_RATIO))
}

export function calculateActiveXp(activeBaseXp: number, activeStreak: number): number {
  return Math.floor(sanitize(activeBaseXp) * getActiveXpMultiplier(activeStreak))
}

export function calculatePassiveXp(
  passiveBaseXp: number,
  recentActiveFights: number,
  activeXpReference?: number,
): number {
  const raw = sanitize(passiveBaseXp) * getPassiveXpMultiplier(recentActiveFights)
  if (activeXpReference === undefined) return Math.floor(raw)
  return clampPassiveXp(raw, activeXpReference)
}

export function calculateDualXp(input: DualXpInput): DualXpResult {
  const activeXp = calculateActiveXp(input.activeBaseXp, input.activeStreak)
  const uncappedPassive = calculatePassiveXp(input.passiveBaseXp, input.recentActiveFights)
  const passiveXp = clampPassiveXp(uncappedPassive, activeXp)
  return {
    activeXp,
    passiveXp,
    passiveRatio: getPassiveRatio(activeXp, passiveXp),
    passiveCapped: passiveXp < uncappedPassive,
  }
}
