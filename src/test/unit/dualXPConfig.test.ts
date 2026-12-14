import { describe, it, expect } from 'vitest';
import {
  DUAL_XP_CONFIG,
  type DualXpGain,
  type DualXpSplit,
  type DualXpState,
  type XpSource,
} from '../../config/dualXPConfig';

describe('dualXPConfig', () => {
  it('keeps active combat XP at full value', () => {
    expect(DUAL_XP_CONFIG.ACTIVE_XP_MULTIPLIER).toBe(1);
  });

  it('reduces passive XP so idle does not outshine active combat', () => {
    expect(DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER).toBe(0.3);
    expect(DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER).toBeLessThan(
      DUAL_XP_CONFIG.ACTIVE_XP_MULTIPLIER
    );
  });

  it('caps passive XP at twice the active XP', () => {
    expect(DUAL_XP_CONFIG.MAX_PASSIVE_RATIO).toBe(2);
  });

  it('grants a 20% synergy bonus', () => {
    expect(DUAL_XP_CONFIG.SYNERGY_BONUS).toBe(0.2);
  });

  it('adds 10% passive gain per active win streak', () => {
    expect(DUAL_XP_CONFIG.STREAK_MULTIPLIER).toBe(1.1);
    expect(DUAL_XP_CONFIG.STREAK_MULTIPLIER).toBeGreaterThan(1);
  });

  it('keeps every multiplier positive and the synergy bonus below 100%', () => {
    expect(DUAL_XP_CONFIG.ACTIVE_XP_MULTIPLIER).toBeGreaterThan(0);
    expect(DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER).toBeGreaterThan(0);
    expect(DUAL_XP_CONFIG.MAX_PASSIVE_RATIO).toBeGreaterThanOrEqual(1);
    expect(DUAL_XP_CONFIG.SYNERGY_BONUS).toBeGreaterThanOrEqual(0);
    expect(DUAL_XP_CONFIG.SYNERGY_BONUS).toBeLessThan(1);
  });

  it('exposes a split model summing both XP pools', () => {
    const split: DualXpSplit = { activeXp: 120, passiveXp: 45 };
    expect(split.activeXp + split.passiveXp).toBe(165);
  });

  it('exposes a gain model carrying its source', () => {
    const source: XpSource = 'active';
    const gain: DualXpGain = {
      source,
      baseXp: 100,
      multiplier: DUAL_XP_CONFIG.ACTIVE_XP_MULTIPLIER,
      synergyBonus: DUAL_XP_CONFIG.SYNERGY_BONUS,
      streakMultiplier: DUAL_XP_CONFIG.STREAK_MULTIPLIER,
      totalXp: 132,
    };
    expect(gain.source).toBe('active');
    expect(gain.totalXp).toBe(132);
  });

  it('exposes a state model tracking streak and passive ratio', () => {
    const state: DualXpState = {
      activeXp: 200,
      passiveXp: 80,
      activeStreak: 3,
      passiveRatio: 0.4,
    };
    expect(state.passiveRatio).toBeLessThanOrEqual(DUAL_XP_CONFIG.MAX_PASSIVE_RATIO);
    expect(state.activeStreak).toBe(3);
  });
});
