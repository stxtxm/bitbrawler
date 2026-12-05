import { describe, it, expect } from 'vitest';
import {
  DEFAULT_BREATHE_AMPLITUDE,
  DEFAULT_PUSH_LEVELS,
  DEFAULT_START_LEVEL,
  MAX_BREATHE_AMPLITUDE,
  MIN_DIFFICULTY_FACTOR,
  getBreathingPhase,
} from '../../utils/breathingWallUtils';

describe('breathingWallUtils', () => {
  describe('default sequence', () => {
    it('returns push then a breathe on the configured cycle', () => {
      const phases = Array.from({ length: DEFAULT_PUSH_LEVELS + 1 }, (_, i) =>
        getBreathingPhase(DEFAULT_START_LEVEL + i),
      );

      for (let i = 0; i < DEFAULT_PUSH_LEVELS; i += 1) {
        expect(phases[i].phase).toBe('push');
        expect(phases[i].difficultyFactor).toBe(1);
        expect(phases[i].breatheStrength).toBe(0);
      }

      const breathe = phases[DEFAULT_PUSH_LEVELS];
      expect(breathe.phase).toBe('breathe');
      expect(breathe.difficultyFactor).toBeLessThan(1);
      expect(breathe.difficultyFactor).toBeGreaterThan(0.5);
      expect(breathe.breatheStrength).toBeGreaterThan(0);
    });

    it('repeats the push/push/push/breathe pattern over several periods', () => {
      const cycleLength = DEFAULT_PUSH_LEVELS + 1;
      for (let period = 0; period < 4; period += 1) {
        const base = DEFAULT_START_LEVEL + period * cycleLength;
        for (let i = 0; i < DEFAULT_PUSH_LEVELS; i += 1) {
          expect(getBreathingPhase(base + i).phase).toBe('push');
        }
        expect(getBreathingPhase(base + DEFAULT_PUSH_LEVELS).phase).toBe('breathe');
      }
    });
  });

  describe('determinism', () => {
    it('returns the same result for repeated calls at the same level', () => {
      const levels = [1, 2, 3, 4, 10, 30, 99];
      for (const level of levels) {
        const a = getBreathingPhase(level);
        const b = getBreathingPhase(level);
        const c = getBreathingPhase(level);
        expect(a).toEqual(b);
        expect(b).toEqual(c);
      }
    });

    it('does not use Math.random', () => {
      const original = Math.random;
      Math.random = () => {
        throw new Error('Math.random should not be called');
      };
      try {
        for (let level = 1; level <= 50; level += 1) {
          getBreathingPhase(level);
        }
      } finally {
        Math.random = original;
      }
    });
  });

  describe('dip guardrails', () => {
    it('never returns a difficultyFactor <= 0.5', () => {
      for (let level = -10; level <= 200; level += 1) {
        expect(getBreathingPhase(level).difficultyFactor).toBeGreaterThan(0.5);
      }
    });

    it('caps amplitude to the maximum allowed dip', () => {
      const result = getBreathingPhase(DEFAULT_START_LEVEL + DEFAULT_PUSH_LEVELS, {
        amplitude: 10,
      });
      expect(result.phase).toBe('breathe');
      expect(result.difficultyFactor).toBeGreaterThan(0.5);
      expect(result.difficultyFactor).toBeGreaterThanOrEqual(MIN_DIFFICULTY_FACTOR);
      expect(result.breatheStrength).toBeLessThanOrEqual(MAX_BREATHE_AMPLITUDE);
    });

    it('never makes a breathe level easier than the previous non-breathing period', () => {
      const cycleLength = DEFAULT_PUSH_LEVELS + 1;
      for (let period = 1; period < 20; period += 1) {
        const breatheLevel = DEFAULT_START_LEVEL + period * cycleLength + DEFAULT_PUSH_LEVELS;
        const prevPushEnd = DEFAULT_START_LEVEL + (period - 1) * cycleLength + DEFAULT_PUSH_LEVELS - 1;
        const breathe = getBreathingPhase(breatheLevel);
        const prevPush = getBreathingPhase(prevPushEnd);
        expect(breathe.difficultyFactor).toBeLessThanOrEqual(1);
        expect(breathe.difficultyFactor).toBeGreaterThan(0);
        expect(prevPush.phase).toBe('push');
        expect(prevPush.difficultyFactor).toBe(1);
        expect(breathe.difficultyFactor).toBeGreaterThanOrEqual(1 - MAX_BREATHE_AMPLITUDE);
      }
    });
  });

  describe('monotonic average difficulty', () => {
    it('keeps average difficulty per complete period >= previous period', () => {
      const cycleLength = DEFAULT_PUSH_LEVELS + 1;
      const periodAverage = (period: number): number => {
        const start = DEFAULT_START_LEVEL + period * cycleLength;
        let sum = 0;
        for (let i = 0; i < cycleLength; i += 1) {
          sum += getBreathingPhase(start + i).difficultyFactor;
        }
        return sum / cycleLength;
      };

      for (let period = 1; period < 20; period += 1) {
        expect(periodAverage(period)).toBeGreaterThanOrEqual(periodAverage(period - 1));
      }
    });
  });

  describe('injected options', () => {
    it('supports custom pushLevels', () => {
      const options = { pushLevels: 4 };
      expect(getBreathingPhase(1, options).phase).toBe('push');
      expect(getBreathingPhase(2, options).phase).toBe('push');
      expect(getBreathingPhase(3, options).phase).toBe('push');
      expect(getBreathingPhase(4, options).phase).toBe('push');
      expect(getBreathingPhase(5, options).phase).toBe('breathe');
      expect(getBreathingPhase(6, options).phase).toBe('push');
    });

    it('supports custom amplitude', () => {
      const options = { amplitude: 0.2 };
      const breathe = getBreathingPhase(DEFAULT_START_LEVEL + DEFAULT_PUSH_LEVELS, options);
      expect(breathe.phase).toBe('breathe');
      expect(breathe.difficultyFactor).toBeCloseTo(0.8, 5);
      expect(breathe.breatheStrength).toBeCloseTo(0.2, 5);
    });

    it('supports custom startLevel', () => {
      const options = { startLevel: 10 };
      expect(getBreathingPhase(9, options).phase).toBe('push');
      expect(getBreathingPhase(9, options).difficultyFactor).toBe(1);
      expect(getBreathingPhase(10, options).phase).toBe('push');
      expect(getBreathingPhase(10 + DEFAULT_PUSH_LEVELS, options).phase).toBe('breathe');
    });

    it('supports combined options', () => {
      const options = { pushLevels: 2, amplitude: 0.15, startLevel: 5 };
      expect(getBreathingPhase(5, options)).toMatchObject({ phase: 'push', difficultyFactor: 1 });
      expect(getBreathingPhase(6, options)).toMatchObject({ phase: 'push', difficultyFactor: 1 });
      expect(getBreathingPhase(7, options).phase).toBe('breathe');
      expect(getBreathingPhase(7, options).difficultyFactor).toBeCloseTo(0.85, 5);
      expect(getBreathingPhase(8, options).phase).toBe('push');
    });
  });

  describe('edge cases', () => {
    it('handles level 0 and negative levels as push', () => {
      expect(getBreathingPhase(0).phase).toBe('push');
      expect(getBreathingPhase(-1).phase).toBe('push');
      expect(getBreathingPhase(-100).difficultyFactor).toBe(1);
    });

    it('handles fractional levels deterministically', () => {
      const a = getBreathingPhase(4.9);
      const b = getBreathingPhase(4.1);
      expect(a).toEqual(b);
      expect(getBreathingPhase(4.9)).toEqual(getBreathingPhase(4));
    });

    it('clamps invalid pushLevels to a safe minimum', () => {
      const zero = getBreathingPhase(DEFAULT_START_LEVEL + 1, { pushLevels: 0 });
      const negative = getBreathingPhase(DEFAULT_START_LEVEL + 1, { pushLevels: -3 });
      expect(zero.phase).toBe('breathe');
      expect(negative.phase).toBe('breathe');
    });

    it('clamps invalid amplitude to safe bounds', () => {
      const negative = getBreathingPhase(DEFAULT_START_LEVEL + DEFAULT_PUSH_LEVELS, { amplitude: -1 });
      expect(negative.difficultyFactor).toBe(1);
      expect(negative.breatheStrength).toBe(0);

      const nan = getBreathingPhase(DEFAULT_START_LEVEL + DEFAULT_PUSH_LEVELS, { amplitude: Number.NaN });
      expect(nan.difficultyFactor).toBeCloseTo(1 - DEFAULT_BREATHE_AMPLITUDE, 5);
    });
  });
});
