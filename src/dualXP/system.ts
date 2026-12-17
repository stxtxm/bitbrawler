import { DUAL_XP_CONFIG, type DualXpConfig } from '../config/dualXPConfig'
import { getActiveXpMultiplier } from '../utils/dualXpUtils'
import { GAME_RULES } from '../config/gameRules'
import { IDLE_CONFIG } from '../config/idleConfig'
import type { ItemStats } from '../types/Item'

export type DualXPConfig = DualXpConfig

export type {
  ActiveFightOutcome,
  SynergyBreakdown,
  SynergyState,
} from './synergies'

export type {
  ActiveFightXpGain,
  DualXpSession,
  DualXpSessionSnapshot,
} from './session'

export type XpTrack = 'active' | 'passive'

export type ActiveXpSource = 'pvp' | 'pve' | 'boss'

export type PassiveXpSource = 'idle' | 'offline' | 'other'

export type XpSource = ActiveXpSource | PassiveXpSource

export interface XpMultiplierBreakdown {
  base: number
  streak: number
  combo: number
  harmony: number
  mastery: number
  total: number
}

export interface XpAmount {
  baseXp: number
  multiplier: number
  xpGained: number
}

export interface ActiveXpCalculationInput {
  baseXp: number
  won: boolean
  source?: ActiveXpSource
  hpRemainingRatio?: number
  durationMs?: number
  now?: number
}

export interface PassiveXpCalculationInput {
  baseXp: number
  activeXpReference?: number
  source?: PassiveXpSource
  now?: number
}

export interface ActiveXpCalculationResult extends XpAmount {
  track: 'active'
  source: ActiveXpSource
  won: boolean
  multipliers: XpMultiplierBreakdown
}

export interface PassiveXpCalculationResult extends XpAmount {
  track: 'passive'
  source: PassiveXpSource
  capped: boolean
  multipliers: XpMultiplierBreakdown
}

export type DualXpCalculationResult =
  | ActiveXpCalculationResult
  | PassiveXpCalculationResult

export function isActiveXpResult(
  result: DualXpCalculationResult,
): result is ActiveXpCalculationResult {
  return result.track === 'active'
}

export function isPassiveXpResult(
  result: DualXpCalculationResult,
): result is PassiveXpCalculationResult {
  return result.track === 'passive'
}

export type FightKind = 'pvp' | 'pve' | 'boss'

export const ACTIVE_XP_PERFORMANCE = Object.freeze({
  DAMAGE_WEIGHT: 0.4,
  SURVIVAL_WEIGHT: 0.35,
  SPEED_WEIGHT: 0.25,
  MAX_PERFORMANCE_BONUS: 0.5,
  FAST_FIGHT_MS: 8000,
  SLOW_FIGHT_MS: 45000,
  MAX_TOTAL_MULTIPLIER: 3,
  KIND_MULTIPLIERS: Object.freeze({
    pvp: 1.1,
    pve: 1,
    boss: 1.25,
  } as const),
} as const)

export interface DualXpState {
  activeXp: number
  passiveXp: number
  activeStreak: number
}

export interface ActiveFightPerformance {
  kind: FightKind
  baseXp: number
  won: boolean
  damageDealt?: number
  opponentMaxHp?: number
  hpRemainingRatio?: number
  durationMs?: number
}

export interface ActiveXpGain {
  baseXp: number
  performanceScore: number
  performanceMultiplier: number
  streakMultiplier: number
  kindMultiplier: number
  totalMultiplier: number
  xpGained: number
  streakAfter: number
}

export interface ActiveXpApplication {
  state: DualXpState
  gain: ActiveXpGain
}

function sanitizeXp(value: number): number {
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(1, Math.max(0, value))
}

function getDamageScore(performance: ActiveFightPerformance): number {
  const dealt = performance.damageDealt
  const maxHp = performance.opponentMaxHp
  if (dealt === undefined || maxHp === undefined || maxHp <= 0) return 0
  return clamp01(dealt / maxHp)
}

function getSurvivalScore(performance: ActiveFightPerformance): number {
  if (performance.hpRemainingRatio === undefined) return 0
  return clamp01(performance.hpRemainingRatio)
}

function getSpeedScore(performance: ActiveFightPerformance): number {
  const duration = performance.durationMs
  if (duration === undefined || !Number.isFinite(duration) || duration <= 0) return 0
  if (duration <= ACTIVE_XP_PERFORMANCE.FAST_FIGHT_MS) return 1
  if (duration >= ACTIVE_XP_PERFORMANCE.SLOW_FIGHT_MS) return 0
  return (
    (ACTIVE_XP_PERFORMANCE.SLOW_FIGHT_MS - duration) /
    (ACTIVE_XP_PERFORMANCE.SLOW_FIGHT_MS - ACTIVE_XP_PERFORMANCE.FAST_FIGHT_MS)
  )
}

export function createDualXpState(): DualXpState {
  return { activeXp: 0, passiveXp: 0, activeStreak: 0 }
}

export function getFightKindMultiplier(kind: FightKind): number {
  return ACTIVE_XP_PERFORMANCE.KIND_MULTIPLIERS[kind]
}

export function getActiveXpPerformanceScore(performance: ActiveFightPerformance): number {
  if (!performance.won) return 0
  return clamp01(
    ACTIVE_XP_PERFORMANCE.DAMAGE_WEIGHT * getDamageScore(performance) +
      ACTIVE_XP_PERFORMANCE.SURVIVAL_WEIGHT * getSurvivalScore(performance) +
      ACTIVE_XP_PERFORMANCE.SPEED_WEIGHT * getSpeedScore(performance),
  )
}

export function calculateActiveXpGain(
  performance: ActiveFightPerformance,
  state: DualXpState = createDualXpState(),
): ActiveXpGain {
  const baseXp = sanitizeXp(performance.baseXp)
  const performanceScore = getActiveXpPerformanceScore(performance)
  const performanceMultiplier =
    1 + performanceScore * ACTIVE_XP_PERFORMANCE.MAX_PERFORMANCE_BONUS
  const streakMultiplier = getActiveXpMultiplier(state.activeStreak)
  const kindMultiplier = getFightKindMultiplier(performance.kind)
  const rawMultiplier = performance.won
    ? streakMultiplier * kindMultiplier * performanceMultiplier
    : 1
  const totalMultiplier = Math.min(rawMultiplier, ACTIVE_XP_PERFORMANCE.MAX_TOTAL_MULTIPLIER)
  return {
    baseXp,
    performanceScore,
    performanceMultiplier,
    streakMultiplier: performance.won ? streakMultiplier : 1,
    kindMultiplier: performance.won ? kindMultiplier : 1,
    totalMultiplier,
    xpGained: Math.floor(baseXp * totalMultiplier),
    streakAfter: performance.won
      ? Math.min(state.activeStreak + 1, DUAL_XP_CONFIG.STREAK_CAP)
      : 0,
  }
}

export function applyActiveXpGain(
  state: DualXpState,
  performance: ActiveFightPerformance,
): ActiveXpApplication {
  const gain = calculateActiveXpGain(performance, state)
  return {
    state: {
      activeXp: state.activeXp + gain.xpGained,
      passiveXp: state.passiveXp,
      activeStreak: gain.streakAfter,
    },
    gain,
  }
}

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
