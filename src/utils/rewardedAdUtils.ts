import {
  REWARDED_AD_DAILY_CAP,
  REWARDED_AD_PLACEMENTS,
  type RewardedAdPlacement,
} from '../config/rewardedAdConfig';
import { getDailyResetKey } from './dailyReset';

const STORAGE_PREFIX = 'bitbrawler_rewarded_ads_';
const DEFAULT_CHARACTER_ID = 'default';
const PLACEMENT_IDS: readonly string[] = REWARDED_AD_PLACEMENTS.map((placement) => placement.id);

interface AdReservation {
  id: string;
  placement: RewardedAdPlacement;
}

interface AdDailyState {
  characterId: string;
  dayKey: string;
  used: number;
  reservation: AdReservation | null;
}

interface AdArgs {
  placement: RewardedAdPlacement | null;
  characterId: string;
  now: number;
  optIn: boolean;
}

const memoryStore = new Map<string, AdDailyState>();
const knownKeys = new Set<string>();
let reservationCounter = 0;

export const getRewardedAdStorageKey = (characterId: string): string =>
  `${STORAGE_PREFIX}${characterId}`;

export const isRewardedAdPlacement = (value: unknown): value is RewardedAdPlacement =>
  typeof value === 'string' && PLACEMENT_IDS.includes(value);

const hasLocalStorage = (): boolean => {
  try {
    return typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function';
  } catch {
    return false;
  }
};

const createState = (characterId: string, now: number): AdDailyState => ({
  characterId,
  dayKey: getDailyResetKey(now),
  used: 0,
  reservation: null,
});

const parseState = (characterId: string, raw: string | null, now: number): AdDailyState => {
  const fresh = createState(characterId, now);
  if (!raw) return fresh;
  try {
    const parsed = JSON.parse(raw) as Partial<AdDailyState> | null;
    if (
      !parsed
      || parsed.characterId !== characterId
      || parsed.dayKey !== fresh.dayKey
      || typeof parsed.used !== 'number'
      || !Number.isInteger(parsed.used)
      || parsed.used < 0
    ) {
      return fresh;
    }
    const reservation = parsed.reservation;
    return {
      characterId,
      dayKey: fresh.dayKey,
      used: Math.min(parsed.used, REWARDED_AD_DAILY_CAP),
      reservation:
        reservation
        && typeof reservation.id === 'string'
        && isRewardedAdPlacement(reservation.placement)
        ? { id: reservation.id, placement: reservation.placement }
        : null,
    };
  } catch {
    return fresh;
  }
};

const readState = (characterId: string, now: number): AdDailyState => {
  const dayKey = getDailyResetKey(now);
  if (!hasLocalStorage()) {
    const stored = memoryStore.get(characterId);
    return stored && stored.dayKey === dayKey ? stored : createState(characterId, now);
  }
  try {
    return parseState(characterId, localStorage.getItem(getRewardedAdStorageKey(characterId)), now);
  } catch {
    return createState(characterId, now);
  }
};

const writeState = (state: AdDailyState): void => {
  memoryStore.set(state.characterId, state);
  if (!hasLocalStorage()) return;
  try {
    localStorage.setItem(getRewardedAdStorageKey(state.characterId), JSON.stringify(state));
    knownKeys.add(getRewardedAdStorageKey(state.characterId));
  } catch {
    return;
  }
};

const normalizeAdArgs = (
  first: string | undefined,
  second?: string | number | boolean,
  third?: number | boolean,
  fourth?: boolean,
): AdArgs => {
  const firstIsPlacement = isRewardedAdPlacement(first);
  const secondIsPlacement = isRewardedAdPlacement(second);
  const placement = firstIsPlacement
    ? first
    : secondIsPlacement
      ? second
      : null;
  const characterId = firstIsPlacement
    ? typeof second === 'string' && second ? second : DEFAULT_CHARACTER_ID
    : typeof first === 'string' && first
      ? first
      : typeof second === 'string' && second
        ? second
        : DEFAULT_CHARACTER_ID;
  const now = typeof third === 'number' ? third : typeof second === 'number' ? second : Date.now();
  const optIn = typeof fourth === 'boolean' ? fourth : typeof third === 'boolean' ? third : true;
  return { placement, characterId, now, optIn };
};

export const getAdsRemaining = (characterId?: string, now: number = Date.now()): number =>
  Math.max(0, REWARDED_AD_DAILY_CAP - readState(characterId || DEFAULT_CHARACTER_ID, now).used);

export function canWatchAd(
  placement: RewardedAdPlacement,
  characterId?: string,
  now?: number,
  optIn?: boolean,
): boolean;
export function canWatchAd(
  characterId: string,
  placement: RewardedAdPlacement,
  now?: number,
  optIn?: boolean,
): boolean;
export function canWatchAd(
  first?: string,
  second?: string | number | boolean,
  third?: number | boolean,
  fourth?: boolean,
): boolean {
  const { placement, characterId, now, optIn } = normalizeAdArgs(first, second, third, fourth);
  if (!placement || !optIn) return false;
  const state = readState(characterId, now);
  return state.reservation === null && state.used < REWARDED_AD_DAILY_CAP;
}

export function startAd(
  placement: RewardedAdPlacement,
  characterId?: string,
  now?: number,
  optIn?: boolean,
): string | null;
export function startAd(
  characterId: string,
  placement: RewardedAdPlacement,
  now?: number,
  optIn?: boolean,
): string | null;
export function startAd(
  first?: string,
  second?: string | number | boolean,
  third?: number | boolean,
  fourth?: boolean,
): string | null {
  const { placement, characterId, now, optIn } = normalizeAdArgs(first, second, third, fourth);
  if (!placement || !optIn) return null;

  const state = readState(characterId, now);
  if (state.reservation || state.used >= REWARDED_AD_DAILY_CAP) return null;
  reservationCounter += 1;
  const id = `rewarded_${characterId}_${now}_${reservationCounter}`;
  writeState({
    ...state,
    used: state.used + 1,
    reservation: { id, placement },
  });
  return id;
}

const findReservationOwner = (reservationId: string, now: number): string | null => {
  const owners = new Set<string>();
  knownKeys.forEach((key) => owners.add(key.slice(STORAGE_PREFIX.length)));
  memoryStore.forEach((_state, characterId) => owners.add(characterId));
  for (const characterId of owners) {
    if (readState(characterId, now).reservation?.id === reservationId) return characterId;
  }
  return null;
};

export function consumeAd(
  placement: RewardedAdPlacement,
  characterId?: string,
  now?: number,
  optIn?: boolean,
): boolean;
export function consumeAd(
  characterId: string,
  placement: RewardedAdPlacement,
  now?: number,
  optIn?: boolean,
): boolean;
export function consumeAd(reservationId: string, characterId?: string, now?: number): boolean;
export function consumeAd(
  first?: string,
  second?: string | number | boolean,
  third?: number | boolean,
  fourth?: boolean,
): boolean {
  if (isRewardedAdPlacement(first) || isRewardedAdPlacement(second)) {
    const { placement, characterId, now, optIn } = normalizeAdArgs(first, second, third, fourth);
    if (!placement || !optIn) return false;
    const state = readState(characterId, now);
    if (state.reservation) {
      if (state.reservation.placement !== placement) return false;
      writeState({ ...state, reservation: null });
      return true;
    }
    if (state.used >= REWARDED_AD_DAILY_CAP) return false;
    writeState({ ...state, used: state.used + 1 });
    return true;
  }

  if (!first) return false;
  const providedCharacterId = typeof second === 'string' && second ? second : null;
  const now = typeof third === 'number' ? third : Date.now();
  let characterId = providedCharacterId ?? DEFAULT_CHARACTER_ID;
  let state = readState(characterId, now);
  if (state.reservation?.id !== first && !providedCharacterId) {
    const owner = findReservationOwner(first, now);
    if (owner) {
      characterId = owner;
      state = readState(characterId, now);
    }
  }
  if (state.reservation?.id !== first) return false;
  writeState({ ...state, reservation: null });
  return true;
}

export const canWatchRewardedAd = canWatchAd;

const isExpiredRaw = (raw: string | null, today: string): boolean => {
  if (!raw) return true;
  try {
    const parsed = JSON.parse(raw) as { dayKey?: unknown } | null;
    return !parsed || parsed.dayKey !== today;
  } catch {
    return true;
  }
};

const listStorageKeys = (): string[] => {
  const keys = new Set(knownKeys);
  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (key?.startsWith(STORAGE_PREFIX)) keys.add(key);
    }
  } catch {
    return [...keys];
  }
  return [...keys];
};

export const clearExpiredAdState = (
  characterIdOrNow?: string | number,
  now: number = Date.now(),
): void => {
  const characterId = typeof characterIdOrNow === 'string' ? characterIdOrNow : undefined;
  const today = getDailyResetKey(typeof characterIdOrNow === 'number' ? characterIdOrNow : now);
  const keys = characterId ? [getRewardedAdStorageKey(characterId)] : listStorageKeys();
  keys.forEach((key) => {
    if (!hasLocalStorage()) return;
    try {
      if (isExpiredRaw(localStorage.getItem(key), today)) {
        localStorage.removeItem(key);
        knownKeys.delete(key);
      }
    } catch {
      return;
    }
  });
  memoryStore.forEach((state, storedCharacterId) => {
    if (state.dayKey !== today && (!characterId || storedCharacterId === characterId)) {
      memoryStore.delete(storedCharacterId);
    }
  });
};
