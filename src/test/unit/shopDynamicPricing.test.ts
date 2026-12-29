import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Character } from '../../types/Character';
import { ITEM_ASSETS } from '../../data/itemAssets';
import {
  NOVICE_PRICE_CAP,
  SHOP_BUNDLES,
  SHOP_OFFERS,
  SHOP_TIER_PRICE_BOUNDS,
  STARTER_PACK,
  getShopPrice,
} from '../../data/shopConstants';
import {
  clearCacheForTesting,
  setCacheForTesting,
} from '../../config/remoteConfig';
import {
  getDynamicShopPrice,
  getShopBundles,
  getShopPriceTier,
  getStarterPack,
} from '../../utils/shopUtils';

function makeCharacter(overrides: Partial<Character> = {}): Character {
  return {
    id: 'dynamic-shopper',
    seed: 'dynamic-shopper-seed',
    name: 'DynamicShopper',
    gender: 'male',
    level: 5,
    experience: 0,
    strength: 10,
    vitality: 10,
    dexterity: 10,
    luck: 10,
    intelligence: 10,
    focus: 10,
    hp: 180,
    maxHp: 180,
    wins: 10,
    losses: 5,
    fightsLeft: 5,
    lastFightReset: Date.now(),
    inventory: [],
    equippedItems: { weapon: null, armor: null, accessory: null },
    essence: 100,
    itemUpgrades: {},
    lastLootRoll: 0,
    lootboxStreak: 0,
    ...overrides,
  };
}

const today = '2026-12-29';

describe('Shop dynamique — bornes par palier (#2137)', () => {
  it('définit les trois paliers Novice / Adventurer / Veteran', () => {
    expect(SHOP_TIER_PRICE_BOUNDS.novice.minLevel).toBe(1);
    expect(SHOP_TIER_PRICE_BOUNDS.novice.maxLevel).toBe(10);
    expect(SHOP_TIER_PRICE_BOUNDS.adventurer.minLevel).toBe(11);
    expect(SHOP_TIER_PRICE_BOUNDS.adventurer.maxLevel).toBe(30);
    expect(SHOP_TIER_PRICE_BOUNDS.veteran.minLevel).toBe(31);
    expect(SHOP_TIER_PRICE_BOUNDS.veteran.maxLevel).toBeNull();
  });

  it('plafonne le palier Novice au budget QA-FRESH', () => {
    expect(SHOP_TIER_PRICE_BOUNDS.novice.maxPrice).toBeLessThanOrEqual(NOVICE_PRICE_CAP);
    expect(NOVICE_PRICE_CAP).toBe(50);
  });

  it('résout le palier depuis le niveau du personnage', () => {
    expect(getShopPriceTier(1).id).toBe('novice');
    expect(getShopPriceTier(10).id).toBe('novice');
    expect(getShopPriceTier(11).id).toBe('adventurer');
    expect(getShopPriceTier(30).id).toBe('adventurer');
    expect(getShopPriceTier(31).id).toBe('veteran');
    expect(getShopPriceTier(99).id).toBe('veteran');
    expect(getShopPriceTier(0).id).toBe('novice');
  });

  it('définit des offres groupées et un pack de démarrage', () => {
    expect(SHOP_BUNDLES.length).toBeGreaterThanOrEqual(2);
    expect(SHOP_BUNDLES.every((b) => b.itemCount >= 2 && b.discount > 0 && b.discount < 1)).toBe(true);
    expect(STARTER_PACK.slots).toEqual(['weapon', 'armor', 'accessory']);
    expect(STARTER_PACK.basePrice).toBeLessThanOrEqual(NOVICE_PRICE_CAP);
  });
});

describe('Shop dynamique — tarification (#2137)', () => {
  beforeEach(() => {
    clearCacheForTesting();
  });

  afterEach(() => {
    clearCacheForTesting();
    vi.restoreAllMocks();
  });

  it('laisse getShopPrice(index) inchangé', () => {
    SHOP_OFFERS.forEach((_, index) => {
      expect(getShopPrice(index)).toBe(SHOP_OFFERS[index].price);
    });
    expect(() => getShopPrice(99)).toThrow();
  });

  it('garde toutes les offres Novice dans le budget QA-FRESH (50 💎)', () => {
    for (const level of [1, 3, 5, 10]) {
      for (const essence of [0, 50, 500]) {
        const char = makeCharacter({ level, essence });
        for (let index = 0; index < SHOP_OFFERS.length; index++) {
          expect(getDynamicShopPrice(index, char)).toBeLessThanOrEqual(NOVICE_PRICE_CAP);
        }
      }
    }
  });

  it('fait croître les prix avec le niveau et le palier', () => {
    const novice = makeCharacter({ level: 3, essence: 50 });
    const adventurer = makeCharacter({ level: 20, essence: 50 });
    const veteran = makeCharacter({ level: 40, essence: 50 });
    expect(getDynamicShopPrice(0, adventurer)).toBeGreaterThan(getDynamicShopPrice(0, novice));
    expect(getDynamicShopPrice(0, veteran)).toBeGreaterThan(getDynamicShopPrice(0, adventurer));
  });

  it('réduit légèrement le prix pour un personnage riche aux paliers supérieurs', () => {
    const poor = makeCharacter({ level: 20, essence: 10 });
    const rich = makeCharacter({ level: 20, essence: 400 });
    expect(getDynamicShopPrice(1, rich)).toBeLessThan(getDynamicShopPrice(1, poor));
  });

  it('respecte les bornes de prix du palier', () => {
    for (const level of [1, 15, 35]) {
      const char = makeCharacter({ level, essence: 0 });
      const bounds = getShopPriceTier(level);
      for (let index = 0; index < SHOP_OFFERS.length; index++) {
        const price = getDynamicShopPrice(index, char);
        expect(price).toBeGreaterThanOrEqual(bounds.minPrice);
        expect(price).toBeLessThanOrEqual(bounds.maxPrice);
        expect(Number.isInteger(price)).toBe(true);
      }
    }
  });

  it('applique SHOP.PRICE_MULTIPLIER sans dépasser le plafond Novice', () => {
    const char = makeCharacter({ level: 5, essence: 50 });
    setCacheForTesting({ 'SHOP.PRICE_MULTIPLIER': 0.8 });
    const discounted = getDynamicShopPrice(0, char);
    clearCacheForTesting();
    setCacheForTesting({ 'SHOP.PRICE_MULTIPLIER': 1.2 });
    const increased = getDynamicShopPrice(0, char);
    const capped = getDynamicShopPrice(1, char);

    expect(discounted).toBeLessThan(getDynamicShopPrice(0, char));
    expect(increased).toBeGreaterThan(discounted);
    expect(capped).toBeLessThanOrEqual(NOVICE_PRICE_CAP);
  });

  it('rejette un index invalide', () => {
    expect(() => getDynamicShopPrice(99, makeCharacter())).toThrow();
  });
});

describe('Shop dynamique — offres groupées et pack de démarrage (#2137)', () => {
  it('expose les bundles du palier du personnage avec des items éligibles', () => {
    const novice = makeCharacter({ level: 5, essence: 50 });
    const bundles = getShopBundles(novice, ITEM_ASSETS, today);
    expect(bundles.length).toBeGreaterThanOrEqual(1);
    for (const bundle of bundles) {
      expect(bundle.items).toHaveLength(bundle.itemCount);
      expect(new Set(bundle.items.map((i) => i.id)).size).toBe(bundle.itemCount);
      expect(bundle.price).toBeGreaterThan(0);
      bundle.items.forEach((item) => {
        expect(item.requiredLevel).toBeLessThanOrEqual(novice.level);
      });
    }
  });

  it('débloque davantage de bundles aux paliers supérieurs', () => {
    const novice = makeCharacter({ level: 5 });
    const veteran = makeCharacter({ level: 35 });
    expect(getShopBundles(veteran, ITEM_ASSETS, today).length).toBeGreaterThan(
      getShopBundles(novice, ITEM_ASSETS, today).length,
    );
  });

  it('propose un pack de démarrage garantissant une arme, une armure et un accessoire', () => {
    const char = makeCharacter({ level: 2, essence: 50, inventory: [] });
    const pack = getStarterPack(char, ITEM_ASSETS, today);
    expect(pack).not.toBeNull();
    expect(pack!.items).toHaveLength(3);
    expect(new Set(pack!.items.map((i) => i.slot))).toEqual(new Set(['weapon', 'armor', 'accessory']));
    expect(pack!.items.every((i) => i.requiredLevel <= char.level)).toBe(true);
    expect(pack!.price).toBeLessThanOrEqual(NOVICE_PRICE_CAP);
  });

  it('ne propose pas le pack de démarrage aux joueurs au-delà du niveau autorisé', () => {
    const char = makeCharacter({ level: STARTER_PACK.maxLevel + 1 });
    expect(getStarterPack(char, ITEM_ASSETS, today)).toBeNull();
  });

  it('ne propose plus le pack quand les trois slots essentiels sont déjà possédés', () => {
    const pack = getStarterPack(makeCharacter({ level: 2, inventory: [] }), ITEM_ASSETS, today);
    expect(pack).not.toBeNull();
    const owned = makeCharacter({ level: 2, inventory: pack!.items.map((i) => i.id) });
    expect(getStarterPack(owned, ITEM_ASSETS, today)).toBeNull();
  });

  it('applique SHOP.PRICE_MULTIPLIER aux bundles et au pack de démarrage', () => {
    const char = makeCharacter({ level: 5, essence: 50 });
    const normalBundle = getShopBundles(char, ITEM_ASSETS, today)[0];
    const normalPack = getStarterPack(char, ITEM_ASSETS, today)!;
    setCacheForTesting({ 'SHOP.PRICE_MULTIPLIER': 0.8 });
    const discountedBundle = getShopBundles(char, ITEM_ASSETS, today)[0];
    const discountedPack = getStarterPack(char, ITEM_ASSETS, today)!;
    expect(discountedBundle.price).toBeLessThan(normalBundle.price);
    expect(discountedPack.price).toBeLessThan(normalPack.price);
  });
});
