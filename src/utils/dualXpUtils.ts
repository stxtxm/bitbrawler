import { DUAL_XP_CONFIG } from '../config/dualXpConfig'

export interface DualXpState {
  activeXp: number
  passiveXp: number
  activeWins: number
  streak: number
}

export interface DualXpGain {
  active: number
  passive: number
  activeMultiplier: number
  passiveMultiplier: number
  passiveClamped: boolean
}

export interface DualXpBalanceSummary {
  activeXp: number
  passiveXp: number
  passiveShare: number
  passiveToActiveRatio: number
  ratioBreached: boolean
  classification: DualXpClassification
}

export type DualXpClassification = 'empty' | 'active-dominant' | 'balanced' | 'passive-dominant'

function toAmount(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0
}

function toCount(value: number): number {
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0
}

export function getStreakMultiplier(streak: number): number {
  const wins = toCount(streak)
  return Math.min(
    DUAL_XP_CONFIG.STREAK_MULTIPLIER_CAP,
    1 + wins * DUAL_XP_CONFIG.STREAK_MULTIPLIER_PER_WIN,
  )
}

export function getSynergyBonus(activeWins: number): number {
  const wins = toCount(activeWins)
  return Math.min(
    DUAL_XP_CONFIG.SYNERGY_BONUS_MAX,
    wins * DUAL_XP_CONFIG.SYNERGY_BONUS_PER_ACTIVE_WIN,
  )
}

export function calculateActiveXp(baseXp: number, streak: number): number {
  return Math.floor(toAmount(baseXp) * DUAL_XP_CONFIG.ACTIVE_XP_MULTIPLIER * getStreakMultiplier(streak))
}

export function getPassiveCap(activeXp: number): number {
  return toAmount(activeXp) * DUAL_XP_CONFIG.MAX_PASSIVE_RATIO
}

export function calculatePassiveXp(
  baseXp: number,
  state: DualXpState,
): { xp: number; clamped: boolean } {
  const multiplied = toAmount(baseXp)
    * DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER
    * (1 + getSynergyBonus(state.activeWins))
  const remaining = Math.max(0, getPassiveCap(state.activeXp) - toAmount(state.passiveXp))
  const xp = Math.floor(Math.min(multiplied, remaining))
  return { xp, clamped: multiplied > remaining }
}

export function resolveDualXpGain(params: {
  activeBaseXp: number
  passiveBaseXp: number
  state: DualXpState
}): DualXpGain {
  const streakMultiplier = getStreakMultiplier(params.state.streak)
  const passiveResult = calculatePassiveXp(params.passiveBaseXp, params.state)
  return {
    active: calculateActiveXp(params.activeBaseXp, params.state.streak),
    passive: passiveResult.xp,
    activeMultiplier: DUAL_XP_CONFIG.ACTIVE_XP_MULTIPLIER * streakMultiplier,
    passiveMultiplier: DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER * (1 + getSynergyBonus(params.state.activeWins)),
    passiveClamped: passiveResult.clamped,
  }
}

export function getPassiveToActiveRatio(state: DualXpState): number {
  const active = toAmount(state.activeXp)
  const passive = toAmount(state.passiveXp)
  if (active === 0) return passive === 0 ? 0 : Number.POSITIVE_INFINITY
  return passive / active
}

export function getPassiveShare(state: DualXpState): number {
  const active = toAmount(state.activeXp)
  const passive = toAmount(state.passiveXp)
  const total = active + passive
  return total === 0 ? 0 : passive / total
}

export function isPassiveRatioBreached(state: DualXpState): boolean {
  return toAmount(state.passiveXp) > getPassiveCap(state.activeXp)
}

export function classifyDualXpBalance(state: DualXpState): DualXpClassification {
  const active = toAmount(state.activeXp)
  const passive = toAmount(state.passiveXp)
  if (active === 0 && passive === 0) return 'empty'
  if (isPassiveRatioBreached(state)) return 'passive-dominant'
  const ratio = getPassiveToActiveRatio(state)
  return ratio < 0.5 ? 'active-dominant' : 'balanced'
}

export function summarizeDualXpBalance(state: DualXpState): DualXpBalanceSummary {
  return {
    activeXp: toAmount(state.activeXp),
    passiveXp: toAmount(state.passiveXp),
    passiveShare: getPassiveShare(state),
    passiveToActiveRatio: getPassiveToActiveRatio(state),
    ratioBreached: isPassiveRatioBreached(state),
    classification: classifyDualXpBalance(state),
  }
}
