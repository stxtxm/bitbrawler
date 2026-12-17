const STORAGE_KEY = 'bitbrawler_codex_rewards';

interface CodexRewardClaims {
  [characterId: string]: string[];
}

const memoryStore = new Map<string, string[]>();

function isLocalStorageAvailable(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem !== undefined;
  } catch {
    return false;
  }
}

function readAll(): CodexRewardClaims {
  if (!isLocalStorageAvailable()) {
    const result: CodexRewardClaims = {};
    memoryStore.forEach((value, key) => {
      result[key] = [...value];
    });
    return result;
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as CodexRewardClaims;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed;
  } catch {
    return {};
  }
}

function writeAll(claims: CodexRewardClaims): void {
  if (!isLocalStorageAvailable()) {
    memoryStore.clear();
    Object.entries(claims).forEach(([key, value]) => {
      memoryStore.set(key, [...value]);
    });
    return;
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(claims));
  } catch {
    // ignore storage failures
  }
}

export function loadCodexRewardClaims(characterId: string): string[] {
  if (!characterId) return [];
  if (!isLocalStorageAvailable()) {
    return [...(memoryStore.get(characterId) ?? [])];
  }
  const claims = readAll();
  const ids = claims[characterId];
  return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
}

export function saveCodexRewardClaims(characterId: string, claimIds: string[]): void {
  if (!characterId) return;
  const normalized = [...new Set(claimIds.filter((id): id is string => typeof id === 'string'))];
  if (!isLocalStorageAvailable()) {
    memoryStore.set(characterId, normalized);
    return;
  }
  const claims = readAll();
  claims[characterId] = normalized;
  writeAll(claims);
}

export function isCodexRewardClaimed(characterId: string, rewardId: string): boolean {
  if (!characterId || !rewardId) return false;
  return loadCodexRewardClaims(characterId).includes(rewardId);
}

export function claimCodexRewardId(characterId: string, rewardId: string): boolean {
  if (!characterId || !rewardId) return false;
  const current = loadCodexRewardClaims(characterId);
  if (current.includes(rewardId)) return false;
  saveCodexRewardClaims(characterId, [...current, rewardId]);
  return true;
}

export function clearCodexRewardClaims(characterId?: string): void {
  if (!characterId) {
    memoryStore.clear();
    try {
      localStorage?.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    return;
  }
  if (!isLocalStorageAvailable()) {
    memoryStore.delete(characterId);
    return;
  }
  const claims = readAll();
  delete claims[characterId];
  writeAll(claims);
}
