import { describe, expect, it } from 'vitest';
import { GAME_RULES } from '../../config/gameRules';
import { clampAscensionLevel, isAscensionUnlocked, nextAscensionLevel } from '../../utils/ascensionUtils';

describe('ascensionUtils', () => {
  it('unlocks ascension at level 30', () => {
    expect(isAscensionUnlocked(29)).toBe(false);
    expect(isAscensionUnlocked(30)).toBe(true);
    expect(isAscensionUnlocked(99)).toBe(true);
  });

  it('clamps ascension level between 0 and the max', () => {
    expect(clampAscensionLevel(-2)).toBe(0);
    expect(clampAscensionLevel(0)).toBe(0);
    expect(clampAscensionLevel(4)).toBe(4);
    expect(clampAscensionLevel(GAME_RULES.ASCENSION.MAX_LEVEL)).toBe(GAME_RULES.ASCENSION.MAX_LEVEL);
    expect(clampAscensionLevel(GAME_RULES.ASCENSION.MAX_LEVEL + 5)).toBe(GAME_RULES.ASCENSION.MAX_LEVEL);
  });

  it('floors fractional levels', () => {
    expect(clampAscensionLevel(3.9)).toBe(3);
  });

  it('falls back to 0 for non-finite values', () => {
    expect(clampAscensionLevel(Number.NaN)).toBe(0);
    expect(clampAscensionLevel(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('increments one level at a time without exceeding the max', () => {
    expect(nextAscensionLevel(0)).toBe(1);
    expect(nextAscensionLevel(9)).toBe(10);
    expect(nextAscensionLevel(10)).toBe(10);
  });
});
