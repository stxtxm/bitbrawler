import { GAME_RULES } from '../config/gameRules';

export interface FirstSessionState {
  trainingCompleted: boolean;
  firstLootGranted: boolean;
  tomorrowCardSeen: boolean;
  sessionFightCount: number;
  tomorrowObjectiveProgress: number;
}

const STORAGE_PREFIX = 'bitbrawler_fsg_';

const memoryStore = new Map<string, FirstSessionState>();

function storageAvailable(): boolean {
  try {
    return typeof globalThis.localStorage !== 'undefined' && globalThis.localStorage.getItem !== undefined;
  } catch {
    return false;
  }
}

function storageKey(characterId: string): string {
  return `${STORAGE_PREFIX}${characterId}`;
}

function defaultState(): FirstSessionState {
  return {
    trainingCompleted: false,
    firstLootGranted: false,
    tomorrowCardSeen: false,
    sessionFightCount: 0,
    tomorrowObjectiveProgress: 0,
  };
}

function normalizeNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
}

function normalizeState(raw: unknown): FirstSessionState {
  if (!raw || typeof raw !== 'object') return defaultState();
  const candidate = raw as Partial<FirstSessionState>;
  return {
    trainingCompleted: candidate.trainingCompleted === true,
    firstLootGranted: candidate.firstLootGranted === true,
    tomorrowCardSeen: candidate.tomorrowCardSeen === true,
    sessionFightCount: normalizeNumber(candidate.sessionFightCount),
    tomorrowObjectiveProgress: normalizeNumber(candidate.tomorrowObjectiveProgress),
  };
}

function readState(characterId: string): FirstSessionState {
  const key = storageKey(characterId);
  const mem = memoryStore.get(key);
  if (mem) return { ...mem };
  if (!storageAvailable()) return defaultState();
  try {
    const raw = globalThis.localStorage.getItem(key);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw) as unknown;
    const normalized = normalizeState(parsed);
    memoryStore.set(key, { ...normalized });
    return { ...normalized };
  } catch {
    return defaultState();
  }
}

function writeState(characterId: string, state: FirstSessionState): void {
  const key = storageKey(characterId);
  const normalized = normalizeState(state);
  memoryStore.set(key, { ...normalized });
  if (!storageAvailable()) return;
  try {
    globalThis.localStorage.setItem(key, JSON.stringify(normalized));
  } catch {
    // ignore storage failures
  }
}

export function isFirstSessionGuaranteeEnabled(): boolean {
  return GAME_RULES.FIRST_SESSION_GUARANTEE?.ENABLED === true;
}

export function getFirstSessionState(characterId: string): FirstSessionState {
  if (!characterId || !isFirstSessionGuaranteeEnabled()) return defaultState();
  return readState(characterId);
}

export function markTrainingCompleted(characterId: string): FirstSessionState {
  if (!characterId || !isFirstSessionGuaranteeEnabled()) return defaultState();
  const current = readState(characterId);
  if (current.trainingCompleted) return { ...current };
  const next: FirstSessionState = { ...current, trainingCompleted: true };
  writeState(characterId, next);
  return next;
}

export function markFirstLootGranted(characterId: string): FirstSessionState {
  if (!characterId || !isFirstSessionGuaranteeEnabled()) return defaultState();
  const current = readState(characterId);
  if (current.firstLootGranted) return { ...current };
  const next: FirstSessionState = { ...current, firstLootGranted: true };
  writeState(characterId, next);
  return next;
}

export function markTomorrowCardSeen(characterId: string): FirstSessionState {
  if (!characterId || !isFirstSessionGuaranteeEnabled()) return defaultState();
  const current = readState(characterId);
  if (current.tomorrowCardSeen) return { ...current };
  const next: FirstSessionState = { ...current, tomorrowCardSeen: true };
  writeState(characterId, next);
  return next;
}

export function recordFirstSessionFight(characterId: string): FirstSessionState {
  if (!characterId || !isFirstSessionGuaranteeEnabled()) return defaultState();
  const current = readState(characterId);
  const next: FirstSessionState = {
    ...current,
    sessionFightCount: current.sessionFightCount + 1,
    tomorrowObjectiveProgress: current.tomorrowObjectiveProgress + 1,
  };
  writeState(characterId, next);
  return next;
}

export interface TomorrowObjective {
  label: string;
  progress: number;
  target: number;
  complete: boolean;
}

export function getTomorrowObjective(characterId: string): TomorrowObjective {
  const target = GAME_RULES.FIRST_SESSION_GUARANTEE.TOMORROW_OBJECTIVE_TARGET;
  const state = getFirstSessionState(characterId);
  const progress = Math.min(target, state.tomorrowObjectiveProgress);
  const complete = progress >= target;
  return {
    label: complete ? 'Objective complete' : `${target} fights tomorrow`,
    progress,
    target,
    complete,
  };
}

export function shouldShowTomorrowCard(characterId: string): boolean {
  if (!characterId) return false;
  const state = getFirstSessionState(characterId);
  return state.trainingCompleted && !state.tomorrowCardSeen;
}

export function isTomorrowObjectivePending(characterId: string): boolean {
  if (!characterId) return false;
  const state = getFirstSessionState(characterId);
  return state.trainingCompleted
    && !state.tomorrowCardSeen
    && state.tomorrowObjectiveProgress < GAME_RULES.FIRST_SESSION_GUARANTEE.TOMORROW_OBJECTIVE_TARGET;
}

export function isTrainingEligible(characterId: string): boolean {
  if (!characterId || !isFirstSessionGuaranteeEnabled()) return false;
  return !readState(characterId).trainingCompleted;
}

export function isFirstLootEligible(characterId: string): boolean {
  if (!characterId || !isFirstSessionGuaranteeEnabled()) return false;
  const state = readState(characterId);
  return state.trainingCompleted && !state.firstLootGranted;
}

export function clearFirstSessionState(characterId?: string): void {
  if (characterId) {
    const key = storageKey(characterId);
    memoryStore.delete(key);
    if (storageAvailable()) {
      try {
        globalThis.localStorage.removeItem(key);
      } catch {
        // ignore
      }
    }
    return;
  }

  memoryStore.clear();
  if (!storageAvailable()) return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < globalThis.localStorage.length; i++) {
      const key = globalThis.localStorage.key(i);
      if (key?.startsWith(STORAGE_PREFIX)) keys.push(key);
    }
    keys.forEach((key) => globalThis.localStorage.removeItem(key));
  } catch {
    // ignore
  }
}
