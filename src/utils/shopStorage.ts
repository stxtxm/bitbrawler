import { SHOP_OFFER_COUNT } from '../data/shopConstants';
import { consumeAd } from './rewardedAdUtils';
import type { ShopOffer } from './shopUtils';

const STORAGE_KEY = 'bitbrawler_shop_purchases';
const LOCK_STORAGE_KEY = 'bitbrawler_shop_lock';

interface ShopPurchases {
  [date: string]: boolean[] | boolean | number;
}

/**
 * In-memory fallback used when localStorage is unavailable (Node.js / tests).
 */
const memoryStore = new Map<string, ShopPurchases>();

function isLocalStorageAvailable(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem !== undefined;
  } catch {
    return false;
  }
}

function getStoreKey(characterId: string): string {
  return `${STORAGE_KEY}_${characterId}`;
}

/**
 * Load shop purchases for a character.
 */
export function loadShopPurchases(characterId: string): ShopPurchases {
  if (!isLocalStorageAvailable()) {
    return memoryStore.get(getStoreKey(characterId)) ?? {};
  }
  try {
    const raw = localStorage.getItem(getStoreKey(characterId));
    if (!raw) return {};
    return JSON.parse(raw) as ShopPurchases;
  } catch {
    return {};
  }
}

/**
 * Save shop purchases for a character.
 */
export function saveShopPurchases(characterId: string, purchases: ShopPurchases): void {
  if (!isLocalStorageAvailable()) {
    memoryStore.set(getStoreKey(characterId), { ...purchases });
    return;
  }
  try {
    localStorage.setItem(getStoreKey(characterId), JSON.stringify(purchases));
  } catch {
    // Storage full or unavailable — silently degrade
  }
}

/**
 * Clear purchase state — both in-memory store and (when available) localStorage.
 * Useful in tests.
 */
export function clearShopPurchases(characterId?: string): void {
  if (characterId) {
    memoryStore.delete(getStoreKey(characterId));
    try {
      localStorage?.removeItem(getStoreKey(characterId));
    } catch { /* ignore */ }
  } else {
    memoryStore.clear();
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < (localStorage?.length ?? 0); i++) {
        const key = localStorage?.key(i);
        if (key?.startsWith(STORAGE_KEY)) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach(key => localStorage?.removeItem(key));
    } catch { /* ignore */ }
  }
}

function getRerollKey(dateStr: string): string {
  return `${dateStr}_reroll`;
}

function getFreeRerollKey(dateStr: string): string {
  return `${dateStr}_free_rerolls`;
}

/**
 * Check if reroll was already used today.
 */
export function isRerollUsed(characterId: string, dateStr?: string): boolean {
  const today = dateStr ?? new Date().toISOString().slice(0, 10);
  const purchases = loadShopPurchases(characterId);
  return purchases[getRerollKey(today)] === true;
}

/**
 * Mark reroll as used today.
 */
export function markRerollUsed(characterId: string, dateStr?: string): void {
  const today = dateStr ?? new Date().toISOString().slice(0, 10);
  const purchases = loadShopPurchases(characterId);
  purchases[getRerollKey(today)] = true;
  saveShopPurchases(characterId, purchases);
}

/**
 * Clear reroll flag for tests.
 */
export function clearRerollUsed(characterId?: string, dateStr?: string): void {
  if (characterId) {
    const today = dateStr ?? new Date().toISOString().slice(0, 10);
    const purchases = loadShopPurchases(characterId);
    delete purchases[getRerollKey(today)];
    saveShopPurchases(characterId, purchases);
  }
}

export function getFreeRerolls(characterId: string, dateStr?: string): number {
  const today = dateStr ?? new Date().toISOString().slice(0, 10);
  const purchases = loadShopPurchases(characterId);
  const value = purchases[getFreeRerollKey(today)];
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

export function grantFreeReroll(characterId: string, dateStr?: string, amount = 1): number {
  const today = dateStr ?? new Date().toISOString().slice(0, 10);
  const purchases = loadShopPurchases(characterId);
  const current = getFreeRerolls(characterId, today);
  const delta = Number.isFinite(amount) && amount > 0 ? Math.floor(amount) : 0;
  const next = current + delta;
  purchases[getFreeRerollKey(today)] = next;
  saveShopPurchases(characterId, purchases);
  return next;
}

export function consumeFreeReroll(characterId: string, dateStr?: string): boolean {
  const today = dateStr ?? new Date().toISOString().slice(0, 10);
  const current = getFreeRerolls(characterId, today);
  if (current <= 0) return false;
  const purchases = loadShopPurchases(characterId);
  purchases[getFreeRerollKey(today)] = current - 1;
  saveShopPurchases(characterId, purchases);
  return true;
}

export function grantRewardedReroll(characterId: string, now: number = Date.now()): boolean {
  return consumeAd('shop_reroll', characterId, now);
}

const lockMemoryStore = new Map<string, ShopOffer>();

function getLockKey(characterId: string): string {
  return `${LOCK_STORAGE_KEY}_${characterId}`;
}

function isShopOffer(value: unknown): value is ShopOffer {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<ShopOffer>;
  return (
    typeof candidate.index === 'number'
    && Number.isInteger(candidate.index)
    && candidate.index >= 0
    && candidate.index < SHOP_OFFER_COUNT
    && (candidate.type === 'item' || candidate.type === 'lootbox')
    && typeof candidate.price === 'number'
    && typeof candidate.label === 'string'
    && (candidate.item === null || (
      typeof candidate.item === 'object'
      && candidate.item !== null
      && typeof candidate.item.id === 'string'
      && typeof candidate.item.name === 'string'
      && typeof candidate.item.rarity === 'string'
    ))
  );
}

export function getLockedOffer(characterId: string): ShopOffer | null {
  if (!isLocalStorageAvailable()) return lockMemoryStore.get(getLockKey(characterId)) ?? null;
  try {
    const raw = localStorage.getItem(getLockKey(characterId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isShopOffer(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function getLockedShopSlot(characterId: string): number | null {
  return getLockedOffer(characterId)?.index ?? null;
}

export function lockShopSlot(characterId: string, offer: ShopOffer): void {
  if (!isLocalStorageAvailable()) {
    lockMemoryStore.set(getLockKey(characterId), offer);
    return;
  }
  try {
    localStorage.setItem(getLockKey(characterId), JSON.stringify(offer));
  } catch {
    lockMemoryStore.set(getLockKey(characterId), offer);
  }
}

export function unlockShopSlot(characterId: string): void {
  lockMemoryStore.delete(getLockKey(characterId));
  if (!isLocalStorageAvailable()) return;
  try {
    localStorage.removeItem(getLockKey(characterId));
  } catch {
    return;
  }
}

export function clearShopLock(characterId?: string): void {
  if (characterId) {
    lockMemoryStore.delete(getLockKey(characterId));
  } else {
    lockMemoryStore.clear();
  }
  if (!isLocalStorageAvailable()) return;
  try {
    if (characterId) {
      localStorage.removeItem(getLockKey(characterId));
      return;
    }
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(LOCK_STORAGE_KEY)) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach(key => localStorage.removeItem(key));
  } catch {
    return;
  }
}

/**
 * Check if a specific offer was purchased today.
 */
export function isOfferPurchased(characterId: string, index: number, dateStr?: string): boolean {
  const today = dateStr ?? new Date().toISOString().slice(0, 10);
  const purchases = loadShopPurchases(characterId);
  const day = purchases[today];
  if (!Array.isArray(day)) return false;
  return day[index] === true;
}

/**
 * Mark an offer as purchased today and persist.
 */
export function markOfferPurchased(characterId: string, index: number, dateStr?: string): void {
  const today = dateStr ?? new Date().toISOString().slice(0, 10);
  const purchases = loadShopPurchases(characterId);
  if (!purchases[today] || typeof purchases[today] === 'boolean') {
    purchases[today] = Array.from({ length: SHOP_OFFER_COUNT }, () => false);
  }
  (purchases[today] as boolean[])[index] = true;
  saveShopPurchases(characterId, purchases);
}
