import { describe, it, expect } from 'vitest';
import { getAttunementMultiplier, getAttunementTier } from '../../utils/titanLedgerUtils';

describe('titanLedgerUtils', () => {
  describe('getAttunementTier', () => {
    it('returns tier 0 for 0 damage', () => {
      expect(getAttunementTier(0)).toBe(0);
    });

    it('returns tier 0 just below the first threshold', () => {
      expect(getAttunementTier(4_999)).toBe(0);
    });

    it('returns tier 1 at exactly 5 000', () => {
      expect(getAttunementTier(5_000)).toBe(1);
    });

    it('returns tier 1 just below the second threshold', () => {
      expect(getAttunementTier(14_999)).toBe(1);
    });

    it('returns tier 2 at exactly 15 000', () => {
      expect(getAttunementTier(15_000)).toBe(2);
    });

    it('returns tier 2 just below the third threshold', () => {
      expect(getAttunementTier(29_999)).toBe(2);
    });

    it('returns tier 3 at exactly 30 000', () => {
      expect(getAttunementTier(30_000)).toBe(3);
    });

    it('returns tier 3 just below the cap threshold', () => {
      expect(getAttunementTier(59_999)).toBe(3);
    });

    it('returns tier 4 at exactly 60 000', () => {
      expect(getAttunementTier(60_000)).toBe(4);
    });

    it('caps at tier 4 above 60 000', () => {
      expect(getAttunementTier(60_001)).toBe(4);
      expect(getAttunementTier(1_000_000)).toBe(4);
    });

    it('returns tier 0 when damage is undefined', () => {
      expect(getAttunementTier(undefined)).toBe(0);
    });

    it('returns tier 0 for negative damage', () => {
      expect(getAttunementTier(-1)).toBe(0);
      expect(getAttunementTier(-50_000)).toBe(0);
    });

    it('returns tier 0 for NaN', () => {
      expect(getAttunementTier(NaN)).toBe(0);
    });

    it('never exceeds the maximum tier', () => {
      expect(getAttunementTier(Number.MAX_SAFE_INTEGER)).toBe(4);
    });
  });

  describe('getAttunementMultiplier', () => {
    it('returns 1.00 below the first threshold', () => {
      expect(getAttunementMultiplier()).toBe(1);
      expect(getAttunementMultiplier(0)).toBe(1);
      expect(getAttunementMultiplier(4_999)).toBe(1);
    });

    it('returns 1.02 at 5 000', () => {
      expect(getAttunementMultiplier(5_000)).toBe(1.02);
      expect(getAttunementMultiplier(14_999)).toBe(1.02);
    });

    it('returns 1.04 at 15 000', () => {
      expect(getAttunementMultiplier(15_000)).toBe(1.04);
      expect(getAttunementMultiplier(29_999)).toBe(1.04);
    });

    it('returns 1.06 at 30 000', () => {
      expect(getAttunementMultiplier(30_000)).toBe(1.06);
      expect(getAttunementMultiplier(59_999)).toBe(1.06);
    });

    it('returns the 1.08 cap at 60 000 and above', () => {
      expect(getAttunementMultiplier(60_000)).toBe(1.08);
      expect(getAttunementMultiplier(500_000)).toBe(1.08);
    });

    it('returns 1 for absent, negative or NaN damage', () => {
      expect(getAttunementMultiplier(undefined)).toBe(1);
      expect(getAttunementMultiplier(-100)).toBe(1);
      expect(getAttunementMultiplier(NaN)).toBe(1);
    });

    it('is additive: each tier adds 2 points', () => {
      expect(getAttunementMultiplier(60_000) - getAttunementMultiplier(30_000)).toBeCloseTo(0.02);
      expect(getAttunementMultiplier(30_000) - getAttunementMultiplier(15_000)).toBeCloseTo(0.02);
      expect(getAttunementMultiplier(15_000) - getAttunementMultiplier(5_000)).toBeCloseTo(0.02);
      expect(getAttunementMultiplier(5_000) - getAttunementMultiplier(0)).toBeCloseTo(0.02);
    });

    it('is monotonic and capped at 1.08', () => {
      const samples = [undefined, -1, 0, 4_999, 5_000, 14_999, 15_000, 29_999, 30_000, 59_999, 60_000, 999_999];
      for (let i = 1; i < samples.length; i += 1) {
        expect(getAttunementMultiplier(samples[i])).toBeGreaterThanOrEqual(getAttunementMultiplier(samples[i - 1]));
      }
      expect(getAttunementMultiplier(999_999)).toBeLessThanOrEqual(1.08);
    });
  });
});
