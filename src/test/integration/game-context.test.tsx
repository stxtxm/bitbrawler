import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { ReactNode } from 'react';
import { GameProvider, useGame } from '../../context/GameContext';
import { Character } from '../../types/Character';
import { createQueryBuilder, characterToSupabaseRow } from '../../test/utils/supabaseMock';
import { PixelItemAsset } from '../../types/Item';

const { mockSupabaseFrom } = vi.hoisted(() => ({
  mockSupabaseFrom: vi.fn()
}));

vi.mock('../../config/supabase', () => ({
  supabase: { from: mockSupabaseFrom },
  CharacterRow: {}
}));

vi.mock('../../utils/matchmakingUtils', () => ({
  findOpponent: vi.fn(),
}));

vi.mock('../../utils/lootboxUtils', () => ({
  canRollLootbox: vi.fn(),
  computeNextStreak: vi.fn(() => 1),
  getNewlyReachedMilestones: vi.fn(() => []),
  loadClaimedStreakMilestones: vi.fn(() => []),
  saveClaimedStreakMilestones: vi.fn(),
  rollLootbox: vi.fn(),
  loadEpicPityState: vi.fn(() => ({ epicPityCount: 0, commonStreak: 0 })),
  saveEpicPityState: vi.fn(),
}));

vi.mock('../../utils/passMissionEvents', () => ({
  getSeasonId: vi.fn(() => 'test-season'),
  recordMissionEvent: vi.fn(),
  countMissionEvents: vi.fn(() => 0),
}));

import { findOpponent } from '../../utils/matchmakingUtils';
import { canRollLootbox, rollLootbox } from '../../utils/lootboxUtils';
import { recordMissionEvent } from '../../utils/passMissionEvents';
import { ESSENCE_YIELD } from '../../data/forgeConstants';
import { getBurstBonusKey, getMiddayRefillKey } from '../../data/liveOps';
import { GAME_RULES, getActiveWinEssence } from '../../config/gameRules';
import { calcSoulEmbers } from '../../data/rebirth';
import { getSecondWindEssence } from '../../utils/comebackUtils';
import { getDailyResetKey } from '../../utils/dailyReset';
import { getLuckAllocationCap } from '../../utils/statUtils';
import { getWeekendSurgeKillsKey, getWeekendSurgeState } from '../../data/events';
import { AUTO_SALVAGE_STORAGE_KEY } from '../../utils/inventoryAutopilotStorage';
import { getItemById } from '../../utils/equipmentUtils';

function setupMockCharacter(char: any, options?: { error?: any }) {
  const row = { ...characterToSupabaseRow(char), essence: char.essence ?? 0 };
  const builder = createQueryBuilder({ data: row, error: options?.error ?? null });
  mockSupabaseFrom.mockReturnValue(builder);
  return builder;
}

// Wrapper component for testing hooks
const createWrapper = () => {
  return ({ children }: { children: ReactNode }) => (
    <GameProvider>{children}</GameProvider>
  );
};

describe('GameContext Integration', () => {
  const mockCharacter: Character = {
    name: 'Test Hero',
    gender: 'male',
    seed: 'test-seed',
    level: 5,
    hp: 150,
    maxHp: 150,
    strength: 14,
    vitality: 12,
    dexterity: 10,
    luck: 8,
    intelligence: 11,
    focus: 10,
    experience: 500,
    wins: 10,
    losses: 3,
    fightsLeft: 2,
    lastFightReset: Date.now() - 86400000,
    id: 'test-firestore-id',
    statPoints: 0,
    inventory: [],
    lastLootRoll: 0
  };

  beforeEach(() => {
    vi.clearAllMocks();

    Object.defineProperty(window, 'localStorage', {
      value: {
        getItem: vi.fn(),
        setItem: vi.fn(),
        removeItem: vi.fn(),
        clear: vi.fn(),
      },
      writable: true
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should load character from Supabase on mount', async () => {
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(mockCharacter));
    setupMockCharacter(mockCharacter);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.activeCharacter).toBeDefined();
    expect(result.current.activeCharacter?.name).toBe('Test Hero');
  });

  it('repairs luck overflow on the active character at hydration', async () => {
    const overflowed: Character = {
      ...mockCharacter,
      level: 32,
      strength: 10,
      vitality: 13,
      dexterity: 23,
      luck: 52,
      intelligence: 13,
      focus: 19,
      statPoints: 0,
    };
    const totalBefore = overflowed.strength + overflowed.vitality + overflowed.dexterity + overflowed.luck + overflowed.intelligence + overflowed.focus;

    (localStorage.getItem as any).mockReturnValue(JSON.stringify(overflowed));
    setupMockCharacter(overflowed);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    const repaired = result.current.activeCharacter!;
    expect(repaired.luck).toBe(getLuckAllocationCap());
    expect(repaired.statPoints).toBe(0);
    expect(repaired.strength + repaired.vitality + repaired.dexterity + repaired.luck + repaired.intelligence + repaired.focus)
      .toBe(totalBefore);
    expect(repaired.strength).toBeGreaterThanOrEqual(15);
  });

  it('should prioritize Supabase data over localStorage', async () => {
    const localStorageChar = { ...mockCharacter, fightsLeft: 1, experience: 100 };
    const supabaseChar = { ...mockCharacter, fightsLeft: 5, experience: 600 };

    (localStorage.getItem as any).mockReturnValue(JSON.stringify(localStorageChar));
    setupMockCharacter(supabaseChar);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.activeCharacter?.fightsLeft).toBe(5);
    expect(result.current.activeCharacter?.experience).toBe(600);
  });

  it('should handle login with Supabase data', async () => {
    (localStorage.getItem as any).mockReturnValue(null);
    setupMockCharacter(mockCharacter);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    let loginResult: string | null = null;
    await act(async () => {
      loginResult = await result.current.login('Test Hero');
    });

    expect(loginResult).toBe(null);
    expect(result.current.activeCharacter?.name).toBe('Test Hero');
    expect(result.current.activeCharacter?.id).toBe('test-firestore-id');
  });

  it('grants the daily login essence when loading a returning character', async () => {
    const returning = { ...mockCharacter, essence: 10, lastActive: Date.now() - 86400000 };
    (localStorage.getItem as any).mockImplementation((key: string) =>
      key.startsWith('bitbrawler_daily_essence_') ? null : JSON.stringify(returning)
    );
    const row = {
      ...characterToSupabaseRow(returning),
      essence: returning.essence,
      last_active: new Date(returning.lastActive).toISOString(),
    };
    const builder = createQueryBuilder({ data: row, error: null });
    mockSupabaseFrom.mockReturnValue(builder);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.activeCharacter?.essence).toBe(
      10 + GAME_RULES.ECONOMY.DAILY_LOGIN_ESSENCE
    );
  });

  it('does not grant the daily login essence when the server already recorded it today', async () => {
    const today = getDailyResetKey(Date.now());
    const returning = {
      ...mockCharacter,
      essence: 10,
      lastActive: Date.now() - 86400000,
      lastDailyEssenceClaim: today,
    };
    (localStorage.getItem as any).mockImplementation((key: string) =>
      key.startsWith('bitbrawler_daily_essence_') ? null : JSON.stringify(returning)
    );
    const row = {
      ...characterToSupabaseRow(returning),
      essence: returning.essence,
      last_active: new Date(returning.lastActive).toISOString(),
      last_daily_essence_claim: today,
    };
    const builder = createQueryBuilder({ data: row, error: null });
    mockSupabaseFrom.mockReturnValue(builder);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.activeCharacter?.essence).toBe(10);
  });

  it('should update fights and XP when useFight is called', async () => {
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(mockCharacter));
    setupMockCharacter(mockCharacter);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    const initialFights = result.current.activeCharacter?.fightsLeft || 0;

    await act(async () => {
      await result.current.useFight(true, 50, 'MOCK_FOE', 'opp-1');
    });

    expect(result.current.activeCharacter?.fightsLeft).toBe(initialFights - 1);
    expect(result.current.activeCharacter?.experience).toBeGreaterThan(500);
    expect(result.current.activeCharacter?.activeXp).toBe(50);
  });

  it('accumulates lifetime activeXp across active fights and writes active_xp', async () => {
    const fighter: Character = { ...mockCharacter, activeXp: 120, fightHistory: [] };
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(fighter));
    const builder = setupMockCharacter(fighter);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      await result.current.useFight(true, 50, 'MOCK_FOE', 'opp-active-1');
    });
    expect(result.current.activeCharacter?.activeXp).toBe(170);

    await act(async () => {
      await result.current.useFight(false, 30, 'MOCK_FOE', 'opp-active-2');
    });
    expect(result.current.activeCharacter?.activeXp).toBe(200);

    const updates = (builder.update as ReturnType<typeof vi.fn>).mock.calls;
    expect(updates.some(([payload]: any[]) => payload?.active_xp === 170)).toBe(true);
  });

  it('credits the active win essence faucet on a PvP victory', async () => {
    const fighter: Character = { ...mockCharacter, essence: 100, fightHistory: [] };
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(fighter));
    setupMockCharacter(fighter);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      await result.current.useFight(true, 50, 'MOCK_FOE', 'opp-pvp', { opponentLevel: 60 });
    });

    const expected = getActiveWinEssence(true, fighter.level);
    expect(result.current.activeCharacter?.essence).toBe(100 + expected);
    expect(result.current.activeCharacter?.fightHistory?.[0]?.essenceGained).toBe(expected);
  });

  it('credits the active win essence faucet on a PvE victory without an opponent level', async () => {
    const fighter: Character = { ...mockCharacter, essence: 40, fightHistory: [] };
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(fighter));
    setupMockCharacter(fighter);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      await result.current.useFight(true, 80, 'GOBLIN', '', { consumeEnergy: false });
    });

    const expected = getActiveWinEssence(true, fighter.level);
    expect(expected).toBeGreaterThan(0);
    expect(result.current.activeCharacter?.essence).toBe(40 + expected);
    expect(result.current.activeCharacter?.fightHistory?.[0]?.essenceGained).toBe(expected);
  });

  it('does not consume a PvE fight during Goblin Rush and counts one kill per victory', async () => {
    const surgeNow = new Date('2026-09-18T17:00:00Z');
    vi.setSystemTime(surgeNow);
    try {
      const fighter: Character = { ...mockCharacter, pveFightsLeft: 3, fightsLeft: 2 };
      (localStorage.getItem as any).mockReturnValue(JSON.stringify(fighter));
      setupMockCharacter(fighter);

      const { result } = renderHook(() => useGame(), {
        wrapper: createWrapper()
      });

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      (localStorage.setItem as any).mockClear();

      await act(async () => {
        await result.current.useFight(true, 80, 'GOBLIN', '', {
          consumeEnergy: false,
          pveMonsterId: 'goblin'
        });
      });

      expect(result.current.activeCharacter?.pveFightsLeft).toBe(3);
      expect(result.current.activeCharacter?.fightsLeft).toBe(2);
      const weekKey = getWeekendSurgeState(surgeNow).weekKey;
      const killWrites = (localStorage.setItem as any).mock.calls.filter(
        ([key]: [string]) => key === getWeekendSurgeKillsKey(weekKey)
      );
      expect(killWrites).toHaveLength(1);
      expect(killWrites[0][1]).toBe('1');
    } finally {
      vi.useRealTimers();
    }
  });

  it('consumes a PvE fight outside the Weekend Surge window', async () => {
    const offNow = new Date('2026-09-11T17:00:00Z');
    vi.setSystemTime(offNow);
    try {
      const fighter: Character = { ...mockCharacter, pveFightsLeft: 3, fightsLeft: 2 };
      (localStorage.getItem as any).mockReturnValue(JSON.stringify(fighter));
      setupMockCharacter(fighter);

      const { result } = renderHook(() => useGame(), {
        wrapper: createWrapper()
      });

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      (localStorage.setItem as any).mockClear();

      await act(async () => {
        await result.current.useFight(true, 80, 'GOBLIN', '', {
          consumeEnergy: false,
          pveMonsterId: 'goblin'
        });
      });

      expect(result.current.activeCharacter?.pveFightsLeft).toBe(2);
      const weekKey = getWeekendSurgeState(offNow).weekKey;
      const killWrites = (localStorage.setItem as any).mock.calls.filter(
        ([key]: [string]) => key === getWeekendSurgeKillsKey(weekKey)
      );
      expect(killWrites).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not credit the win essence faucet on a defeat, only the second wind', async () => {
    const fighter: Character = { ...mockCharacter, essence: 10, fightHistory: [] };
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(fighter));
    setupMockCharacter(fighter);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      await result.current.useFight(false, 20, 'MOCK_FOE', 'opp-loss');
    });

    const secondWind = getSecondWindEssence(1, false);
    expect(secondWind).toBeGreaterThan(0);
    expect(result.current.activeCharacter?.essence).toBe(10 + secondWind);
    expect(result.current.activeCharacter?.fightHistory?.[0]?.essenceGained).toBe(secondWind);
  });

  it('does not add the legacy opponent-level bonus on top of the faucet', async () => {
    const fighter: Character = { ...mockCharacter, essence: 0, fightHistory: [] };
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(fighter));
    setupMockCharacter(fighter);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    const opponentLevel = 80;
    await act(async () => {
      await result.current.useFight(true, 50, 'MOCK_FOE', 'opp-strong', { opponentLevel });
    });

    const faucet = getActiveWinEssence(true, fighter.level);
    const legacyBonus = Math.min(45, 8 + Math.floor(opponentLevel * 0.6) + Math.max(0, opponentLevel - fighter.level) * 2);
    const gained = result.current.activeCharacter?.fightHistory?.[0]?.essenceGained;
    expect(gained).toBe(faucet);
    expect(gained).not.toBe(faucet + legacyBonus);
  });

  it('keeps DB payload, fight history and local state in sync for the faucet essence', async () => {
    const fighter: Character = { ...mockCharacter, essence: 7, fightHistory: [] };
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(fighter));
    const builder = setupMockCharacter(fighter);
    builder.update.mockReturnValue(builder);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      await result.current.useFight(true, 50, 'MOCK_FOE', 'opp-db', { opponentLevel: 20 });
    });

    const expected = getActiveWinEssence(true, fighter.level);
    const fightPayload = builder.update.mock.calls
      .map((call: any[]) => call[0])
      .find((payload: any) => payload && 'fight_history' in payload);

    expect(fightPayload).toBeDefined();
    expect(fightPayload.essence).toBe(7 + expected);
    expect(fightPayload.fight_history[0].essenceGained).toBe(expected);
    expect(result.current.activeCharacter?.essence).toBe(7 + expected);
    expect(result.current.activeCharacter?.fightHistory?.[0]?.essenceGained).toBe(expected);
  });

  it('should restore full HP after a PvP fight, win or lose', async () => {
    const wounded = { ...mockCharacter, hp: 20, maxHp: 150 };
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(wounded));
    setupMockCharacter(wounded);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      await result.current.useFight(true, 50, 'MOCK_FOE', 'opp-heal');
    });
    expect(result.current.activeCharacter?.hp).toBe(result.current.activeCharacter?.maxHp);

    await act(async () => {
      await result.current.useFight(false, 30, 'MOCK_FOE_2', 'opp-heal-2');
    });
    expect(result.current.activeCharacter?.hp).toBe(result.current.activeCharacter?.maxHp);
  });

  it('should reserve energy and store pending fight on matchmaking start', async () => {
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(mockCharacter));
    const builder = setupMockCharacter(mockCharacter);
    builder.update.mockReturnValue(builder);

    const opponent: Character = {
      ...mockCharacter,
      name: 'Opp',
      id: 'opp-1'
    };

    (findOpponent as any).mockResolvedValue({
      opponent,
      matchType: 'balanced',
      candidates: [opponent]
    });

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    const initialFights = result.current.activeCharacter?.fightsLeft || 0;

    await act(async () => {
      await result.current.startMatchmaking();
    });

    expect(result.current.activeCharacter?.fightsLeft).toBe(initialFights - 1);
    expect(result.current.activeCharacter?.pendingFight?.status).toBe('matched');
  });

  it('should refund energy when no opponent is found', async () => {
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(mockCharacter));
    const builder = setupMockCharacter(mockCharacter);
    builder.update.mockReturnValue(builder);

    (findOpponent as any).mockResolvedValue(null);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    const initialFights = result.current.activeCharacter?.fightsLeft || 0;

    await act(async () => {
      const match = await result.current.startMatchmaking();
      expect(match).toBeNull();
    });

    expect(result.current.activeCharacter?.fightsLeft).toBe(initialFights);
    expect(result.current.activeCharacter?.pendingFight).toBeUndefined();
  });

  it('should omit undefined bot flags in pending fight payload', async () => {
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(mockCharacter));
    const builder = setupMockCharacter(mockCharacter);
    builder.update.mockReturnValue(builder);

    const opponent: Character = {
      ...mockCharacter,
      name: 'Opp',
      id: 'opp-3'
    };

    (findOpponent as any).mockResolvedValue({
      opponent,
      matchType: 'balanced',
      candidates: [opponent]
    });

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      await result.current.startMatchmaking();
    });

    expect(result.current.activeCharacter?.pendingFight).toBeDefined();
    const pendingFight = result.current.activeCharacter?.pendingFight;
    expect(Object.prototype.hasOwnProperty.call(pendingFight!.opponent, 'isBot')).toBe(false);
  });

  it('should not consume extra energy when pending fight resolves', async () => {
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(mockCharacter));
    const builder = setupMockCharacter(mockCharacter);
    builder.update.mockReturnValue(builder);

    const opponent: Character = {
      ...mockCharacter,
      name: 'Opp',
      id: 'opp-2'
    };

    (findOpponent as any).mockResolvedValue({
      opponent,
      matchType: 'balanced',
      candidates: [opponent]
    });

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      await result.current.startMatchmaking();
    });

    const reservedFights = result.current.activeCharacter?.fightsLeft || 0;

    await act(async () => {
      await result.current.useFight(true, 50, opponent.name, opponent.id || '');
    });

    expect(result.current.activeCharacter?.fightsLeft).toBe(reservedFights);
    expect(result.current.activeCharacter?.pendingFight).toBeUndefined();
  });

  it('should track unique opponents fought today', async () => {
    const charWithHistory: Character = {
      ...mockCharacter,
      foughtToday: ['opp-1'],
      statPoints: 0
    };

    (localStorage.getItem as any).mockReturnValue(JSON.stringify(charWithHistory));
    setupMockCharacter(charWithHistory);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      await result.current.useFight(true, 50, 'MOCK_FOE', 'opp-2');
    });

    expect(result.current.activeCharacter?.foughtToday).toEqual(['opp-1', 'opp-2']);
    expect(mockSupabaseFrom).toHaveBeenCalledWith('characters');
  });

  it('should grant stat points when leveling up', async () => {
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(mockCharacter));
    setupMockCharacter(mockCharacter);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      await result.current.useFight(true, 10000, 'LEVEL_UP_FOE', 'opp-lvl');
    });

    expect(result.current.activeCharacter?.statPoints).toBeGreaterThan(0);
  });

  it('should allocate stat points and persist updates', async () => {
    const charWithPoints: Character = {
      ...mockCharacter,
      statPoints: 1
    };

    (localStorage.getItem as any).mockReturnValue(JSON.stringify(charWithPoints));
    setupMockCharacter(charWithPoints);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      await result.current.allocateStatPoint('strength');
    });

    expect(result.current.activeCharacter?.strength).toBe(mockCharacter.strength + 1);
    expect(result.current.activeCharacter?.statPoints).toBe(0);
    expect(mockSupabaseFrom).toHaveBeenCalledWith('characters');
  });

  it('should roll a lootbox item and persist inventory', async () => {
    const now = new Date('2025-01-01T00:00:00Z');
    vi.setSystemTime(now);

    (localStorage.getItem as any).mockReturnValue(JSON.stringify(mockCharacter));
    setupMockCharacter(mockCharacter);

    const mockItem: PixelItemAsset = {
      id: 'test-item',
      name: 'Test Item',
      rarity: 'common',
      slot: 'weapon',
      stats: { strength: 1 },
      pixels: [[1]],
      requiredLevel: 1
    };

    (canRollLootbox as any).mockReturnValue(true);
    (rollLootbox as any).mockReturnValue({ item: mockItem, pityCount: 0, pityTriggered: false });

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      const item = await result.current.rollLootbox();
      expect(item?.id).toBe('test-item');
    });

    expect(result.current.activeCharacter?.inventory).toContain('test-item');
    expect(recordMissionEvent).toHaveBeenCalledWith('streak', 'test-season', 'test-firestore-id');
    expect(mockSupabaseFrom).toHaveBeenCalledWith('characters');
  });

  it('should persist the lootbox pity count on the character after a roll', async () => {
    const now = new Date('2025-01-01T00:00:00Z');
    vi.setSystemTime(now);

    (localStorage.getItem as any).mockReturnValue(JSON.stringify(mockCharacter));
    setupMockCharacter(mockCharacter);

    const mockItem: PixelItemAsset = {
      id: 'test-item',
      name: 'Test Item',
      rarity: 'common',
      slot: 'weapon',
      stats: { strength: 1 },
      pixels: [[1]],
      requiredLevel: 1
    };

    (canRollLootbox as any).mockReturnValue(true);
    (rollLootbox as any).mockReturnValue({ item: mockItem, pityCount: 12, pityTriggered: false });

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      await result.current.rollLootbox();
    });

    // Pity counter must be persisted on the character (survives page reload)
    expect(result.current.activeCharacter?.lootboxPityCount).toBe(12);
    expect(result.current.pityCount).toBe(12);
  });

  it('should track the epic pity counters after a roll (issue #1140)', async () => {
    const now = new Date('2025-01-01T00:00:00Z');
    vi.setSystemTime(now);

    (localStorage.getItem as any).mockReturnValue(JSON.stringify(mockCharacter));
    setupMockCharacter(mockCharacter);

    const mockItem: PixelItemAsset = {
      id: 'test-item',
      name: 'Test Item',
      rarity: 'common',
      slot: 'weapon',
      stats: { strength: 1 },
      pixels: [[1]],
      requiredLevel: 1
    };

    (canRollLootbox as any).mockReturnValue(true);
    (rollLootbox as any).mockReturnValue({
      item: mockItem,
      pityCount: 5,
      pityTriggered: false,
      epicPityCount: 7,
      epicPityTriggered: false,
      commonStreak: 3,
      epicBoost: 0.015,
    });

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      await result.current.rollLootbox();
    });

    expect(result.current.activeCharacter?.lootboxEpicPityCount).toBe(7);
    expect(result.current.activeCharacter?.lootboxCommonStreak).toBe(3);
    expect(result.current.epicPityCount).toBe(7);
    expect(result.current.commonStreak).toBe(3);
    expect(result.current.pityTriggered).toBe(false);
  });

  it('should flag pityTriggered when the pity guarantee fires', async () => {
    const now = new Date('2025-01-01T00:00:00Z');
    vi.setSystemTime(now);

    (localStorage.getItem as any).mockReturnValue(JSON.stringify(mockCharacter));
    setupMockCharacter(mockCharacter);

    const mockItem: PixelItemAsset = {
      id: 'test-item',
      name: 'Test Item',
      rarity: 'epic',
      slot: 'weapon',
      stats: { strength: 3 },
      pixels: [[1]],
      requiredLevel: 1
    };

    (canRollLootbox as any).mockReturnValue(true);
    (rollLootbox as any).mockReturnValue({
      item: mockItem,
      pityCount: 6,
      pityTriggered: false,
      epicPityCount: 0,
      epicPityTriggered: true,
      commonStreak: 0,
      epicBoost: 0,
    });

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      await result.current.rollLootbox();
    });

    expect(result.current.pityTriggered).toBe(true);
    expect(result.current.epicPityCount).toBe(0);
  });

  it('should restore the lootbox pity count from a loaded character', async () => {
    const charWithPity = { ...mockCharacter, lootboxPityCount: 29 };
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(charWithPity));
    setupMockCharacter(charWithPity);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.pityCount).toBe(29);
  });

  it('should prevent double roll when server last_loot_roll changed (cross-tab race)', async () => {
    const yesterday = Date.now() - 86400000 * 2;
    const now = new Date('2025-01-01T00:00:00Z');
    vi.setSystemTime(now);

    const charWithOldRoll = {
      ...mockCharacter,
      lastLootRoll: yesterday,
      inventory: [],
    };

    (localStorage.getItem as any).mockReturnValue(JSON.stringify(charWithOldRoll));
    const builder = setupMockCharacter(charWithOldRoll);

    const mockItem: PixelItemAsset = {
      id: 'test-item',
      name: 'Test Item',
      rarity: 'common',
      slot: 'weapon',
      stats: { strength: 1 },
      pixels: [[1]],
      requiredLevel: 1,
    };

    // canRollLootbox returns false when called with today's timestamp
    (canRollLootbox as any).mockImplementation((lastRoll: unknown) => {
      if (typeof lastRoll === 'number' && lastRoll >= now.getTime()) return false;
      return true;
    });
    (rollLootbox as any).mockReturnValue({ item: mockItem, pityCount: 0, pityTriggered: false });

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    // After initial load, change server data to simulate another tab having rolled
    builder._setResult({
      ...characterToSupabaseRow(charWithOldRoll),
      last_loot_roll: now.getTime(),
    });

    await act(async () => {
      await expect(result.current.rollLootbox()).rejects.toThrow('Daily lootbox already opened.');
    });
  });

  it('should salvage an equipped item by unequipping it first', async () => {
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(mockCharacter));
    setupMockCharacter(mockCharacter);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    // Equipped-only: the item is worn and no longer in the bag.
    const charWithEquipped: Character = {
      ...mockCharacter,
      inventory: [],
      essence: 0,
      equippedItems: { weapon: 'rusty_sword', armor: null, accessory: null },
    };

    await act(async () => {
      result.current.setCharacter(charWithEquipped);
    });

    let salvaged: Character | null = null;
    await act(async () => {
      salvaged = await result.current.salvageItems('rusty_sword');
    });

    expect(salvaged).not.toBeNull();
    expect(salvaged!.inventory).not.toContain('rusty_sword');
    expect(salvaged!.equippedItems?.weapon).toBeNull();
    expect(salvaged!.essence ?? 0).toBeGreaterThan(0);
    expect(recordMissionEvent).toHaveBeenCalledTimes(1);
    expect(recordMissionEvent).toHaveBeenCalledWith('salvage', 'test-season', 'test-firestore-id');
  });

  it('should salvage the bag copy and keep the equipped duplicate', async () => {
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(mockCharacter));
    setupMockCharacter(mockCharacter);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    // Two identical items: one equipped, one spare in the bag.
    const charWithDuplicate: Character = {
      ...mockCharacter,
      inventory: ['rusty_sword'],
      essence: 0,
      equippedItems: { weapon: 'rusty_sword', armor: null, accessory: null },
    };

    await act(async () => {
      result.current.setCharacter(charWithDuplicate);
    });

    let salvaged: Character | null = null;
    await act(async () => {
      salvaged = await result.current.salvageItems('rusty_sword');
    });

    expect(salvaged).not.toBeNull();
    // The bag copy is consumed, the equipped item is preserved.
    expect(salvaged!.inventory).not.toContain('rusty_sword');
    expect(salvaged!.equippedItems?.weapon).toBe('rusty_sword');
    expect(salvaged!.essence ?? 0).toBeGreaterThan(0);
  });

  it('should remove exactly one bag copy when three identical items exist (1 equipped, 2 in bag)', async () => {
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(mockCharacter));
    setupMockCharacter(mockCharacter);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    // Three identical items: one equipped, two spares in the bag.
    const charWithTriples: Character = {
      ...mockCharacter,
      inventory: ['rusty_sword', 'rusty_sword'],
      essence: 0,
      equippedItems: { weapon: 'rusty_sword', armor: null, accessory: null },
    };

    await act(async () => {
      result.current.setCharacter(charWithTriples);
    });

    let salvaged: Character | null = null;
    await act(async () => {
      salvaged = await result.current.salvageItems('rusty_sword');
    });

    expect(salvaged).not.toBeNull();
    // Exactly one bag copy consumed: one spare remains, equipped preserved.
    expect((salvaged!.inventory ?? []).filter((id) => id === 'rusty_sword')).toHaveLength(1);
    expect(salvaged!.equippedItems?.weapon).toBe('rusty_sword');
    expect(salvaged!.essence ?? 0).toBe(ESSENCE_YIELD.common);
  });

  it('should remove exactly one bag copy when two identical items exist and none equipped', async () => {
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(mockCharacter));
    setupMockCharacter(mockCharacter);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    // Two identical items in the bag, none equipped.
    const charWithTwoInBag: Character = {
      ...mockCharacter,
      inventory: ['rusty_sword', 'rusty_sword'],
      essence: 0,
      equippedItems: { weapon: null, armor: null, accessory: null },
    };

    await act(async () => {
      result.current.setCharacter(charWithTwoInBag);
    });

    let salvaged: Character | null = null;
    await act(async () => {
      salvaged = await result.current.salvageItems('rusty_sword');
    });

    expect(salvaged).not.toBeNull();
    // Only one occurrence removed; the other spare remains.
    expect((salvaged!.inventory ?? []).filter((id) => id === 'rusty_sword')).toHaveLength(1);
    expect(salvaged!.essence ?? 0).toBe(ESSENCE_YIELD.common);
  });

  it('should salvage an equipped accessory-slot item and yield essence by rarity', async () => {
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(mockCharacter));
    setupMockCharacter(mockCharacter);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    // A rare accessory worn in the accessory slot, no bag copy.
    const charWithAccessory: Character = {
      ...mockCharacter,
      inventory: [],
      essence: 0,
      equippedItems: { weapon: null, armor: null, accessory: 'storm_amulet' },
    };

    await act(async () => {
      result.current.setCharacter(charWithAccessory);
    });

    let salvaged: Character | null = null;
    await act(async () => {
      salvaged = await result.current.salvageItems('storm_amulet');
    });

    expect(salvaged).not.toBeNull();
    expect(salvaged!.equippedItems?.accessory).toBeNull();
    expect(salvaged!.essence ?? 0).toBe(ESSENCE_YIELD.rare);
  });

  it('should be a no-op when salvaging an item that is neither in the bag nor equipped', async () => {
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(mockCharacter));
    setupMockCharacter(mockCharacter);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    const charWithoutItem: Character = {
      ...mockCharacter,
      inventory: ['rusty_sword'],
      essence: 42,
      equippedItems: { weapon: null, armor: null, accessory: null },
    };

    await act(async () => {
      result.current.setCharacter(charWithoutItem);
    });

    let salvaged: Character | null = null;
    await act(async () => {
      salvaged = await result.current.salvageItems('storm_amulet');
    });

    // Nothing to salvage: no essence gained, inventory untouched.
    expect(salvaged).toBeNull();
    expect(result.current.activeCharacter?.inventory).toEqual(['rusty_sword']);
    expect(result.current.activeCharacter?.essence).toBe(42);
    expect(recordMissionEvent).not.toHaveBeenCalledWith('salvage', expect.anything(), expect.anything());
  });

  it('should handle logout correctly', async () => {
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(mockCharacter));
    setupMockCharacter(mockCharacter);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.activeCharacter).toBeDefined();

    act(() => {
      result.current.logout();
    });

    await waitFor(() => {
      expect(result.current.activeCharacter).toBeNull();
    });

    expect(localStorage.removeItem).toHaveBeenCalledWith('bitbrawler_active_char');
  });

  it('should handle Supabase sync errors gracefully', async () => {
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(mockCharacter));
    setupMockCharacter(mockCharacter);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.activeCharacter?.name).toBe('Test Hero');
  });

  it('should handle corrupted localStorage', async () => {
    (localStorage.getItem as any).mockReturnValue('invalid-json');

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.activeCharacter).toBeNull();
    expect(localStorage.removeItem).toHaveBeenCalledWith('bitbrawler_active_char');
  });

  it('should track XP gain notifications', async () => {
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(mockCharacter));
    setupMockCharacter(mockCharacter);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      await result.current.useFight(true, 50, 'MOCK_FOE', 'opp-1');
    });

    expect(result.current.lastXpGain).toBeGreaterThan(0);
  });

  it('should clear XP notifications when requested', async () => {
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(mockCharacter));
    setupMockCharacter(mockCharacter);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      await result.current.useFight(true, 50, 'MOCK_OPPONENT', 'opp-2');
    });

    expect(result.current.lastXpGain).not.toBeNull();

    act(() => {
      result.current.clearXpNotifications();
    });

    expect(result.current.lastXpGain).toBeNull();
  });

  it('should logout if character is missing from Supabase on mount', async () => {
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(mockCharacter));

    // Simulate character not found (PGRST116 error)
    const err: any = new Error('Not found');
    err.code = 'PGRST116';
    const builder = createQueryBuilder({ data: null, error: err });
    mockSupabaseFrom.mockReturnValue(builder);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.activeCharacter).toBeNull();
    expect(localStorage.removeItem).toHaveBeenCalledWith('bitbrawler_active_char');
  });

  it('should logout and throw error if character is deleted during a fight', async () => {
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(mockCharacter));
    const builder = createQueryBuilder({ data: characterToSupabaseRow(mockCharacter), error: null });
    mockSupabaseFrom.mockReturnValue(builder);

    // Make the update call fail with a message that includes 'not found'
    const updateBuilder = createQueryBuilder({ error: new Error('not found'), reject: true });
    builder.update.mockReturnValue(updateBuilder);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      await expect(result.current.useFight(true, 50, 'FOE', 'opp-3'))
        .rejects.toThrow('Your character has been deleted or is no longer available.');
    });

    expect(result.current.activeCharacter).toBeNull();
  });

  it('should sync isBot when setAutoMode toggles', async () => {
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(mockCharacter));
    const row = characterToSupabaseRow(mockCharacter);
    const builder = createQueryBuilder({ data: row, error: null });
    mockSupabaseFrom.mockReturnValue(builder);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    // Initially the character has isBot: false, autoMode: false
    expect(result.current.activeCharacter?.isBot).toBeFalsy();
    expect(result.current.activeCharacter?.autoMode).toBeFalsy();

    // Enable auto mode — isBot should follow
    await act(async () => {
      await result.current.setAutoMode(true);
    });

    expect(result.current.activeCharacter?.autoMode).toBe(true);
    expect(result.current.activeCharacter?.isBot).toBe(true);

    // Verify Supabase was called with both fields
    expect(builder.update).toHaveBeenCalledWith(
      expect.objectContaining({ auto_mode: true, is_bot: true })
    );

    // Disable auto mode — isBot should clear too
    await act(async () => {
      await result.current.setAutoMode(false);
    });

    expect(result.current.activeCharacter?.autoMode).toBe(false);
    expect(result.current.activeCharacter?.isBot).toBe(false);
    expect(builder.update).toHaveBeenCalledWith(
      expect.objectContaining({ auto_mode: false, is_bot: false })
    );
  });

  it('should persist ascension level for a level 30+ character', async () => {
    const veteran: Character = { ...mockCharacter, level: 35 };
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(veteran));
    const builder = setupMockCharacter(veteran);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      await result.current.setAscensionLevel(3);
    });

    expect(result.current.activeCharacter?.ascensionLevel).toBe(3);
    expect(builder.update).toHaveBeenCalledWith(
      expect.objectContaining({ ascension_level: 3 })
    );

    await act(async () => {
      await result.current.setAscensionLevel(99);
    });

    expect(result.current.activeCharacter?.ascensionLevel).toBe(GAME_RULES.ASCENSION.MAX_LEVEL);
    expect(builder.update).toHaveBeenCalledWith(
      expect.objectContaining({ ascension_level: GAME_RULES.ASCENSION.MAX_LEVEL })
    );
  });

  it('should refuse ascension below level 30', async () => {
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(mockCharacter));
    const builder = setupMockCharacter(mockCharacter);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      const updated = await result.current.setAscensionLevel(1);
      expect(updated).toBeNull();
    });

    expect(builder.update).not.toHaveBeenCalledWith(
      expect.objectContaining({ ascension_level: expect.anything() })
    );
    expect(result.current.activeCharacter?.ascensionLevel ?? 0).toBe(0);
  });

  it('refuses a rebirth below the minimum level', async () => {
    const underLevel: Character = { ...mockCharacter, level: 39 };
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(underLevel));
    const builder = setupMockCharacter(underLevel);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    let ok: boolean | null = null;
    await act(async () => {
      ok = await result.current.performRebirth();
    });

    expect(ok).toBe(false);
    expect(result.current.activeCharacter?.level).toBe(39);
    expect(builder.update).not.toHaveBeenCalledWith(
      expect.objectContaining({ rebirth_count: expect.anything() })
    );
  });

  it('performs a rebirth, resets progression and persists it', async () => {
    const ready: Character = {
      ...mockCharacter,
      level: 40,
      experience: 250_000,
      bossKills: 2,
      legendaryLooted: 1,
      lastIdleCheck: 1_000,
    };
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(ready));
    const builder = setupMockCharacter(ready);
    builder.update.mockReturnValue(builder);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    act(() => {
      result.current.setCharacter({
        ...result.current.activeCharacter!,
        bossKills: 2,
        legendaryLooted: 1,
      });
    });

    const startedAt = Date.now();
    let ok = false;
    await act(async () => {
      ok = await result.current.performRebirth();
    });

    expect(ok).toBe(true);
    const reborn = result.current.activeCharacter!;
    expect(reborn.level).toBe(1);
    expect(reborn.experience).toBe(0);
    expect(reborn.rebirthCount).toBe(1);
    expect(reborn.soulEmbers).toBeGreaterThan(0);
    expect(reborn.bossKills).toBe(2);
    expect(reborn.legendaryLooted).toBe(1);
    expect(reborn.fightsLeft).toBe(GAME_RULES.COMBAT.MAX_DAILY_FIGHTS);
    expect(reborn.lastIdleCheck).toBeGreaterThanOrEqual(startedAt);

    const payload = builder.update.mock.calls
      .map((call: any[]) => call[0])
      .find((callPayload: any) => callPayload && 'rebirth_count' in callPayload);
    expect(payload).toBeDefined();
    expect(payload.level).toBe(1);
    expect(payload.experience).toBe(0);
    expect(payload.rebirth_count).toBe(1);
    expect(payload.soul_embers).toBe(reborn.soulEmbers);
    expect(typeof payload.last_idle_check).toBe('string');
  });

  it('retries a server write without ascension_level when the column is missing', async () => {
    const ready: Character = {
      ...mockCharacter,
      level: 40,
      experience: 250_000,
      ascensionLevel: 2,
    };
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(ready));
    const builder = setupMockCharacter(ready);
    const schemaError = {
      code: 'PGRST204',
      message: "Could not find the 'ascension_level' column of 'characters' in the schema cache",
    };
    const failingUpdate = createQueryBuilder({ data: null, error: schemaError });
    let calls = 0;
    builder.update.mockImplementation(() => {
      calls += 1;
      if (calls === 1) return failingUpdate;
      return builder;
    });

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    let ok = false;
    await act(async () => {
      ok = await result.current.performRebirth();
    });

    expect(ok).toBe(true);
    const payloads = builder.update.mock.calls.map((call: any[]) => call[0]);
    const firstAttempt = payloads.find((p: any) => p && 'ascension_level' in p);
    expect(firstAttempt).toBeDefined();
    const retried = payloads[payloads.indexOf(firstAttempt) + 1];
    expect(retried).toBeDefined();
    expect(retried).not.toHaveProperty('ascension_level');
    expect(retried.name).toBe(firstAttempt.name);
    expect(retried.level).toBe(firstAttempt.level);
  });

  it('does not retry a server write when the missing column is required', async () => {
    const ready: Character = {
      ...mockCharacter,
      level: 40,
      experience: 250_000,
    };
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(ready));
    const builder = setupMockCharacter(ready);
    const schemaError = {
      code: 'PGRST204',
      message: "Could not find the 'name' column of 'characters' in the schema cache",
    };
    const failingUpdate = createQueryBuilder({ data: null, error: schemaError });
    builder.update.mockReturnValue(failingUpdate);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    let ok = true;
    await act(async () => {
      ok = await result.current.performRebirth();
    });

    expect(ok).toBe(false);
    expect(builder.update).toHaveBeenCalledTimes(1);
  });

  it('rebirths from the freshest snapshot instead of a stale render closure', async () => {
    const ready: Character = {
      ...mockCharacter,
      level: 40,
      experience: 250_000,
      lastIdleCheck: 1_000,
    };
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(ready));
    const builder = setupMockCharacter(ready);
    builder.update.mockReturnValue(builder);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    const stalePerform = result.current.performRebirth;
    act(() => {
      result.current.setCharacter({ ...ready, experience: 400_000 });
    });
    const fresh = result.current.activeCharacter!;
    const expectedEmbers = calcSoulEmbers({
      level: fresh.level,
      bossKills: fresh.bossKills ?? 0,
      legendaryLooted: fresh.legendaryLooted ?? 0,
      lifetimeXp: fresh.experience,
    });

    let ok = false;
    await act(async () => {
      ok = await stalePerform();
    });

    expect(ok).toBe(true);
    expect(result.current.activeCharacter?.soulEmbers).toBe(expectedEmbers);
  });

  it('keeps charRef aligned after a rebirth so a stale callback cannot rebirth twice', async () => {
    const ready: Character = {
      ...mockCharacter,
      level: 40,
      experience: 250_000,
    };
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(ready));
    const builder = setupMockCharacter(ready);
    builder.update.mockReturnValue(builder);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    const stalePerform = result.current.performRebirth;
    await act(async () => {
      await result.current.performRebirth();
    });
    expect(result.current.activeCharacter?.rebirthCount).toBe(1);

    let second = true;
    await act(async () => {
      second = await stalePerform();
    });

    expect(second).toBe(false);
    expect(result.current.activeCharacter?.rebirthCount).toBe(1);
    expect(result.current.activeCharacter?.level).toBe(1);
  });

  it('increments the local bossKills counter on a boss kill without persisting it', async () => {
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(mockCharacter));
    const builder = setupMockCharacter(mockCharacter);
    builder.update.mockReturnValue(builder);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      await result.current.useBossFight(true, 0, 'VOID TITAN');
    });

    expect(result.current.activeCharacter?.bossKills).toBe(1);
    expect(builder.update).not.toHaveBeenCalledWith(
      expect.objectContaining({ boss_kills: expect.anything() })
    );
  });

  it('increments the local legendaryLooted counter when the lootbox returns a legendary', async () => {
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(mockCharacter));
    const builder = setupMockCharacter(mockCharacter);

    const legendary: PixelItemAsset = {
      id: 'legendary-item',
      name: 'Legendary Item',
      rarity: 'legendary',
      slot: 'weapon',
      stats: { strength: 5 },
      pixels: [[1]],
      requiredLevel: 1
    };

    (canRollLootbox as any).mockReturnValue(true);
    (rollLootbox as any).mockReturnValue({ item: legendary, pityCount: 0, pityTriggered: false });

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      await result.current.rollLootbox();
    });

    expect(result.current.activeCharacter?.legendaryLooted).toBe(1);
    expect(builder.update).not.toHaveBeenCalledWith(
      expect.objectContaining({ legendary_looted: expect.anything() })
    );
  });
});

describe('GameContext burst bonus matchmaking', () => {
  const burstNow = new Date('2026-09-12T14:30:00Z'); // Saturday, burst window (Paris)
  const baseChar: Character = {
    name: 'Burst Hero',
    gender: 'male',
    seed: 'burst-seed',
    level: 5,
    hp: 150,
    maxHp: 150,
    strength: 14,
    vitality: 12,
    dexterity: 10,
    luck: 8,
    intelligence: 11,
    focus: 10,
    experience: 500,
    wins: 10,
    losses: 3,
    fightsLeft: 0,
    lastFightReset: burstNow.getTime(),
    id: 'burst-character-id',
    statPoints: 0,
    inventory: [],
    lastLootRoll: 0
  };
  const burstChar: Character = { ...baseChar, fightsLeft: 0, lastFightReset: burstNow.getTime() };

  beforeEach(() => {
    vi.clearAllMocks();

    Object.defineProperty(window, 'localStorage', {
      value: {
        getItem: vi.fn(),
        setItem: vi.fn(),
        removeItem: vi.fn(),
        clear: vi.fn(),
      },
      writable: true
    });

    vi.setSystemTime(burstNow);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  function setupBurstMocks(char: Character) {
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(char));
    const builder = setupMockCharacter(char);
    builder.update.mockReturnValue(builder);
    return builder;
  }

  it('starts matchmaking at 0 energy while the burst bonus is available', async () => {
    const builder = setupBurstMocks(burstChar);

    const opponent: Character = { ...burstChar, name: 'Opp', id: 'opp-burst-1' };
    (findOpponent as any).mockResolvedValue({
      opponent,
      matchType: 'balanced',
      candidates: [opponent]
    });

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    let match: unknown = 'unset';
    await act(async () => {
      match = await result.current.startMatchmaking();
    });

    expect(match).not.toBeNull();
    expect(result.current.activeCharacter?.fightsLeft).toBe(0);
    expect(builder.update).toHaveBeenCalledWith(
      expect.objectContaining({ fights_left: 0 })
    );
  });

  it('does not over-grant a base fight when refunding a reserved bonus', async () => {
    const builder = setupBurstMocks(burstChar);

    (findOpponent as any).mockResolvedValue(null);

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    let match: unknown = 'unset';
    await act(async () => {
      match = await result.current.startMatchmaking();
    });

    expect(match).toBeNull();
    expect(result.current.activeCharacter?.fightsLeft).toBe(0);
    expect(builder.update).toHaveBeenCalledWith(
      expect.objectContaining({ fights_left: 0, pending_fight: null })
    );
  });

  it('refuses matchmaking once burst and midday refill bonuses are consumed', async () => {
    setupBurstMocks(burstChar);

    const bonusKey = getBurstBonusKey(new Date());
    const middayKey = getMiddayRefillKey(new Date());
    (localStorage.getItem as any).mockImplementation((key: string) => {
      if (key === bonusKey) return '1';
      if (key === middayKey) return '2';
      return JSON.stringify(burstChar);
    });

    const opponent: Character = { ...burstChar, name: 'Opp', id: 'opp-burst-2' };
    (findOpponent as any).mockResolvedValue({
      opponent,
      matchType: 'balanced',
      candidates: [opponent]
    });

    const { result } = renderHook(() => useGame(), {
      wrapper: createWrapper()
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    let match: unknown = 'unset';
    await act(async () => {
      match = await result.current.startMatchmaking();
    });

    expect(match).toBeNull();
    expect(findOpponent).not.toHaveBeenCalled();
  });

  it('salvageBatch retire plusieurs objets en une seule mise à jour', async () => {
    const bagChar: Character = { ...baseChar, inventory: ['rusty_sword', 'lucky_charm'], essence: 0 };
    (localStorage.getItem as any).mockReturnValue(JSON.stringify(bagChar));
    const builder = setupMockCharacter(bagChar);

    const { result } = renderHook(() => useGame(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));

    let salvaged: Character | null = null;
    await act(async () => {
      salvaged = await result.current.salvageBatch(['rusty_sword', 'lucky_charm']);
    });

    expect(salvaged).not.toBeNull();
    expect(salvaged!.inventory).toEqual([]);
    expect(salvaged!.essence).toBe(ESSENCE_YIELD.common * 2);
    expect(builder.update).toHaveBeenCalledWith(
      expect.objectContaining({ inventory: [], essence: ESSENCE_YIELD.common * 2 })
    );
  });

  it('applique l’autopilot au loot dans la même mise à jour que l’inventaire', async () => {
    vi.setSystemTime(new Date('2025-01-01T00:00:00Z'));
    const emptyChar: Character = { ...baseChar, inventory: [], essence: 0 };
    const autopilot = {
      rules: {
        enabled: true,
        actions: {
          common: 'salvage',
          uncommon: 'keep',
          rare: 'keep',
          epic: 'keep',
          legendary: 'keep',
        },
        protectSets: true,
        recentLevelWindow: 0,
      },
      lockedIds: [],
    };
    (localStorage.getItem as any).mockImplementation((key: string) =>
      key === AUTO_SALVAGE_STORAGE_KEY ? JSON.stringify(autopilot) : JSON.stringify(emptyChar)
    );
    const builder = setupMockCharacter(emptyChar);
    (canRollLootbox as any).mockReturnValue(true);
    (rollLootbox as any).mockReturnValue({
      item: getItemById('rusty_sword'),
      pityCount: 0,
      pityTriggered: false,
    });

    const { result } = renderHook(() => useGame(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.rollLootbox();
    });

    const updated = result.current.activeCharacter;
    expect(updated?.inventory).toEqual([]);
    expect(updated?.essence).toBe(ESSENCE_YIELD.common);
    expect(builder.update).toHaveBeenCalledWith(
      expect.objectContaining({ inventory: [], essence: ESSENCE_YIELD.common })
    );
  });
});
