import { Character } from '../types/Character';
import type { ItemRarity, ItemSlot, PixelItemAsset } from '../types/Item';
import type { ShopTierPriceBounds } from '../data/shopConstants';
import * as shopConstants from '../data/shopConstants';
import { rollSimpleLootbox } from './lootboxUtils';
import {
  consumeFreeReroll,
  getFreeRerolls,
  getLockedOffer,
  isOfferPurchased,
  isRerollUsed,
  loadShopPurchases,
  saveShopPurchases,
} from './shopStorage';

const {
  SHOP_OFFERS,
  SHOP_BUNDLES,
  SHOP_TIER_ORDER,
  SHOP_TIER_PRICE_BOUNDS,
  REROLL_COST,
  EPIC_UNLOCK_LEVEL,
  WELCOME_OFFER_INDEX,
  WELCOME_OFFER_MAX_LEVEL,
  SHOP_OFFER_COUNT,
  applyPriceMultiplier,
  getShopPrice,
} = shopConstants;

export type { ShopTierPriceBounds } from '../data/shopConstants';

export type ShopTierId = 'novice' | 'adventurer' | 'veteran';

export interface ShopTier {
  id: ShopTierId;
  label: string;
  minLevel: number;
  maxLevel: number | null;
  offerPool?: unknown;
}

interface RawShopTier {
  id?: string;
  label?: string;
  minLevel?: number;
  maxLevel?: number | null;
  offerPool?: unknown;
  // Forme actuelle (shopConstants.SHOP_TIERS) : bornes imbriquées.
  levelRange?: { min?: number; max?: number | null };
  offerPools?: unknown;
}

interface ShopTiersModule {
  SHOP_TIERS?: RawShopTier[];
}

interface TierOfferConfig {
  specialIndices: number[];
  rarityFocus: ItemRarity[];
}

const FALLBACK_TIERS: ShopTier[] = [
  { id: 'novice', label: 'Novice', minLevel: 1, maxLevel: 10 },
  { id: 'adventurer', label: 'Adventurer', minLevel: 11, maxLevel: 30 },
  { id: 'veteran', label: 'Veteran', minLevel: 31, maxLevel: null },
];

const TIER_OFFER_CONFIG: Record<ShopTierId, TierOfferConfig> = {
  novice: {
    specialIndices: [WELCOME_OFFER_INDEX, 0],
    rarityFocus: ['common', 'uncommon', 'rare', 'epic'],
  },
  adventurer: {
    specialIndices: [1, 3],
    rarityFocus: ['uncommon', 'rare', 'epic'],
  },
  veteran: {
    specialIndices: [3],
    rarityFocus: ['rare', 'epic'],
  },
};

const RARITY_RANK: Record<ItemRarity, number> = {
  common: 0,
  uncommon: 1,
  rare: 2,
  epic: 3,
  legendary: 4,
};

export interface ShopItemGap {
  item: PixelItemAsset;
  slot: ItemSlot;
  reason: 'empty-slot' | 'upgrade' | 'missing';
  score: number;
}

function isShopTierId(value: string | undefined, minLevel: number): ShopTierId {
  if (value === 'novice' || value === 'adventurer' || value === 'veteran') return value;
  return minLevel >= 31 ? 'veteran' : minLevel >= 11 ? 'adventurer' : 'novice';
}

function getShopTiers(): ShopTier[] {
  const raw = (shopConstants as unknown as ShopTiersModule).SHOP_TIERS;
  if (!Array.isArray(raw) || raw.length === 0) return FALLBACK_TIERS;

  const normalized: ShopTier[] = raw
    .flatMap((tier): ShopTier[] => {
      // Forme plate historique (minLevel direct) ou forme actuelle
      // (levelRange imbriqué, offerPools) : normaliser vers la forme plate.
      const minLevel = typeof tier?.minLevel === 'number' && Number.isFinite(tier.minLevel)
        ? tier.minLevel
        : typeof tier?.levelRange?.min === 'number' && Number.isFinite(tier.levelRange.min)
          ? tier.levelRange.min
          : null;
      if (minLevel === null) return [];
      const maxLevel = typeof tier.maxLevel === 'number' && Number.isFinite(tier.maxLevel)
        ? tier.maxLevel
        : typeof tier.levelRange?.max === 'number' && Number.isFinite(tier.levelRange.max)
          ? tier.levelRange.max
          : null;
      const id = isShopTierId(tier.id, minLevel);
      return [{
        id,
        label: typeof tier.label === 'string' && tier.label.length > 0
          ? tier.label
          : id.charAt(0).toUpperCase() + id.slice(1),
        minLevel,
        maxLevel,
        offerPool: tier.offerPool ?? tier.offerPools,
      }];
    })
    .sort((a, b) => a.minLevel - b.minLevel);

  return normalized.length > 0 ? normalized : FALLBACK_TIERS;
}

export function getPlayerTier(level: number): ShopTier {
  const safeLevel = Number.isFinite(level) ? Math.max(1, Math.floor(level)) : 1;
  const tiers = getShopTiers();
  return tiers.find(
    (tier) => safeLevel >= tier.minLevel && (tier.maxLevel === null || safeLevel <= tier.maxLevel),
  ) ?? tiers[tiers.length - 1];
}

export function getNextShopTier(level: number): ShopTier | null {
  const tiers = getShopTiers();
  const current = getPlayerTier(level);
  return tiers.find((tier) => tier.minLevel > current.minLevel) ?? null;
}

function getTierPreferredItemIds(tier: ShopTier): Set<string> {
  if (!Array.isArray(tier.offerPool)) return new Set();
  return new Set(tier.offerPool.filter((entry): entry is string => typeof entry === 'string'));
}

function getTierConfigIndices(tier: ShopTier): number[] {
  if (!Array.isArray(tier.offerPool)) return [];
  return tier.offerPool.filter(
    (entry): entry is number =>
      typeof entry === 'number' && Number.isInteger(entry) && entry >= 0 && entry < SHOP_OFFER_COUNT,
  );
}

export function getTierOfferPool(
  character: Character,
  items: PixelItemAsset[],
): PixelItemAsset[] {
  const charLevel = character.level ?? 1;
  const tier = getPlayerTier(charLevel);
  const config = TIER_OFFER_CONFIG[tier.id];
  const epicLocked = charLevel < EPIC_UNLOCK_LEVEL;
  const preferredIds = getTierPreferredItemIds(tier);

  const eligible = items.filter(
    (item) => item.requiredLevel <= charLevel
      && item.rarity !== 'legendary'
      && (!epicLocked || item.rarity !== 'epic'),
  );
  const focused = eligible.filter((item) => config.rarityFocus.includes(item.rarity));
  const base = focused.length > 0 ? focused : eligible;

  return preferredIds.size > 0
    ? [...base.filter((item) => preferredIds.has(item.id)), ...base.filter((item) => !preferredIds.has(item.id))]
    : base;
}

function getItemPower(item: PixelItemAsset): number {
  return Object.values(item.stats).reduce((sum, value) => sum + (value ?? 0), 0);
}

export function analyzeInventoryGaps(
  character: Character,
  items: PixelItemAsset[],
  pool?: PixelItemAsset[],
): ShopItemGap[] {
  const candidates = pool ?? getTierOfferPool(character, items);
  const owned = new Set(character.inventory ?? []);
  const equipped = character.equippedItems;

  const equippedById = new Map<string, PixelItemAsset>();
  for (const item of items) equippedById.set(item.id, item);

  const ownedCounts = new Map<ItemSlot, number>();
  for (const item of items) {
    if (owned.has(item.id)) {
      ownedCounts.set(item.slot, (ownedCounts.get(item.slot) ?? 0) + 1);
    }
  }

  return candidates
    .map((item) => {
      const equippedId = equipped?.[item.slot];
      const equippedItem = equippedId ? equippedById.get(equippedId) : undefined;
      const ownedInSlot = ownedCounts.get(item.slot) ?? 0;
      const hasSlotCoverage = Boolean(equippedId) || ownedInSlot > 0;

      let reason: ShopItemGap['reason'] = 'missing';
      let base = 0;
      if (!hasSlotCoverage) {
        reason = 'empty-slot';
        base = 100;
      } else if (!equippedItem && ownedInSlot > 0) {
        reason = 'empty-slot';
        base = 40;
      } else if (equippedItem && (
        RARITY_RANK[item.rarity] > RARITY_RANK[equippedItem.rarity]
        || getItemPower(item) > getItemPower(equippedItem)
      )) {
        reason = 'upgrade';
        base = 30;
      }

      const score = base
        + (owned.has(item.id) ? -100 : 20)
        + Math.floor(item.requiredLevel / 5)
        + RARITY_RANK[item.rarity] * 2;

      return { item, slot: item.slot, reason, score };
    })
    .sort((a, b) => b.score - a.score || a.item.id.localeCompare(b.item.id));
}

export interface ShopOffer {
  index: number;
  type: 'item' | 'lootbox';
  price: number;
  label: string;
  item: { id: string; name: string; rarity: string } | null;
}

/**
 * Label + price of a purchased offer, keyed by CONFIG index.
 *
 * `ShopOffer.index` is the config index, not the array position: the daily
 * list puts the eager-epic offer (config 3, 88 💎) at position 1 above
 * level 10. Indexing the array there recorded price 0 for the most expensive
 * offer, which corrupted the telemetry `purchases.avgPrice` metric (#1230).
 */
export function getShopOfferPurchaseInfo(index: number): { label: string; price: number } | null {
  const config = SHOP_OFFERS[index];
  return config ? { label: config.label, price: getShopPrice(index) } : null;
}

/**
 * Simple seeded PRNG (mulberry32).
 */
function seededRandom(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministic seed for a given date and character id.
 */
function getDailySeed(charId: string, dateStr: string): number {
  let hash = 0;
  const str = `${charId}-${dateStr}`;
  for (let i = 0; i < str.length; i++) {
    const chr = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + chr;
    hash |= 0;
  }
  return Math.abs(hash);
}

/**
 * Pick a random item from a filtered pool using seeded RNG.
 */
function pickItem(pool: PixelItemAsset[], rng: () => number): PixelItemAsset | null {
  if (pool.length === 0) return null;
  return pool[Math.floor(rng() * pool.length)];
}

function pickGapPrioritized(
  source: PixelItemAsset[],
  gaps: ShopItemGap[],
  rand: () => number,
): PixelItemAsset | null {
  const scores = new Map(gaps.map((gap) => [gap.item.id, gap.score]));
  const ranked = source
    .filter((item) => (scores.get(item.id) ?? -Infinity) > 0)
    .sort((a, b) => (scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0) || a.id.localeCompare(b.id));

  return pickItem(ranked.length > 0 ? ranked.slice(0, 6) : source, rand);
}

/**
 * Generate a single shop offer from a given config index, reusing the helper.
 */
function buildOffer(
  configIndex: number,
  character: Character,
  items: PixelItemAsset[],
  rand: () => number,
  gaps: ShopItemGap[] = [],
  tierPool?: PixelItemAsset[],
): ShopOffer {
  const config = SHOP_OFFERS[configIndex];
  if (config.type === 'lootbox') {
    return {
      index: configIndex,
      type: 'lootbox' as const,
      price: getShopPrice(configIndex),
      label: config.label,
      item: null,
    };
  }

  const charLevel = character.level ?? 1;
  const epicLocked = charLevel < EPIC_UNLOCK_LEVEL;
  const sourcePool = tierPool ?? getTierOfferPool(character, items);

  const pool = sourcePool.filter(
    (item) => item.requiredLevel <= charLevel
      && item.rarity !== 'legendary'
      && (!epicLocked || item.rarity !== 'epic')
      && (!config.rarityPool || config.rarityPool.includes(item.rarity)),
  );

  const owned = new Set(character.inventory ?? []);
  const fresh = pool.filter((item) => !owned.has(item.id));
  const source = fresh.length > 0 ? fresh : pool;
  const picked = pickGapPrioritized(source, gaps, rand);

  return {
    index: configIndex,
    type: 'item' as const,
    price: getShopPrice(configIndex),
    label: config.label,
    item: picked ? { id: picked.id, name: picked.name, rarity: picked.rarity } : null,
  };
}

function selectSpecialIndex(character: Character, rand: () => number): number {
  const charLevel = character.level ?? 1;
  const tier = getPlayerTier(charLevel);
  const welcomeEligible = charLevel <= WELCOME_OFFER_MAX_LEVEL
    && (character.essence ?? 0) < getShopPrice(0);

  let indices = welcomeEligible && tier.id === 'novice'
    ? [WELCOME_OFFER_INDEX]
    : TIER_OFFER_CONFIG[tier.id].specialIndices.filter(
      (index) => index !== 3 || charLevel >= EPIC_UNLOCK_LEVEL,
    );
  const poolIndices = getTierConfigIndices(tier);
  if (poolIndices.length > 0) {
    const restricted = indices.filter((index) => poolIndices.includes(index));
    if (restricted.length > 0) indices = restricted;
  }

  return indices[Math.floor(rand() * indices.length)] ?? indices[0] ?? 0;
}

/**
 * Progression-based daily special for the player's tier.
 * Always keyed by config index so telemetry/price lookups stay exact (#1230).
 */
export function getDailyShopSpecial(
  character: Character,
  items: PixelItemAsset[],
  dateStr?: string,
  rng?: () => number,
): ShopOffer {
  const today = dateStr ?? new Date().toISOString().slice(0, 10);
  const charId = character.id ?? character.seed;
  const rand = rng ?? seededRandom(getDailySeed(charId, `${today}-special`));
  const tierPool = getTierOfferPool(character, items);
  const gaps = analyzeInventoryGaps(character, items, tierPool);
  const configIndex = selectSpecialIndex(character, rand);

  return buildOffer(configIndex, character, items, rand, gaps, tierPool);
}

/**
 * Array of length 3 (one per offer) — same day + same char = same offers.
 * Offers are deterministic per day (seeded by char id + date).
 * Guarantees exactly 1 epic-rarity item among the 3 daily offers:
 * - If Pièce rare (index 1) naturally rolls epic, the 3 standard offers are used.
 * - Otherwise, Pièce rare is replaced by Objet épique (index 3, epic-only).
 */
export function getShopOffers(
  character: Character,
  items: PixelItemAsset[],
  dateStr?: string,
  rng?: () => number,
): ShopOffer[] {
  const daily = buildDailyOffers(character, items, dateStr, rng);
  return mergeLockedOffer(daily, getLockedOffer(character.id ?? character.seed));
}

function buildDailyOffers(
  character: Character,
  items: PixelItemAsset[],
  dateStr?: string,
  rng?: () => number,
): ShopOffer[] {
  const today = dateStr ?? new Date().toISOString().slice(0, 10);
  const seed = getDailySeed(character.id ?? character.seed, today);
  const rand = rng ?? seededRandom(seed);
  const tierPool = getTierOfferPool(character, items);
  const gaps = analyzeInventoryGaps(character, items, tierPool);

  // Build the first 3 standard offers (config indices 0, 1, 2)
  const standardOffers: ShopOffer[] = [0, 1, 2].map((i) =>
    buildOffer(i, character, items, rand, gaps, tierPool),
  );

  const welcomeEligible = (character.level ?? 1) <= WELCOME_OFFER_MAX_LEVEL
    && (character.essence ?? 0) < getShopPrice(0);
  if (welcomeEligible) {
    standardOffers[0] = buildOffer(WELCOME_OFFER_INDEX, character, items, rand, gaps, tierPool);
  }

  // Check if any item offer among the standard 3 is epic
  const hasNaturalEpic = standardOffers.some(
    (o) => o.type === 'item' && o.item?.rarity === 'epic',
  );

  if (hasNaturalEpic) {
    return standardOffers;
  }

  // Epic guarantee is a mid-game perk (issue #726): below EPIC_UNLOCK_LEVEL
  // no epic is forced — low-level offers stay common/rare.
  if ((character.level ?? 1) < EPIC_UNLOCK_LEVEL) {
    return standardOffers;
  }

  // No epic found — replace the second offer (Pièce rare, index 1) with Objet épique (index 3)
  const epicOffer = buildOffer(3, character, items, rand, gaps, tierPool);
  return [standardOffers[0], epicOffer, standardOffers[2]];
}

export function mergeLockedOffer(offers: ShopOffer[], locked: ShopOffer | null): ShopOffer[] {
  if (!locked) return offers;
  const slot = offers.findIndex((offer) => offer.index === locked.index);
  const withoutLocked = offers.filter((offer) => offer.index !== locked.index);
  if (slot === -1) return [...withoutLocked, locked];
  return [...withoutLocked.slice(0, slot), locked, ...withoutLocked.slice(slot)];
}

/**
 * Check if character has enough essence for a given offer.
 */
export function canBuyOffer(index: number, character: Character): boolean {
  const config = SHOP_OFFERS[index];
  if (!config) return false;
  return (character.essence ?? 0) >= getShopPrice(index);
}

/**
 * Check if an offer has already been purchased today (persisted in localStorage).
 */
export function isOfferSoldOut(
  index: number,
  character: Character,
  dateStr?: string,
): boolean {
  return isOfferPurchased(character.id ?? character.seed, index, dateStr);
}

/**
 * Ensure today's purchase slots exist (no-op with localStorage-backed storage).
 */
export function resetDailyPurchases(
  character: Character,
  _dateStr?: string,
): Character {
  // No-op: purchases stored in localStorage separately.
  // Only ensure the local storage entry exists for today.
  const today = _dateStr ?? new Date().toISOString().slice(0, 10);
  const charId = character.id ?? character.seed;
  const purchases = loadShopPurchases(charId);
  if (!purchases[today]) {
    purchases[today] = Array.from({ length: SHOP_OFFER_COUNT }, () => false);
    saveShopPurchases(charId, purchases);
  }
  return character;
}

/**
 * Result of a successful shop purchase: the updated character plus the item
 * that was granted (the lootbox roll for a Coffre mystère, the offer item for
 * a direct item offer). The UI needs `grantedItem` to reveal what the player
 * actually received.
 */
export interface ShopPurchase {
  character: Character;
  grantedItem: PixelItemAsset | null;
}

/**
 * Purchase a shop offer.
 * Returns the updated character + granted item, or null if not possible.
 */
export function buyShopOffer(
  index: number,
  character: Character,
  items: PixelItemAsset[],
  dateStr?: string,
  rng?: () => number,
): ShopPurchase | null {
  if (!canBuyOffer(index, character)) return null;
  if (isOfferSoldOut(index, character, dateStr)) return null;

  const today = dateStr ?? new Date().toISOString().slice(0, 10);
  const offer = SHOP_OFFERS[index];
  if (!offer) return null;

  const cost = getShopPrice(index);
  const newEssence = (character.essence ?? 0) - cost;

  let newInventory: string[];
  let grantedItem: PixelItemAsset | null;
  if (offer.type === 'lootbox') {
    const rolled = rollSimpleLootbox(items, character.level, rng);
    if (!rolled) return null;
    grantedItem = rolled;
    newInventory = [...(character.inventory ?? []), rolled.id];
  } else {
    const offers = getShopOffers(character, items, today, rng);
    const shopItem = offers.find(o => o.index === index)?.item;
    if (!shopItem) return null;
    grantedItem = items.find(a => a.id === shopItem.id) ?? null;
    newInventory = [...(character.inventory ?? []), shopItem.id];
  }

  // NOTE: the sold-out mark is written by the CALLER after the DB write
  // succeeds (GameContext) — marking here showed SOLD while essence/inventory
  // were never persisted on transient failures.

  return {
    character: {
      ...character,
      essence: newEssence,
      inventory: newInventory,
    } as Character,
    grantedItem,
  };
}

export interface ShopRerollResult {
  character: Character;
  offers: ShopOffer[];
  usedFreeReroll: boolean;
}

/**
 * Reroll today's shop offers for 10 essence, unless a free reroll is available.
 * Returns the updated character and new offers, or null.
 */
export function rerollShopOffers(
  character: Character,
  items: PixelItemAsset[],
  dateStr?: string,
): ShopRerollResult | null {
  const today = dateStr ?? new Date().toISOString().slice(0, 10);
  const charId = character.id ?? character.seed;

  if (isRerollUsed(charId, today)) return null;

  const hasFreeReroll = getFreeRerolls(charId, today) > 0;
  if (!hasFreeReroll && (character.essence ?? 0) < REROLL_COST) return null;

  const rerollSeed = getDailySeed(charId, `${today}-reroll`);
  const rand = seededRandom(rerollSeed);
  const tierPool = getTierOfferPool(character, items);
  const gaps = analyzeInventoryGaps(character, items, tierPool);

  const rerolled: ShopOffer[] = [0, 1, 2, 3].map((index) =>
    buildOffer(index, character, items, rand, gaps, tierPool),
  );

  const newEssence = hasFreeReroll ? (character.essence ?? 0) : (character.essence ?? 0) - REROLL_COST;

  return {
    character: {
      ...character,
      essence: newEssence,
    } as Character,
    offers: mergeLockedOffer(rerolled, getLockedOffer(charId)),
    usedFreeReroll: hasFreeReroll,
  };
}

export function consumeShopRerollCredit(characterId: string, dateStr?: string): boolean {
  const today = dateStr ?? new Date().toISOString().slice(0, 10);
  if (consumeFreeReroll(characterId, today)) return true;
  return false;
}

export interface ShopBundleOffer {
  id: string;
  label: string;
  tier: ShopTierId;
  price: number;
  discount: number;
  itemCount: number;
  items: PixelItemAsset[];
}

export interface StarterPackOffer {
  id: string;
  label: string;
  price: number;
  items: PixelItemAsset[];
  guaranteedSlots: ItemSlot[];
}

export function getShopPriceTier(level: number): ShopTierPriceBounds {
  const safeLevel = Math.max(1, Math.floor(level || 1));
  for (const tierId of SHOP_TIER_ORDER) {
    const bounds = SHOP_TIER_PRICE_BOUNDS[tierId];
    if (safeLevel >= bounds.minLevel && (bounds.maxLevel === null || safeLevel <= bounds.maxLevel)) {
      return bounds;
    }
  }
  return SHOP_TIER_PRICE_BOUNDS.veteran;
}

function clampToTierBounds(price: number, bounds: ShopTierPriceBounds): number {
  return Math.max(bounds.minPrice, Math.min(bounds.maxPrice, Math.max(1, price)));
}

function getRawDynamicPrice(index: number, character: Character): number {
  const config = SHOP_OFFERS[index];
  if (!config) throw new Error(`Invalid shop offer index: ${index}`);

  const level = Math.max(1, character.level ?? 1);
  const essence = Math.max(0, character.essence ?? 0);
  const bounds = getShopPriceTier(level);
  const levelFactor = 1 + (level - bounds.minLevel) * bounds.levelScale;
  const essenceDiscount = bounds.essenceScale > 0
    ? Math.min(bounds.essenceScale, (essence / 500) * bounds.essenceScale)
    : 0;
  const scaled = Math.round(config.price * levelFactor * (1 - essenceDiscount));
  return clampToTierBounds(scaled, bounds);
}

export function getDynamicShopPrice(index: number, character: Character): number {
  const bounds = getShopPriceTier(character.level ?? 1);
  return clampToTierBounds(applyPriceMultiplier(getRawDynamicPrice(index, character)), bounds);
}

export function getShopBundles(
  character: Character,
  items: PixelItemAsset[],
  dateStr?: string,
  rng?: () => number,
): ShopBundleOffer[] {
  const level = Math.max(1, character.level ?? 1);
  const bounds = getShopPriceTier(level);
  const tierRank = SHOP_TIER_ORDER.indexOf(bounds.id);
  const owned = new Set(character.inventory ?? []);
  const today = dateStr ?? new Date().toISOString().slice(0, 10);
  const rawUnit = getRawDynamicPrice(0, character);

  return SHOP_BUNDLES
    .filter((bundle) => SHOP_TIER_ORDER.indexOf(bundle.minTier) <= tierRank)
    .map((bundle) => {
      const rand = rng ?? seededRandom(getDailySeed(character.id ?? character.seed, `${today}-${bundle.id}`));
      const eligible = items.filter(
        (item) => item.requiredLevel <= level
          && item.rarity !== 'legendary'
          && bundle.rarityPool.includes(item.rarity),
      );
      const fresh = eligible.filter((item) => !owned.has(item.id));
      const available = [...(fresh.length >= bundle.itemCount ? fresh : eligible)];
      const chosen: PixelItemAsset[] = [];

      while (chosen.length < bundle.itemCount && available.length > 0) {
        const picked = pickItem(available, rand);
        if (!picked) break;
        chosen.push(picked);
        available.splice(available.findIndex((item) => item.id === picked.id), 1);
      }

      const rawPrice = Math.round(rawUnit * bundle.itemCount * bundle.discount);
      return {
        id: bundle.id,
        label: bundle.label,
        tier: bounds.id,
        price: clampToTierBounds(applyPriceMultiplier(rawPrice), bounds),
        discount: bundle.discount,
        itemCount: bundle.itemCount,
        items: chosen,
      };
    })
    .filter((bundle) => bundle.items.length === bundle.itemCount);
}

export function getStarterPack(
  character: Character,
  items: PixelItemAsset[],
  dateStr?: string,
  rng?: () => number,
): StarterPackOffer | null {
  const level = Math.max(1, character.level ?? 1);
  if (level > shopConstants.STARTER_PACK.maxLevel) return null;

  const bounds = getShopPriceTier(level);
  const owned = new Set(character.inventory ?? []);
  const ownedSlots = new Set(
    (character.inventory ?? [])
      .map((id) => items.find((item) => item.id === id)?.slot)
      .filter((slot): slot is ItemSlot => slot !== undefined),
  );
  if (shopConstants.STARTER_PACK.slots.every((slot) => ownedSlots.has(slot))) return null;

  const today = dateStr ?? new Date().toISOString().slice(0, 10);
  const rand = rng ?? seededRandom(getDailySeed(character.id ?? character.seed, `${today}-starter-pack`));
  const chosen: PixelItemAsset[] = [];

  for (const slot of shopConstants.STARTER_PACK.slots) {
    const eligible = items.filter(
      (item) => item.slot === slot
        && item.requiredLevel <= level
        && shopConstants.STARTER_PACK.rarityPool.includes(item.rarity)
        && !chosen.some((picked) => picked.id === item.id),
    );
    const fresh = eligible.filter((item) => !owned.has(item.id));
    const picked = pickItem(fresh.length > 0 ? fresh : eligible, rand);
    if (!picked) return null;
    chosen.push(picked);
  }

  return {
    id: shopConstants.STARTER_PACK.id,
    label: shopConstants.STARTER_PACK.label,
    price: clampToTierBounds(applyPriceMultiplier(shopConstants.STARTER_PACK.basePrice), bounds),
    items: chosen,
    guaranteedSlots: [...shopConstants.STARTER_PACK.slots],
  };
}
