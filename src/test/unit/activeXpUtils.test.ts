import { describe, it, expect } from 'vitest';
import {
  buildActiveXpViewModel,
  addActiveXp,
  getActiveXpIdleSynergy,
  getActiveXpMilestones,
  getActiveXpTitle,
  getLifetimeXpBreakdown,
  getNewlyUnlockedActiveXpMilestones,
  getNextActiveXpMilestone,
  getUnlockedActiveXpMilestones,
  sanitizeActiveXp,
} from '../../utils/activeXpUtils';
import { GAME_RULES } from '../../config/gameRules';
import type { Character } from '../../types/Character';

function makeCharacter(overrides: Partial<Character> = {}): Character {
  return {
    seed: 'seed-1',
    name: 'Hero',
    gender: 'male',
    level: 1,
    experience: 0,
    strength: 10,
    vitality: 10,
    dexterity: 10,
    luck: 10,
    intelligence: 10,
    focus: 10,
    hp: 100,
    maxHp: 100,
    wins: 0,
    losses: 0,
    fightsLeft: 5,
    lastFightReset: 0,
    ...overrides,
  };
}

describe('activeXpUtils', () => {
  describe('sanitizeActiveXp', () => {
    it('defaults missing, negative, NaN and infinite values to 0', () => {
      expect(sanitizeActiveXp(undefined)).toBe(0);
      expect(sanitizeActiveXp(null)).toBe(0);
      expect(sanitizeActiveXp(-50)).toBe(0);
      expect(sanitizeActiveXp(Number.NaN)).toBe(0);
      expect(sanitizeActiveXp(Number.POSITIVE_INFINITY)).toBe(0);
    });

    it('floors positive values', () => {
      expect(sanitizeActiveXp(12.9)).toBe(12);
    });
  });

  describe('getActiveXpIdleSynergy', () => {
    it('returns 0 for a new character', () => {
      expect(getActiveXpIdleSynergy(0)).toBe(0);
    });

    it('gives +25% idle efficiency at 50,000 active XP', () => {
      expect(getActiveXpIdleSynergy(50_000)).toBeCloseTo(0.25, 6);
    });

    it('caps idle synergy at +50%', () => {
      expect(getActiveXpIdleSynergy(100_000)).toBeCloseTo(0.5, 6);
      expect(getActiveXpIdleSynergy(1_000_000)).toBe(GAME_RULES.ACTIVE_XP.SYNERGY_CAP);
    });
  });

  describe('getLifetimeXpBreakdown', () => {
    it('returns zeros when no XP was earned', () => {
      expect(getLifetimeXpBreakdown(makeCharacter())).toEqual({
        activeXp: 0,
        idleXp: 0,
        totalXp: 0,
        activeSharePct: 0,
        idleSharePct: 0,
      });
    });

    it('splits active and idle XP into complementary shares', () => {
      const breakdown = getLifetimeXpBreakdown(
        makeCharacter({ activeXp: 40_000, idleTotalXp: 60_000 }),
      );
      expect(breakdown).toEqual({
        activeXp: 40_000,
        idleXp: 60_000,
        totalXp: 100_000,
        activeSharePct: 40,
        idleSharePct: 60,
      });
    });

    it('handles legacy characters without activeXp', () => {
      const breakdown = getLifetimeXpBreakdown(makeCharacter({ idleTotalXp: 980 }));
      expect(breakdown.activeXp).toBe(0);
      expect(breakdown.idleSharePct).toBe(100);
      expect(breakdown.activeSharePct).toBe(0);
    });
  });

  describe('addActiveXp', () => {
    it('accumulates active XP from active combat only', () => {
      const char = makeCharacter({ activeXp: 120, experience: 500 });
      const updated = addActiveXp(char, 90);
      expect(updated.activeXp).toBe(210);
      expect(updated.experience).toBe(500);
      expect(char.activeXp).toBe(120);
    });

    it('ignores non-positive gains', () => {
      expect(addActiveXp(makeCharacter({ activeXp: 10 }), -90).activeXp).toBe(10);
      expect(addActiveXp(makeCharacter({ activeXp: 10 }), Number.NaN).activeXp).toBe(10);
    });
  });

  describe('milestones', () => {
    it('unlocks a title every 10,000 active XP', () => {
      const titles = getActiveXpMilestones().filter((m) => m.kind === 'title');
      expect(titles.length).toBe(25);
      expect(titles[0]).toMatchObject({ threshold: 10_000, label: 'Fighter' });
      expect(titles[1]).toMatchObject({ threshold: 20_000, label: 'Warrior' });
      expect(titles[2]).toMatchObject({ threshold: 30_000, label: 'Champion' });
    });

    it('unlocks a cosmetic frame every 50,000 active XP', () => {
      const frames = getActiveXpMilestones().filter((m) => m.kind === 'frame');
      expect(frames.map((m) => m.threshold)).toEqual([50_000, 100_000, 150_000, 200_000, 250_000]);
    });

    it('unlocks victory particles every 100,000 active XP', () => {
      expect(getActiveXpMilestones().filter((m) => m.kind === 'particles').map((m) => m.threshold))
        .toEqual([100_000, 200_000]);
    });

    it('unlocks an exclusive emote at 250,000 active XP', () => {
      expect(getActiveXpMilestones().filter((m) => m.kind === 'emote').map((m) => m.threshold))
        .toEqual([250_000]);
    });

    it('returns unlocked milestones up to the current active XP', () => {
      expect(getUnlockedActiveXpMilestones(9_999)).toEqual([]);
      const unlocked = getUnlockedActiveXpMilestones(50_000);
      expect(unlocked.some((m) => m.threshold === 10_000)).toBe(true);
      expect(unlocked.some((m) => m.kind === 'frame' && m.threshold === 50_000)).toBe(true);
      expect(unlocked.every((m) => m.threshold <= 50_000)).toBe(true);
    });

    it('detects only milestones crossed between two active XP values', () => {
      const crossed = getNewlyUnlockedActiveXpMilestones(49_000, 50_000);
      expect(crossed.map((m) => m.kind)).toEqual(['title', 'frame']);
      expect(crossed.every((m) => m.threshold === 50_000)).toBe(true);
      expect(getNewlyUnlockedActiveXpMilestones(50_000, 50_500)).toEqual([]);
    });

    it('reports progress towards the next milestone', () => {
      const progress = getNextActiveXpMilestone(5_000);
      expect(progress?.milestone.threshold).toBe(10_000);
      expect(progress?.remaining).toBe(5_000);
      expect(progress?.percentage).toBe(50);
      expect(getNextActiveXpMilestone(250_000)).toBeNull();
    });

    it('returns the highest unlocked title', () => {
      expect(getActiveXpTitle(0)).toBeNull();
      expect(getActiveXpTitle(10_000)).toBe('Fighter');
      expect(getActiveXpTitle(25_000)).toBe('Warrior');
    });
  });

  describe('buildActiveXpViewModel', () => {
    it('builds a complete view model for the UI', () => {
      const vm = buildActiveXpViewModel(makeCharacter({ activeXp: 40_000, idleTotalXp: 60_000 }));
      expect(vm.activeSharePct).toBe(40);
      expect(vm.idleSharePct).toBe(60);
      expect(vm.synergyBonusPct).toBe(20);
      expect(vm.title).toBe('Fighter II');
      expect(vm.nextMilestone).toMatchObject({
        threshold: 50_000,
        kind: 'title',
        label: 'Warrior II',
      });
      expect(vm.nextMilestoneRemaining).toBe(10_000);
      expect(vm.nextMilestonePercentage).toBe(0);
      expect(buildActiveXpViewModel({ activeXp: 45_000 }).nextMilestonePercentage).toBe(50);
    });

    it('reports no next milestone once everything is unlocked', () => {
      expect(buildActiveXpViewModel({ activeXp: 250_000 }).nextMilestone).toBeNull();
    });
  });
});
