import {
  COSMETIC_SLOTS,
  getCosmeticById,
  isCosmeticSlot,
} from '../data/cosmeticCatalog';
import type { CosmeticItem, CosmeticSlot } from '../data/cosmeticCatalog';

const STORAGE_PREFIX = 'bitbrawler_cosmetics';

interface CosmeticState {
  owned: string[];
  equipped: Partial<Record<CosmeticSlot, string>>;
}

const memoryStore = new Map<string, CosmeticState>();

function isLocalStorageAvailable(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem !== undefined;
  } catch {
    return false;
  }
}

export function getCosmeticsStorageKey(characterId: string): string {
  return `${STORAGE_PREFIX}_${characterId}`;
}

function emptyState(): CosmeticState {
  return { owned: [], equipped: {} };
}

function normalizeState(raw: unknown): CosmeticState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return emptyState();
  const record = raw as Record<string, unknown>;
  const owned = Array.isArray(record.owned)
    ? Array.from(
        new Set(
          record.owned.filter(
            (id): id is string => typeof id === 'string' && Boolean(getCosmeticById(id)),
          ),
        ),
      )
    : [];
  const equipped: Partial<Record<CosmeticSlot, string>> = {};
  const rawEquipped = record.equipped;
  if (rawEquipped && typeof rawEquipped === 'object' && !Array.isArray(rawEquipped)) {
    const equippedRecord = rawEquipped as Record<string, unknown>;
    for (const slot of COSMETIC_SLOTS) {
      const value = equippedRecord[slot];
      if (typeof value !== 'string' || !owned.includes(value)) continue;
      const item = getCosmeticById(value);
      if (!item || item.family !== slot) continue;
      equipped[slot] = value;
    }
  }
  return { owned, equipped };
}

function loadState(characterId: string): CosmeticState {
  const key = getCosmeticsStorageKey(characterId);
  if (!isLocalStorageAvailable()) {
    return memoryStore.get(key) ?? emptyState();
  }
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return emptyState();
    return normalizeState(JSON.parse(raw));
  } catch {
    return emptyState();
  }
}

function saveState(characterId: string, state: CosmeticState): void {
  const key = getCosmeticsStorageKey(characterId);
  memoryStore.set(key, state);
  if (!isLocalStorageAvailable()) return;
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // Quota exceeded or storage disabled: keep the in-memory copy only.
  }
}

export function getOwnedCosmetics(characterId: string): CosmeticItem[] {
  return loadState(characterId).owned
    .map((id) => getCosmeticById(id))
    .filter((item): item is CosmeticItem => Boolean(item));
}

export function isOwned(characterId: string, cosmeticId: string): boolean {
  return loadState(characterId).owned.includes(cosmeticId);
}

export function grantCosmetic(characterId: string, cosmeticId: string): boolean {
  if (!getCosmeticById(cosmeticId)) return false;
  const state = loadState(characterId);
  if (state.owned.includes(cosmeticId)) return false;
  saveState(characterId, { ...state, owned: [...state.owned, cosmeticId] });
  return true;
}

export function equipCosmetic(characterId: string, cosmeticId: string): boolean {
  const item = getCosmeticById(cosmeticId);
  if (!item || !isCosmeticSlot(item.family)) return false;
  const state = loadState(characterId);
  if (!state.owned.includes(cosmeticId)) return false;
  saveState(characterId, {
    ...state,
    equipped: { ...state.equipped, [item.family]: cosmeticId },
  });
  return true;
}

export function getEquippedCosmetic(
  characterId: string,
  slot: CosmeticSlot,
): CosmeticItem | null {
  const equippedId = loadState(characterId).equipped[slot];
  if (!equippedId) return null;
  const item = getCosmeticById(equippedId);
  if (!item || item.family !== slot) return null;
  return item;
}

export function clearCosmetics(characterId?: string): void {
  if (characterId) {
    const key = getCosmeticsStorageKey(characterId);
    memoryStore.delete(key);
    if (!isLocalStorageAvailable()) return;
    try {
      localStorage.removeItem(key);
    } catch {
      // ignore
    }
    return;
  }
  memoryStore.clear();
  if (!isLocalStorageAvailable()) return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(STORAGE_PREFIX)) keys.push(key);
    }
    keys.forEach((key) => localStorage.removeItem(key));
  } catch {
    // ignore
  }
}
