import { describe, it, expect } from 'vitest';
import { getCompanionDef } from '../../data/companions';
import {
  getCompanionLevel,
  getCompanionXpForLevel,
  getCompanionXpMultiplier,
  getCompanionPassiveAtLevel,
  isCompanionUnlocked,
  getCompanionJournalLine,
  applyCompanionIdleXp,
} from '../../utils/companionUtils';

describe('companionUtils', () => {
  const goblin = getCompanionDef('goblin')!;

  it('getCompanionLevel is bounded 1..50', () => {
    expect(getCompanionLevel(-10, goblin)).toBe(1);
    expect(getCompanionLevel(0, goblin)).toBe(1);
    expect(getCompanionLevel(999999, goblin)).toBe(50);
  });

  it('getCompanionXpForLevel grows and is bounded', () => {
    const l1 = getCompanionXpForLevel(1, goblin);
    const l2 = getCompanionXpForLevel(2, goblin);
    expect(l2).toBeGreaterThan(l1);
    expect(getCompanionXpForLevel(0, goblin)).toBe(getCompanionXpForLevel(1, goblin));
    expect(getCompanionXpForLevel(999, goblin)).toBe(getCompanionXpForLevel(50, goblin));
  });

  it('getCompanionXpMultiplier returns 1 without companion and caps at 15%', () => {
    expect(getCompanionXpMultiplier(undefined)).toBe(1);
    expect(getCompanionXpMultiplier({})).toBe(1);
    const mult = getCompanionXpMultiplier({ id: 'wraith', xp: 999999, level: 50 });
    expect(mult).toBeLessThanOrEqual(1.15);
    expect(mult).toBeCloseTo(1.15, 5);
    expect(getCompanionXpMultiplier({ id: 'goblin', xp: 0, level: 1 })).toBeCloseTo(1.05, 5);
  });

  it('getCompanionPassiveAtLevel returns a single passive', () => {
    const passive = getCompanionPassiveAtLevel(goblin, 10);
    expect(passive).toBeDefined();
    expect(['xpPercent', 'dodgeFirstHit', 'postCombatHeal']).toContain(passive!.type);
  });

  it('isCompanionUnlocked normalizes legacy monster keys', () => {
    expect(isCompanionUnlocked('goblin', { monsterKills: { GOBLIN: 1 } })).toBe(true);
    expect(isCompanionUnlocked('goblin', { monsterKills: { goblin: 2 } })).toBe(true);
    expect(isCompanionUnlocked('ogre', { monsterEncounters: { OGRE: 1 } })).toBe(true);
    expect(isCompanionUnlocked('wraith', { monsterKills: { GOBLIN: 1 } })).toBe(false);
  });

  it('getCompanionJournalLine returns bored when no fights today', () => {
    const line = getCompanionJournalLine({ id: 'goblin' }, '2026-01-01', 0);
    expect(line?.kind).toBe('bored');
  });

  it('getCompanionJournalLine returns return after absence with fights', () => {
    const line = getCompanionJournalLine({ id: 'goblin' }, '2020-01-01', 1);
    expect(line?.kind).toBe('return');
  });

  it('getCompanionJournalLine returns null for no companion', () => {
    expect(getCompanionJournalLine(undefined, '2020-01-01', 0)).toBeNull();
  });

  it('applyCompanionIdleXp is pure and does not mutate input', () => {
    const state = { id: 'goblin', xp: 0, level: 1, pity: 0 };
    const copy = { ...state };
    const next = applyCompanionIdleXp(state, 120);
    expect(state).toEqual(copy);
    expect(next).not.toBe(state);
    expect(next!.xp).toBeGreaterThan(0);
    expect(next!.level).toBeGreaterThanOrEqual(1);
  });

  it('applyCompanionIdleXp ignores non-positive xp', () => {
    const state = { id: 'goblin', xp: 10, level: 1 };
    expect(applyCompanionIdleXp(state, 0)).toEqual(state);
    expect(applyCompanionIdleXp(state, -5)).toEqual(state);
  });
});
