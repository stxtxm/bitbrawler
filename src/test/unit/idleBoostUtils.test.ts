import { describe, expect, it } from 'vitest';
import { applyIdleBoost, canPurchaseBoost, getActiveBoost, purchaseBoost } from '../../utils/idleBoostUtils';
import type { Character } from '../../types/Character';

function makeCharacter(overrides: Partial<Character> = {}): Character {
  return {
    seed: 'seed',
    name: 'Hero',
    gender: 'male',
    level: 10,
    experience: 0,
    strength: 10,
    vitality: 10,
    dexterity: 10,
    luck: 10,
    intelligence: 10,
    focus: 10,
    hp: 100,
    maxHp: 100,
    wins: 0,
    losses: 0,
    fightsLeft: 5,
    lastFightReset: 0,
    essence: 100,
    ...overrides,
  };
}

describe('idleBoostUtils', () => {
  it('returns no active boost when fields are missing', () => {
    expect(getActiveBoost(makeCharacter(), 1_000)).toBeNull();
  });

  it('returns active boost when not expired', () => {
    const active = getActiveBoost(makeCharacter({ idle_boost_mult: 2, idle_boost_until: 5_000 }), 1_000);
    expect(active).not.toBeNull();
    expect(active?.mult).toBe(2);
    expect(active?.remainingMs).toBe(4_000);
  });

  it('returns no active boost when expired', () => {
    expect(getActiveBoost(makeCharacter({ idle_boost_mult: 2, idle_boost_until: 500 }), 1_000)).toBeNull();
  });

  it('refuses purchase when essence is insufficient', () => {
    const result = canPurchaseBoost(makeCharacter({ essence: 10 }), 'surge', 1_000);
    expect(result).toEqual({ ok: false, reason: 'insufficient' });
  });

  it('refuses purchase when a boost is already active', () => {
    const result = canPurchaseBoost(
      makeCharacter({ essence: 200, idle_boost_mult: 2, idle_boost_until: 9_000 }),
      'overdrive',
      1_000,
    );
    expect(result).toEqual({ ok: false, reason: 'active' });
  });

  it('purchases a boost and deducts essence', () => {
    const updated = purchaseBoost(makeCharacter({ essence: 80 }), 'surge', 1_000);
    expect(updated.essence).toBe(50);
    expect(updated.idle_boost_mult).toBe(2);
    expect(updated.idle_boost_until).toBe(1_000 + 240 * 60 * 1000);
  });

  it('does not stack boosts', () => {
    const boosted = purchaseBoost(makeCharacter({ essence: 200 }), 'surge', 1_000);
    const attempted = purchaseBoost(boosted, 'overdrive', 2_000);
    expect(attempted).toEqual(boosted);
  });

  it('applies boost multiplier with floor rounding', () => {
    const boosted = makeCharacter({ idle_boost_mult: 3, idle_boost_until: 9_000 });
    expect(applyIdleBoost(101, boosted, 1_000)).toBe(303);
    expect(applyIdleBoost(5, boosted, 1_000)).toBe(15);
  });

  it('does not apply expired boost', () => {
    const expired = makeCharacter({ idle_boost_mult: 3, idle_boost_until: 500 });
    expect(applyIdleBoost(101, expired, 1_000)).toBe(101);
  });

  it('leaves xp unchanged when no boost is active', () => {
    expect(applyIdleBoost(77, makeCharacter(), 1_000)).toBe(77);
  });
});
