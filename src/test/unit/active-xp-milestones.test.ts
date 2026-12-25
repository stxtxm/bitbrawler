import { beforeEach, describe, expect, it } from 'vitest';
import {
  ACTIVE_XP_MILESTONES,
  getActiveXpMilestoneProgress,
  getActiveXpMilestoneStorageKey,
  getActiveXpTitle,
  getNewlyReachedActiveXpMilestones,
  getUnlockedMilestoneIds,
  resolveMilestoneUnlocks,
  clearActiveXpMilestones,
} from '../../utils/activeXpMilestoneUtils';
import { getCosmeticById } from '../../data/cosmeticCatalog';
import { clearCosmetics, isOwned } from '../../utils/cosmeticStorage';

const CHAR = 'char-2058';

describe('ACTIVE_XP_MILESTONES', () => {
  it('defines the four expected thresholds in ascending order', () => {
    expect(ACTIVE_XP_MILESTONES.map((m) => m.threshold)).toEqual([10_000, 50_000, 100_000, 250_000]);
  });

  it('gives every milestone a unique id, a title and a reward label', () => {
    expect(new Set(ACTIVE_XP_MILESTONES.map((m) => m.id)).size).toBe(ACTIVE_XP_MILESTONES.length);
    for (const milestone of ACTIVE_XP_MILESTONES) {
      expect(milestone.title.length).toBeGreaterThan(0);
      expect(milestone.rewardLabel.length).toBeGreaterThan(0);
      expect(milestone.rewardType).toBeTruthy();
    }
  });

  it('only references cosmetics that exist in the catalogue', () => {
    for (const milestone of ACTIVE_XP_MILESTONES) {
      if (milestone.cosmeticId) {
        expect(getCosmeticById(milestone.cosmeticId)).toBeDefined();
      }
    }
  });
});

describe('getActiveXpMilestoneProgress', () => {
  it('starts at 0% with the first threshold ahead', () => {
    expect(getActiveXpMilestoneProgress(0)).toEqual({
      activeXp: 0,
      reachedCount: 0,
      next: 10_000,
      percentage: 0,
      remaining: 10_000,
    });
  });

  it('computes progress toward the first milestone', () => {
    expect(getActiveXpMilestoneProgress(5_000).percentage).toBe(50);
    expect(getActiveXpMilestoneProgress(5_000).remaining).toBe(5_000);
  });

  it('advances to the next threshold once one is reached', () => {
    const progress = getActiveXpMilestoneProgress(30_000);
    expect(progress.reachedCount).toBe(1);
    expect(progress.next).toBe(50_000);
    expect(progress.percentage).toBe(50);
    expect(progress.remaining).toBe(20_000);
  });

  it('reports all milestones reached at the top threshold', () => {
    const progress = getActiveXpMilestoneProgress(300_000);
    expect(progress.reachedCount).toBe(ACTIVE_XP_MILESTONES.length);
    expect(progress.next).toBeNull();
    expect(progress.percentage).toBe(100);
    expect(progress.remaining).toBe(0);
  });

  it('sanitizes negative and non-finite values', () => {
    expect(getActiveXpMilestoneProgress(-500).activeXp).toBe(0);
    expect(getActiveXpMilestoneProgress(Number.NaN).activeXp).toBe(0);
    expect(getActiveXpMilestoneProgress(Number.POSITIVE_INFINITY).activeXp).toBe(0);
  });
});

describe('getNewlyReachedActiveXpMilestones', () => {
  it('returns nothing below the first threshold', () => {
    expect(getNewlyReachedActiveXpMilestones(9_999, [])).toEqual([]);
  });

  it('returns the first milestone when its threshold is crossed', () => {
    expect(getNewlyReachedActiveXpMilestones(10_000, []).map((m) => m.id)).toEqual(['active_xp_10k']);
  });

  it('returns all crossed milestones in order when several thresholds are skipped', () => {
    expect(getNewlyReachedActiveXpMilestones(60_000, []).map((m) => m.id)).toEqual([
      'active_xp_10k',
      'active_xp_50k',
    ]);
  });

  it('excludes milestones already unlocked', () => {
    expect(getNewlyReachedActiveXpMilestones(60_000, ['active_xp_10k']).map((m) => m.id)).toEqual([
      'active_xp_50k',
    ]);
  });

  it('ignores invalid active XP values', () => {
    expect(getNewlyReachedActiveXpMilestones(Number.NaN, [])).toEqual([]);
    expect(getNewlyReachedActiveXpMilestones(-10, [])).toEqual([]);
  });
});

describe('active XP milestone persistence', () => {
  beforeEach(() => {
    clearActiveXpMilestones();
    clearCosmetics();
    localStorage.clear();
  });

  it('uses a per-character storage key', () => {
    expect(getActiveXpMilestoneStorageKey(CHAR)).toBe(`bitbrawler_active_xp_milestones_${CHAR}`);
  });

  it('starts with no unlocked milestone or title', () => {
    expect(getUnlockedMilestoneIds(CHAR)).toEqual([]);
    expect(getActiveXpTitle(CHAR)).toBeNull();
  });

  it('persists newly unlocked milestones and cosmetics', () => {
    const unlocked = resolveMilestoneUnlocks(CHAR, 10_000);
    expect(unlocked.map((m) => m.id)).toEqual(['active_xp_10k']);
    expect(getUnlockedMilestoneIds(CHAR)).toEqual(['active_xp_10k']);
    expect(getActiveXpTitle(CHAR)).toBe('Fighter');
    expect(localStorage.getItem(getActiveXpMilestoneStorageKey(CHAR))).toContain('active_xp_10k');
  });

  it('grants catalogue cosmetics tied to milestone rewards', () => {
    resolveMilestoneUnlocks(CHAR, 50_000);
    const frame = ACTIVE_XP_MILESTONES.find((m) => m.threshold === 50_000)?.cosmeticId;
    expect(frame).toBeDefined();
    expect(isOwned(CHAR, frame as string)).toBe(true);
  });

  it('is idempotent and never notifies the same unlock twice', () => {
    expect(resolveMilestoneUnlocks(CHAR, 10_000)).toHaveLength(1);
    expect(resolveMilestoneUnlocks(CHAR, 10_000)).toEqual([]);
    expect(resolveMilestoneUnlocks(CHAR, 9_000)).toEqual([]);
    expect(getUnlockedMilestoneIds(CHAR)).toEqual(['active_xp_10k']);
  });

  it('returns the highest unlocked title', () => {
    resolveMilestoneUnlocks(CHAR, 10_000);
    expect(getActiveXpTitle(CHAR)).toBe('Fighter');
    resolveMilestoneUnlocks(CHAR, 100_000);
    expect(getActiveXpTitle(CHAR)).toBe('Champion');
    expect(getUnlockedMilestoneIds(CHAR)).toEqual([
      'active_xp_10k',
      'active_xp_50k',
      'active_xp_100k',
    ]);
  });

  it('isolates unlocks per character', () => {
    resolveMilestoneUnlocks(CHAR, 10_000);
    expect(getUnlockedMilestoneIds('other-char')).toEqual([]);
    expect(getActiveXpTitle('other-char')).toBeNull();
  });

  it('recovers from corrupted storage data', () => {
    localStorage.setItem(getActiveXpMilestoneStorageKey(CHAR), 'not-json');
    expect(getUnlockedMilestoneIds(CHAR)).toEqual([]);
    expect(resolveMilestoneUnlocks(CHAR, 10_000).map((m) => m.id)).toEqual(['active_xp_10k']);
  });
});
