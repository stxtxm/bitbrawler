import type { DualXpConfig } from '../config/dualXPConfig'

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
