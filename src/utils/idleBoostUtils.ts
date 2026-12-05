import { Character } from '../types/Character'
import { getIdleBoostDefinition, IdleBoostDefinition } from '../config/idleBoostConfig'

export type IdleBoostActivationResult =
  | { ok: true; character: Character }
  | { ok: false; reason: 'unknown_boost' | 'not_enough_essence' | 'already_active' }

export function getActiveIdleBoost(
  character: Character,
  now: number = Date.now(),
): IdleBoostDefinition | null {
  const id = character.activeIdleBoostId
  const endsAt = character.idleBoostEndsAt
  if (!id || typeof endsAt !== 'number') return null
  if (endsAt <= now) return null
  return getIdleBoostDefinition(id)
}

export function getIdleBoostMultiplier(character: Character, now: number = Date.now()): number {
  return getActiveIdleBoost(character, now)?.multiplier ?? 1
}

export function activateIdleBoost(
  character: Character,
  boostId: string,
  now: number = Date.now(),
): IdleBoostActivationResult {
  const boost = getIdleBoostDefinition(boostId)
  if (!boost) return { ok: false, reason: 'unknown_boost' }

  const current = getActiveIdleBoost(character, now)
  if (current) return { ok: false, reason: 'already_active' }

  const essence = character.essence ?? 0
  if (essence < boost.cost) return { ok: false, reason: 'not_enough_essence' }

  return {
    ok: true,
    character: {
      ...character,
      essence: essence - boost.cost,
      activeIdleBoostId: boost.id,
      idleBoostEndsAt: now + boost.durationMinutes * 60 * 1000,
    },
  }
}

export function applyIdleBoostToXp(xp: number, character: Character, now: number = Date.now()): number {
  if (xp <= 0) return 0
  return Math.floor(xp * getIdleBoostMultiplier(character, now))
}
