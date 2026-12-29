import { Character } from '../types/Character';
import { ItemSlot, PixelItemAsset } from '../types/Item';
import {
  SHOP_OFFERS,
  REROLL_COST,
  EPIC_UNLOCK_LEVEL,
  WELCOME_OFFER_INDEX,
  WELCOME_OFFER_MAX_LEVEL,
  SHOP_OFFER_COUNT,
  SHOP_BUNDLES,
  SHOP_TIER_ORDER,
  SHOP_TIER_PRICE_BOUNDS,
  STARTER_PACK,
  applyPriceMultiplier,
  getShopPrice,
  type ShopTierId,
  type ShopTierPriceBounds,
} from '../data/shopConstants';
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

/**
 * Generate a single shop offer from a given config index, reusing the helper.
 */
function buildOffer(
  configIndex: number,
  character: Character,
  items: PixelItemAsset[],
  rand: () => number,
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

  const charLevel = character.level;

  // Filter items by level eligibility
  const eligible = items.filter(
    (item) => item.requiredLevel <= charLevel && item.rarity !== 'legendary',
  );

  // Epic items are a mid-game unlock: below EPIC_UNLOCK_LEVEL the rarity
  // pool is stripped of epic (issue #726 — low levels were offered 50% epic).
  const epicLocked = charLevel < EPIC_UNLOCK_LEVEL;

  // Filter by rarity pool for this offer
  const pool = eligible.filter((item) =>
    config.rarityPool
      ? config.rarityPool.includes(item.rarity) && (!epicLocked || item.rarity !== 'epic')
      : true,
  );

  // Ensure we don't offer items already owned
  const owned = new Set(character.inventory ?? []);
  const fresh = pool.filter((item) => !owned.has(item.id));

  const source = fresh.length > 0 ? fresh : pool;
  const picked = pickItem(source, rand);

  return {
    index: configIndex,
    type: 'item' as const,
    price: getShopPrice(configIndex),
    label: config.label,
    item: picked ? { id: picked.id, name: picked.name, rarity: picked.rarity } : null,
  };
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

  // Build the first 3 standard offers (config indices 0, 1, 2)
  const standardOffers: ShopOffer[] = [0, 1, 2].map((i) => buildOffer(i, character, items, rand));

  const welcomeEligible = (character.level ?? 1) <= WELCOME_OFFER_MAX_LEVEL
    && (character.essence ?? 0) < getShopPrice(0);
  if (welcomeEligible) {
    standardOffers[0] = buildOffer(WELCOME_OFFER_INDEX, character, items, rand);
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
  const epicOffer = buildOffer(3, character, items, rand);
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

  const rerolled: ShopOffer[] = [0, 1, 2, 3].map((index) =>
    buildOffer(index, character, items, rand),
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
  if (level > STARTER_PACK.maxLevel) return null;

  const bounds = getShopPriceTier(level);
  const owned = new Set(character.inventory ?? []);
  const ownedSlots = new Set(
    (character.inventory ?? [])
      .map((id) => items.find((item) => item.id === id)?.slot)
      .filter((slot): slot is ItemSlot => slot !== undefined),
  );
  if (STARTER_PACK.slots.every((slot) => ownedSlots.has(slot))) return null;

  const today = dateStr ?? new Date().toISOString().slice(0, 10);
  const rand = rng ?? seededRandom(getDailySeed(character.id ?? character.seed, `${today}-starter-pack`));
  const chosen: PixelItemAsset[] = [];

  for (const slot of STARTER_PACK.slots) {
    const eligible = items.filter(
      (item) => item.slot === slot
        && item.requiredLevel <= level
        && STARTER_PACK.rarityPool.includes(item.rarity)
        && !chosen.some((picked) => picked.id === item.id),
    );
    const fresh = eligible.filter((item) => !owned.has(item.id));
    const picked = pickItem(fresh.length > 0 ? fresh : eligible, rand);
    if (!picked) return null;
    chosen.push(picked);
  }

  return {
    id: STARTER_PACK.id,
    label: STARTER_PACK.label,
    price: clampToTierBounds(applyPriceMultiplier(STARTER_PACK.basePrice), bounds),
    items: chosen,
    guaranteedSlots: [...STARTER_PACK.slots],
  };
}
