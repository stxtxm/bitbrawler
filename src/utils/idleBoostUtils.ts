import { IDLE_BOOSTS, IdleBoostDef, IdleBoostId } from '../config/idleBoostConfig';
import { Character } from '../types/Character';

export type IdleBoostPurchaseReason = 'insufficient' | 'active';

export interface ActiveBoost {
  id: IdleBoostId | null;
  mult: number;
  until: number;
  remainingMs: number;
}

export interface IdleBoostPurchaseResult {
  ok: boolean;
  reason?: IdleBoostPurchaseReason;
}

export function getIdleBoostDef(boostId: IdleBoostId): IdleBoostDef {
  const def = IDLE_BOOSTS.find((boost) => boost.id === boostId);
  if (!def) {
    throw new Error(`Unknown idle boost: ${boostId}`);
  }
  return def;
}

export function getActiveBoost(
  character: Pick<Character, 'idle_boost_until' | 'idle_boost_mult'> | null | undefined,
  now: number = Date.now(),
): ActiveBoost | null {
  if (!character) return null;
  const until = typeof character.idle_boost_until === 'number'
    ? character.idle_boost_until
    : Number.NaN;
  const mult = typeof character.idle_boost_mult === 'number'
    ? character.idle_boost_mult
    : Number.NaN;
  if (!Number.isFinite(until) || !Number.isFinite(mult)) return null;
  if (until <= now || mult <= 1) return null;
  return {
    id: null,
    mult,
    until,
    remainingMs: Math.max(0, until - now),
  };
}

export function canPurchaseBoost(
  character: Pick<Character, 'essence' | 'idle_boost_until' | 'idle_boost_mult'> | null | undefined,
  boostId: IdleBoostId,
  now: number = Date.now(),
): IdleBoostPurchaseResult {
  if (!character) return { ok: false, reason: 'insufficient' };
  if (getActiveBoost(character, now)) {
    return { ok: false, reason: 'active' };
  }
  const def = getIdleBoostDef(boostId);
  const essence = character.essence ?? 0;
  if (essence < def.cost) {
    return { ok: false, reason: 'insufficient' };
  }
  return { ok: true };
}

export function purchaseBoost(
  character: Character,
  boostId: IdleBoostId,
  now: number = Date.now(),
): Character {
  const check = canPurchaseBoost(character, boostId, now);
  if (!check.ok) {
    return character;
  }
  const def = getIdleBoostDef(boostId);
  return {
    ...character,
    essence: (character.essence ?? 0) - def.cost,
    idle_boost_until: now + def.durationMin * 60 * 1000,
    idle_boost_mult: def.xpMult,
  };
}

export function applyIdleBoost(
  xp: number,
  character: Pick<Character, 'idle_boost_until' | 'idle_boost_mult'> | null | undefined,
  now: number = Date.now(),
): number {
  if (!Number.isFinite(xp) || xp <= 0) return 0;
  const active = getActiveBoost(character, now);
  if (!active) return Math.floor(xp);
  return Math.floor(xp * active.mult);
}
