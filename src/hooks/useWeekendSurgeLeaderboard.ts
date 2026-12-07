import { useCallback, useEffect, useMemo, useState } from 'react';
import { useGame } from '../context/GameContext';
import { getWeekendSurgeKills, getWeekendSurgeState } from '../data/events';

export interface WeekendSurgeScoreEntry {
  characterId: string;
  name: string;
  kills: number;
  updatedAt: number;
}

export interface WeekendSurgeLeaderboardView {
  weekKey: string;
  available: boolean;
  entries: WeekendSurgeScoreEntry[];
  ownEntry: WeekendSurgeScoreEntry | null;
  ownRank: number | null;
}

export interface UseWeekendSurgeLeaderboardResult extends WeekendSurgeLeaderboardView {
  refresh: () => void;
}

export interface BuildWeekendSurgeLeaderboardOptions {
  characterId?: string;
  characterName?: string;
  now?: Date;
}

const BOARD_PREFIX = 'weekend_surge_board';
const TOP_ENTRIES = 10;
const MAX_STORED_ENTRIES = 50;

const memoryStore = new Map<string, string>();

function storageAvailable(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem !== undefined;
  } catch {
    return false;
  }
}

function readStorage(key: string): string | null {
  if (!storageAvailable()) return memoryStore.get(key) ?? null;
  try {
    return localStorage.getItem(key);
  } catch {
    return memoryStore.get(key) ?? null;
  }
}

function writeStorage(key: string, value: string): void {
  memoryStore.set(key, value);
  if (!storageAvailable()) return;
  try {
    localStorage.setItem(key, value);
  } catch {
    return;
  }
}

function getBoardStorageKey(weekKey: string): string {
  return `${BOARD_PREFIX}_${weekKey}`;
}

function normalizeScore(value: unknown): WeekendSurgeScoreEntry | null {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as Partial<WeekendSurgeScoreEntry>;
  if (typeof candidate.characterId !== 'string' || !candidate.characterId) return null;
  if (typeof candidate.name !== 'string') return null;

  const rawKills = typeof candidate.kills === 'number' ? candidate.kills : Number(candidate.kills);
  if (!Number.isFinite(rawKills) || rawKills < 0) return null;

  const updatedAt =
    typeof candidate.updatedAt === 'number' && Number.isFinite(candidate.updatedAt)
      ? candidate.updatedAt
      : 0;

  return {
    characterId: candidate.characterId,
    name: candidate.name,
    kills: Math.floor(rawKills),
    updatedAt,
  };
}

export function sortWeekendSurgeEntries(
  entries: WeekendSurgeScoreEntry[],
): WeekendSurgeScoreEntry[] {
  return [...entries].sort((a, b) => {
    if (b.kills !== a.kills) return b.kills - a.kills;
    if (a.updatedAt !== b.updatedAt) return a.updatedAt - b.updatedAt;
    const byName = a.name.localeCompare(b.name);
    if (byName !== 0) return byName;
    return a.characterId.localeCompare(b.characterId);
  });
}

export function loadWeekendSurgeBoard(weekKey: string): WeekendSurgeScoreEntry[] {
  const raw = readStorage(getBoardStorageKey(weekKey));
  if (!raw) return [];

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const byCharacter = new Map<string, WeekendSurgeScoreEntry>();
    for (const value of parsed) {
      const score = normalizeScore(value);
      if (!score) continue;
      const existing = byCharacter.get(score.characterId);
      if (!existing || score.kills > existing.kills) {
        byCharacter.set(score.characterId, score);
      }
    }

    return sortWeekendSurgeEntries([...byCharacter.values()]);
  } catch {
    return [];
  }
}

export function saveWeekendSurgeBoard(
  weekKey: string,
  entries: WeekendSurgeScoreEntry[],
): void {
  const trimmed = sortWeekendSurgeEntries(entries).slice(0, MAX_STORED_ENTRIES);
  writeStorage(getBoardStorageKey(weekKey), JSON.stringify(trimmed));
}

export function upsertWeekendSurgeEntry(
  weekKey: string,
  entry: WeekendSurgeScoreEntry,
): WeekendSurgeScoreEntry[] {
  const board = loadWeekendSurgeBoard(weekKey);
  const current = board.find((score) => score.characterId === entry.characterId);

  const nextEntry: WeekendSurgeScoreEntry = current
    ? {
        ...current,
        name: entry.name || current.name,
        kills: Math.max(current.kills, entry.kills),
        updatedAt: entry.kills > current.kills ? entry.updatedAt : current.updatedAt,
      }
    : entry;

  const next = sortWeekendSurgeEntries([
    ...board.filter((score) => score.characterId !== entry.characterId),
    nextEntry,
  ]);

  saveWeekendSurgeBoard(weekKey, next);
  return next;
}

export function getWeekendSurgeRank(
  entries: WeekendSurgeScoreEntry[],
  characterId: string | undefined,
): number | null {
  if (!characterId) return null;
  const index = entries.findIndex((score) => score.characterId === characterId);
  return index === -1 ? null : index + 1;
}

export function buildWeekendSurgeLeaderboard({
  characterId,
  characterName,
  now = new Date(),
}: BuildWeekendSurgeLeaderboardOptions = {}): WeekendSurgeLeaderboardView {
  const state = getWeekendSurgeState(now);

  if (!state.active) {
    return {
      weekKey: state.weekKey,
      available: false,
      entries: [],
      ownEntry: null,
      ownRank: null,
    };
  }

  const kills = getWeekendSurgeKills(state.weekKey);
  const board =
    characterId && kills > 0
      ? upsertWeekendSurgeEntry(state.weekKey, {
          characterId,
          name: characterName?.trim() || 'UNKNOWN',
          kills,
          updatedAt: now.getTime(),
        })
      : loadWeekendSurgeBoard(state.weekKey);

  const ranked = sortWeekendSurgeEntries(board);
  const ownEntry = characterId
    ? ranked.find((score) => score.characterId === characterId) ?? null
    : null;

  return {
    weekKey: state.weekKey,
    available: true,
    entries: ranked.slice(0, TOP_ENTRIES),
    ownEntry,
    ownRank: getWeekendSurgeRank(ranked, characterId),
  };
}

export function useWeekendSurgeLeaderboard(): UseWeekendSurgeLeaderboardResult {
  const { activeCharacter } = useGame();
  const characterId = activeCharacter?.id;
  const characterName = activeCharacter?.name;

  const [view, setView] = useState<WeekendSurgeLeaderboardView>(() => ({
    weekKey: getWeekendSurgeState().weekKey,
    available: false,
    entries: [],
    ownEntry: null,
    ownRank: null,
  }));

  const refresh = useCallback(() => {
    setView(buildWeekendSurgeLeaderboard({ characterId, characterName }));
  }, [characterId, characterName]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return useMemo(() => ({ ...view, refresh }), [view, refresh]);
}
