import { GAME_RULES } from '../config/gameRules';
import { getDailyResetKey } from './dailyReset';

const { PITY_THRESHOLD, SPAWN_CHANCE, DAILY_CAP } = GAME_RULES.GOLDEN_WISP;

const STORAGE_PREFIX = 'bitbrawler_golden_wisp_';

export interface GoldenWispState {
  fightsSinceWisp: number;
  dayKey: string;
  claimedToday: number;
}

const memoryStore = new Map<string, GoldenWispState>();

function storageKey(characterId: string): string {
  return `${STORAGE_PREFIX}${characterId}`;
}

function isLocalStorageAvailable(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem !== undefined;
  } catch {
    return false;
  }
}

function sanitizeCount(value: unknown, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.min(max, Math.max(0, Math.floor(value)));
}

function normalizeState(raw: unknown, now: number): GoldenWispState {
  const dayKey = getDailyResetKey(now);
  if (!raw || typeof raw !== 'object') {
    return { fightsSinceWisp: 0, dayKey, claimedToday: 0 };
  }
  const record = raw as Partial<Record<keyof GoldenWispState, unknown>>;
  return {
    fightsSinceWisp: sanitizeCount(record.fightsSinceWisp, PITY_THRESHOLD),
    dayKey,
    claimedToday: record.dayKey === dayKey ? sanitizeCount(record.claimedToday, DAILY_CAP) : 0,
  };
}

export function loadWispState(characterId: string, now: number = Date.now()): GoldenWispState {
  const key = storageKey(characterId);
  if (!isLocalStorageAvailable()) {
    return normalizeState(memoryStore.get(key), now);
  }
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return normalizeState(null, now);
    return normalizeState(JSON.parse(raw), now);
  } catch {
    return normalizeState(null, now);
  }
}

function saveWispState(characterId: string, state: GoldenWispState): void {
  const key = storageKey(characterId);
  if (!isLocalStorageAvailable()) {
    memoryStore.set(key, state);
    return;
  }
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    return;
  }
}

export function shouldSpawnWisp(
  characterId: string,
  now: number = Date.now(),
  rng: () => number = Math.random,
): boolean {
  const state = loadWispState(characterId, now);
  if (state.fightsSinceWisp >= PITY_THRESHOLD) return true;
  const roll = rng();
  return Number.isFinite(roll) && roll < SPAWN_CHANCE;
}

export function recordWispFight(
  characterId: string,
  now: number = Date.now(),
  spawned = false,
): GoldenWispState {
  const state = loadWispState(characterId, now);
  const next: GoldenWispState = {
    ...state,
    fightsSinceWisp: spawned ? 0 : Math.min(state.fightsSinceWisp + 1, PITY_THRESHOLD),
  };
  saveWispState(characterId, next);
  return next;
}

export function claimWispReward(characterId: string, now: number = Date.now()): boolean {
  const state = loadWispState(characterId, now);
  if (state.claimedToday >= DAILY_CAP) return false;
  saveWispState(characterId, { ...state, claimedToday: state.claimedToday + 1 });
  return true;
}
