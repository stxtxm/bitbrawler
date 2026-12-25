import { describe, it, expect } from 'vitest';
import { DUAL_XP_CONFIG } from '../../config/dualXPConfig';
import {
  clampPassiveXp,
  getActiveXpMultiplier,
  getPassiveXpMultiplier,
  getPassiveRatio,
  calculateActiveXp,
  calculatePassiveXp,
  calculateDualXp,
} from '../../utils/dualXpUtils';

describe('dualXPConfig', () => {
  it('exposes the base multipliers and ratio cap', () => {
    expect(DUAL_XP_CONFIG.ACTIVE_XP_MULTIPLIER).toBeGreaterThan(0);
    expect(DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER).toBeGreaterThan(0);
    expect(DUAL_XP_CONFIG.MAX_PASSIVE_RATIO).toBe(2);
  });
});

describe('getActiveXpMultiplier', () => {
  it('returns the active base multiplier without streak', () => {
    expect(getActiveXpMultiplier(0)).toBe(DUAL_XP_CONFIG.ACTIVE_XP_MULTIPLIER);
  });

  it('grows with the active win streak', () => {
    const first = getActiveXpMultiplier(1);
    const fifth = getActiveXpMultiplier(5);
    expect(first).toBeGreaterThan(DUAL_XP_CONFIG.ACTIVE_XP_MULTIPLIER);
    expect(fifth).toBeGreaterThan(first);
  });

  it('caps the streak bonus', () => {
    const atCap = getActiveXpMultiplier(DUAL_XP_CONFIG.STREAK_CAP);
    expect(getActiveXpMultiplier(DUAL_XP_CONFIG.STREAK_CAP + 50)).toBe(atCap);
  });

  it('ignores negative or non-finite streaks', () => {
    expect(getActiveXpMultiplier(-3)).toBe(DUAL_XP_CONFIG.ACTIVE_XP_MULTIPLIER);
    expect(getActiveXpMultiplier(Number.NaN)).toBe(DUAL_XP_CONFIG.ACTIVE_XP_MULTIPLIER);
  });
});

describe('getPassiveXpMultiplier', () => {
  it('returns the passive base multiplier without active bonus', () => {
    expect(getPassiveXpMultiplier(0)).toBe(DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER);
  });

  it('adds the synergy bonus from recent active fights', () => {
    const boosted = getPassiveXpMultiplier(1);
    const capped = getPassiveXpMultiplier(100);
    expect(boosted).toBeGreaterThan(DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER);
    expect(capped).toBeGreaterThan(boosted);
    expect(capped).toBeLessThanOrEqual(
      DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER * (1 + DUAL_XP_CONFIG.SYNERGY_BONUS),
    );
  });

  it('ignores negative or non-finite active counts', () => {
    expect(getPassiveXpMultiplier(-2)).toBe(DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER);
    expect(getPassiveXpMultiplier(Number.POSITIVE_INFINITY)).toBe(
      DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER,
    );
  });
});

describe('clampPassiveXp / getPassiveRatio', () => {
  it('lets passive grow freely under the cap', () => {
    expect(clampPassiveXp(50, 100)).toBe(50);
  });

  it('caps passive at MAX_PASSIVE_RATIO times active', () => {
    expect(clampPassiveXp(500, 100)).toBe(200);
  });

  it('keeps passive when there is no active XP', () => {
    expect(clampPassiveXp(40, 0)).toBe(40);
  });

  it('never returns a negative value', () => {
    expect(clampPassiveXp(-10, 100)).toBe(0);
    expect(clampPassiveXp(Number.NaN, 100)).toBe(0);
  });

  it('computes the passive/active ratio safely', () => {
    expect(getPassiveRatio(100, 50)).toBe(0.5);
    expect(getPassiveRatio(100, 0)).toBe(0);
    expect(getPassiveRatio(0, 0)).toBe(0);
  });
});

describe('calculateActiveXp', () => {
  it('applies the active multiplier and floors the result', () => {
    expect(calculateActiveXp(100, 0)).toBe(100);
    expect(calculateActiveXp(100, 1)).toBe(Math.floor(100 * getActiveXpMultiplier(1)));
  });

  it('returns 0 for invalid base XP', () => {
    expect(calculateActiveXp(0, 3)).toBe(0);
    expect(calculateActiveXp(-20, 3)).toBe(0);
    expect(calculateActiveXp(Number.NaN, 3)).toBe(0);
  });
});

describe('calculatePassiveXp', () => {
  it('applies the passive multiplier', () => {
    expect(calculatePassiveXp(100, 0)).toBe(Math.floor(100 * DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER));
  });

  it('is capped against the active XP reference', () => {
    const passive = calculatePassiveXp(1000, 10, 100);
    expect(passive).toBe(Math.floor(100 * DUAL_XP_CONFIG.MAX_PASSIVE_RATIO));
  });

  it('is not capped when no active reference is provided', () => {
    const passive = calculatePassiveXp(1000, 10);
    expect(passive).toBeGreaterThan(100);
  });

  it('returns 0 for invalid base XP', () => {
    expect(calculatePassiveXp(-5, 0)).toBe(0);
    expect(calculatePassiveXp(Number.NaN, 0)).toBe(0);
  });
});

describe('calculateDualXp', () => {
  it('returns both gains and the resulting ratio', () => {
    const result = calculateDualXp({ activeBaseXp: 100, passiveBaseXp: 100, activeStreak: 2, recentActiveFights: 1 });
    expect(result.activeXp).toBe(calculateActiveXp(100, 2));
    expect(result.passiveXp).toBeGreaterThan(0);
    expect(result.passiveRatio).toBeCloseTo(result.passiveXp / result.activeXp, 5);
    expect(result.passiveCapped).toBe(false);
  });

  it('flags when passive XP was capped', () => {
    const result = calculateDualXp({ activeBaseXp: 10, passiveBaseXp: 10000, activeStreak: 0, recentActiveFights: 10 });
    expect(result.passiveCapped).toBe(true);
    expect(result.passiveXp).toBeLessThanOrEqual(Math.floor(result.activeXp * DUAL_XP_CONFIG.MAX_PASSIVE_RATIO));
  });

  it('keeps passive XP when there is no active gain', () => {
    const result = calculateDualXp({ activeBaseXp: 0, passiveBaseXp: 50, activeStreak: 0, recentActiveFights: 0 });
    expect(result.activeXp).toBe(0);
    expect(result.passiveXp).toBeGreaterThan(0);
    expect(result.passiveCapped).toBe(false);
  });
});
