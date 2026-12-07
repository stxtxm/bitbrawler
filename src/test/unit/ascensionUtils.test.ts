import { describe, expect, it } from 'vitest';
import { GAME_RULES } from '../../config/gameRules';
import {
  clampAscensionLevel,
  getAscensionEssenceMultiplier,
  getAscensionPveMultiplier,
  getAscensionTitle,
  isAscensionUnlocked,
  isTerminalAscension,
  nextAscensionLevel,
} from '../../utils/ascensionUtils';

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

  it('scales PvE monsters by +15% per ascension level, capped at the max', () => {
    expect(getAscensionPveMultiplier(undefined)).toBe(1);
    expect(getAscensionPveMultiplier(0)).toBe(1);
    expect(getAscensionPveMultiplier(1)).toBeCloseTo(1.15);
    expect(getAscensionPveMultiplier(4)).toBeCloseTo(1.6);
    expect(getAscensionPveMultiplier(GAME_RULES.ASCENSION.MAX_LEVEL)).toBeCloseTo(2.5);
    expect(getAscensionPveMultiplier(GAME_RULES.ASCENSION.MAX_LEVEL + 5)).toBeCloseTo(2.5);
  });

  it('grants +2% PvE essence per ascension level, capped at +20%', () => {
    expect(getAscensionEssenceMultiplier(undefined)).toBe(1);
    expect(getAscensionEssenceMultiplier(0)).toBe(1);
    expect(getAscensionEssenceMultiplier(1)).toBeCloseTo(1.02);
    expect(getAscensionEssenceMultiplier(5)).toBeCloseTo(1.1);
    expect(getAscensionEssenceMultiplier(GAME_RULES.ASCENSION.MAX_LEVEL)).toBeCloseTo(1.2);
    expect(getAscensionEssenceMultiplier(GAME_RULES.ASCENSION.MAX_LEVEL + 3)).toBeCloseTo(1.2);
  });

  it('exposes a distinct cosmetic title per ascension level', () => {
    expect(getAscensionTitle(undefined)).toBeNull();
    expect(getAscensionTitle(0)).toBeNull();
    const titles = Array.from(
      { length: GAME_RULES.ASCENSION.MAX_LEVEL },
      (_, i) => getAscensionTitle(i + 1),
    );
    expect(titles.every((title) => typeof title === 'string' && title.length > 0)).toBe(true);
    expect(new Set(titles).size).toBe(GAME_RULES.ASCENSION.MAX_LEVEL);
    expect(getAscensionTitle(GAME_RULES.ASCENSION.MAX_LEVEL + 2)).toBe(
      getAscensionTitle(GAME_RULES.ASCENSION.MAX_LEVEL),
    );
  });

  it('flags the terminal palier at the max ascension level only', () => {
    expect(isTerminalAscension(undefined)).toBe(false);
    expect(isTerminalAscension(0)).toBe(false);
    expect(isTerminalAscension(GAME_RULES.ASCENSION.MAX_LEVEL - 1)).toBe(false);
    expect(isTerminalAscension(GAME_RULES.ASCENSION.MAX_LEVEL)).toBe(true);
    expect(isTerminalAscension(GAME_RULES.ASCENSION.MAX_LEVEL + 3)).toBe(true);
  });
});
