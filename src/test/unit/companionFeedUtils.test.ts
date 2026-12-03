import { describe, it, expect } from 'vitest';
import { feedCompanion, getFeedCost, COMPANION_FEED_COST_BASE, COMPANION_PITY_THRESHOLD } from '../../utils/companionFeedUtils';

describe('companionFeedUtils', () => {
  it('getFeedCost scales with level and has base', () => {
    expect(getFeedCost({ id: 'goblin', level: 1, xp: 0 })).toBe(COMPANION_FEED_COST_BASE);
    expect(getFeedCost({ id: 'goblin', level: 10, xp: 0 })).toBeGreaterThan(COMPANION_FEED_COST_BASE);
  });

  it('returns no-op when essence insufficient', () => {
    const state = { id: 'goblin', xp: 0, level: 1, pity: 0 };
    const result = feedCompanion(state, 0);
    expect(result.essenceSpent).toBe(0);
    expect(result.companion).toEqual(state);
    expect(result.evolved).toBe(false);
  });

  it('returns no-op at max level', () => {
    const state = { id: 'goblin', xp: 999999, level: 50, pity: 0 };
    const result = feedCompanion(state, 9999);
    expect(result.essenceSpent).toBe(0);
    expect(result.companion.level).toBe(50);
  });

  it('increments pity and spends essence', () => {
    const state = { id: 'goblin', xp: 0, level: 1, pity: 0 };
    const result = feedCompanion(state, 1000);
    expect(result.essenceSpent).toBeGreaterThan(0);
    expect(result.companion.pity).toBe(1);
    expect(result.companion.xp).toBeGreaterThan(0);
  });

  it('triggers evolution at pity threshold and resets pity', () => {
    const state = { id: 'goblin', xp: 0, level: 1, pity: COMPANION_PITY_THRESHOLD - 1 };
    const essence = 1000;
    const result = feedCompanion(state, essence);
    expect(result.evolved).toBe(true);
    expect(result.companion.level).toBeGreaterThan(1);
    expect(result.companion.pity).toBe(0);
  });

  it('does not mutate input companion', () => {
    const state = { id: 'goblin', xp: 0, level: 1, pity: 2, journal: [] as Array<{ day: string; kind: 'return' | 'bored' | 'evolved'; text: string }> };
    const copy = JSON.parse(JSON.stringify(state));
    feedCompanion(state, 1000);
    expect(state).toEqual(copy);
  });
});
