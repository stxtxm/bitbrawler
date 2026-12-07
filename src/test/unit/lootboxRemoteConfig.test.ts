import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { supabase } from '../../config/supabase';
import { clearCacheForTesting, refreshRemoteConfig, setCacheForTesting } from '../../config/remoteConfig';
import { ITEM_ASSETS } from '../../data/itemAssets';
import { getLootboxRarityWeights, LOOTBOX_RARITY_WEIGHTS, rollLootbox } from '../../utils/lootboxUtils';
import { mulberry32 } from '../../utils/randomUtils';

vi.mock('../../config/supabase');

const mockSupabase = vi.mocked(supabase);

const sumWeights = (weights: Record<string, number>): number =>
  Object.values(weights).reduce((sum, weight) => sum + weight, 0);

describe('LOOTBOX.EPIC_WEIGHT remote config', () => {
  beforeEach(() => {
    clearCacheForTesting();
    vi.clearAllMocks();
  });

  afterEach(() => {
    clearCacheForTesting();
    vi.restoreAllMocks();
  });

  it('keeps the local weights when no remote config is loaded', () => {
    expect(getLootboxRarityWeights(1).epic).toBe(LOOTBOX_RARITY_WEIGHTS.epic);
    expect(getLootboxRarityWeights(10).epic).toBe(0.14);
  });

  it('applies the remote epic override to the roll weights', () => {
    setCacheForTesting({ 'LOOTBOX.EPIC_WEIGHT': 0.5 });

    expect(getLootboxRarityWeights(1).epic).toBe(0.5);
    expect(getLootboxRarityWeights(10).epic).toBe(0.5);
  });

  it('renormalizes the other weights so the total is 1 when the override overflows', () => {
    setCacheForTesting({ 'LOOTBOX.EPIC_WEIGHT': 0.5 });

    expect(sumWeights(getLootboxRarityWeights(1))).toBeCloseTo(1, 10);
    expect(sumWeights(getLootboxRarityWeights(10))).toBeCloseTo(1, 10);
  });

  it('does not renormalize when the override keeps the total at or below 1', () => {
    setCacheForTesting({ 'LOOTBOX.EPIC_WEIGHT': 0.05 });

    const weights = getLootboxRarityWeights(1);
    expect(weights.epic).toBe(0.05);
    expect(weights.common).toBe(LOOTBOX_RARITY_WEIGHTS.common);
  });

  it('changes the rarity picked by the same roll when the epic override is applied', () => {
    const rng = () => 0.5;
    const withoutOverride = rollLootbox(ITEM_ASSETS, { rng, level: 10 });

    setCacheForTesting({ 'LOOTBOX.EPIC_WEIGHT': 0.5 });
    const withOverride = rollLootbox(ITEM_ASSETS, { rng, level: 10 });

    expect(withoutOverride.item).not.toBeNull();
    expect(withoutOverride.item?.rarity).not.toBe('epic');
    expect(withOverride.item?.rarity).toBe('epic');
  });

  it('is deterministic for the same seed and the same remote config', () => {
    setCacheForTesting({ 'LOOTBOX.EPIC_WEIGHT': 0.3 });

    const roll = () => rollLootbox(ITEM_ASSETS, { rng: mulberry32(42), level: 10 }).item?.id;

    expect(roll()).toBe(roll());
  });

  it('falls back to the local weights when the remote load hits a network error', async () => {
    mockSupabase.from.mockImplementation(() => {
      throw new Error('network down');
    });

    await refreshRemoteConfig();

    expect(getLootboxRarityWeights(1).epic).toBe(LOOTBOX_RARITY_WEIGHTS.epic);
    expect(getLootboxRarityWeights(10).epic).toBe(0.14);
  });
});
