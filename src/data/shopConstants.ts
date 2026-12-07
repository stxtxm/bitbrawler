import { getRule } from '../config/remoteConfig';
import { ItemRarity } from '../types/Item';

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

/**
 * Returns the price for a given shop offer index.
 */
export function getShopPrice(index: number): number {
  const offer = SHOP_OFFERS[index];
  if (!offer) throw new Error(`Invalid shop offer index: ${index}`);

  const multiplier = getRule('SHOP.PRICE_MULTIPLIER', 1);
  if (!Number.isFinite(multiplier) || multiplier <= 0) {
    return offer.price;
  }

  const price = Math.round(offer.price * multiplier);
  if (!Number.isFinite(price)) {
    return offer.price;
  }

  return Math.max(1, price);
}
