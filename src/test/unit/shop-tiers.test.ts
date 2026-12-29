import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ELEMENTS, ItemRarity, ItemSlot } from '../../types/Item';
import { EQUIPMENT_SETS } from '../../data/equipmentSets';
import {
  EPIC_UNLOCK_LEVEL,
  SHOP_OFFERS,
  SHOP_OFFER_COUNT,
  SHOP_TIERS,
  WELCOME_OFFER_INDEX,
  getShopPrice,
  getShopTierForLevel,
} from '../../data/shopConstants';
import { clearCacheForTesting, setCacheForTesting } from '../../config/remoteConfig';
import { ITEM_ASSETS } from '../../data/itemAssets';
import { buyShopOffer, canBuyOffer, getDynamicShopPrice, getShopBundles, getShopOffers, getStarterPack, isOfferSoldOut } from '../../utils/shopUtils';
import { clearShopLock, clearShopPurchases, markOfferPurchased } from '../../utils/shopStorage';
import type { Character } from '../../types/Character';

const VALID_RARITIES: ItemRarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
const VALID_SLOTS: ItemSlot[] = ['weapon', 'armor', 'accessory'];

describe('SHOP_TIERS', () => {
  it('définit exactement les trois paliers dans l’ordre de progression', () => {
    expect(SHOP_TIERS.map((tier) => tier.id)).toEqual(['novice', 'adventurer', 'veteran']);
  });

  it('couvre les plages de niveaux 1-10, 11-30 et 31+ sans trou', () => {
    expect(SHOP_TIERS[0].levelRange).toEqual({ min: 1, max: 10 });
    expect(SHOP_TIERS[1].levelRange).toEqual({ min: 11, max: 30 });
    expect(SHOP_TIERS[2].levelRange).toEqual({ min: 31, max: null });

    for (let i = 1; i < SHOP_TIERS.length; i++) {
      expect(SHOP_TIERS[i].levelRange.min).toBe((SHOP_TIERS[i - 1].levelRange.max ?? 0) + 1);
    }
  });

  it('associe à chaque palier un libellé et un critère de déblocage cohérents', () => {
    expect(SHOP_TIERS.map((tier) => tier.label)).toEqual(['Novice', 'Adventurer', 'Veteran']);
    for (const tier of SHOP_TIERS) {
      expect(tier.unlockCriteria.requiredLevel).toBe(tier.levelRange.min);
      expect(tier.unlockCriteria.description.length).toBeGreaterThan(0);
    }
  });

  it('définit des bornes de prix et une mise à l’échelle croissantes', () => {
    for (const tier of SHOP_TIERS) {
      expect(tier.priceBounds.minPrice).toBeGreaterThan(0);
      expect(tier.priceBounds.minPrice).toBeLessThanOrEqual(tier.priceBounds.maxPrice);
      expect(tier.priceScale).toBeGreaterThan(0);
    }
    for (let i = 1; i < SHOP_TIERS.length; i++) {
      expect(SHOP_TIERS[i].priceBounds.minPrice).toBeGreaterThan(SHOP_TIERS[i - 1].priceBounds.minPrice);
      expect(SHOP_TIERS[i].priceBounds.maxPrice).toBeGreaterThan(SHOP_TIERS[i - 1].priceBounds.maxPrice);
      expect(SHOP_TIERS[i].priceScale).toBeGreaterThan(SHOP_TIERS[i - 1].priceScale);
    }
  });

  it('réserve au palier Novice les armes, armures et accessoires de base', () => {
    const pools = SHOP_TIERS[0].offerPools;
    expect(pools.length).toBeGreaterThan(0);
    expect(new Set(pools.flatMap((pool) => pool.slots))).toEqual(new Set(VALID_SLOTS));
    for (const pool of pools) {
      expect(pool.rarities.every((rarity) => rarity === 'common' || rarity === 'uncommon')).toBe(true);
      expect(pool.requireElement).toBeFalsy();
      expect(pool.requireSet).toBeFalsy();
    }
  });

  it('propose au palier Adventurer des objets élémentaires et de l’équipement rare', () => {
    const pools = SHOP_TIERS[1].offerPools;
    expect(pools.some((pool) => pool.requireElement && pool.elements?.length === ELEMENTS.length)).toBe(true);
    expect(pools.some((pool) => pool.rarities.includes('rare'))).toBe(true);
    expect(pools.every((pool) => !pool.rarities.includes('legendary'))).toBe(true);
  });

  it('propose au palier Veteran des objets épiques, légendaires et des pièces de set', () => {
    const pools = SHOP_TIERS[2].offerPools;
    expect(pools.some((pool) => pool.rarities.includes('epic'))).toBe(true);
    expect(pools.some((pool) => pool.rarities.includes('legendary'))).toBe(true);
    const setPool = pools.find((pool) => pool.requireSet);
    expect(setPool).toBeDefined();
    expect(new Set(setPool!.setIds)).toEqual(new Set(EQUIPMENT_SETS.map((set) => set.id)));
  });

  it('utilise uniquement des raretés, slots, éléments et sets valides', () => {
    for (const tier of SHOP_TIERS) {
      expect(tier.offerPools.length).toBeGreaterThan(0);
      for (const pool of tier.offerPools) {
        expect(pool.label.length).toBeGreaterThan(0);
        expect(pool.rarities.length).toBeGreaterThan(0);
        expect(pool.slots.length).toBeGreaterThan(0);
        expect(pool.rarities.every((rarity) => VALID_RARITIES.includes(rarity))).toBe(true);
        expect(pool.slots.every((slot) => VALID_SLOTS.includes(slot))).toBe(true);
        if (pool.elements) {
          expect(pool.elements.every((element) => ELEMENTS.includes(element))).toBe(true);
        }
        if (pool.setIds) {
          const validSetIds = EQUIPMENT_SETS.map((set) => set.id);
          expect(pool.setIds.every((id) => validSetIds.includes(id))).toBe(true);
        }
      }
    }
  });
});

describe('getShopTierForLevel', () => {
  it('résout le palier aux frontières des plages de niveaux', () => {
    expect(getShopTierForLevel(1).id).toBe('novice');
    expect(getShopTierForLevel(10).id).toBe('novice');
    expect(getShopTierForLevel(11).id).toBe('adventurer');
    expect(getShopTierForLevel(30).id).toBe('adventurer');
    expect(getShopTierForLevel(31).id).toBe('veteran');
    expect(getShopTierForLevel(200).id).toBe('veteran');
  });

  it('retombe sur le premier palier pour un niveau invalide', () => {
    expect(getShopTierForLevel(0).id).toBe('novice');
  });
});

describe('rétrocompatibilité du shop existant', () => {
  it('conserve les offres, les prix et les constantes historiques', () => {
    expect(SHOP_OFFERS).toHaveLength(5);
    expect(SHOP_OFFER_COUNT).toBe(5);
    expect(WELCOME_OFFER_INDEX).toBe(4);
    expect(EPIC_UNLOCK_LEVEL).toBe(10);
    expect([0, 1, 2, 3, WELCOME_OFFER_INDEX].map(getShopPrice)).toEqual([30, 58, 50, 88, 15]);
  });
});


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

beforeEach(() => {
  clearShopPurchases();
  clearShopLock();
});

afterEach(() => {
  clearCacheForTesting();
});

describe('tarification dynamique et bundles (#2143)', () => {
  it('applique SHOP.PRICE_MULTIPLIER à getShopPrice', () => {
    setCacheForTesting({ 'SHOP.PRICE_MULTIPLIER': 1.2 });
    expect(getShopPrice(0)).toBe(Math.round(SHOP_OFFERS[0].price * 1.2));
  });

  it('ignore un multiplicateur distant invalide', () => {
    clearCacheForTesting();
    expect(getShopPrice(0)).toBe(SHOP_OFFERS[0].price);
    for (const multiplier of [0, -1, Number.NaN]) {
      setCacheForTesting({ 'SHOP.PRICE_MULTIPLIER': multiplier });
      expect(getShopPrice(0)).toBe(SHOP_OFFERS[0].price);
      clearCacheForTesting();
    }
  });

  it('garde les offres Novice abordables avec le budget QA-FRESH de 50 💎', () => {
    expect(getShopPrice(0)).toBeLessThanOrEqual(50);
    expect(getShopPrice(WELCOME_OFFER_INDEX)).toBeLessThanOrEqual(50);
    for (let level = 1; level <= 10; level += 1) {
      expect(canBuyOffer(0, makeCharacter({ level, essence: 50 }))).toBe(true);
    }
  });

  it('reflète le prix et l’essence dans canBuyOffer', () => {
    expect(canBuyOffer(0, makeCharacter({ essence: 29 }))).toBe(false);
    expect(canBuyOffer(0, makeCharacter({ essence: 30 }))).toBe(true);
    expect(canBuyOffer(99, makeCharacter({ essence: 500 }))).toBe(false);
  });

  it('borne le prix dynamique dans les limites du palier', () => {
    const novice = makeCharacter({ level: 5, essence: 0 });
    expect(getDynamicShopPrice(0, novice)).toBeGreaterThanOrEqual(10);
    expect(getDynamicShopPrice(0, novice)).toBeLessThanOrEqual(50);
    // Index invalide : contrat explicite (throw), jamais un prix inventé.
    expect(() => getDynamicShopPrice(99, novice)).toThrow(/Invalid shop offer index/);
  });

  it('propose des lots à prix valide et remisé', () => {
    const character = makeCharacter({ level: 15 });
    const bundles = getShopBundles(character, ITEM_ASSETS, '2026-12-29', () => 0);
    expect(bundles.length).toBeGreaterThan(0);
    for (const bundle of bundles) {
      expect(bundle.price).toBeGreaterThan(0);
      expect(bundle.discount).toBeLessThanOrEqual(1);
      expect(bundle.items).toHaveLength(bundle.itemCount);
    }
  });

  it('propose un starter pack abordable avec les 3 slots garantis', () => {
    const pack = getStarterPack(makeCharacter({ level: 1, essence: 50 }), ITEM_ASSETS, '2026-12-29', () => 0);
    expect(pack).not.toBeNull();
    expect(pack?.price).toBeGreaterThan(0);
    expect(pack?.price).toBeLessThanOrEqual(50);
    expect(pack?.guaranteedSlots).toEqual(['weapon', 'armor', 'accessory']);
    expect(pack?.items).toHaveLength(3);
  });
});

describe('shop tiers — intégration des achats', () => {
  it('déduit le prix et ajoute l’objet à l’inventaire lors d’un achat', () => {
    const character = makeCharacter({ level: 5, essence: 100 });
    const offers = getShopOffers(character, ITEM_ASSETS, '2026-12-29', () => 0);
    const itemOffer = offers.find((offer) => offer.type === 'item' && offer.item !== null);
    if (!itemOffer?.item) throw new Error('attendu au moins une offre d’objet');

    const result = buyShopOffer(itemOffer.index, character, ITEM_ASSETS, '2026-12-29', () => 0);
    expect(result).not.toBeNull();
    expect(result?.character.essence).toBe(100 - getShopPrice(itemOffer.index));
    expect(result?.character.inventory).toContain(itemOffer.item.id);
    expect(result?.grantedItem?.id).toBe(itemOffer.item.id);
  });

  it('refuse un achat déjà soldé pour la même date', () => {
    const character = makeCharacter({ level: 5, essence: 100 });
    markOfferPurchased(character.id ?? character.seed, 0, '2026-12-29');
    expect(isOfferSoldOut(0, character, '2026-12-29')).toBe(true);
    expect(buyShopOffer(0, character, ITEM_ASSETS, '2026-12-29', () => 0)).toBeNull();
  });
});
