import { getRule } from '../config/remoteConfig';
import { ItemRarity, ItemSlot } from '../types/Item';

export interface ShopOfferConfig {
  type: 'item' | 'lootbox';
  price: number;
  label: string;
  rarityPool: ItemRarity[] | null;
}

/**
 * Three shop offers available per day.
 * - Marchandise: item of common/uncommon/rare rarity
 * - Pièce rare: item of rare/epic rarity
 * - Coffre mystère: lootbox (simple roll, no streak/pity)
 *
 * Prices rebalanced from real QA bot data (issue #726, 2026-08-18):
 * - avg essence income = 4.4-4.75/run (49 runs with data) → old prices
 *   (150-350) required 30+ days of saving → 0/87 purchase rate (0%)
 * - Target: first purchase in ~3-7 days → cheapest offer at 30 (≈6.3 days at 4.75/run)
 * - Coffre mystère EV ≈ 43 (LOOTBOX_RARITY_WEIGHTS × ESSENCE_YIELD) → 31
 *   keeps a slight expected-profit angle as a daily gamble
 * - Pièce rare (rare/epic, EV 50+) at 36, Objet épique (epic, EV 80) at 54
 * - Rebalanced -10% in issue #1033 (2026-09-17): purchase_rate 8.26% <10% threshold
 * - Rebalanced +10% in issue #1078 (2026-09-21): purchase_rate 61% simulated / 74% visited >60% threshold
 * - Rebalanced +10% in issue #1098 (2026-09-24): purchase_rate 67% >60% threshold
 * - Rebalanced +10% in issue #1108 (2026-09-29): purchase_rate 69% simulated >60% threshold
 * - Rebalanced +10% in issue #1182 (2026-10-17): purchase_rate 71.2% simulated > 60%
 * - Rebalanced +10% in issue #1265 (2026-10-20): essence economy rebalance
 * - Epic items only unlock for LVL >= 10 (EPIC_UNLOCK_LEVEL): low-level
 *   players (LVL 2-5 = 93% of runs) were offered 50% epic at epic prices
 */
export const SHOP_OFFERS: ShopOfferConfig[] = [
  { type: 'item', price: 30, label: 'Marchandise', rarityPool: ['common', 'uncommon', 'rare'] },
  { type: 'item', price: 58, label: 'Pièce rare', rarityPool: ['rare', 'epic'] },
  { type: 'lootbox', price: 50, label: 'Coffre mystère', rarityPool: null },
  { type: 'item', price: 88, label: 'Objet épique', rarityPool: ['epic'] },
  { type: 'item', price: 15, label: 'Offre de bienvenue', rarityPool: ['common', 'uncommon'] },
];

export const WELCOME_OFFER_INDEX = 4;

export const WELCOME_OFFER_MAX_LEVEL = 5;

/** Cost to reroll today's shop offers (≈2 days of essence income). */
export const REROLL_COST = 10;

/** Minimum character level for epic items to appear in shop offers. */
export const EPIC_UNLOCK_LEVEL = 10;

export const SHOP_OFFER_COUNT = SHOP_OFFERS.length;

export function applyPriceMultiplier(price: number): number {
  const multiplier = getRule('SHOP.PRICE_MULTIPLIER', 1);
  if (!Number.isFinite(multiplier) || multiplier <= 0) {
    return Math.max(1, Math.round(price));
  }

  const adjusted = Math.round(price * multiplier);
  if (!Number.isFinite(adjusted)) {
    return Math.max(1, Math.round(price));
  }

  return Math.max(1, adjusted);
}

/**
 * Returns the price for a given shop offer index.
 */
export function getShopPrice(index: number): number {
  const offer = SHOP_OFFERS[index];
  if (!offer) throw new Error(`Invalid shop offer index: ${index}`);
  return applyPriceMultiplier(offer.price);
}

export type ShopTierId = 'novice' | 'adventurer' | 'veteran';

export interface ShopTierPriceBounds {
  id: ShopTierId;
  label: string;
  minLevel: number;
  maxLevel: number | null;
  minPrice: number;
  maxPrice: number;
  levelScale: number;
  essenceScale: number;
}

export const NOVICE_PRICE_CAP = 50;

export const SHOP_TIER_ORDER: ShopTierId[] = ['novice', 'adventurer', 'veteran'];

export const SHOP_TIER_PRICE_BOUNDS: Record<ShopTierId, ShopTierPriceBounds> = {
  novice: {
    id: 'novice',
    label: 'Novice',
    minLevel: 1,
    maxLevel: 10,
    minPrice: 10,
    maxPrice: NOVICE_PRICE_CAP,
    levelScale: 0.02,
    essenceScale: 0,
  },
  adventurer: {
    id: 'adventurer',
    label: 'Adventurer',
    minLevel: 11,
    maxLevel: 30,
    minPrice: 25,
    maxPrice: 100,
    levelScale: 0.015,
    essenceScale: 0.1,
  },
  veteran: {
    id: 'veteran',
    label: 'Veteran',
    minLevel: 31,
    maxLevel: null,
    minPrice: 40,
    maxPrice: 160,
    levelScale: 0.01,
    essenceScale: 0.2,
  },
};

export interface ShopBundleConfig {
  id: string;
  label: string;
  itemCount: number;
  rarityPool: ItemRarity[];
  discount: number;
  minTier: ShopTierId;
}

export const SHOP_BUNDLES: ShopBundleConfig[] = [
  {
    id: 'novice_bundle',
    label: 'Pack Novice',
    itemCount: 2,
    rarityPool: ['common', 'uncommon'],
    discount: 0.8,
    minTier: 'novice',
  },
  {
    id: 'adventurer_bundle',
    label: 'Pack Aventurier',
    itemCount: 3,
    rarityPool: ['uncommon', 'rare'],
    discount: 0.75,
    minTier: 'adventurer',
  },
  {
    id: 'veteran_bundle',
    label: 'Pack Vétéran',
    itemCount: 3,
    rarityPool: ['rare', 'epic'],
    discount: 0.7,
    minTier: 'veteran',
  },
];

export interface StarterPackConfig {
  id: string;
  label: string;
  basePrice: number;
  maxLevel: number;
  slots: ItemSlot[];
  rarityPool: ItemRarity[];
}

export const STARTER_PACK: StarterPackConfig = {
  id: 'starter_pack',
  label: 'Kit de démarrage',
  basePrice: 40,
  maxLevel: WELCOME_OFFER_MAX_LEVEL,
  slots: ['weapon', 'armor', 'accessory'],
  rarityPool: ['common', 'uncommon'],
};
