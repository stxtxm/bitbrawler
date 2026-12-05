import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useCompanion } from '../../hooks/useCompanion';
import type { Character } from '../../types/Character';

const mocks = vi.hoisted(() => ({ useGame: vi.fn() }));

vi.mock('../../context/GameContext', () => ({ useGame: mocks.useGame }));

const makeCharacter = (overrides: Partial<Character> = {}): Character => ({
  seed: 'seed-test',
  name: 'Hero',
  gender: 'male',
  level: 5,
  experience: 0,
  strength: 10,
  vitality: 10,
  dexterity: 10,
  luck: 10,
  intelligence: 10,
  focus: 10,
  hp: 100,
  maxHp: 100,
  wins: 0,
  losses: 0,
  fightsLeft: 5,
  lastFightReset: Date.now(),
  essence: 100,
  ...overrides,
});

describe('useCompanion', () => {
  const setCharacter = vi.fn();
  const spendEssence = vi.fn();
  const syncCharacterToBackend = vi.fn().mockResolvedValue(undefined);

  const mockGame = (activeCharacter: Character | null) => {
    mocks.useGame.mockReturnValue({
      activeCharacter,
      setCharacter,
      spendEssence,
      syncCharacterToBackend,
    });
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockGame(makeCharacter());
  });

  it('normalizes an invalid pity value to zero', () => {
    mockGame(makeCharacter({ companion: { id: 'goblin', xp: 0, pity: Number.NaN } }));
    const { result } = renderHook(() => useCompanion());
    expect(result.current.pity).toBe(0);
  });

  it('unlocks only companions defeated by the character', () => {
    mockGame(makeCharacter({ monsterKills: { goblin: 2, wolf: 1 } }));
    const { result } = renderHook(() => useCompanion());
    expect(result.current.defs).toHaveLength(6);
    expect(result.current.unlockedIds).toEqual(['goblin', 'wolf']);
    expect(result.current.canFeed).toBe(false);
  });

  it('exposes feed cost and pity for an active companion', () => {
    mockGame(makeCharacter({
      essence: 100,
      companion: { id: 'goblin', xp: 40, level: 2, pity: 2 },
    }));
    const { result } = renderHook(() => useCompanion());
    expect(result.current.canFeed).toBe(true);
    expect(result.current.feedCost).toBe(22);
    expect(result.current.pity).toBe(2);
    expect(result.current.pityThreshold).toBe(10);
  });

  it('feeds through the essence flow and persists companion progress', async () => {
    const initial = makeCharacter({
      essence: 100,
      companion: { id: 'goblin', xp: 20, level: 1, pity: 0 },
    });
    mockGame(initial);
    spendEssence.mockResolvedValue({ ...initial, essence: 80 });
    const { result } = renderHook(() => useCompanion());

    let fed = false;
    await act(async () => {
      fed = await result.current.feed();
    });

    expect(fed).toBe(true);
    expect(spendEssence).toHaveBeenCalledWith(20);
    const calls = setCharacter.mock.calls;
    const persisted = calls[calls.length - 1][0] as Character;
    expect(persisted.essence).toBe(80);
    expect(persisted.companion?.xp).toBe(45);
    expect(persisted.companion?.pity).toBe(1);
    expect(syncCharacterToBackend).toHaveBeenCalledWith(persisted);
  });

  it('does not spend essence when the companion cannot be fed', async () => {
    mockGame(makeCharacter({
      essence: 5,
      companion: { id: 'goblin', xp: 0, level: 1, pity: 0 },
    }));
    const { result } = renderHook(() => useCompanion());
    expect(result.current.canFeed).toBe(false);

    let fed = true;
    await act(async () => {
      fed = await result.current.feed();
    });

    expect(fed).toBe(false);
    expect(spendEssence).not.toHaveBeenCalled();
    expect(setCharacter).not.toHaveBeenCalled();
  });

  it('refuses to feed a fully evolved companion', async () => {
    mockGame(makeCharacter({
      essence: 500,
      companion: { id: 'goblin', xp: 100000, level: 50, pity: 0 },
    }));
    const { result } = renderHook(() => useCompanion());
    expect(result.current.canFeed).toBe(false);
    expect(result.current.xpMultiplier).toBeGreaterThan(1);

    let fed = true;
    await act(async () => {
      fed = await result.current.feed();
    });

    expect(fed).toBe(false);
    expect(spendEssence).not.toHaveBeenCalled();
  });

  it('rejects selecting a companion that was never defeated', async () => {
    mockGame(makeCharacter({ monsterKills: { goblin: 1 } }));
    const { result } = renderHook(() => useCompanion());

    let selected = true;
    await act(async () => {
      selected = await result.current.select('wolf');
    });

    expect(selected).toBe(false);
    expect(setCharacter).not.toHaveBeenCalled();
  });

  it('selects a second unlocked companion and persists a fresh state', async () => {
    mockGame(makeCharacter({
      monsterKills: { goblin: 3, wolf: 2 },
      companion: { id: 'goblin', xp: 200, level: 4, pity: 3 },
    }));
    const { result } = renderHook(() => useCompanion());

    let selected = false;
    await act(async () => {
      selected = await result.current.select('wolf');
    });

    expect(selected).toBe(true);
    const calls = setCharacter.mock.calls;
    const persisted = calls[calls.length - 1][0] as Character;
    expect(persisted.companion).toEqual({ id: 'wolf', xp: 0, level: 1, pity: 0, journal: [] });
    expect(syncCharacterToBackend).toHaveBeenCalledWith(persisted);
  });

  it('keeps feed and select handlers memoized across rerenders', () => {
    const { result, rerender } = renderHook(() => useCompanion());
    const feed = result.current.feed;
    const select = result.current.select;
    const unlockedIds = result.current.unlockedIds;

    rerender();

    expect(result.current.feed).toBe(feed);
    expect(result.current.select).toBe(select);
    expect(result.current.unlockedIds).toBe(unlockedIds);
  });
});
