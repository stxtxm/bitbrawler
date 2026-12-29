import { describe, expect, it } from 'vitest';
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
