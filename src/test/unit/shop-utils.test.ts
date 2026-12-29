import { describe, it, expect, beforeEach } from 'vitest';
import { Character } from '../../types/Character';
import { ITEM_ASSETS } from '../../data/itemAssets';
import { SHOP_OFFERS, WELCOME_OFFER_INDEX, WELCOME_OFFER_MAX_LEVEL, getShopPrice } from '../../data/shopConstants';
import {
  getShopOfferPurchaseInfo,
  getPlayerTier,
  getNextShopTier,
  analyzeInventoryGaps,
  getDailyShopSpecial,
  type ShopPurchase,
} from '../../utils/shopUtils';

// ─── Pure Functions Under Test ───────────────────────────────────────────

let buyShopOffer: (index: number, character: Character, items: typeof ITEM_ASSETS, dateStr?: string, rng?: () => number) => ShopPurchase | null;
let getShopOffers: (character: Character, items: typeof ITEM_ASSETS, dateStr?: string, rng?: () => number) => ShopOffer[];
let canBuyOffer: (index: number, character: Character) => boolean;
let isOfferSoldOut: (index: number, character: Character, dateStr?: string) => boolean;
let resetDailyPurchases: (character: Character, dateStr?: string) => Character;
let rerollShopOffers: (character: Character, items: typeof ITEM_ASSETS, dateStr?: string) => { character: Character; offers: ShopOffer[] } | null;

interface ShopOffer {
  index: number;
  type: 'item' | 'lootbox';
  price: number;
  label: string;
  item: { id: string; name: string; rarity: string } | null;
}

function makeCharacter(overrides: Partial<Character> = {}): Character {
  return {
    id: 'test-char',
    seed: 'test-seed',
    name: 'TestChar',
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
    essence: 500,
    itemUpgrades: {},
    lastLootRoll: 0,
    lootboxStreak: 0,
    ...overrides,
  };
}

function getTodayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

describe('shop-utils (TDD)', () => {
  beforeEach(async () => {
    const storage = await import('../../utils/shopStorage');
    storage.clearShopPurchases();
    const mod = await import('../../utils/shopUtils');
    buyShopOffer = mod.buyShopOffer;
    getShopOffers = mod.getShopOffers;
    canBuyOffer = mod.canBuyOffer;
    isOfferSoldOut = mod.isOfferSoldOut;
    resetDailyPurchases = mod.resetDailyPurchases;
    rerollShopOffers = mod.rerollShopOffers;
  });

  // ─── getShopOffers ───────────────────────────────────────────────────────

  describe('getShopOffers', () => {
    it('returns exactly 3 offers', () => {
      const char = makeCharacter({ level: 5 });
      const offers = getShopOffers(char, ITEM_ASSETS);
      expect(offers).toHaveLength(3);
    });

    it('all offers have valid prices from SHOP_OFFERS', () => {
      const char = makeCharacter({ level: 5 });
      const offers = getShopOffers(char, ITEM_ASSETS);
      offers.forEach((offer, i) => {
        expect(offer.price).toBe(SHOP_OFFERS[i].price);
      });
    });

    it('offer types match SHOP_OFFERS config', () => {
      const char = makeCharacter({ level: 5 });
      const offers = getShopOffers(char, ITEM_ASSETS);
      offers.forEach((offer, i) => {
        expect(offer.type).toBe(SHOP_OFFERS[i].type);
        // Epic guarantee may replace Pièce rare with Objet épique
        if (SHOP_OFFERS[i].label === 'Pièce rare' && offer.label === 'Objet épique') return;
        expect(offer.label).toBe(SHOP_OFFERS[i].label);
      });
    });

    it('offer 0 and 1 return an item eligible for character level', () => {
      const char = makeCharacter({ level: 5 });
      const offers = getShopOffers(char, ITEM_ASSETS);
      // Offer 0 and 1 are items
      for (let i = 0; i < 2; i++) {
        expect(offers[i].type).toBe('item');
        expect(offers[i].item).not.toBeNull();
        expect(offers[i].item!.rarity).toBeTruthy();
      }
    });

    it('offer 2 is a lootbox (no item preview)', () => {
      const char = makeCharacter({ level: 5 });
      const offers = getShopOffers(char, ITEM_ASSETS);
      expect(offers[2].type).toBe('lootbox');
      expect(offers[2].item).toBeNull();
    });

    it('offer 0 item rarity is in common/uncommon/rare pool', () => {
      const char = makeCharacter({ level: 5 });
      // Use deterministic RNG to control which item is selected
      // rng=0 → first cumulative weight → common
      const offers0 = getShopOffers(char, ITEM_ASSETS, getTodayStr(), () => 0);
      expect(['common', 'uncommon', 'rare']).toContain(offers0[0].item!.rarity);
    });

    it('offer 1 item rarity is in rare/epic pool', () => {
      const char = makeCharacter({ level: 5 });
      const offers1 = getShopOffers(char, ITEM_ASSETS, getTodayStr(), () => 0.5);
      expect(['rare', 'epic']).toContain(offers1[1].item!.rarity);
    });

    it('offers are stable for the same date', () => {
      const char = makeCharacter({ level: 5 });
      const dateStr = '2026-07-06';
      const offersA = getShopOffers(char, ITEM_ASSETS, dateStr);
      const offersB = getShopOffers(char, ITEM_ASSETS, dateStr);
      expect(offersA[0].item!.id).toBe(offersB[0].item!.id);
      expect(offersA[1].item!.id).toBe(offersB[1].item!.id);
    });

    it('offers change on different days', () => {
      const char = makeCharacter({ level: 5 });
      const offersA = getShopOffers(char, ITEM_ASSETS, '2026-07-06');
      const offersB = getShopOffers(char, ITEM_ASSETS, '2026-07-07');
      // Very unlikely to roll same item on different days
      expect(offersA[0].item!.id).not.toBe(offersB[0].item!.id);
    });

    it('item offer uses level-appropriate items (requiredLevel <= char level)', () => {
      const char = makeCharacter({ level: 3 });
      const offers = getShopOffers(char, ITEM_ASSETS);
      for (let i = 0; i < 2; i++) {
        const itemData = ITEM_ASSETS.find(a => a.id === offers[i].item!.id);
        expect(itemData).toBeDefined();
        expect(itemData!.requiredLevel).toBeLessThanOrEqual(3);
      }
    });

    it('returns valid item ids that exist in ITEM_ASSETS', () => {
      const char = makeCharacter({ level: 10 });
      const offers = getShopOffers(char, ITEM_ASSETS);
      for (let i = 0; i < 2; i++) {
        const found = ITEM_ASSETS.find(a => a.id === offers[i].item!.id);
        expect(found).toBeDefined();
      }
    });

    it('returns no epic items for LVL < 10 (epic unlock gate, issue #726)', () => {
      const char = makeCharacter({ level: 5, inventory: [] });
      for (const rng of [() => 0, () => 0.5, () => 0.99]) {
        const offers = getShopOffers(char, ITEM_ASSETS, getTodayStr(), rng);
        for (const offer of offers) {
          if (offer.type === 'item' && offer.item) {
            expect(offer.item.rarity).not.toBe('epic');
          }
        }
      }
    });

    it('still guarantees an epic offer at LVL >= 10 (epic unlock gate, issue #726)', () => {
      const char = makeCharacter({ level: 12, inventory: [] });
      const offers = getShopOffers(char, ITEM_ASSETS, getTodayStr(), () => 0);
      const epics = offers.filter(o => o.item?.rarity === 'epic');
      expect(epics.length).toBeGreaterThanOrEqual(1);
    });

    it('cheapest offer is reachable within 3-7 days of real essence income (~4.75/run, issue #726)', () => {
      const dailyIncome = 4.75;
      const firstPurchaseDays = SHOP_OFFERS[0].price / dailyIncome;
      expect(SHOP_OFFERS[0].price).toBeLessThanOrEqual(30);
      expect(firstPurchaseDays).toBeLessThanOrEqual(6.4);
    });

    it('filters by date-based seed so same-day offers are identical regardless of call order', () => {
      const char = makeCharacter({ level: 5 });
      const dateStr = '2026-07-06';
      const offers1 = getShopOffers(char, ITEM_ASSETS, dateStr);
      const offers2 = getShopOffers(char, ITEM_ASSETS, dateStr);
      for (let i = 0; i < 3; i++) {
        expect(offers1[i].item?.id).toBe(offers2[i].item?.id);
      }
    });
  });

  // ─── canBuyOffer ─────────────────────────────────────────────────────────

  describe('canBuyOffer', () => {
    it('returns true when character has enough essence', () => {
      const char = makeCharacter({ essence: 500 });
      expect(canBuyOffer(0, char)).toBe(true);
    });

    it('returns false when character does not have enough essence', () => {
      const char = makeCharacter({ essence: 15 });
      expect(canBuyOffer(0, char)).toBe(false);
    });

    it('returns false for invalid index', () => {
      const char = makeCharacter({ essence: 500 });
      expect(canBuyOffer(99, char)).toBe(false);
    });

    it('returns false when essence is undefined', () => {
      const char = makeCharacter({ essence: undefined });
      expect(canBuyOffer(0, char)).toBe(false);
    });
  });

  // ─── isOfferSoldOut / daily purchases ────────────────────────────────────

  describe('isOfferSoldOut', () => {
    it('returns false when character has no shopPurchases', () => {
      const char = makeCharacter({});
      expect(isOfferSoldOut(0, char, getTodayStr())).toBe(false);
    });

    it('returns false when character has empty shopPurchases', () => {
      const char = makeCharacter({} as any);
      (char as any).shopPurchases = {};
      expect(isOfferSoldOut(0, char, getTodayStr())).toBe(false);
    });

    it('returns true after the offer was purchased today (via shopStorage)', async () => {
      const storage = await import('../../utils/shopStorage');
      storage.markOfferPurchased('test-char', 0, getTodayStr());
      const char = makeCharacter({});
      expect(isOfferSoldOut(0, char, getTodayStr())).toBe(true);
    });

    it('returns false for an offer purchased on a different day', () => {
      const char = makeCharacter({} as any);
      (char as any).shopPurchases = { '2026-07-04': [true, false, false] };
      expect(isOfferSoldOut(0, char, getTodayStr())).toBe(false);
    });
  });

  describe('resetDailyPurchases', () => {
    it('returns the character unchanged (no-op — purchases stored in shopStorage)', () => {
      const char = makeCharacter({});
      const result = resetDailyPurchases(char, getTodayStr());
      expect(result).toBe(char);
    });

    it('does not add shopPurchases to the character object', () => {
      const char = makeCharacter({});
      const result = resetDailyPurchases(char, getTodayStr());
      expect((result as any).shopPurchases).toBeUndefined();
    });
  });

  // ─── buyShopOffer ────────────────────────────────────────────────────────

  describe('buyShopOffer', () => {
    it('deducts essence and adds item to inventory (offer 0)', () => {
      const char = makeCharacter({ essence: 500, inventory: [] });
      const result = buyShopOffer(0, char, ITEM_ASSETS, getTodayStr(), () => 0);
      expect(result).not.toBeNull();
      expect(result!.character.essence).toBe(470); // 500 - 30 (issue #1265 rebalance +10%)
      expect(result!.character.inventory).toHaveLength(1);
    });

    it('deducts essence and adds item to inventory (offer 1)', () => {
      const char = makeCharacter({ essence: 500, inventory: [] });
      // Use RNG that naturally rolls epic so Pièce rare stays in rotation
      const offers = getShopOffers(char, ITEM_ASSETS, getTodayStr(), () => 0.1);
      const offer1 = offers.find(o => o.index === 1);
      if (!offer1) return; // Skip if epic guarantee replaced it
      const result = buyShopOffer(1, char, ITEM_ASSETS, getTodayStr(), () => 0.1);
      expect(result).not.toBeNull();
      expect(result!.character.essence).toBe(500 - SHOP_OFFERS[1].price);
      expect(result!.character.inventory).toHaveLength(1);
    });

    it('returns the purchase payload without marking — caller marks after persist', async () => {
      const char = makeCharacter({ essence: 500, inventory: [] });
      const result = buyShopOffer(0, char, ITEM_ASSETS, getTodayStr(), () => 0);
      expect(result).not.toBeNull();
      expect(result!.character.essence).toBe(470);
      expect(result!.character.inventory!.length).toBe(1);
      // Marking moved to GameContext AFTER the DB write succeeds (#768 follow-up):
      // an early mark showed SOLD while a transient failure left the purchase unpersisted.
      const storage = await import('../../utils/shopStorage');
      expect(storage.isOfferPurchased('test-char', 0, getTodayStr())).toBe(false);
    });

    it('returns null when not enough essence', () => {
      const char = makeCharacter({ essence: 15, inventory: [] });
      const result = buyShopOffer(0, char, ITEM_ASSETS, getTodayStr());
      expect(result).toBeNull();
    });

    it('returns null when offer already purchased today', async () => {
      const char = makeCharacter({ essence: 500, inventory: [] });
      const storage = await import('../../utils/shopStorage');
      storage.markOfferPurchased('test-char', 0, getTodayStr());
      const second = buyShopOffer(0, char, ITEM_ASSETS, getTodayStr(), () => 0);
      expect(second).toBeNull();
    });

    it('returns null for invalid offer index', () => {
      const char = makeCharacter({ essence: 500 });
      const result = buyShopOffer(99, char, ITEM_ASSETS, getTodayStr());
      expect(result).toBeNull();
    });

    it('adds item to existing inventory', () => {
      const char = makeCharacter({ essence: 500, inventory: ['rusty_sword'] });
      const result = buyShopOffer(0, char, ITEM_ASSETS, getTodayStr(), () => 0);
      expect(result).not.toBeNull();
      expect(result!.character.inventory).toHaveLength(2);
    });

    it('does not modify original character (immutable)', () => {
      const char = makeCharacter({ essence: 500, inventory: [] });
      const originalEssence = char.essence;
      buyShopOffer(0, char, ITEM_ASSETS, getTodayStr(), () => 0);
      expect(char.essence).toBe(originalEssence);
    });

    it('lootbox offer (index 2) adds a lootbox-rolled item to inventory', () => {
      const char = makeCharacter({ essence: 500, inventory: [] });
      const result = buyShopOffer(2, char, ITEM_ASSETS, getTodayStr(), () => 0);
      expect(result).not.toBeNull();
      expect(result!.character.essence).toBe(450); // 500 - 50 (issue #1265 rebalance +10%)
      expect(result!.character.inventory).toHaveLength(1);
      const itemData = ITEM_ASSETS.find(a => a.id === result!.character.inventory![0]);
      expect(itemData).toBeDefined();
      // The rolled item is returned so the shop UI can reveal what dropped
      expect(result!.grantedItem).not.toBeNull();
      expect(result!.grantedItem!.id).toBe(result!.character.inventory![0]);
    });

    it('returns the offer item as grantedItem for direct item offers', () => {
      const char = makeCharacter({ essence: 500, inventory: [] });
      const result = buyShopOffer(0, char, ITEM_ASSETS, getTodayStr(), () => 0);
      expect(result).not.toBeNull();
      expect(result!.grantedItem).not.toBeNull();
      expect(result!.grantedItem!.id).toBe(result!.character.inventory![0]);
    });

    it('lootbox offer charges full 350 essence', () => {
      const char = makeCharacter({ essence: 600, inventory: [] });
      const result = buyShopOffer(2, char, ITEM_ASSETS, getTodayStr(), () => 0.5);
      expect(result).not.toBeNull();
      expect(result!.character.essence).toBe(550); // 600 - 50 (issue #1265 rebalance +10%)
    });
  });

  // ─── getShopPrice ────────────────────────────────────────────────────────

  describe('getShopPrice', () => {
    it('returns 30 for offer 0', () => {
      expect(getShopPrice(0)).toBe(30);
    });

    it('returns 58 for offer 1', () => {
      expect(getShopPrice(1)).toBe(58);
    });

    it('returns 50 for offer 2', () => {
      expect(getShopPrice(2)).toBe(50);
    });

    it('returns 88 for offer 3 (Objet épique)', () => {
      expect(getShopPrice(3)).toBe(88);
    });

    it('returns 15 for the welcome offer', () => {
      expect(getShopPrice(WELCOME_OFFER_INDEX)).toBe(15);
    });

    it('throws for invalid index', () => {
      expect(() => getShopPrice(99)).toThrow();
    });
  });

  // ─── SHOP_OFFERS alignment ───────────────────────────────────────────────

  describe('SHOP_OFFERS alignment', () => {
    it('has 4 standard offers plus the welcome shelf', () => {
      expect(SHOP_OFFERS).toHaveLength(5);
      expect(WELCOME_OFFER_INDEX).toBe(4);
    });

    it('welcome offer is a cheap common/uncommon item', () => {
      const welcome = SHOP_OFFERS[WELCOME_OFFER_INDEX];
      expect(welcome.type).toBe('item');
      expect(welcome.price).toBeLessThan(SHOP_OFFERS[0].price);
      expect(welcome.rarityPool).toEqual(['common', 'uncommon']);
    });

    it('first offer is item type with common/uncommon/rare pool', () => {
      expect(SHOP_OFFERS[0].type).toBe('item');
      expect(SHOP_OFFERS[0].rarityPool).toEqual(['common', 'uncommon', 'rare']);
    });

    it('second offer is item type with rare/epic pool', () => {
      expect(SHOP_OFFERS[1].type).toBe('item');
      expect(SHOP_OFFERS[1].rarityPool).toEqual(['rare', 'epic']);
    });

    it('third offer is lootbox type with null pool', () => {
      expect(SHOP_OFFERS[2].type).toBe('lootbox');
      expect(SHOP_OFFERS[2].rarityPool).toBeNull();
    });
  });

  // ─── Welcome shelf (QA-FRESH accessibility, #1388) ──────────────────────

  describe('welcome shelf', () => {
    const today = '2026-11-20';

    it('shows the welcome offer to a low-level player below the cheapest price', () => {
      const char = makeCharacter({ level: 5, essence: 8.9, inventory: [] });
      const offers = getShopOffers(char, ITEM_ASSETS, today, () => 0);
      expect(offers).toHaveLength(3);
      const welcome = offers.find((o) => o.index === WELCOME_OFFER_INDEX);
      expect(welcome).toBeDefined();
      expect(welcome!.price).toBe(15);
      expect(welcome!.type).toBe('item');
    });

    it('does not replace the standard offer once the player can afford it', () => {
      const char = makeCharacter({ level: 5, essence: SHOP_OFFERS[0].price, inventory: [] });
      const offers = getShopOffers(char, ITEM_ASSETS, today, () => 0);
      expect(offers.some((o) => o.index === WELCOME_OFFER_INDEX)).toBe(false);
      expect(offers[0].index).toBe(0);
    });

    it('is restricted to characters at or below WELCOME_OFFER_MAX_LEVEL', () => {
      const char = makeCharacter({ level: WELCOME_OFFER_MAX_LEVEL + 1, essence: 0, inventory: [] });
      const offers = getShopOffers(char, ITEM_ASSETS, today, () => 0);
      expect(offers.some((o) => o.index === WELCOME_OFFER_INDEX)).toBe(false);
    });

    it('is purchasable and deducts its own price', () => {
      const char = makeCharacter({ level: 5, essence: 20, inventory: [] });
      const result = buyShopOffer(WELCOME_OFFER_INDEX, char, ITEM_ASSETS, today, () => 0);
      expect(result).not.toBeNull();
      expect(result!.character.essence).toBe(5);
      expect(result!.character.inventory).toHaveLength(1);
      expect(canBuyOffer(WELCOME_OFFER_INDEX, char)).toBe(true);
    });

    it('never offers an epic item through the welcome shelf', () => {
      const char = makeCharacter({ level: 5, essence: 0, inventory: [] });
      for (const rng of [() => 0, () => 0.5, () => 0.99]) {
        const offers = getShopOffers(char, ITEM_ASSETS, today, rng);
        const welcome = offers.find((o) => o.index === WELCOME_OFFER_INDEX);
        if (welcome?.item) {
          expect(welcome.item.rarity).not.toBe('epic');
        }
      }
    });
  });

  // ─── rerollShopOffers ──────────────────────────────────────────────────────

  describe('rerollShopOffers', () => {
    it('returns new offers when character has enough essence and reroll not used', () => {
      const char = makeCharacter({ essence: 100 });
      const result = rerollShopOffers(char, ITEM_ASSETS, getTodayStr());
      expect(result).not.toBeNull();
      expect(result!.offers).toHaveLength(4);
      expect(result!.character.essence).toBe(90); // 100 - 10 (issue #1098 rebalance +10%)
    });

    it('returns offers with valid structure', () => {
      const char = makeCharacter({ essence: 100 });
      const result = rerollShopOffers(char, ITEM_ASSETS, getTodayStr());
      expect(result).not.toBeNull();
      result!.offers.forEach((offer) => {
        expect(offer).toHaveProperty('index');
        expect(offer).toHaveProperty('type');
        expect(offer).toHaveProperty('price');
        expect(offer).toHaveProperty('label');
      });
    });

    it('returns null when character does not have 10 essence', () => {
      const char = makeCharacter({ essence: 5 });
      const result = rerollShopOffers(char, ITEM_ASSETS, getTodayStr());
      expect(result).toBeNull();
    });

    it('returns null when reroll already used today', async () => {
      const storage = await import('../../utils/shopStorage');
      storage.markRerollUsed('test-char', getTodayStr());
      const char = makeCharacter({ essence: 100 });
      const result = rerollShopOffers(char, ITEM_ASSETS, getTodayStr());
      expect(result).toBeNull();
    });

    it('allows reroll again on a different day', async () => {
      const storage = await import('../../utils/shopStorage');
      storage.markRerollUsed('test-char', '2026-07-06');
      const char = makeCharacter({ essence: 100 });
      const result = rerollShopOffers(char, ITEM_ASSETS, getTodayStr());
      expect(result).not.toBeNull();
      expect(result!.offers).toHaveLength(4);
    });

    it('returns different offers than the original getShopOffers', () => {
      const char = makeCharacter({ essence: 100, level: 10 });
      // Le tirage d'un jour donné peut retomber sur les mêmes objets (les
      // paliers bas puisent dans le même petit vivier) : on vérifie plusieurs
      // dates au lieu de parier la CI sur la graine du jour.
      const days = [getTodayStr(), '2026-01-01', '2026-07-07', '2026-10-01'];
      const changed = days.some((day) => {
        const original = getShopOffers(char, ITEM_ASSETS, day, () => 0);
        const result = rerollShopOffers(char, ITEM_ASSETS, day);
        if (!result) return false;
        const originalIds = original.map((o) => o.item?.id ?? 'lootbox');
        const rerollIds = result.offers.map((o) => o.item?.id ?? 'lootbox');
        // With different seeds, they should not all be identical
        return originalIds.some((id, i) => id !== rerollIds[i]);
      });
      expect(changed).toBe(true);
    });

    it('deducts exactly 10 essence from character', () => {
      const char = makeCharacter({ essence: 200 });
      const result = rerollShopOffers(char, ITEM_ASSETS, getTodayStr());
      expect(result).not.toBeNull();
      expect(result!.character.essence).toBe(190); // 200 - 10 (issue #1098 rebalance +10%)
    });

    it('does not modify the original character object (immutable)', () => {
      const char = makeCharacter({ essence: 100 });
      const originalEssence = char.essence;
      rerollShopOffers(char, ITEM_ASSETS, getTodayStr());
      expect(char.essence).toBe(originalEssence);
    });

    it('returns null when essence is 0', () => {
      const char = makeCharacter({ essence: 0 });
      const result = rerollShopOffers(char, ITEM_ASSETS, getTodayStr());
      expect(result).toBeNull();
    });

    it('reroll offers respect the epic unlock gate for LVL < 10', () => {
      const char = makeCharacter({ essence: 100, level: 5, inventory: [] });
      const result = rerollShopOffers(char, ITEM_ASSETS, getTodayStr());
      expect(result).not.toBeNull();
      result!.offers.forEach((offer) => {
        if (offer.type === 'item' && offer.item) {
          expect(offer.item.rarity).not.toBe('epic');
        }
      });
    });
  });

  // ─── getShopOfferPurchaseInfo (telemetry #1230) ─────────────────────────

  describe('getShopOfferPurchaseInfo', () => {
    it('maps the CONFIG index, not the array position (eager epic at position 1)', () => {
      // The daily list above level 10 is [0, 3, 2]: config 3 (80 💎) sits at
      // array position 1. Indexing the array recorded price 0 for the most
      // expensive offer — this helper is the regression guard.
      expect(getShopOfferPurchaseInfo(0)).toEqual({ label: 'Marchandise', price: 30 });
      expect(getShopOfferPurchaseInfo(1)).toEqual({ label: 'Pièce rare', price: 58 });
      expect(getShopOfferPurchaseInfo(2)).toEqual({ label: 'Coffre mystère', price: 50 });
      expect(getShopOfferPurchaseInfo(3)).toEqual({ label: 'Objet épique', price: 88 });
    });

    it('returns null for an unknown index so the caller can fall back', () => {
      expect(getShopOfferPurchaseInfo(99)).toBeNull();
      expect(getShopOfferPurchaseInfo(-1)).toBeNull();
    });
  });

  // ─── Tier resolution (#2136) ─────────────────────────────────────────────

  describe('getPlayerTier', () => {
    it('maps levels 1-10 to Novice', () => {
      expect(getPlayerTier(1).id).toBe('novice');
      expect(getPlayerTier(5).label).toBe('Novice');
      expect(getPlayerTier(10).id).toBe('novice');
    });

    it('maps levels 11-30 to Adventurer', () => {
      expect(getPlayerTier(11).id).toBe('adventurer');
      expect(getPlayerTier(20).label).toBe('Adventurer');
      expect(getPlayerTier(30).id).toBe('adventurer');
    });

    it('maps levels 31+ to Veteran', () => {
      expect(getPlayerTier(31).id).toBe('veteran');
      expect(getPlayerTier(60).label).toBe('Veteran');
    });

    it('exposes tier level boundaries', () => {
      expect(getPlayerTier(1).minLevel).toBe(1);
      expect(getPlayerTier(10).maxLevel).toBe(10);
      expect(getPlayerTier(11).minLevel).toBe(11);
      expect(getPlayerTier(30).maxLevel).toBe(30);
      expect(getPlayerTier(31).minLevel).toBe(31);
      expect(getPlayerTier(31).maxLevel).toBeNull();
    });

    it('getNextShopTier returns the next tier or null at max', () => {
      expect(getNextShopTier(10)?.id).toBe('adventurer');
      expect(getNextShopTier(30)?.id).toBe('veteran');
      expect(getNextShopTier(50)).toBeNull();
    });
  });

  // ─── Inventory gap analysis (#2136) ──────────────────────────────────────

  describe('analyzeInventoryGaps', () => {
    it('ranks items filling a completely empty slot first', () => {
      const char = makeCharacter({ level: 5, inventory: [], equippedItems: { weapon: null, armor: null, accessory: null } });
      const gaps = analyzeInventoryGaps(char, ITEM_ASSETS);
      expect(gaps.length).toBeGreaterThan(0);
      expect(gaps[0].reason).toBe('empty-slot');
      expect(gaps[0].score).toBeGreaterThan(gaps[gaps.length - 1].score);
    });

    it('prioritises missing items over items already in inventory', () => {
      const char = makeCharacter({ level: 5, inventory: [], equippedItems: { weapon: null, armor: null, accessory: null } });
      const gaps = analyzeInventoryGaps(char, ITEM_ASSETS);
      const ownedId = gaps[0].item.id;
      const charWithOwned = makeCharacter({ level: 5, inventory: [ownedId], equippedItems: { weapon: null, armor: null, accessory: null } });
      const gapsAfter = analyzeInventoryGaps(charWithOwned, ITEM_ASSETS);
      expect(gapsAfter.find((g) => g.item.id === ownedId)!.score)
        .toBeLessThan(gaps[0].score);
    });

    it('scores an equipment upgrade above an already equipped equivalent', () => {
      const basic = ITEM_ASSETS.find((a) => a.id === 'rusty_sword')!;
      const better = ITEM_ASSETS.find((a) => a.slot === 'weapon' && a.requiredLevel <= 10 && a.rarity === 'rare')!;
      const char = makeCharacter({ level: 10, inventory: [basic.id], equippedItems: { weapon: basic.id, armor: null, accessory: null } });
      const gaps = analyzeInventoryGaps(char, [basic, better]);
      const basicGap = gaps.find((g) => g.item.id === basic.id)!;
      const betterGap = gaps.find((g) => g.item.id === better.id)!;
      expect(betterGap.score).toBeGreaterThan(basicGap.score);
      expect(['upgrade', 'empty-slot']).toContain(betterGap.reason);
    });

    it('excludes level-locked and legendary items', () => {
      const char = makeCharacter({ level: 5, inventory: [], equippedItems: { weapon: null, armor: null, accessory: null } });
      const gaps = analyzeInventoryGaps(char, ITEM_ASSETS);
      expect(gaps.every((g) => g.item.requiredLevel <= 5)).toBe(true);
      expect(gaps.every((g) => g.item.rarity !== 'legendary')).toBe(true);
    });
  });

  // ─── Progression-based daily special (#2136) ─────────────────────────────

  describe('getDailyShopSpecial', () => {
    it('is deterministic for the same character and date', () => {
      const char = makeCharacter({ level: 15, essence: 500, inventory: [] });
      const a = getDailyShopSpecial(char, ITEM_ASSETS, '2026-12-13');
      const b = getDailyShopSpecial(char, ITEM_ASSETS, '2026-12-13');
      expect(a).toEqual(b);
    });

    it('uses a config index as offer.index (never an array position)', () => {
      const char = makeCharacter({ level: 15, essence: 500, inventory: [] });
      const special = getDailyShopSpecial(char, ITEM_ASSETS, '2026-12-13');
      expect(SHOP_OFFERS[special.index]).toBeDefined();
      expect(special.label).toBe(SHOP_OFFERS[special.index].label);
      expect(special.price).toBe(getShopPrice(special.index));
    });

    it('offers the affordable welcome special to a novice who cannot afford Marchandise', () => {
      const char = makeCharacter({ level: 3, essence: 5, inventory: [] });
      const special = getDailyShopSpecial(char, ITEM_ASSETS, '2026-12-13');
      expect(special.index).toBe(WELCOME_OFFER_INDEX);
    });

    it('offers an epic progression special at veteran level', () => {
      const char = makeCharacter({ level: 35, essence: 500, inventory: [] });
      const special = getDailyShopSpecial(char, ITEM_ASSETS, '2026-12-13');
      expect(special.index).toBe(3);
      expect(special.item?.rarity).toBe('epic');
    });
  });

  // ─── Adaptive daily offers (#2136) ───────────────────────────────────────

  describe('adaptive daily offers', () => {
    it('prioritises a missing equipment slot over already owned items', () => {
      const weapon = ITEM_ASSETS.find((a) => a.slot === 'weapon' && a.requiredLevel <= 5 && a.rarity === 'common')!;
      const armor = ITEM_ASSETS.find((a) => a.slot === 'armor' && a.requiredLevel <= 5 && a.rarity === 'common')!;
      const char = makeCharacter({
        level: 5,
        essence: 500,
        inventory: [weapon.id],
        equippedItems: { weapon: weapon.id, armor: null, accessory: null },
      });
      const offers = getShopOffers(char, [weapon, armor], '2026-12-13', () => 0);
      expect(offers[0].item?.id).toBe(armor.id);
    });

    it('keeps config indices on epic replacement at level >= EPIC_UNLOCK_LEVEL', () => {
      const char = makeCharacter({ level: 12, essence: 500, inventory: [] });
      for (const rng of [() => 0, () => 0.25, () => 0.75]) {
        const offers = getShopOffers(char, ITEM_ASSETS, '2026-12-13', rng);
        const epic = offers.find((o) => o.item?.rarity === 'epic');
        expect(epic).toBeDefined();
        expect(getShopOfferPurchaseInfo(epic!.index)?.label).toBe(SHOP_OFFERS[epic!.index].label);
        expect(epic!.price).toBe(getShopPrice(epic!.index));
        expect(new Set(offers.map((o) => o.index)).size).toBe(offers.length);
      }
    });

    it('generates deterministic offers per charId and date', () => {
      const charA = makeCharacter({ id: 'char-A', level: 12, essence: 500, inventory: [] });
      const charB = makeCharacter({ id: 'char-B', level: 12, essence: 500, inventory: [] });
      const day1 = getShopOffers(charA, ITEM_ASSETS, '2026-12-13');
      const day1Again = getShopOffers(charA, ITEM_ASSETS, '2026-12-13');
      const day2 = getShopOffers(charA, ITEM_ASSETS, '2026-12-14');
      const otherChar = getShopOffers(charB, ITEM_ASSETS, '2026-12-13');
      expect(day1.map((o) => o.item?.id)).toEqual(day1Again.map((o) => o.item?.id));
      expect(day1.map((o) => o.item?.id)).not.toEqual(day2.map((o) => o.item?.id));
      expect(day1.map((o) => o.item?.id)).not.toEqual(otherChar.map((o) => o.item?.id));
    });
  });
});
