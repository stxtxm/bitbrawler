import { DUAL_XP_CONFIG, type DualXpConfig } from '../config/dualXPConfig'
import { getActiveXpMultiplier } from '../utils/dualXpUtils'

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
  PassiveXpGain,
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
