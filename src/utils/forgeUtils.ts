import { Character } from '../types/Character';
import { PixelItemAsset, ItemRarity } from '../types/Item';
import {
  ESSENCE_YIELD,
  FUSION_COST,
  FUSION_INPUT_COUNT,
  UPGRADE_BASE_COST,
  UPGRADE_COST_SCALING,
  MAX_UPGRADE_LEVEL,
  LUCKY_PROC_CHANCE,
  SALVAGE_JACKPOT_RATE,
  SALVAGE_JACKPOT_MEGA_RATE,
  SALVAGE_SURGE_JACKPOT_RATE,
  SALVAGE_SURGE_MEGA_RATE,
} from '../data/forgeConstants';
import { getWeekendSurgeModifiers } from '../data/events';
import { RARITY_RANK } from './lootboxUtils';
import type { ParticleSystem } from './particleSystem';

export type SalvageJackpotResult = {
  multiplier: 1 | 2 | 10;
  isJackpot: boolean;
};

const getUpgradeCostMultiplier = (date: Date): number =>
  getWeekendSurgeModifiers(date).upgradeCostMultiplier;

const getSalvageYieldMultiplier = (date: Date): number =>
  getWeekendSurgeModifiers(date).salvageYieldMultiplier;

const getBaseUpgradeCost = (level: number): number =>
  UPGRADE_BASE_COST + level * UPGRADE_COST_SCALING;

const getUpgradeCostForLevel = (level: number, date: Date = new Date()): number =>
  getBaseUpgradeCost(level) * getUpgradeCostMultiplier(date);

export const rollSalvageJackpot = (
  rng: () => number = Math.random,
  isSurgeActive = false,
): SalvageJackpotResult => {
  const megaRate = isSurgeActive ? SALVAGE_SURGE_MEGA_RATE : SALVAGE_JACKPOT_MEGA_RATE;
  const jackpotRate = isSurgeActive ? SALVAGE_SURGE_JACKPOT_RATE : SALVAGE_JACKPOT_RATE;
  const roll = rng();
  if (roll < megaRate) return { multiplier: 10, isJackpot: true };
  if (roll < megaRate + jackpotRate) return { multiplier: 2, isJackpot: true };
  return { multiplier: 1, isJackpot: false };
};

export const getSalvageYieldWithSurge = (
  item: PixelItemAsset,
  rng: () => number = Math.random,
  isSurgeActive = false,
  date: Date = new Date(),
): { essenceYield: number; multiplier: 1 | 2 | 10; isJackpot: boolean } => {
  const base = ESSENCE_YIELD[item.rarity];
  const { multiplier, isJackpot } = rollSalvageJackpot(rng, isSurgeActive);
  const essenceYield = base * multiplier * getSalvageYieldMultiplier(date);
  return { essenceYield, multiplier, isJackpot };
};

export const triggerSalvageJackpotCelebration = (
  system: ParticleSystem,
  x: number,
  y: number,
  isJackpot: boolean,
): void => {
  if (!isJackpot) return;
  system.emit('spark_burst', x, y, 12);
  system.emit('confetti', x, y, 8);
};

// ─── Essence Helpers ───────────────────────────────────────────────────────

/**
 * Returns the essence yield for a given item based on its rarity.
 */
export const getEssenceYield = (item: PixelItemAsset): number => {
  return ESSENCE_YIELD[item.rarity];
};

/**
 * Returns the total essence yield from multiple items.
 */
export const salvageItems = (
  items: PixelItemAsset[],
  rng?: () => number,
  isSurgeActive: boolean = false,
  date: Date = new Date(),
): number => {
  const forgeMultiplier = getSalvageYieldMultiplier(date);
  return items.reduce((total, item) => {
    const base = getEssenceYield(item);
    if (!rng) return total + base * forgeMultiplier;
    const { multiplier } = rollSalvageJackpot(rng, isSurgeActive);
    return total + base * multiplier * forgeMultiplier;
  }, 0);
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Returns the upgrade level of an item in the character's inventory.
 */
export const getItemUpgradeLevel = (itemId: string, character: Character): number => {
  return character.itemUpgrades?.[itemId] ?? 0;
};

/**
 * Checks if an item can be salvaged:
 * - Item is in the character's inventory
 * - Item is not currently equipped
 */
export const canSalvageItem = (itemId: string, character: Character): boolean => {
  const inventory = character.inventory ?? [];
  if (!inventory.includes(itemId)) {
    return false;
  }

  // Check if item is equipped in any slot
  const equipped = character.equippedItems;
  if (equipped) {
    if (equipped.weapon === itemId || equipped.armor === itemId || equipped.accessory === itemId) {
      return false;
    }
  }

  return true;
};

// ─── Salvage ───────────────────────────────────────────────────────────────

/**
 * Salvages an item from the character's inventory, removing it and adding
 * essence to the character. Returns a new Character object (does not mutate).
 * If the item is not in inventory, not found in allItems, or is equipped,
 * returns the character unchanged.
 */
export const salvageItem = (
  itemId: string,
  character: Character,
  allItems: PixelItemAsset[],
  rng?: () => number,
  isSurgeActive: boolean = false,
  date: Date = new Date(),
): Character => {
  if (!canSalvageItem(itemId, character)) {
    return character;
  }

  const item = allItems.find((i) => i.id === itemId);
  if (!item) {
    return character;
  }

  const currentEssence = character.essence ?? 0;
  const jackpot = rng ? rollSalvageJackpot(rng, isSurgeActive) : { multiplier: 1 as const, isJackpot: false };
  const essenceGain =
    getEssenceYield(item) * jackpot.multiplier * getSalvageYieldMultiplier(date);
  const newInventory = (character.inventory ?? []).filter((id) => id !== itemId);
  const newEssence = currentEssence + essenceGain;

  const next: Character & { forgeStats?: { jackpotCount?: number } } = {
    ...character,
    inventory: newInventory,
    essence: newEssence,
  };

  if (jackpot.isJackpot) {
    const anyChar = character as unknown as { forgeStats?: { jackpotCount?: number } };
    if (anyChar.forgeStats) {
      const prev = anyChar.forgeStats;
      (next as unknown as { forgeStats: { jackpotCount: number } }).forgeStats = {
        ...prev,
        jackpotCount: (prev.jackpotCount ?? 0) + 1,
      } as unknown as { jackpotCount: number };
    }
  }

  return next as Character;
};

// ─── Fusion ────────────────────────────────────────────────────────────────

/**
 * Checks if the given items can be fused:
 * - Exactly 3 items
 * - All same rarity
 * - All items are in the character's inventory
 * - Character has enough essence for the fusion cost
 * - Rarity is not legendary (no higher tier)
 */
export const canFuse = (items: PixelItemAsset[], character: Character): boolean => {
  if (items.length !== FUSION_INPUT_COUNT) {
    return false;
  }

  const firstRarity = items[0].rarity;
  if (firstRarity === 'legendary') {
    return false;
  }

  // All items must be the same rarity
  if (!items.every((item) => item.rarity === firstRarity)) {
    return false;
  }

  // All items must be in the character's inventory (count duplicates)
  const inventory = character.inventory ?? [];
  const itemCounts = new Map<string, number>();
  for (const id of inventory) {
    itemCounts.set(id, (itemCounts.get(id) || 0) + 1);
  }
  for (const item of items) {
    const count = itemCounts.get(item.id) ?? 0;
    if (count <= 0) return false;
    itemCounts.set(item.id, count - 1);
  }

  // Must have enough essence
  const cost = FUSION_COST[firstRarity];
  if ((character.essence ?? 0) < cost) {
    return false;
  }

  return true;
};

/**
 * Returns the ItemRarity for a given rank.
 */
const rarityFromRank = (rank: number): ItemRarity | null => {
  const entries = Object.entries(RARITY_RANK) as [ItemRarity, number][];
  for (const [rarity, r] of entries) {
    if (r === rank) return rarity;
  }
  return null;
};

/**
 * Performs fusion on 3 items of the same rarity.
 *
 * @param items - The 3 items being fused (all same rarity)
 * @param character - The current character state
 * @param pool - All items in the game (used to pick the result)
 * @param rng - Optional RNG function (defaults to Math.random)
 * @returns The result item (or null if no items of target rarity exist in pool)
 *          and the updated character.
 */
export const performFusion = (
  items: PixelItemAsset[],
  character: Character,
  pool: PixelItemAsset[],
  rng: () => number = Math.random
): { result: PixelItemAsset | null; updatedChar: Character } => {
  if (!canFuse(items, character)) {
    return { result: null, updatedChar: character };
  }

  const baseRarity = items[0].rarity;
  const cost = FUSION_COST[baseRarity];
  const baseRank = RARITY_RANK[baseRarity];

  // Determine target rank (lucky proc gives +2 instead of +1)
  const lucky = rng() < LUCKY_PROC_CHANCE;
  const targetRank = lucky ? baseRank + 2 : baseRank + 1;

  const targetRarity = rarityFromRank(targetRank);

  // If no valid target rarity (shouldn't happen since legendary is blocked by canFuse)
  if (!targetRarity) {
    // Fallback: give one rank up
    const fallbackRank = baseRank + 1;
    const fallbackRarity = rarityFromRank(fallbackRank);
    if (!fallbackRarity) {
      return { result: null, updatedChar: character };
    }
  }

  const finalTargetRarity = rarityFromRank(targetRank) ?? rarityFromRank(baseRank + 1)!;

  // Find eligible items in the pool
  const eligible = pool.filter((item) => item.rarity === finalTargetRarity);
  const resultItem = eligible.length > 0
    ? eligible[Math.floor(rng() * eligible.length)]
    : null;

  // Remove the 3 input items from inventory (handle duplicate IDs)
  const removalCounts = new Map<string, number>();
  for (const item of items) {
    removalCounts.set(item.id, (removalCounts.get(item.id) || 0) + 1);
  }
  const newInventory = [...(character.inventory ?? [])];
  for (let i = newInventory.length - 1; i >= 0; i--) {
    const id = newInventory[i];
    const count = removalCounts.get(id);
    if (count && count > 0) {
      newInventory.splice(i, 1);
      removalCounts.set(id, count - 1);
    }
  }

  // Add result item to inventory if found
  const finalInventory = resultItem ? [...newInventory, resultItem.id] : newInventory;

  // Deduct essence cost
  const currentEssence = character.essence ?? 0;
  const newEssence = currentEssence - cost;

  return {
    result: resultItem,
    updatedChar: {
      ...character,
      inventory: finalInventory,
      essence: newEssence,
    },
  };
};

// ─── Fusion Lucky Proc ─────────────────────────────────────────────────────

/**
 * Checks if a fusion lucky proc should trigger (10% chance).
 * When lucky, fusion skips one rarity tier.
 *
 * @param rng - Optional RNG function (defaults to Math.random)
 */
export const isFusionLucky = (rng: () => number = Math.random): boolean => {
  return rng() < LUCKY_PROC_CHANCE;
};

// ─── Upgrade ───────────────────────────────────────────────────────────────

/**
 * Calculates the essence cost to upgrade an item.
 * Cost scales with the item's current upgrade level.
 *
 * @param _item - The item being upgraded (used for potential future rarity-based scaling)
 * @param level - The current upgrade level of the item (default: 0)
 * @returns The essence cost for the upgrade attempt
 */
export const getUpgradeCost = (
  _item: PixelItemAsset,
  level: number = 0,
  date: Date = new Date(),
): number => {
  return getUpgradeCostForLevel(level, date);
};

/**
 * Checks if an item can be upgraded:
 * - Item is in the character's inventory OR currently equipped
 * - Character has enough essence (uses dynamic cost based on current upgrade level)
 * - Item is not already at max upgrade level
 */
export const canUpgrade = (
  itemId: string,
  character: Character,
  date: Date = new Date(),
): boolean => {
  const inventory = character.inventory ?? [];
  const equipped = character.equippedItems ?? { weapon: null, armor: null, accessory: null };
  const isEquipped = Object.values(equipped).includes(itemId);
  if (!inventory.includes(itemId) && !isEquipped) {
    return false;
  }

  const currentLevel = character.itemUpgrades?.[itemId] ?? 0;
  if (currentLevel >= MAX_UPGRADE_LEVEL) {
    return false;
  }

  const cost = getUpgradeCostForLevel(currentLevel, date);
  if ((character.essence ?? 0) < cost) {
    return false;
  }

  return true;
};

/**
 * Performs an upgrade on an item, incrementing its upgrade level by 1 and
 * consuming essence. Returns a new Character object (does not mutate).
 * Uses dynamic upgrade cost based on current upgrade level.
 */
export const performUpgrade = (
  itemId: string,
  character: Character,
  date: Date = new Date(),
): Character => {
  if (!canUpgrade(itemId, character, date)) {
    return character;
  }

  const currentUpgrades = character.itemUpgrades ?? {};
  const currentLevel = currentUpgrades[itemId] ?? 0;

  const cost = getUpgradeCostForLevel(currentLevel, date);

  return {
    ...character,
    itemUpgrades: {
      ...currentUpgrades,
      [itemId]: currentLevel + 1,
    },
    essence: (character.essence ?? 0) - cost,
  };
};
