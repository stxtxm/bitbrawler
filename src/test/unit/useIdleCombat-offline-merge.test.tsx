import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useIdleCombat } from '../../hooks/useIdleCombat';
import { Character } from '../../types/Character';
import { MONSTER_ASSETS } from '../../data/monsterAssets';
import { getMissionSeasonId, readMissionEvents } from '../../utils/passMissionEvents';

const { generateMonsterForPlayerMock } = vi.hoisted(() => ({
  generateMonsterForPlayerMock: vi.fn(),
}));

vi.mock('../../utils/monsterUtils', () => ({
  generateMonsterForPlayer: (...args: unknown[]) => generateMonsterForPlayerMock(...args),
  getReferenceMonster: vi.fn(() => ({
    level: 5,
    seed: 'reference',
    name: 'Reference',
    gender: 'male',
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
    fightsLeft: 0,
    lastFightReset: 0,
    equippedItems: { weapon: null, armor: null, accessory: null },
  })),
}));

const makeCharacter = (overrides: Partial<Character> = {}): Character => ({
  id: 'hero-id',
  seed: 'hero-seed',
  name: 'Test Hero',
  gender: 'male',
  level: 5,
  experience: 4800,
  strength: 20,
  vitality: 20,
  dexterity: 20,
  luck: 20,
  intelligence: 20,
  focus: 20,
  hp: 180,
  maxHp: 180,
  wins: 10,
  losses: 5,
  fightsLeft: 5,
  lastFightReset: 0,
  inventory: [],
  equippedItems: { weapon: null, armor: null, accessory: null },
  essence: 12,
  lastActive: Date.now() - 60_000,
  lastIdleCheck: Date.now() - 60_000,
  ...overrides,
});

const monsterDef = MONSTER_ASSETS.find((m) => m.id === 'goblin')!;

describe('useIdleCombat — offline server merge keeps a coherent level/XP pair', () => {
  beforeEach(() => {
    generateMonsterForPlayerMock.mockClear();
    generateMonsterForPlayerMock.mockReturnValue({
      character: makeCharacter({ seed: 'monster_goblin', name: 'Goblin', isBot: true, experience: 0 }),
      def: monsterDef,
    });
    vi.useFakeTimers();
    vi.stubGlobal('ResizeObserver', vi.fn(() => ({ observe: vi.fn(), disconnect: vi.fn() })));
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('must not combine the server level with a higher local XP into an inconsistent pair (issue: endless level-ups after PvP)', async () => {
    // The server processed the absence from a STALE DB row (old PvP write)
    // and returned a level it computed for its own (lower) XP. The local
    // character holds MUCH more XP (idle gains not yet flushed).
    const serverStale = {
      level: 7,
      experience: 2600,
      maxHp: 200,
      hp: 200,
      essence: 15,
      statPoints: 1,
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ updated: serverStale, fights: 10, xp: 200, levels: 2, essence: 1 }),
    }));

    const onCharacterUpdate = vi.fn();
    renderHook(() =>
      useIdleCombat({
        character: makeCharacter(),
        isPaused: true,
        onCharacterUpdate,
        onSyncCharacter: vi.fn(),
        onLevelUp: vi.fn(),
      }),
    );

    // Flush the processOfflineOnServer microtasks (fetch + merge).
    await act(async () => {});
    await act(async () => {});

    const mergeCall = onCharacterUpdate.mock.calls.find(
      (c: unknown[]) => (c[0] as Character).experience === 4800,
    );
    expect(mergeCall).toBeTruthy();
    const merged = mergeCall![0] as Character;

    // The merged level must equal what 4800 XP justifies on the CURRENT curve
    // (5.5.2 removed the early shift, so thresholds moved). Derive it from the
    // curve instead of hardcoding — coherence is the contract, not the number.
    const { getTotalXpForLevel } = await import('../../utils/xpUtils');
    let expectedLevel = 1;
    while (expectedLevel < 99 && getTotalXpForLevel(expectedLevel + 1) <= 4800) expectedLevel++;
    expect(merged.level).toBe(expectedLevel);
    expect(merged.experience).toBe(4800);
    // The resources still take the best of both sides.
    expect(merged.essence).toBe(15);
    expect(merged.statPoints).toBe(1);
  });

  it('keeps the server state when the server XP is ahead of the local one', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        updated: { level: 9, experience: 5200, maxHp: 260, hp: 260, essence: 20 },
        fights: 12,
        xp: 400,
        levels: 2,
        essence: 8,
      }),
    }));

    const onCharacterUpdate = vi.fn();
    renderHook(() =>
      useIdleCombat({
        character: makeCharacter(),
        isPaused: true,
        onCharacterUpdate,
        onSyncCharacter: vi.fn(),
        onLevelUp: vi.fn(),
      }),
    );

    await act(async () => {});
    await act(async () => {});

    const mergeCall = onCharacterUpdate.mock.calls.find(
      (c: unknown[]) => (c[0] as Character).experience === 5200,
    );
    expect(mergeCall).toBeTruthy();
    const merged = mergeCall![0] as Character;
    // 5200 XP alone only justifies level 6 on the current curve, but this is
    // the server's own pair and its XP is ahead — it is kept verbatim.
    expect(merged.level).toBe(9);
    expect(merged.essence).toBe(20);
  });

  it('preserves the offline watermark when a short absence earns no fight', async () => {
    const lastIdleCheck = Date.now() - 5 * 60_000;
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        updated: {
          level: 5,
          experience: 4800,
          maxHp: 180,
          hp: 180,
          essence: 12,
          lastIdleCheck: new Date(lastIdleCheck).toISOString(),
        },
        fights: 0,
        xp: 0,
        levels: 0,
        essence: 0,
      }),
    }));

    const onCharacterUpdate = vi.fn();
    const onSyncCharacter = vi.fn();
    renderHook(() =>
      useIdleCombat({
        character: makeCharacter({
          lastActive: Date.now() - 60_000,
          lastIdleCheck,
        }),
        isPaused: true,
        onCharacterUpdate,
        onSyncCharacter,
      }),
    );

    await act(async () => {});
    await act(async () => {});

    const updated = onCharacterUpdate.mock.calls
      .map((call: unknown[]) => call[0] as Character)
      .find((char) => char.experience === 4800);
    expect(updated?.lastIdleCheck).toBe(lastIdleCheck);

    const visibilityDescriptor = Object.getOwnPropertyDescriptor(document, 'visibilityState');
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    try {
      act(() => document.dispatchEvent(new Event('visibilitychange')));
      const lastSync = onSyncCharacter.mock.calls[onSyncCharacter.mock.calls.length - 1]?.[0] as Character | undefined;
      expect(lastSync?.lastIdleCheck).toBe(lastIdleCheck);
    } finally {
      if (visibilityDescriptor) Object.defineProperty(document, 'visibilityState', visibilityDescriptor);
      else Reflect.deleteProperty(document, 'visibilityState');
    }
  });

  it.each([
    ['NaN', Number.NaN],
    ['an unparsable string', 'not-a-date' as unknown as number],
  ])('never calls the idle processor when lastActive is %s', async (_label, lastActive) => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({}),
    });
    vi.stubGlobal('fetch', fetchMock);

    renderHook(() =>
      useIdleCombat({
        character: makeCharacter({ lastActive }),
        isPaused: true,
        onCharacterUpdate: vi.fn(),
        onSyncCharacter: vi.fn(),
        onLevelUp: vi.fn(),
      }),
    );

    await act(async () => {});
    await act(async () => {});

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('double les gains offline une seule fois via doubleOfflineGains', async () => {
    localStorage.removeItem('bitbrawler_rewarded_ads_double-hero');
    localStorage.removeItem('bitbrawler_offline_double_claims_double-hero');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        updated: { level: 5, experience: 4800, essence: 12, maxHp: 180, hp: 180 },
        fights: 10,
        xp: 200,
        levels: 1,
        essence: 1,
      }),
    }));

    const onCharacterUpdate = vi.fn();
    const onSyncCharacter = vi.fn();
    const { result } = renderHook(() =>
      useIdleCombat({
        character: makeCharacter({ id: 'double-hero' }),
        isPaused: true,
        onCharacterUpdate,
        onSyncCharacter,
        onLevelUp: vi.fn(),
      }),
    );

    await act(async () => {});
    await act(async () => {});

    expect(result.current.offlineGains).not.toBeNull();

    let first: ReturnType<typeof result.current.doubleOfflineGains> | undefined;
    act(() => { first = result.current.doubleOfflineGains(); });
    act(() => { result.current.doubleOfflineGains(); });

    expect(first?.status).toBe('claimed');
    expect(result.current.offlineGains).toBeNull();
    expect(onSyncCharacter).toHaveBeenCalledTimes(1);
    const credited = onCharacterUpdate.mock.calls.find(
      (call: unknown[]) => (call[0] as Character).essence === 13,
    );
    expect(credited).toBeTruthy();
    expect((credited![0] as Character).experience).toBe(5000);

    const idleClaims = readMissionEvents(getMissionSeasonId(), 'double-hero')
      .filter((event) => event.kind === 'idle_claim');
    expect(idleClaims).toHaveLength(1);
  });
});
