import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import {
  buildWeekendSurgeLeaderboard,
  getWeekendSurgeRank,
  loadWeekendSurgeBoard,
  saveWeekendSurgeBoard,
  sortWeekendSurgeEntries,
  upsertWeekendSurgeEntry,
  useWeekendSurgeLeaderboard,
  type WeekendSurgeScoreEntry,
} from '../../hooks/useWeekendSurgeLeaderboard';
import {
  addWeekendSurgeKills,
  getWeekendSurgeState,
  setWeekendSurgeEnabled,
} from '../../data/events';

const mocks = vi.hoisted(() => ({ useGame: vi.fn() }));

vi.mock('../../context/GameContext', () => ({ useGame: mocks.useGame }));

const ON_WEEKEND = new Date('2026-09-04T17:00:00Z');
const BEFORE_WINDOW = new Date('2026-09-04T15:00:00Z');
const OFF_WEEKEND = new Date('2026-09-11T17:00:00Z');

function entry(
  characterId: string,
  kills: number,
  overrides: Partial<WeekendSurgeScoreEntry> = {},
): WeekendSurgeScoreEntry {
  return {
    characterId,
    name: characterId.toUpperCase(),
    kills,
    updatedAt: 1,
    ...overrides,
  };
}

beforeEach(() => {
  localStorage.clear();
  mocks.useGame.mockReturnValue({ activeCharacter: { id: 'char-1', name: 'Hero' } });
});

afterEach(() => {
  setWeekendSurgeEnabled(true);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('sortWeekendSurgeEntries', () => {
  it('sorts by kills descending and breaks ties by first reached', () => {
    const sorted = sortWeekendSurgeEntries([
      entry('bravo', 5, { updatedAt: 200 }),
      entry('alpha', 9, { updatedAt: 300 }),
      entry('charlie', 5, { updatedAt: 100 }),
    ]);

    expect(sorted.map((score) => score.characterId)).toEqual(['alpha', 'charlie', 'bravo']);
  });
});

describe('getWeekendSurgeRank', () => {
  it('returns the 1-based rank of a player and null when absent', () => {
    const ranked = sortWeekendSurgeEntries([entry('alpha', 9), entry('bravo', 5)]);

    expect(getWeekendSurgeRank(ranked, 'bravo')).toBe(2);
    expect(getWeekendSurgeRank(ranked, 'missing')).toBeNull();
    expect(getWeekendSurgeRank(ranked, undefined)).toBeNull();
  });
});

describe('weekend surge local board', () => {
  it('persists entries and never regresses a stored score', () => {
    const weekKey = '2026-09-04';
    saveWeekendSurgeBoard(weekKey, [entry('alpha', 3)]);

    upsertWeekendSurgeEntry(weekKey, entry('alpha', 5));
    upsertWeekendSurgeEntry(weekKey, entry('alpha', 2));

    expect(loadWeekendSurgeBoard(weekKey)).toHaveLength(1);
    expect(loadWeekendSurgeBoard(weekKey)[0].kills).toBe(5);
  });

  it('falls back to memory when localStorage is unavailable', () => {
    vi.stubGlobal('localStorage', undefined);

    upsertWeekendSurgeEntry('1999-01-01', entry('ghost', 2));

    expect(loadWeekendSurgeBoard('1999-01-01')[0].kills).toBe(2);
  });
});

describe('buildWeekendSurgeLeaderboard', () => {
  it('reads the kill counter and ranks the current player', () => {
    const weekKey = getWeekendSurgeState(ON_WEEKEND).weekKey;
    addWeekendSurgeKills(weekKey, 4);
    saveWeekendSurgeBoard(weekKey, [entry('rival', 7, { name: 'RIVAL' })]);

    const view = buildWeekendSurgeLeaderboard({
      characterId: 'char-1',
      characterName: 'Hero',
      now: ON_WEEKEND,
    });

    expect(view.available).toBe(true);
    expect(view.entries.map((score) => score.kills)).toEqual([7, 4]);
    expect(view.ownEntry?.name).toBe('Hero');
    expect(view.ownRank).toBe(2);
  });

  it('keeps only the top 10 but still ranks a player below the cut', () => {
    const weekKey = getWeekendSurgeState(ON_WEEKEND).weekKey;
    addWeekendSurgeKills(weekKey, 1);
    const board = Array.from({ length: 12 }, (_value, index) =>
      entry(`rival-${index}`, 20 - index),
    );
    saveWeekendSurgeBoard(weekKey, board);

    const view = buildWeekendSurgeLeaderboard({
      characterId: 'char-1',
      characterName: 'Hero',
      now: ON_WEEKEND,
    });

    expect(view.entries).toHaveLength(10);
    expect(view.ownRank).toBe(13);
  });

  it('returns an empty state without kills or stored scores', () => {
    const view = buildWeekendSurgeLeaderboard({
      characterId: 'char-1',
      characterName: 'Hero',
      now: ON_WEEKEND,
    });

    expect(view.available).toBe(true);
    expect(view.entries).toEqual([]);
    expect(view.ownEntry).toBeNull();
    expect(view.ownRank).toBeNull();
  });

  it('hides scores outside the weekend window', () => {
    const weekKey = getWeekendSurgeState(ON_WEEKEND).weekKey;
    addWeekendSurgeKills(weekKey, 3);
    saveWeekendSurgeBoard(weekKey, [entry('rival', 7)]);

    const view = buildWeekendSurgeLeaderboard({
      characterId: 'char-1',
      characterName: 'Hero',
      now: BEFORE_WINDOW,
    });

    expect(view.available).toBe(false);
    expect(view.entries).toEqual([]);
    expect(view.ownEntry).toBeNull();
  });

  it('hides scores on an off weekend', () => {
    const view = buildWeekendSurgeLeaderboard({
      characterId: 'char-1',
      characterName: 'Hero',
      now: OFF_WEEKEND,
    });

    expect(view.available).toBe(false);
    expect(view.entries).toEqual([]);
  });

  it('hides scores when the kill-switch is off', () => {
    setWeekendSurgeEnabled(false);

    const view = buildWeekendSurgeLeaderboard({
      characterId: 'char-1',
      characterName: 'Hero',
      now: ON_WEEKEND,
    });

    expect(view.available).toBe(false);
    expect(view.entries).toEqual([]);
  });
});

describe('useWeekendSurgeLeaderboard', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(ON_WEEKEND);
  });

  it('exposes the player rank and refreshes after new kills', () => {
    const weekKey = getWeekendSurgeState(ON_WEEKEND).weekKey;
    addWeekendSurgeKills(weekKey, 3);
    saveWeekendSurgeBoard(weekKey, [entry('rival', 5)]);

    const { result } = renderHook(() => useWeekendSurgeLeaderboard());

    expect(result.current.available).toBe(true);
    expect(result.current.ownRank).toBe(2);

    act(() => {
      addWeekendSurgeKills(weekKey, 3);
      result.current.refresh();
    });

    expect(result.current.ownEntry?.kills).toBe(6);
    expect(result.current.ownRank).toBe(1);
  });
});
