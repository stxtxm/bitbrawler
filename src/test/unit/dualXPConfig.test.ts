import { describe, it, expect } from 'vitest';
import {
  ACTIVE_XP_MULTIPLIER,
  PASSIVE_XP_MULTIPLIER,
  MAX_PASSIVE_RATIO,
  SYNERGY_BONUS,
  STREAK_MULTIPLIER,
  DUAL_XP_CONFIG,
  type DualXpConfig,
} from '../../config/dualXPConfig';

describe('dualXPConfig constants', () => {
  it('exposes the active XP multiplier', () => {
    expect(ACTIVE_XP_MULTIPLIER).toBe(DUAL_XP_CONFIG.ACTIVE_XP_MULTIPLIER);
  });

  it('exposes the passive XP multiplier', () => {
    expect(PASSIVE_XP_MULTIPLIER).toBe(DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER);
  });

  it('exposes the maximum passive ratio', () => {
    expect(MAX_PASSIVE_RATIO).toBe(DUAL_XP_CONFIG.MAX_PASSIVE_RATIO);
  });

  it('exposes the synergy bonus', () => {
    expect(SYNERGY_BONUS).toBe(DUAL_XP_CONFIG.SYNERGY_BONUS);
  });

  it('exposes the streak multiplier', () => {
    expect(STREAK_MULTIPLIER).toBe(DUAL_XP_CONFIG.STREAK_MULTIPLIER);
  });
});

describe('dualXPConfig foundation', () => {
  it('is immutable at runtime', () => {
    expect(Object.isFrozen(DUAL_XP_CONFIG)).toBe(true);
  });

  it('exposes the configuration type', () => {
    const config: DualXpConfig = DUAL_XP_CONFIG;
    expect(config).toBe(DUAL_XP_CONFIG);
  });

  it('weights passive XP below active XP', () => {
    expect(DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER).toBeLessThan(
      DUAL_XP_CONFIG.ACTIVE_XP_MULTIPLIER,
    );
  });

  it('keeps the passive cap above the active baseline', () => {
    expect(DUAL_XP_CONFIG.MAX_PASSIVE_RATIO).toBeGreaterThan(1);
  });

  it('keeps the synergy bonus bounded between 0 and 1', () => {
    expect(DUAL_XP_CONFIG.SYNERGY_BONUS).toBeGreaterThan(0);
    expect(DUAL_XP_CONFIG.SYNERGY_BONUS).toBeLessThan(1);
  });

  it('allows the synergy cap to be reached', () => {
    const maxSynergy =
      DUAL_XP_CONFIG.SYNERGY_PER_ACTIVE_FIGHT * DUAL_XP_CONFIG.SYNERGY_FIGHTS_CAP;
    expect(maxSynergy).toBeGreaterThanOrEqual(DUAL_XP_CONFIG.SYNERGY_BONUS);
  });

  it('keeps the streak multiplier above 1 and the cap positive', () => {
    expect(DUAL_XP_CONFIG.STREAK_MULTIPLIER).toBeGreaterThan(1);
    expect(DUAL_XP_CONFIG.STREAK_CAP).toBeGreaterThan(0);
  });
});
