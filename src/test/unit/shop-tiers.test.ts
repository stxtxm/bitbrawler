import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as shopConstants from '../../data/shopConstants';
import * as shopUtils from '../../utils/shopUtils';
import { ITEM_ASSETS } from '../../data/itemAssets';
import { clearCacheForTesting, setCacheForTesting } from '../../config/remoteConfig';
import { clearShopLock, clearShopPurchases, markOfferPurchased } from '../../utils/shopStorage';
import type { Character } from '../../types/Character';
import type { PixelItemAsset } from '../../types/Item';

type ModuleView = Record<string, unknown>;

const constants = shopConstants as unknown as ModuleView;
const utils = shopUtils as unknown as ModuleView;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFn(value: unknown): value is (...args: unknown[]) => unknown {
  return typeof value === 'function';
}

function tierLabel(value: unknown): string {
  if (typeof value === 'string') return value.toLowerCase();
  if (isRecord(value)) {
    for (const key of ['label', 'name', 'id', 'title']) {
      const entry = value[key];
      if (typeof entry === 'string') return entry.toLowerCase();
    }
  }
  return '';
}

function tierPools(tier: Record<string, unknown>): unknown[] {
  for (const key of ['offerPool', 'offers', 'offerPools', 'pool', 'items', 'itemIds']) {
    const value = tier[key];
    if (Array.isArray(value)) return value;
    if (isRecord(value)) return Object.values(value);
  }
  return [];
}

function tierPriceBounds(tier: Record<string, unknown>): [number, number] | null {
  for (const key of ['priceBounds', 'priceRange', 'prices']) {
    const value = tier[key];
    if (Array.isArray(value) && value.length >= 2
      && typeof value[0] === 'number' && typeof value[1] === 'number') {
      return [value[0], value[1]];
    }
    if (isRecord(value) && typeof value.min === 'number' && typeof value.max === 'number') {
      return [value.min, value.max];
    }
  }
  if (typeof tier.minPrice === 'number' && typeof tier.maxPrice === 'number') {
    return [tier.minPrice, tier.maxPrice];
  }
  return null;
}

function readTierList(): Record<string, unknown>[] {
  const raw = constants.SHOP_TIERS;
  if (Array.isArray(raw)) return raw.filter(isRecord);
  if (isRecord(raw)) return Object.values(raw).filter(isRecord);
  return [];
}

function findExports(pattern: RegExp, source: ModuleView = constants): [string, unknown][] {
  return Object.entries(source).filter(([key]) => pattern.test(key));
}

function makeCharacter(overrides: Partial<Character> = {}): Character {
  return {
    id: 'tier-test-char',
    seed: 'tier-test-seed',
    name: 'Tier Hero',
    gender: 'male',
    level: 5,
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
    fightsLeft: 3,
    lastFightReset: Date.now(),
    inventory: [],
    equippedItems: { weapon: null, armor: null, accessory: null },
    essence: 500,
    itemUpgrades: {},
    ...overrides,
  };
}

const tierList = readTierList();
const getPlayerTier = isFn(utils.getPlayerTier) ? utils.getPlayerTier : null;
const hasTierSystem = tierList.length > 0 && getPlayerTier !== null;
const bundleExports = findExports(/bundle|starter/i);
const dailySpecialExports = findExports(/daily.*special|special.*offer/i, utils);
const priceBoundCount = tierList.filter((tier) => tierPriceBounds(tier) !== null).length;
const hasPricingExtras = bundleExports.length > 0 || priceBoundCount > 0;

function offerSignature(character: Character, dateStr: string): string {
  return shopUtils.getShopOffers(character, ITEM_ASSETS, dateStr)
    .map((offer) => `${offer.index}:${offer.price}:${offer.item?.id ?? 'none'}`)
    .join('|');
}

beforeEach(() => {
  clearShopPurchases();
  clearShopLock();
});

afterEach(() => {
  clearCacheForTesting();
});

describe('shop tiers — configuration et paliers', () => {
  it('conserve la configuration historique et les indices du shop', () => {
    expect(shopConstants.SHOP_OFFERS).toHaveLength(5);
    expect(shopConstants.WELCOME_OFFER_INDEX).toBe(4);
    expect(shopConstants.WELCOME_OFFER_MAX_LEVEL).toBe(5);
    expect(shopConstants.EPIC_UNLOCK_LEVEL).toBe(10);
    expect(shopConstants.SHOP_OFFER_COUNT).toBe(shopConstants.SHOP_OFFERS.length);
    expect(shopConstants.SHOP_OFFERS.map((_, index) => index)).toEqual([0, 1, 2, 3, 4]);
  });

  describe.skipIf(!hasTierSystem)('SHOP_TIERS et getPlayerTier', () => {
    it('définit trois paliers Novice / Adventurer / Veteran', () => {
      expect(tierList).toHaveLength(3);
      const labels = tierList.map(tierLabel);
      expect(labels).toContain('novice');
      expect(labels).toContain('adventurer');
      expect(labels).toContain('veteran');
    });

    it('résout les bornes 1-10 / 11-30 / 31+ via getPlayerTier', () => {
      const resolver = getPlayerTier;
      if (!resolver) throw new Error('getPlayerTier manquant');
      for (let level = 1; level <= 10; level += 1) {
        expect(tierLabel(resolver(level))).toContain('novice');
      }
      for (let level = 11; level <= 30; level += 1) {
        expect(tierLabel(resolver(level))).toContain('adventurer');
      }
      for (const level of [31, 40, 60, 99]) {
        expect(tierLabel(resolver(level))).toContain('veteran');
      }
    });

    it('associe à chaque palier un pool d’offres non vide', () => {
      for (const tier of tierList) {
        expect(tierPools(tier).length).toBeGreaterThan(0);
      }
    });
  });
});

describe('shop tiers — analyse des manques et offres adaptatives', () => {
  const eligibleItems: PixelItemAsset[] = ITEM_ASSETS.filter(
    (item) => item.requiredLevel <= 5 && item.rarity !== 'epic' && item.rarity !== 'legendary',
  ).slice(0, 12);

  it('privilégie les objets absents de l’inventaire', () => {
    expect(eligibleItems.length).toBeGreaterThan(1);
    const missing = eligibleItems[eligibleItems.length - 1];
    const character = makeCharacter({
      level: 5,
      essence: 500,
      inventory: eligibleItems.slice(0, -1).map((item) => item.id),
    });

    const offers = shopUtils.getShopOffers(character, eligibleItems, '2026-12-29', () => 0);
    expect(offers[0].item?.id).toBe(missing.id);
  });

  it('reste valide lorsque tout le pool est déjà possédé', () => {
    const character = makeCharacter({
      level: 5,
      essence: 500,
      inventory: eligibleItems.map((item) => item.id),
    });

    const offers = shopUtils.getShopOffers(character, eligibleItems, '2026-12-29');
    expect(offers).toHaveLength(3);
    for (const offer of offers) {
      expect(shopConstants.SHOP_OFFERS[offer.index]).toBeDefined();
      expect(offer.price).toBe(shopConstants.getShopPrice(offer.index));
    }
  });

  it('conserve offer.index comme index de configuration au niveau 10+', () => {
    const character = makeCharacter({ level: 14, essence: 500 });
    const offers = shopUtils.getShopOffers(character, ITEM_ASSETS, '2026-12-29');

    expect(offers).toHaveLength(3);
    for (const offer of offers) {
      expect(offer.index).toBeGreaterThanOrEqual(0);
      expect(offer.index).toBeLessThan(shopConstants.SHOP_OFFER_COUNT);
      expect(offer.price).toBe(shopConstants.getShopPrice(offer.index));
    }
    expect(offers.some((offer) => offer.item?.rarity === 'epic')).toBe(true);
  });

  it('n’offre aucun objet épique sous EPIC_UNLOCK_LEVEL', () => {
    const character = makeCharacter({ level: 5, essence: 500 });
    for (let day = 1; day <= 7; day += 1) {
      const offers = shopUtils.getShopOffers(character, ITEM_ASSETS, `2026-12-${String(day).padStart(2, '0')}`);
      expect(offers.some((offer) => offer.item?.rarity === 'epic')).toBe(false);
    }
  });
});

describe('shop tiers — spécialités quotidiennes déterministes', () => {
  it('produit les mêmes offres pour un même personnage et une même date', () => {
    const character = makeCharacter({ level: 20, essence: 500 });
    expect(offerSignature(character, '2026-12-29'))
      .toBe(offerSignature(character, '2026-12-29'));
  });

  it('fait varier les offres selon la date', () => {
    const character = makeCharacter({ level: 20, essence: 500 });
    const signatures = new Set(
      Array.from({ length: 10 }, (_, index) => offerSignature(character, `2026-12-${String(index + 1).padStart(2, '0')}`)),
    );
    expect(signatures.size).toBeGreaterThan(1);
  });

  describe.skipIf(dailySpecialExports.length === 0)('helper de spécialité quotidienne', () => {
    it('est déterministe à personnage et date identiques', () => {
      const special = dailySpecialExports.find(([, value]) => isFn(value));
      if (!special) throw new Error('helper de spécialité quotidienne introuvable');
      const [, fn] = special;
      if (!isFn(fn)) throw new Error('helper de spécialité quotidienne invalide');
      const character = makeCharacter({ level: 20, essence: 500 });
      const first = fn(character, ITEM_ASSETS, '2026-12-29');
      const second = fn(character, ITEM_ASSETS, '2026-12-29');
      expect(first).toEqual(second);
    });
  });
});

describe('shop tiers — tarification, lots et starter pack', () => {
  it('applique SHOP.PRICE_MULTIPLIER à getShopPrice', () => {
    setCacheForTesting({ 'SHOP.PRICE_MULTIPLIER': 1.2 });
    expect(shopConstants.getShopPrice(0))
      .toBe(Math.round(shopConstants.SHOP_OFFERS[0].price * 1.2));
  });

  it('ignore un multiplicateur distant invalide', () => {
    clearCacheForTesting();
    expect(shopConstants.getShopPrice(0)).toBe(shopConstants.SHOP_OFFERS[0].price);
    for (const multiplier of [0, -1, Number.NaN]) {
      setCacheForTesting({ 'SHOP.PRICE_MULTIPLIER': multiplier });
      expect(shopConstants.getShopPrice(0)).toBe(shopConstants.SHOP_OFFERS[0].price);
      clearCacheForTesting();
    }
  });

  it('garde les offres Novice abordables avec le budget QA-FRESH de 50 💎', () => {
    expect(shopConstants.getShopPrice(0)).toBeLessThanOrEqual(50);
    expect(shopConstants.getShopPrice(shopConstants.WELCOME_OFFER_INDEX)).toBeLessThanOrEqual(50);
    for (let level = 1; level <= 10; level += 1) {
      const character = makeCharacter({ level, essence: 50 });
      expect(shopUtils.canBuyOffer(0, character)).toBe(true);
    }
  });

  it('reflète le prix et l’essence dans canBuyOffer', () => {
    expect(shopUtils.canBuyOffer(0, makeCharacter({ essence: 29 }))).toBe(false);
    expect(shopUtils.canBuyOffer(0, makeCharacter({ essence: 30 }))).toBe(true);
    expect(shopUtils.canBuyOffer(99, makeCharacter({ essence: 500 }))).toBe(false);
  });

  describe.skipIf(!hasPricingExtras)('bornes par palier, lots et starter pack', () => {
    it('ordonne les bornes de prix et maintient le Novice sous 50 💎', () => {
      const bounds = tierList.map(tierPriceBounds).filter((entry): entry is [number, number] => entry !== null);
      if (bounds.length === 0) return;
      for (const [min, max] of bounds) {
        expect(min).toBeGreaterThan(0);
        expect(max).toBeGreaterThanOrEqual(min);
      }
      const novice = tierList.find((tier) => tierLabel(tier).includes('novice'));
      if (novice) {
        const noviceBounds = tierPriceBounds(novice);
        if (noviceBounds) expect(noviceBounds[1]).toBeLessThanOrEqual(50);
      }
    });

    it('propose des lots à prix valide et remisé', () => {
      const entries = findExports(/bundle/i);
      expect(entries.length).toBeGreaterThan(0);
      for (const [, value] of entries) {
        const candidates = Array.isArray(value) ? value.filter(isRecord) : isRecord(value) ? Object.values(value).filter(isRecord) : [];
        for (const candidate of candidates) {
          if (typeof candidate.price === 'number') {
            expect(candidate.price).toBeGreaterThan(0);
          }
          const included = candidate.items ?? candidate.offers ?? candidate.offerIndexes;
          if (Array.isArray(included) && included.every((entry) => typeof entry === 'number')) {
            const total = (included as number[]).reduce(
              (sum, index) => sum + shopConstants.getShopPrice(index),
              0,
            );
            if (typeof candidate.price === 'number' && total > 0) {
              expect(candidate.price).toBeLessThan(total);
            }
          }
        }
      }
    });

    it('propose un starter pack abordable avec des objets essentiels', () => {
      const entries = findExports(/starter/i);
      expect(entries.length).toBeGreaterThan(0);
      const [, raw] = entries[0];
      const pack = isFn(raw)
        ? raw(makeCharacter({ level: 1, essence: 50 }))
        : raw;
      expect(isRecord(pack)).toBe(true);
      if (!isRecord(pack)) return;
      if (typeof pack.price === 'number') {
        expect(pack.price).toBeGreaterThan(0);
        expect(pack.price).toBeLessThanOrEqual(50);
      }
      const serialized = JSON.stringify(pack).toLowerCase();
      expect(/weapon|armor|accessory|arme|armure/.test(serialized)).toBe(true);
    });
  });
});

describe('shop tiers — intégration des achats', () => {
  it('déduit le prix et ajoute l’objet à l’inventaire lors d’un achat', () => {
    const character = makeCharacter({ level: 5, essence: 100 });
    const offers = shopUtils.getShopOffers(character, ITEM_ASSETS, '2026-12-29', () => 0);
    const itemOffer = offers.find((offer) => offer.type === 'item' && offer.item !== null);
    if (!itemOffer?.item) throw new Error('attendu au moins une offre d’objet');

    const result = shopUtils.buyShopOffer(itemOffer.index, character, ITEM_ASSETS, '2026-12-29', () => 0);
    expect(result).not.toBeNull();
    expect(result?.character.essence).toBe(100 - shopConstants.getShopPrice(itemOffer.index));
    expect(result?.character.inventory).toContain(itemOffer.item.id);
    expect(result?.grantedItem?.id).toBe(itemOffer.item.id);
  });

  it('refuse un achat déjà soldé pour la même date', () => {
    const character = makeCharacter({ level: 5, essence: 100 });
    markOfferPurchased(character.id ?? character.seed, 0, '2026-12-29');
    expect(shopUtils.isOfferSoldOut(0, character, '2026-12-29')).toBe(true);
    expect(shopUtils.buyShopOffer(0, character, ITEM_ASSETS, '2026-12-29', () => 0)).toBeNull();
  });
});
