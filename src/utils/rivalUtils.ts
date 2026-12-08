import { Character } from '../types/Character';
import { getSeedFromText, mulberry32 } from './randomUtils';
import { toFiniteTimestamp } from './timestampUtils';

export const RIVAL_STORAGE_KEY = 'bitbrawler_rival_v1';
export const RIVAL_LEVEL_TOLERANCE = 3;
export const RIVAL_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export type RivalCandidate = Pick<Character, 'id' | 'name' | 'seed' | 'gender' | 'level'>;

export interface RivalState {
  id: string;
  name: string;
  seed: string;
  gender: 'male' | 'female';
  level: number;
  wins: number;
  losses: number;
  assignedAt: number;
  updatedAt: number;
}

let memoryStore: string | null = null;

function getStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function readRaw(): string | null {
  const storage = getStorage();
  if (!storage) return memoryStore;
  try {
    return storage.getItem(RIVAL_STORAGE_KEY) ?? memoryStore;
  } catch {
    return memoryStore;
  }
}

function writeRaw(value: string): void {
  memoryStore = value;
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(RIVAL_STORAGE_KEY, value);
  } catch {
    return;
  }
}

function sanitizeCount(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
}

function sanitizeLevel(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 1;
  return Math.max(1, Math.floor(value));
}

function normalizeRival(value: unknown): RivalState | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Partial<Record<keyof RivalState, unknown>>;

  if (typeof record.id !== 'string' || record.id.length === 0) return null;
  if (typeof record.name !== 'string' || record.name.length === 0) return null;
  if (typeof record.seed !== 'string' || record.seed.length === 0) return null;
  if (record.gender !== 'male' && record.gender !== 'female') return null;

  return {
    id: record.id,
    name: record.name,
    seed: record.seed,
    gender: record.gender,
    level: sanitizeLevel(record.level),
    wins: sanitizeCount(record.wins),
    losses: sanitizeCount(record.losses),
    assignedAt: toFiniteTimestamp(record.assignedAt),
    updatedAt: toFiniteTimestamp(record.updatedAt),
  };
}

export function getRival(): RivalState | null {
  const raw = readRaw();
  if (!raw) return null;
  try {
    return normalizeRival(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function assignRival(candidate: RivalCandidate, now: number = Date.now()): RivalState {
  const id = candidate.id ?? candidate.seed;
  const previous = getRival();
  const carried = previous && previous.id === id ? previous : null;

  const rival: RivalState = {
    id,
    name: candidate.name,
    seed: candidate.seed,
    gender: candidate.gender,
    level: sanitizeLevel(candidate.level),
    wins: carried?.wins ?? 0,
    losses: carried?.losses ?? 0,
    assignedAt: carried?.assignedAt ?? now,
    updatedAt: now,
  };

  writeRaw(JSON.stringify(rival));
  return rival;
}

export function clearRival(): void {
  memoryStore = null;
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(RIVAL_STORAGE_KEY);
  } catch {
    return;
  }
}

export function recordRivalFight(
  rival: RivalState,
  won: boolean,
  now: number = Date.now(),
): RivalState {
  const updated: RivalState = {
    ...rival,
    wins: rival.wins + (won ? 0 : 1),
    losses: rival.losses + (won ? 1 : 0),
    updatedAt: now,
  };
  writeRaw(JSON.stringify(updated));
  return updated;
}

export function getRivalHeadline(rival: RivalState): string {
  if (rival.wins + rival.losses === 0) return `RIVAL: ${rival.name}`;
  return `RIVAL: ${rival.name} (${rival.wins}-${rival.losses} contre toi)`;
}

export function isRivalOvertaking(rival: RivalState): boolean {
  return rival.wins > rival.losses;
}

export function isRivalStale(
  rival: RivalState | null,
  playerLevel: number,
  now: number = Date.now(),
): boolean {
  if (!rival) return true;
  if (Math.abs(rival.level - playerLevel) > RIVAL_LEVEL_TOLERANCE) return true;
  return now - rival.updatedAt >= RIVAL_MAX_AGE_MS;
}

function candidateKey(candidate: RivalCandidate): string {
  return `${candidate.id ?? candidate.seed}:${candidate.name}:${candidate.level}`;
}

export function selectRivalCandidate<T extends RivalCandidate>(
  candidates: readonly T[],
  playerLevel: number,
  seed: string,
): T | null {
  const pool = candidates
    .filter((candidate) => candidate.level === playerLevel && candidate.name.length > 0)
    .slice()
    .sort((a, b) => {
      const left = candidateKey(a);
      const right = candidateKey(b);
      if (left === right) return 0;
      return left < right ? -1 : 1;
    });

  if (pool.length === 0) return null;

  const random = mulberry32(getSeedFromText(`rival:${seed}:${playerLevel}`));
  return pool[Math.floor(random() * pool.length)] ?? null;
}
