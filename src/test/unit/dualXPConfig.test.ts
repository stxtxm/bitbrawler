import { describe, it, expect } from 'vitest';
import { DUAL_XP_CONFIG } from '../../config/dualXPConfig';

describe('dualXPConfig', () => {
  it('weights active XP at full value', () => {
    expect(DUAL_XP_CONFIG.ACTIVE_XP_MULTIPLIER).toBe(1);
  });

  it('keeps passive XP at 30% of its raw gain', () => {
    expect(DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER).toBe(0.3);
  });

  it('caps passive XP at 2x active XP', () => {
    expect(DUAL_XP_CONFIG.MAX_PASSIVE_RATIO).toBe(2);
  });

  it('grants a 20% synergy bonus', () => {
    expect(DUAL_XP_CONFIG.SYNERGY_BONUS).toBe(0.2);
  });

  it('adds 10% per active win streak step', () => {
    expect(DUAL_XP_CONFIG.STREAK_MULTIPLIER).toBe(1.1);
  });

  it('rewards passive XP less than active XP', () => {
    expect(DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER).toBeLessThan(
      DUAL_XP_CONFIG.ACTIVE_XP_MULTIPLIER
    );
  });

  it('keeps the passive cap above the active baseline', () => {
    expect(DUAL_XP_CONFIG.MAX_PASSIVE_RATIO).toBeGreaterThan(1);
  });

  it('keeps the synergy bonus bounded between 0 and 1', () => {
    expect(DUAL_XP_CONFIG.SYNERGY_BONUS).toBeGreaterThan(0);
    expect(DUAL_XP_CONFIG.SYNERGY_BONUS).toBeLessThan(1);
  });

  it('keeps the streak multiplier strictly positive and increasing', () => {
    expect(DUAL_XP_CONFIG.STREAK_MULTIPLIER).toBeGreaterThan(1);
  });
});
