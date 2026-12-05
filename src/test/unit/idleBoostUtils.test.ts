import { describe, it, expect } from 'vitest';
import { getActiveBoost, canPurchaseBoost, purchaseBoost, applyIdleBoost } from '../../utils/idleBoostUtils';
import { IDLE_BOOSTS } from '../../config/idleBoostConfig';

describe('idleBoostUtils', () => {
  const now = Date.parse('2026-12-05T10:00:00.000Z');

  it('returns null when no boost is set', () => {
    expect(getActiveBoost({}, now)).toBeNull();
    expect(getActiveBoost({ idleBoostMult: 1 }, now)).toBeNull();
  });

  it('returns null when boost is expired', () => {
    const char = { idleBoostUntil: '2026-12-05T09:59:59.000Z', idleBoostMult: 2, idleBoostId: 'surge' as const };
    expect(getActiveBoost(char, now)).toBeNull();
  });

  it('returns active boost when not expired', () => {
    const char = { idleBoostUntil: '2026-12-05T12:00:00.000Z', idleBoostMult: 2, idleBoostId: 'surge' as const };
    const active = getActiveBoost(char, now);
    expect(active).not.toBeNull();
    expect(active?.id).toBe('surge');
    expect(active?.xpMult).toBe(2);
    expect(active?.remainingMs).toBe(2 * 60 * 60 * 1000);
  });

  it('refuses purchase when insufficient essence', () => {
    const char = { essence: 10 };
    expect(canPurchaseBoost(char, 'surge', now)).toEqual({ ok: false, reason: 'insufficient' });
  });

  it('refuses purchase when boost already active', () => {
    const char = { essence: 999, idleBoostUntil: '2026-12-05T12:00:00.000Z', idleBoostMult: 2, idleBoostId: 'surge' as const };
    expect(canPurchaseBoost(char, 'overdrive', now)).toEqual({ ok: false, reason: 'active' });
  });

  it('allows purchase when enough essence and no active boost', () => {
    const char = { essence: 60 };
    expect(canPurchaseBoost(char, 'overdrive', now)).toEqual({ ok: true });
  });

  it('purchaseBoost deducts essence and sets boost fields', () => {
    const char = { essence: 100, level: 5, idleBoostUntil: undefined, idleBoostMult: undefined, idleBoostId: undefined };
    const next = purchaseBoost(char, 'surge', now);
    expect(next.essence).toBe(70);
    expect(next.idleBoostId).toBe('surge');
    expect(next.idleBoostMult).toBe(2);
    expect(next.idleBoostUntil).toBe('2026-12-05T14:00:00.000Z');
  });

  it('purchaseBoost does not stack over active boost', () => {
    const char = { essence: 100, idleBoostUntil: '2026-12-05T12:00:00.000Z', idleBoostMult: 2, idleBoostId: 'surge' as const };
    const next = purchaseBoost(char, 'overdrive', now);
    expect(next).toBe(char);
  });

  it('applyIdleBoost multiplies xp and floors result', () => {
    const char = { idleBoostUntil: '2026-12-05T12:00:00.000Z', idleBoostMult: 2, idleBoostId: 'surge' as const };
    expect(applyIdleBoost(101, char, now)).toBe(202);
    expect(applyIdleBoost(101, {}, now)).toBe(101);
  });

  it('applyIdleBoost ignores expired boost', () => {
    const char = { idleBoostUntil: '2026-12-05T09:00:00.000Z', idleBoostMult: 3, idleBoostId: 'overdrive' as const };
    expect(applyIdleBoost(100, char, now)).toBe(100);
  });

  it('exposes expected boost configs', () => {
    expect(IDLE_BOOSTS.map((b) => b.id)).toEqual(['surge', 'overdrive']);
  });
});
