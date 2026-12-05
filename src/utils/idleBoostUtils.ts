import { Character } from '../types/Character';
import { IDLE_BOOSTS, type IdleBoostId } from '../config/idleBoostConfig';

export interface ActiveBoost {
  id: IdleBoostId;
  label: string;
  xpMult: number;
  until: number;
  remainingMs: number;
}

type BoostCharacter = Pick<Character, 'essence' | 'idleBoostUntil' | 'idleBoostMult' | 'idleBoostId'>;

export function getActiveBoost(character: BoostCharacter, now = Date.now()): ActiveBoost | null {
  const untilRaw = character.idleBoostUntil;
  const mult = Number(character.idleBoostMult ?? 1);
  if (!untilRaw || !Number.isFinite(mult) || mult <= 1) return null;
  const until = new Date(untilRaw).getTime();
  if (!Number.isFinite(until) || until <= now) return null;
  const config = IDLE_BOOSTS.find((b) => b.id === character.idleBoostId) ?? IDLE_BOOSTS.find((b) => b.xpMult === mult) ?? null;
  return {
    id: (config?.id ?? 'surge') as IdleBoostId,
    label: config?.label ?? 'Boost',
    xpMult: mult,
    until,
    remainingMs: Math.max(0, until - now),
  };
}

export function canPurchaseBoost(
  character: BoostCharacter,
  boostId: IdleBoostId,
  now = Date.now(),
): { ok: boolean; reason?: 'insufficient' | 'active' | 'unknown' } {
  const boost = IDLE_BOOSTS.find((b) => b.id === boostId);
  if (!boost) return { ok: false, reason: 'unknown' };
  if (getActiveBoost(character, now)) return { ok: false, reason: 'active' };
  if ((character.essence ?? 0) < boost.cost) return { ok: false, reason: 'insufficient' };
  return { ok: true };
}

export function purchaseBoost<T extends BoostCharacter>(character: T, boostId: IdleBoostId, now = Date.now()): T {
  const boost = IDLE_BOOSTS.find((b) => b.id === boostId);
  if (!boost) return character;
  const check = canPurchaseBoost(character, boostId, now);
  if (!check.ok) return character;
  return {
    ...character,
    essence: (character.essence ?? 0) - boost.cost,
    idleBoostId: boost.id,
    idleBoostMult: boost.xpMult,
    idleBoostUntil: new Date(now + boost.durationMin * 60 * 1000).toISOString(),
  };
}

export function applyIdleBoost(xp: number, character: BoostCharacter, now = Date.now()): number {
  const active = getActiveBoost(character, now);
  if (!active) return xp;
  return Math.floor(xp * active.xpMult);
}
