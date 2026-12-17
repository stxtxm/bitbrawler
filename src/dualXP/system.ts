import { DUAL_XP_CONFIG } from '../config/dualXPConfig'
import { GAME_RULES } from '../config/gameRules'
import { IDLE_CONFIG } from '../config/idleConfig'
import type { ItemStats } from '../types/Item'

export const PASSIVE_XP_SYSTEM = Object.freeze({
  LEVEL_XP_STEP: 0.06,
  EQUIPMENT_XP_PER_POINT: 0.02,
  EQUIPMENT_XP_CAP: 0.6,
} as const)

const EQUIPMENT_STAT_KEYS = [
  'strength',
  'vitality',
  'dexterity',
  'luck',
  'intelligence',
  'focus',
] as const

const MAX_OFFLINE_MS = IDLE_CONFIG.MAX_OFFLINE_HOURS * 3_600_000

export interface PassiveXpProfile {
  playerLevel: number
  equipment?: Partial<ItemStats> | null
}

export interface PassiveXpState {
  activeXp: number
  passiveXp: number
  fractionalXp?: number
}

export interface PassiveXpGain {
  rawXp: number
  xpGained: number
  fractionalXp: number
  capped: boolean
  passiveXp: number
}

export interface PassiveXpTickInput extends PassiveXpState {
  baseXp: number
  multiplier?: number
}

export interface OfflinePassiveXpInput extends PassiveXpProfile, PassiveXpState {
  elapsedMs: number
}

export interface OfflinePassiveXpResult extends PassiveXpGain {
  fights: number
  elapsedMs: number
}

function sanitizeNonNegative(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0
}

function sanitizeLevel(playerLevel: number): number {
  return Number.isFinite(playerLevel) ? Math.max(1, Math.floor(playerLevel)) : 1
}

function sanitizeElapsedMs(elapsedMs: number): number {
  if (!Number.isFinite(elapsedMs)) {
    return elapsedMs === Number.POSITIVE_INFINITY ? MAX_OFFLINE_MS : 0
  }
  return Math.min(Math.max(0, elapsedMs), MAX_OFFLINE_MS)
}

export function getLevelXpMultiplier(playerLevel: number): number {
  return 1 + (sanitizeLevel(playerLevel) - 1) * PASSIVE_XP_SYSTEM.LEVEL_XP_STEP
}

export function getEquipmentXpMultiplier(equipment?: Partial<ItemStats> | null): number {
  if (!equipment) return 1
  const points = EQUIPMENT_STAT_KEYS.reduce(
    (total, key) => total + sanitizeNonNegative(equipment[key]),
    0,
  )
  return (
    1 +
    Math.min(points * PASSIVE_XP_SYSTEM.EQUIPMENT_XP_PER_POINT, PASSIVE_XP_SYSTEM.EQUIPMENT_XP_CAP)
  )
}

export function getPassiveXpRateMultiplier(profile: PassiveXpProfile): number {
  return getLevelXpMultiplier(profile.playerLevel) * getEquipmentXpMultiplier(profile.equipment)
}

export function calculatePassiveXpPerFight(profile: PassiveXpProfile): number {
  const base =
    GAME_RULES.COMBAT.XP_WIN * IDLE_CONFIG.XP_MODIFIER * DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER
  return base * getPassiveXpRateMultiplier(profile)
}

export function getPassiveXpCap(activeXp: number): number {
  const active = sanitizeNonNegative(activeXp)
  return active === 0 ? Number.POSITIVE_INFINITY : active * DUAL_XP_CONFIG.MAX_PASSIVE_RATIO
}

export function getPassiveXpRoom(state: PassiveXpState): number {
  const cap = getPassiveXpCap(state.activeXp)
  if (!Number.isFinite(cap)) return cap
  return Math.max(0, cap - sanitizeNonNegative(state.passiveXp))
}

function applyGain(rawXp: number, state: PassiveXpState): PassiveXpGain {
  const available = rawXp + sanitizeNonNegative(state.fractionalXp)
  const room = getPassiveXpRoom(state)
  const credited = Math.min(available, room)
  const xpGained = Math.floor(credited)
  const capped = available > room
  return {
    rawXp,
    xpGained,
    fractionalXp: credited - xpGained,
    capped,
    passiveXp: sanitizeNonNegative(state.passiveXp) + xpGained,
  }
}

export function applyPassiveXpGain(input: PassiveXpTickInput): PassiveXpGain {
  const baseXp = sanitizeNonNegative(input.baseXp)
  const multiplier =
    typeof input.multiplier === 'number' && Number.isFinite(input.multiplier) && input.multiplier >= 0
      ? input.multiplier
      : 1
  return applyGain(baseXp * multiplier, input)
}

export function getOfflineFights(elapsedMs: number): number {
  return Math.floor(sanitizeElapsedMs(elapsedMs) / IDLE_CONFIG.TIMER_INTERVAL)
}

export function calculateOfflinePassiveXp(input: OfflinePassiveXpInput): OfflinePassiveXpResult {
  const elapsedMs = sanitizeElapsedMs(input.elapsedMs)
  const fights = Math.floor(elapsedMs / IDLE_CONFIG.TIMER_INTERVAL)
  const rawXp = fights * calculatePassiveXpPerFight(input) * IDLE_CONFIG.OFFLINE_XP_MODIFIER
  return { fights, elapsedMs, ...applyGain(rawXp, input) }
}
