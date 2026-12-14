import { IDLE_CONFIG } from '../config/idleConfig'
import { calculateOfflineFights } from '../utils/idleEfficiencyUtils'
import { calculateOfflineIdleXp } from '../utils/idleXpUtils'

const DUAL = IDLE_CONFIG.DUAL_XP

export interface PassiveXpInput {
  level: number
  offlineMs: number
  won: boolean
  equipmentPoints?: number
  activeXp?: number
  effectiveInterval?: number
}

export interface PassiveXpResult {
  fights: number
  rawXp: number
  xp: number
  capped: boolean
}

function sanitize(value: number | undefined): number {
  return value !== undefined && Number.isFinite(value) && value > 0 ? value : 0
}

export function getEquipmentXpBonus(equipmentPoints: number): number {
  const points = sanitize(equipmentPoints)
  return Math.min(points * DUAL.PASSIVE_EQUIPMENT_XP_PER_POINT, DUAL.PASSIVE_EQUIPMENT_XP_CAP)
}

export function getPassiveXpMultiplier(equipmentPoints: number): number {
  return 1 + getEquipmentXpBonus(equipmentPoints)
}

export function applyPassiveCap(passiveXp: number, activeXp: number): number {
  const passive = sanitize(passiveXp)
  const active = sanitize(activeXp)
  if (active <= 0) return Math.floor(passive)
  return Math.floor(Math.min(passive, active * DUAL.MAX_PASSIVE_RATIO))
}

export function calculatePassiveXp(input: PassiveXpInput): PassiveXpResult {
  const interval = sanitize(input.effectiveInterval) || IDLE_CONFIG.TIMER_INTERVAL
  const fights = calculateOfflineFights(sanitize(input.offlineMs), interval)
  if (fights <= 0) {
    return { fights: 0, rawXp: 0, xp: 0, capped: false }
  }

  const perFight = calculateOfflineIdleXp(input.won, Math.max(1, Math.floor(sanitize(input.level) || 1)))
  const rawXp = Math.floor(fights * perFight * getPassiveXpMultiplier(input.equipmentPoints ?? 0))
  const xp = applyPassiveCap(rawXp, input.activeXp ?? 0)

  return { fights, rawXp, xp, capped: xp < rawXp }
}
