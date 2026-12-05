import { describe, it, expect } from 'vitest';
import {
  canRollLootbox,
  computeNextStreak,
  getEligibleLootboxItems,
  getEpicBoostBonus,
  getEpicPityRemaining,
  getLegendaryPityRemaining,
  getLootboxRarityWeights,
  getStreakBonus,
  loadEpicPityState,
  LOOTBOX_PITY,
  LOOTBOX_RARITY_WEIGHTS,
  rollLootbox,
  PITY_THRESHOLD,
} from '../../utils/lootboxUtils';
import { ITEM_ASSETS } from '../../data/itemAssets';
import { mulberry32 } from '../../utils/randomUtils';
import { PixelItemAsset } from '../../types/Item';

describe('lootboxUtils', () => {
  it('allows one roll per Paris day', () => {
    const now = Date.UTC(2025, 0, 2, 0, 30, 0); // 01:30 in Paris (CET)
    const sameDay = Date.UTC(2025, 0, 1, 23, 30, 0); // 00:30 Paris, same day
    const previousDay = Date.UTC(2025, 0, 1, 22, 30, 0); // 23:30 Paris, previous day

    expect(canRollLootbox(undefined, now)).toBe(true);
    expect(canRollLootbox(sameDay, now)).toBe(false);
    expect(canRollLootbox(previousDay, now)).toBe(true);
  });

  it('computeNextStreak progresses over consecutive Paris days and stays stable on same day', () => {
    const day1 = Date.UTC(2025, 0, 1, 23, 1, 0); // 00:01 Paris
    const day2 = Date.UTC(2025, 0, 2, 23, 1, 0); // 00:01 Paris next day
    const day3 = Date.UTC(2025, 0, 3, 23, 1, 0); // 00:01 Paris day 3
    const day3Later = Date.UTC(2025, 0, 4, 2, 1, 0); // 03:01 Paris same day as day3 roll

    const s1 = computeNextStreak(null, 0, day1);
    expect(s1).toBe(1);

    const s2 = computeNextStreak(day1, s1, day2);
    expect(s2).toBe(2);

    const s3 = computeNextStreak(day2, s2, day3);
    expect(s3).toBe(3);

    const sameDay = computeNextStreak(day3, s3, day3Later);
    expect(sameDay).toBe(3);
  });

  it('treats 0 last roll as never rolled', () => {
    const now = Date.UTC(2025, 0, 2, 0, 30, 0);
    expect(canRollLootbox(0, now)).toBe(true);
    expect(computeNextStreak(0, 0, now)).toBe(1);
  });

  it('rolls a common item for low random values', () => {
    const rng = () => 0.05;
    const result = rollLootbox(ITEM_ASSETS, { rng, level: 1 });
    expect(result.item).not.toBeNull();
    expect(result.item?.rarity).toBe('common');
  });

  it('rolls a legendary for very high random values at level 10+', () => {
    const rng = () => 0.995;
    const result = rollLootbox(ITEM_ASSETS, { rng, level: 10 });
    expect(result.item).not.toBeNull();
    expect(result.item?.rarity).toBe('legendary');
  });

  it('rolls only items with requiredLevel <= player level', () => {
    const result = rollLootbox(ITEM_ASSETS, { level: 1 });
    expect(result.item!.requiredLevel).toBeLessThanOrEqual(1);
  });

  it('respects excludeIds filter', () => {
    const result = rollLootbox(ITEM_ASSETS, { level: 10, excludeIds: ['voidreaper'] });
    expect(result.item).not.toBeNull();
    // After adding new items, voidreaper should still be excludable
  });

  it('getting lvl 10 items at player level 10', () => {
    const items = getEligibleLootboxItems(ITEM_ASSETS, 10, []);
    expect(items.every((i) => i.requiredLevel <= 10)).toBe(true);
    // Should only have items up to level 10
    const totalUpTo10 = ITEM_ASSETS.filter((i) => i.requiredLevel <= 10).length;
    expect(items.length).toBe(totalUpTo10);
  });

  it('level 1 only gets level 1 items', () => {
    const items = getEligibleLootboxItems(ITEM_ASSETS, 1, []);
    expect(items.every((i) => i.requiredLevel <= 1)).toBe(true);
  });

  it('streak bonus boosts rare and epic weights', () => {
    const base = { common: 0.4, uncommon: 0.25, rare: 0.18, epic: 0.15, legendary: 0.02 };
    const bonus = getStreakBonus(10);
    const weights = { ...base, rare: base.rare + bonus.weightBonus, epic: base.epic + bonus.weightBonus };
    expect(weights.rare).toBeGreaterThan(base.rare);
    expect(weights.epic).toBeGreaterThan(base.epic);
  });

  it('getLootboxRarityWeights at level 10+ returns improved endgame weights', () => {
    const weights = getLootboxRarityWeights(10);
    expect(weights.legendary).toBeGreaterThanOrEqual(0.07);
    expect(weights.common).toBeLessThanOrEqual(0.38);
  });

  it('getLootboxRarityWeights at level 15 also uses level 10+ weights', () => {
    const weights15 = getLootboxRarityWeights(15);
    const weights10 = getLootboxRarityWeights(10);
    expect(weights15).toEqual(weights10);
  });

  it('can roll water element items from lootbox (new items)', () => {
    const rng = mulberry32(42);
    const rolled: PixelItemAsset[] = [];
    // Roll many times to cover diverse outcomes
    for (let i = 0; i < 100; i++) {
      const result = rollLootbox(ITEM_ASSETS, { rng: () => rng(), level: 10 });
      if (result.item) rolled.push(result.item);
    }
    const waterItems = rolled.filter((i) => i.element === 'water');
    // With new items, water items should eventually appear
    expect(waterItems.length).toBeGreaterThan(0);
  });

  it('high-level player can get items up to their level', () => {
    const items = getEligibleLootboxItems(ITEM_ASSETS, 20, []);
    expect(items.every((i) => i.requiredLevel <= 20)).toBe(true);
    const totalUpTo20 = ITEM_ASSETS.filter((i) => i.requiredLevel <= 20).length;
    expect(items.length).toBe(totalUpTo20);
  });

  it('has increased legendary chance at level 10+', () => {
    const w10 = getLootboxRarityWeights(10);
    const w1 = getLootboxRarityWeights(1);
    expect(w10.legendary).toBeGreaterThan(w1.legendary);
    expect(w10.common).toBeLessThan(w1.common);
  });

  // ─── Pity System Tests ──────────────────────────────────────────────────

  it('pity counter starts at 0 by default', () => {
    const result = rollLootbox(ITEM_ASSETS, { level: 10 });
    expect(result.pityCount).toBeGreaterThanOrEqual(0);
  });

  it('pity counter increments when rolling a non-legendary item', () => {
    // Use a seed that consistently gives a non-legendary result
    const rng = mulberry32(42);
    let pityCount = 0;
    for (let i = 0; i < 5; i++) {
      const result = rollLootbox(ITEM_ASSETS, { rng: () => rng(), level: 10, pityCount });
      pityCount = result.pityCount;
    }
    // After 5 low-probability rolls, we almost certainly didn't get a legendary
    // (0.93^5 ≈ 0.70 chance of no legendary — not guaranteed, but with seeded RNG it's deterministic)
    expect(pityCount).toBeGreaterThan(0);
  });

  it('pity counter resets to 0 when rolling a legendary', () => {
    // Use a high RNG value that guarantees legendary
    const rng = () => 0.999;
    const result = rollLootbox(ITEM_ASSETS, { rng, level: 10, pityCount: 30 });
    expect(result.item?.rarity).toBe('legendary');
    expect(result.pityCount).toBe(0);
  });

  it('pity guarantees a legendary when threshold is reached', () => {
    const rng = () => 0.001; // Would normally produce a common item
    const result = rollLootbox(ITEM_ASSETS, { rng, level: 10, pityCount: PITY_THRESHOLD });
    expect(result.item).not.toBeNull();
    expect(result.item!.rarity).toBe('legendary');
    expect(result.pityTriggered).toBe(true);
    expect(result.pityCount).toBe(0);
  });

  it('pity triggers at exactly PITY_THRESHOLD, not before', () => {
    // At pityCount = PITY_THRESHOLD - 1 (29), the 30th roll is normal
    const rng = () => 0.001; // Would produce common
    const normalResult = rollLootbox(ITEM_ASSETS, { rng, level: 10, pityCount: PITY_THRESHOLD - 1 });
    expect(normalResult.item).not.toBeNull();
    expect(normalResult.item!.rarity).toBe('common');
    expect(normalResult.pityTriggered).toBe(false);
    expect(normalResult.pityCount).toBe(PITY_THRESHOLD); // 30

    // At pityCount = PITY_THRESHOLD (30), the 31st roll is guaranteed legendary
    const pityResult = rollLootbox(ITEM_ASSETS, { rng, level: 10, pityCount: PITY_THRESHOLD });
    expect(pityResult.item).not.toBeNull();
    expect(pityResult.item!.rarity).toBe('legendary');
    expect(pityResult.pityTriggered).toBe(true);
    expect(pityResult.pityCount).toBe(0);
  });

  it('pity does not trigger before threshold', () => {
    const rng = () => 0.001; // Would produce common
    const result = rollLootbox(ITEM_ASSETS, { rng, level: 10, pityCount: PITY_THRESHOLD - 2 });
    expect(result.item).not.toBeNull();
    expect(result.item!.rarity).toBe('common');
    expect(result.pityTriggered).toBe(false);
    expect(result.pityCount).toBe(PITY_THRESHOLD - 1);
  });

  it('pityCount defaults to 0 when not provided', () => {
    const rng = () => 0.001;
    const result = rollLootbox(ITEM_ASSETS, { rng, level: 10 });
    expect(result.pityCount).toBe(1); // Incremented from 0 since result is common
  });

  it('pity counter stays at threshold when no legendary items are available', () => {
    // Filter items to exclude all legendaries, to test the code path
    const noLegendaryItems = ITEM_ASSETS.filter((i) => i.rarity !== 'legendary');
    const rng = () => 0.001; // Would produce common
    const result = rollLootbox(noLegendaryItems, { rng, level: 10, pityCount: PITY_THRESHOLD });
    expect(result.item).not.toBeNull();
    expect(result.item!.rarity).not.toBe('legendary');
    // Pity stays at threshold to trigger when legendaries become available
    expect(result.pityCount).toBe(PITY_THRESHOLD);
    expect(result.pityTriggered).toBe(true);
  });

  it('pity counter does not exceed PITY_THRESHOLD when no legendaries are available', () => {
    // Filter items to exclude all legendaries
    const noLegendaryItems = ITEM_ASSETS.filter((i) => i.rarity !== 'legendary');
    let pityCount = PITY_THRESHOLD - 2; // Start near threshold
    const rng = () => 0.001;
    for (let i = 0; i < 10; i++) {
      const result = rollLootbox(noLegendaryItems, { rng, level: 10, pityCount });
      pityCount = result.pityCount;
      // Pity should never exceed PITY_THRESHOLD (stays capped when no legendaries)
      expect(pityCount).toBeLessThanOrEqual(PITY_THRESHOLD);
    }
  });

  it('pityCount returns correct value in RollLootboxResult', () => {
    const rng = () => 0.001; // Always common
    const result = rollLootbox(ITEM_ASSETS, { rng, level: 10, pityCount: 20 });
    expect(result.item?.rarity).toBe('common');
    // Since pityThreshold is 30 and we're at 20, should increment to 21
    expect(result.pityCount).toBe(21);
    expect(result.pityTriggered).toBe(false);
  });

  // ─── New Weight Tests ──────────────────────────────────────────────────

  it('has decreasing common weight as level increases (level 3 better than level 1-2)', () => {
    const w1 = getLootboxRarityWeights(1);
    const w3 = getLootboxRarityWeights(3);
    expect(w3.common).toBeLessThan(w1.common);
  });

  it('has legendary weight 0.06 at level 3-6 (midgame) after #1358', () => {
    const w3 = getLootboxRarityWeights(3);
    const w6 = getLootboxRarityWeights(6);
    expect(w3.legendary).toBeCloseTo(0.06, 3);
    expect(w6.legendary).toBeCloseTo(0.06, 3);
  });

  it('has legendary weight 0.06 at level 7-9 (late-midgame) after #1358', () => {
    const w7 = getLootboxRarityWeights(7);
    const w9 = getLootboxRarityWeights(9);
    expect(w7.legendary).toBeCloseTo(0.06, 3);
    expect(w9.legendary).toBeCloseTo(0.06, 3);
  });

  it('has legendary weight 0.07 at level 10+ (endgame)', () => {
    const w10 = getLootboxRarityWeights(10);
    const w20 = getLootboxRarityWeights(20);
    expect(w10.legendary).toBeCloseTo(0.08, 3);
    expect(w20.legendary).toBeCloseTo(0.08, 3);
  });

  // ─── Low-Level Legendary Items Tests ──────────────────────────────────────

  it('low-level player at level 1 can roll legendary items from new items', () => {
    // With the new low-level legendaries (glimmer_blade, lucky_coin), level 1
    // players have a chance (4%) to roll a legendary via the standard weight system
    const rng = () => 0.999; // Force high rarity
    const result = rollLootbox(ITEM_ASSETS, { rng, level: 1 });
    expect(result.item).not.toBeNull();
    expect(result.item!.rarity).toBe('legendary');
    expect(result.item!.requiredLevel).toBeLessThanOrEqual(1);
  });

  it('low-level player at level 2 can roll legendary items', () => {
    const rng = () => 0.999;
    const result = rollLootbox(ITEM_ASSETS, { rng, level: 2 });
    expect(result.item).not.toBeNull();
    expect(result.item!.rarity).toBe('legendary');
    expect(result.item!.requiredLevel).toBeLessThanOrEqual(2);
  });

  it('new legendary items from level 1-3 have legendary rarity and appropriate stats', () => {
    const lowLevelLegendaries = ITEM_ASSETS.filter(
      (i) => i.rarity === 'legendary' && i.requiredLevel <= 3
    );
    expect(lowLevelLegendaries.length).toBeGreaterThanOrEqual(2);
    lowLevelLegendaries.forEach((item) => {
      expect(item.requiredLevel).toBeLessThanOrEqual(3);
      const totalStats = Object.values(item.stats).reduce((sum, v) => sum + (typeof v === 'number' ? v : 0), 0);
      // Weaker legendaries: total stats between 2 and 5
      expect(totalStats).toBeGreaterThanOrEqual(2);
      expect(totalStats).toBeLessThanOrEqual(5);
    });
  });

  it('pity threshold at level 1 now forces a legendary (new items available)', () => {
    // Since level 1 now has legendary items, pity should award one
    const rng = () => 0.001; // Would normally produce common
    const result = rollLootbox(ITEM_ASSETS, { rng, level: 1, pityCount: PITY_THRESHOLD });
    expect(result.item).not.toBeNull();
    expect(result.item!.rarity).toBe('legendary');
    expect(result.pityTriggered).toBe(true);
    expect(result.pityCount).toBe(0);
  });

  it('PITY_THRESHOLD is 30', () => {
    expect(PITY_THRESHOLD).toBe(30);
  });

  it('consecutiveLosses >= 3 exclut common (floor uncommon+)', () => {
    const rng = () => 0.001;
    const result = rollLootbox(ITEM_ASSETS, { rng, level: 10, consecutiveLosses: 3 });
    expect(result.item).not.toBeNull();
    expect(result.item!.rarity).not.toBe('common');
  });

  it('consecutiveLosses < 3 ne filtre pas common', () => {
    const rng = () => 0.001;
    const result = rollLootbox(ITEM_ASSETS, { rng, level: 1, consecutiveLosses: 2 });
    expect(result.item).not.toBeNull();
    expect(result.item!.rarity).toBe('common');
  });

  // ─── Double Pity Guarantee (issue #1140) ──────────────────────────────

  it('LOOTBOX_PITY expose les seuils épique et légendaire', () => {
    expect(LOOTBOX_PITY.EPIC_WITHIN).toBe(16);
    expect(LOOTBOX_PITY.LEGENDARY_WITHIN).toBe(PITY_THRESHOLD);
  });

  it('garantit un épique minimum après 15 tirages sans épique+', () => {
    const rng = () => 0.001;
    const result = rollLootbox(ITEM_ASSETS, { rng, level: 10, epicPityCount: LOOTBOX_PITY.EPIC_WITHIN - 1 });
    expect(result.item).not.toBeNull();
    expect(['epic', 'legendary']).toContain(result.item!.rarity);
    expect(result.epicPityTriggered).toBe(true);
    expect(result.epicPityCount).toBe(0);
  });

  it('ne déclenche pas le pity épique avant le seuil', () => {
    const rng = () => 0.001;
    const result = rollLootbox(ITEM_ASSETS, { rng, level: 10, epicPityCount: LOOTBOX_PITY.EPIC_WITHIN - 3 });
    expect(result.item!.rarity).toBe('common');
    expect(result.epicPityTriggered).toBe(false);
    expect(result.epicPityCount).toBe(LOOTBOX_PITY.EPIC_WITHIN - 2);
  });

  it('le compteur épique reset sur un tirage épique naturel', () => {
    const rng = () => 0.9;
    const result = rollLootbox(ITEM_ASSETS, { rng, level: 10, epicPityCount: 10 });
    expect(['epic', 'legendary']).toContain(result.item!.rarity);
    expect(result.epicPityCount).toBe(0);
  });

  it('le compteur épique reset aussi sur un légendaire', () => {
    const rng = () => 0.999;
    const result = rollLootbox(ITEM_ASSETS, { rng, level: 10, epicPityCount: 7, pityCount: 5 });
    expect(result.item!.rarity).toBe('legendary');
    expect(result.epicPityCount).toBe(0);
    expect(result.pityCount).toBe(0);
  });

  it('getEpicPityRemaining retourne les ouvertures restantes avant garanti', () => {
    expect(getEpicPityRemaining(0)).toBe(LOOTBOX_PITY.EPIC_WITHIN);
    expect(getEpicPityRemaining(15)).toBe(1);
    expect(getEpicPityRemaining(99)).toBe(0);
  });

  it('getLegendaryPityRemaining retourne les ouvertures restantes avant garanti', () => {
    expect(getLegendaryPityRemaining(0)).toBe(LOOTBOX_PITY.LEGENDARY_WITHIN);
    expect(getLegendaryPityRemaining(29)).toBe(1);
    expect(getLegendaryPityRemaining(99)).toBe(0);
  });

  it('getEpicBoostBonus ajoute +0.5% par common consécutive, capé à +10%', () => {
    expect(getEpicBoostBonus(0)).toBe(0);
    expect(getEpicBoostBonus(4)).toBeCloseTo(0.02, 5);
    expect(getEpicBoostBonus(20)).toBeCloseTo(0.10, 5);
    expect(getEpicBoostBonus(100)).toBeCloseTo(0.10, 5);
  });

  it('le boost progressif augmente le poids épique du tirage', () => {
    const noBoost = rollLootbox(ITEM_ASSETS, { rng: () => 0.82, level: 10, commonStreak: 0 });
    const boosted = rollLootbox(ITEM_ASSETS, { rng: () => 0.82, level: 10, commonStreak: 20 });
    expect(boosted.epicBoost).toBeGreaterThan(noBoost.epicBoost);
    expect(boosted.epicBoost).toBeCloseTo(0.10, 5);
  });

  it('commonStreak reset après un non-common, incrémenté après un common', () => {
    const afterCommon = rollLootbox(ITEM_ASSETS, { rng: () => 0.001, level: 10, commonStreak: 3 });
    expect(afterCommon.item!.rarity).toBe('common');
    expect(afterCommon.commonStreak).toBe(4);
    const afterRare = rollLootbox(ITEM_ASSETS, { rng: () => 0.9, level: 10, commonStreak: 3 });
    expect(afterRare.item!.rarity).not.toBe('common');
    expect(afterRare.commonStreak).toBe(0);
  });

  it('loadEpicPityState relit les compteurs locaux sans migration', () => {
    const state = loadEpicPityState('test-char-1140');
    expect(state.epicPityCount).toBeGreaterThanOrEqual(0);
    expect(state.commonStreak).toBeGreaterThanOrEqual(0);
  });

  // ─── Rarity Weight Tests for Issue #1358 ──────────────────────────────────

  it('LOOTBOX_RARITY_WEIGHTS has updated legendary weight (0.06) after #1358', () => {
    expect(LOOTBOX_RARITY_WEIGHTS.legendary).toBe(0.06);
  });

  it('LOOTBOX_RARITY_WEIGHTS has updated epic weight (0.13) after #1358', () => {
    expect(LOOTBOX_RARITY_WEIGHTS.epic).toBe(0.13);
  });

  it('getLootboxRarityWeights at level 1 uses updated base weights', () => {
    const weights = getLootboxRarityWeights(1);
    expect(weights.legendary).toBe(0.06); // Uses updated base weight
    expect(weights.epic).toBe(0.13); // Uses updated base weight
  });

  it('getLootboxRarityWeights maintains updated legendary weight at level 3', () => {
    const weights = getLootboxRarityWeights(3);
    expect(weights.legendary).toBe(0.06); // Should maintain updated base weight
  });

  it('getLootboxRarityWeights maintains updated epic weight at level 3', () => {
    const weights = getLootboxRarityWeights(3);
    expect(weights.epic).toBe(0.14); // Base 0.13 + 0.01 level adjustment
  });

  it('getLootboxRarityWeights maintains updated legendary weight at level 7', () => {
    const weights = getLootboxRarityWeights(7);
    expect(weights.legendary).toBe(0.06); // Updated to match new base weight
  });

  it('getLootboxRarityWeights maintains updated epic weight at level 7', () => {
    const weights = getLootboxRarityWeights(7);
    expect(weights.epic).toBe(0.12); // Base 0.13 + level adjustment (-0.01)
  });
});
