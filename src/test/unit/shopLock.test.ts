import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ITEM_ASSETS } from '../../data/itemAssets';
import { getShopPrice } from '../../data/shopConstants';
import {
  clearShopLock,
  getLockedOffer,
  getLockedShopSlot,
  lockShopSlot,
  unlockShopSlot,
} from '../../utils/shopStorage';
import {
  getShopOffers,
  mergeLockedOffer,
  rerollShopOffers,
  type ShopOffer,
} from '../../utils/shopUtils';
import type { Character } from '../../types/Character';

const makeCharacter = (overrides: Partial<Character> = {}): Character => ({
  id: 'lock-char',
  seed: 'lock-seed',
  name: 'Locker',
  gender: 'male',
  level: 12,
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
  fightsLeft: 5,
  lastFightReset: Date.now(),
  inventory: [],
  equippedItems: { weapon: null, armor: null, accessory: null },
  essence: 500,
  itemUpgrades: {},
  ...overrides,
});

const epicOffer: ShopOffer = {
  index: 3,
  type: 'item',
  price: getShopPrice(3),
  label: 'Objet épique',
  item: { id: 'flame_dagger', name: 'Flame Dagger', rarity: 'epic' },
};

describe('shop lock & save', () => {
  beforeEach(() => {
    clearShopLock();
  });

  describe('shopStorage', () => {
    it('has no locked slot by default', () => {
      expect(getLockedShopSlot('lock-char')).toBeNull();
      expect(getLockedOffer('lock-char')).toBeNull();
    });

    it('persists a locked offer for the character', () => {
      lockShopSlot('lock-char', epicOffer);
      expect(getLockedShopSlot('lock-char')).toBe(3);
      expect(getLockedOffer('lock-char')).toEqual(epicOffer);
    });

    it('keeps only one locked slot at a time', () => {
      lockShopSlot('lock-char', epicOffer);
      lockShopSlot('lock-char', {
        index: 1,
        type: 'item',
        price: getShopPrice(1),
        label: 'Pièce rare',
        item: { id: 'wooden_talisman', name: 'Wooden Talisman', rarity: 'rare' },
      });
      expect(getLockedShopSlot('lock-char')).toBe(1);
    });

    it('unlocks the slot on demand', () => {
      lockShopSlot('lock-char', epicOffer);
      unlockShopSlot('lock-char');
      expect(getLockedShopSlot('lock-char')).toBeNull();
      expect(getLockedOffer('lock-char')).toBeNull();
    });

    it('scopes the lock per character', () => {
      lockShopSlot('lock-char', epicOffer);
      expect(getLockedShopSlot('other-char')).toBeNull();
    });

    it('ignores a corrupted stored value', () => {
      localStorage.setItem('bitbrawler_shop_lock_lock-char', '{not json');
      expect(getLockedShopSlot('lock-char')).toBeNull();
      expect(getLockedOffer('lock-char')).toBeNull();
    });

    it('ignores a stored offer with an invalid config index', () => {
      localStorage.setItem('bitbrawler_shop_lock_lock-char', JSON.stringify({ ...epicOffer, index: 99 }));
      expect(getLockedShopSlot('lock-char')).toBeNull();
    });

    it('falls back to memory when localStorage is unavailable', () => {
      vi.stubGlobal('localStorage', undefined);
      try {
        lockShopSlot('memory-char', epicOffer);
        expect(getLockedShopSlot('memory-char')).toBe(3);
        expect(getLockedOffer('memory-char')).toEqual(epicOffer);
        unlockShopSlot('memory-char');
        expect(getLockedOffer('memory-char')).toBeNull();
      } finally {
        vi.unstubAllGlobals();
      }
    });
  });

  describe('mergeLockedOffer', () => {
    it('returns the daily offers untouched without a lock', () => {
      const daily = getShopOffers(makeCharacter(), ITEM_ASSETS, '2026-12-13', () => 0.1);
      expect(mergeLockedOffer(daily, null)).toEqual(daily);
    });

    it('replaces the daily offer that shares the locked config index', () => {
      const daily = getShopOffers(makeCharacter(), ITEM_ASSETS, '2026-12-13', () => 0.1);
      const lockedAtPosition1: ShopOffer = { ...epicOffer, index: daily[1].index };
      const merged = mergeLockedOffer(daily, lockedAtPosition1);
      expect(merged).toHaveLength(daily.length);
      expect(merged[1]).toEqual(lockedAtPosition1);
    });

    it('appends the locked offer when its slot is not in the daily list', () => {
      const daily = getShopOffers(makeCharacter(), ITEM_ASSETS, '2026-12-13', () => 0.1);
      expect(daily.map((o) => o.index)).not.toContain(epicOffer.index);
      const merged = mergeLockedOffer(daily, epicOffer);
      expect(merged).toHaveLength(daily.length + 1);
      expect(merged[merged.length - 1]).toEqual(epicOffer);
    });

    it('does not duplicate the locked offer', () => {
      const daily = getShopOffers(makeCharacter(), ITEM_ASSETS, '2026-12-13', () => 0.1);
      const merged = mergeLockedOffer(mergeLockedOffer(daily, epicOffer), epicOffer);
      expect(merged.filter((o) => o.index === epicOffer.index)).toHaveLength(1);
    });
  });

  describe('locked offer survives the reroll', () => {
    it('keeps the locked offer in the rerolled list', () => {
      lockShopSlot('lock-char', epicOffer);
      const result = rerollShopOffers(makeCharacter(), ITEM_ASSETS, '2026-12-13');
      expect(result).not.toBeNull();
      expect(result!.offers.some((o) => o.index === 3 && o.item?.id === 'flame_dagger')).toBe(true);
    });

    it('keeps the locked offer in the daily list across days', () => {
      lockShopSlot('lock-char', epicOffer);
      const day1 = getShopOffers(makeCharacter(), ITEM_ASSETS, '2026-12-13');
      const day2 = getShopOffers(makeCharacter(), ITEM_ASSETS, '2026-12-14');
      for (const offers of [day1, day2]) {
        expect(offers.some((o) => o.index === 3 && o.item?.id === 'flame_dagger')).toBe(true);
      }
    });

    it('leaves the daily list unchanged without a lock', () => {
      const offers = getShopOffers(makeCharacter(), ITEM_ASSETS, '2026-12-13');
      expect(offers.some((o) => o.index === 3 && o.item?.id === 'flame_dagger')).toBe(false);
    });
  });
});
