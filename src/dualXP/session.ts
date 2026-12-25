import { DUAL_XP_CONFIG } from '../config/dualXPConfig'
import { ELEMENTS, type Element } from '../types/Item'
import { getActiveXpMultiplier, getPassiveRatio } from '../utils/dualXpUtils'
import {
  SYNERGY_CONFIG,
  calculateSynergyMultiplier,
  createSynergyState,
  getComboMultiplier,
  getElementalHarmonyMultiplier,
  getMasteryMultiplier,
  getSynergyBreakdown,
  recordActiveFight,
  type ActiveFightOutcome,
  type SynergyBreakdown,
  type SynergyState,
} from './synergies'

export interface DualXpSession {
  activeXp: number
  passiveXp: number
  synergy: SynergyState
}

export interface DualXpSessionSnapshot {
  activeXp: number
  passiveXp: number
  totalXp: number
  passiveRatio: number
  passiveShare: number
  passiveCapped: boolean
  activeMultiplier: number
  passiveMultiplier: number
  synergy: SynergyBreakdown
}

export interface ActiveFightXpInput extends ActiveFightOutcome {
  baseXp: number
  now?: number
}

export interface ActiveFightXpGain {
  session: DualXpSession
  xpGained: number
  multiplier: number
}

export interface PassiveXpGain {
  session: DualXpSession
  xpGained: number
  capped: boolean
}

function sanitizeXp(value: number): number {
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, value))
}

export function createDualXpSession(): DualXpSession {
  return {
    activeXp: 0,
    passiveXp: 0,
    synergy: createSynergyState(),
  }
}

export function getActiveFightMultiplier(
  session: DualXpSession,
  now: number = Date.now(),
): number {
  const combined =
    getActiveXpMultiplier(session.synergy.winStreak) *
    getComboMultiplier(session.synergy, now) *
    getElementalHarmonyMultiplier(session.synergy) *
    getMasteryMultiplier(session.synergy)
  return Math.min(combined, SYNERGY_CONFIG.MAX_TOTAL_MULTIPLIER)
}

export function previewActiveXp(
  session: DualXpSession,
  baseXp: number,
  won: boolean,
  now: number = Date.now(),
): number {
  const base = sanitizeXp(baseXp)
  if (base === 0) return 0
  if (!won) return base
  return Math.floor(base * getActiveFightMultiplier(session, now))
}

export function recordActiveFightXp(
  session: DualXpSession,
  input: ActiveFightXpInput,
): ActiveFightXpGain {
  const now = input.now ?? Date.now()
  const xpGained = previewActiveXp(session, input.baseXp, input.won, now)
  const synergy = recordActiveFight(session.synergy, input, now)
  return {
    session: {
      activeXp: session.activeXp + xpGained,
      passiveXp: session.passiveXp,
      synergy,
    },
    xpGained,
    multiplier: input.won ? getActiveFightMultiplier(session, now) : 1,
  }
}

export function commitActiveFightXp(
  session: DualXpSession,
  xpGained: number,
  outcome: ActiveFightOutcome,
  now: number = Date.now(),
): DualXpSession {
  return {
    activeXp: session.activeXp + sanitizeXp(xpGained),
    passiveXp: session.passiveXp,
    synergy: recordActiveFight(session.synergy, outcome, now),
  }
}

export function getPassiveXpRoom(session: DualXpSession): number {
  if (session.activeXp <= 0) return Number.POSITIVE_INFINITY
  const cap = Math.floor(session.activeXp * DUAL_XP_CONFIG.MAX_PASSIVE_RATIO)
  return Math.max(0, cap - session.passiveXp)
}

function rawPassiveXp(session: DualXpSession, baseXp: number, now: number): number {
  return Math.floor(
    sanitizeXp(baseXp) *
      DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER *
      calculateSynergyMultiplier(session.synergy, now),
  )
}

export function previewPassiveXp(
  session: DualXpSession,
  baseXp: number,
  now: number = Date.now(),
): number {
  return Math.min(rawPassiveXp(session, baseXp, now), getPassiveXpRoom(session))
}

export function recordPassiveGain(
  session: DualXpSession,
  baseXp: number,
  now: number = Date.now(),
): PassiveXpGain {
  const raw = rawPassiveXp(session, baseXp, now)
  const xpGained = Math.min(raw, getPassiveXpRoom(session))
  return {
    session: { ...session, passiveXp: session.passiveXp + xpGained },
    xpGained,
    capped: xpGained < raw,
  }
}

export function getDualXpSessionSnapshot(
  session: DualXpSession,
  now: number = Date.now(),
): DualXpSessionSnapshot {
  const totalXp = session.activeXp + session.passiveXp
  const passiveRatio = getPassiveRatio(session.activeXp, session.passiveXp)
  return {
    activeXp: session.activeXp,
    passiveXp: session.passiveXp,
    totalXp,
    passiveRatio,
    passiveShare: totalXp > 0 ? session.passiveXp / totalXp : 0,
    passiveCapped:
      session.activeXp > 0 && passiveRatio >= DUAL_XP_CONFIG.MAX_PASSIVE_RATIO,
    activeMultiplier: getActiveFightMultiplier(session, now),
    passiveMultiplier:
      DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER * calculateSynergyMultiplier(session.synergy, now),
    synergy: getSynergyBreakdown(session.synergy, now),
  }
}

function parseElement(value: unknown): Element | null {
  return typeof value === 'string' && (ELEMENTS as string[]).includes(value)
    ? (value as Element)
    : null
}

export function parseDualXpSession(value: unknown): DualXpSession {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return createDualXpSession()
  }
  const raw = value as Record<string, unknown>
  const rawSynergy =
    typeof raw.synergy === 'object' && raw.synergy !== null && !Array.isArray(raw.synergy)
      ? (raw.synergy as Record<string, unknown>)
      : {}
  const lastWinAt =
    typeof rawSynergy.lastWinAt === 'number' && Number.isFinite(rawSynergy.lastWinAt)
      ? rawSynergy.lastWinAt
      : null
  return {
    activeXp: sanitizeXp(typeof raw.activeXp === 'number' ? raw.activeXp : 0),
    passiveXp: sanitizeXp(typeof raw.passiveXp === 'number' ? raw.passiveXp : 0),
    synergy: {
      comboStacks: clamp(
        typeof rawSynergy.comboStacks === 'number' ? rawSynergy.comboStacks : 0,
        0,
        SYNERGY_CONFIG.COMBO.MAX_STACKS,
      ),
      lastWinAt,
      winStreak: Math.max(
        0,
        Math.floor(typeof rawSynergy.winStreak === 'number' ? rawSynergy.winStreak : 0),
      ),
      harmonyElement: parseElement(rawSynergy.harmonyElement),
      harmonyBonus: clamp(
        typeof rawSynergy.harmonyBonus === 'number' ? rawSynergy.harmonyBonus : 0,
        0,
        SYNERGY_CONFIG.HARMONY.MAX_BONUS,
      ),
      masteryScore: clamp(
        typeof rawSynergy.masteryScore === 'number' ? rawSynergy.masteryScore : 0,
        0,
        1,
      ),
      masteryFights: Math.max(
        0,
        Math.floor(typeof rawSynergy.masteryFights === 'number' ? rawSynergy.masteryFights : 0),
      ),
    },
  }
}
