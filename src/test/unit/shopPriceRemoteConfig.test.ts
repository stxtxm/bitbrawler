import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Character } from '../../types/Character';
import { supabase } from '../../config/supabase';
import { ITEM_ASSETS } from '../../data/itemAssets';
import { SHOP_OFFERS, WELCOME_OFFER_INDEX, getShopPrice } from '../../data/shopConstants';
import {
  clearCacheForTesting,
  refreshRemoteConfig,
  setCacheForTesting,
} from '../../config/remoteConfig';
import { clearShopPurchases } from '../../utils/shopStorage';
import {
  buyShopOffer,
  canBuyOffer,
  getShopOfferPurchaseInfo,
  getShopOffers,
} from '../../utils/shopUtils';

vi.mock('../../config/supabase');

const mockSupabase = vi.mocked(supabase);
const today = '2026-11-20';

function makeCharacter(overrides: Partial<Character> = {}): Character {
  return {
    id: 'shop-price-remote',
    seed: 'shop-price-remote-seed',
    name: 'RemoteShopper',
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

function cacheMultiplier(multiplier: number): void {
  setCacheForTesting({ 'SHOP.PRICE_MULTIPLIER': multiplier });
}

describe('SHOP.PRICE_MULTIPLIER remote config', () => {
  beforeEach(() => {
    clearShopPurchases();
    clearCacheForTesting();
    vi.clearAllMocks();
  });

  afterEach(() => {
    clearCacheForTesting();
    vi.restoreAllMocks();
  });

  it("garde les prix locaux quand aucune valeur distante n'est chargée", () => {
    SHOP_OFFERS.forEach((_, index) => {
      expect(getShopPrice(index)).toBe(SHOP_OFFERS[index].price);
    });
  });

  it('applique un override 0.8 à toutes les offres', () => {
    cacheMultiplier(0.8);
    expect([0, 1, 2, 3, WELCOME_OFFER_INDEX].map(getShopPrice)).toEqual([24, 46, 40, 70, 12]);
  });

  it('applique un override 1.2 à toutes les offres', () => {
    cacheMultiplier(1.2);
    expect([0, 1, 2, 3, WELCOME_OFFER_INDEX].map(getShopPrice)).toEqual([36, 70, 60, 106, 18]);
  });

  it('arrondit de façon déterministe sans prix fractionnaire', () => {
    cacheMultiplier(1.05);
    const prices = SHOP_OFFERS.map((_, index) => getShopPrice(index));
    expect(prices).toEqual([32, 61, 53, 92, 16]);
    prices.forEach((price) => expect(Number.isInteger(price)).toBe(true));
  });

  it('ignore un multiplicateur nul ou négatif', () => {
    for (const multiplier of [0, -1]) {
      cacheMultiplier(multiplier);
      SHOP_OFFERS.forEach((_, index) => {
        expect(getShopPrice(index)).toBe(SHOP_OFFERS[index].price);
      });
    }
  });

  it('ignore un multiplicateur démesuré qui déborderait le calcul', () => {
    cacheMultiplier(Number.MAX_VALUE);
    SHOP_OFFERS.forEach((_, index) => {
      expect(getShopPrice(index)).toBe(SHOP_OFFERS[index].price);
    });
  });

  it('retombe sur les prix locaux quand le chargement réseau échoue', async () => {
    mockSupabase.from.mockImplementation(() => {
      throw new Error('network down');
    });

    await refreshRemoteConfig();

    SHOP_OFFERS.forEach((_, index) => {
      expect(getShopPrice(index)).toBe(SHOP_OFFERS[index].price);
    });
  });

  it("garde le prix affiché, le prix débité et la décision d'achat cohérents", () => {
    cacheMultiplier(0.8);
    const char = makeCharacter({ essence: 100 });

    const offers = getShopOffers(char, ITEM_ASSETS, today, () => 0);
    expect(offers[0].price).toBe(getShopPrice(0));
    expect(getShopOfferPurchaseInfo(0)).toEqual({ label: 'Marchandise', price: getShopPrice(0) });

    expect(canBuyOffer(0, makeCharacter({ essence: getShopPrice(0) }))).toBe(true);
    expect(canBuyOffer(0, makeCharacter({ essence: getShopPrice(0) - 1 }))).toBe(false);

    const result = buyShopOffer(0, char, ITEM_ASSETS, today, () => 0);
    expect(result).not.toBeNull();
    expect(result!.character.essence).toBe(100 - getShopPrice(0));
  });

  it("garde l'offre de bienvenue la moins chère sous tous les overrides", () => {
    for (const multiplier of [0.5, 0.8, 1, 1.2, 2]) {
      cacheMultiplier(multiplier);
      for (let index = 0; index < WELCOME_OFFER_INDEX; index++) {
        expect(getShopPrice(WELCOME_OFFER_INDEX)).toBeLessThan(getShopPrice(index));
      }
    }
  });

  it("base le seuil de l'offre de bienvenue sur le prix distant", () => {
    cacheMultiplier(1.2);
    const cheap = makeCharacter({ essence: getShopPrice(0) - 1, inventory: [] });
    const rich = makeCharacter({ essence: getShopPrice(0), inventory: [] });

    expect(
      getShopOffers(cheap, ITEM_ASSETS, today, () => 0).some(
        (offer) => offer.index === WELCOME_OFFER_INDEX,
      ),
    ).toBe(true);
    expect(
      getShopOffers(rich, ITEM_ASSETS, today, () => 0).some(
        (offer) => offer.index === WELCOME_OFFER_INDEX,
      ),
    ).toBe(false);
  });
});
