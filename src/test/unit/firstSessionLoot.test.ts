import { createElement, type ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameProvider, useGame } from '../../context/GameContext';
import { Character } from '../../types/Character';
import { PixelItemAsset } from '../../types/Item';
import { ITEM_ASSETS } from '../../data/itemAssets';
import { GAME_RULES } from '../../config/gameRules';
import { createQueryBuilder, characterToSupabaseRow } from '../utils/supabaseMock';
import {
  clearFirstSessionState,
  getFirstSessionState,
  isFirstLootEligible,
  markTrainingCompleted,
} from '../../utils/firstSessionGuarantee';

const { mockSupabaseFrom } = vi.hoisted(() => ({
  mockSupabaseFrom: vi.fn(),
}));

vi.mock('../../config/supabase', () => ({
  supabase: { from: mockSupabaseFrom },
  CharacterRow: {},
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

import {
  canRollLootbox,
  computeNextStreak,
  getNewlyReachedMilestones,
  rollLootbox,
} from '../../utils/lootboxUtils';

const CHAR_ID = 'first-session-char';

const mockCharacter: Character = {
  name: 'First Session Hero',
  gender: 'male',
  seed: 'first-session-seed',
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
  id: CHAR_ID,
  statPoints: 0,
  inventory: [],
  lastLootRoll: 0,
};

const mockItem: PixelItemAsset = {
  id: 'test-item',
  name: 'Test Item',
  rarity: 'uncommon',
  slot: 'weapon',
  stats: { strength: 1 },
  pixels: [[1]],
  requiredLevel: 1,
};

const lootResult = {
  item: mockItem,
  pityCount: 0,
  pityTriggered: false,
  epicPityCount: 0,
  epicPityTriggered: false,
  commonStreak: 0,
  epicBoost: 0,
};

const wrapper = ({ children }: { children: ReactNode }) => createElement(GameProvider, null, children);

function setupMockCharacter(char: Character) {
  const row = { ...characterToSupabaseRow(char), essence: char.essence ?? 0 };
  const builder = createQueryBuilder({ data: row });
  mockSupabaseFrom.mockReturnValue(builder);
  return builder;
}

const setGuaranteeEnabled = (enabled: boolean): void => {
  (GAME_RULES.FIRST_SESSION_GUARANTEE as { ENABLED: boolean }).ENABLED = enabled;
};

describe('first session loot guarantee', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearFirstSessionState(CHAR_ID);
    setGuaranteeEnabled(true);

    Object.defineProperty(window, 'localStorage', {
      value: {
        getItem: vi.fn(),
        setItem: vi.fn(),
        removeItem: vi.fn(),
        clear: vi.fn(),
        key: vi.fn(),
        length: 0,
      },
      writable: true,
    });

    vi.mocked(localStorage.getItem).mockReturnValue(JSON.stringify(mockCharacter));
    vi.mocked(canRollLootbox).mockReturnValue(true);
    vi.mocked(computeNextStreak).mockReturnValue(1);
    vi.mocked(getNewlyReachedMilestones).mockReturnValue([]);
    vi.mocked(rollLootbox).mockReturnValue(lootResult);
  });

  afterEach(() => {
    setGuaranteeEnabled(true);
  });

  it('force au moins uncommon sur le premier lootbox puis consomme la garantie', async () => {
    markTrainingCompleted(CHAR_ID);
    setupMockCharacter(mockCharacter);

    const { result } = renderHook(() => useGame(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.rollLootbox();
    });

    expect(rollLootbox).toHaveBeenCalledWith(
      ITEM_ASSETS,
      expect.objectContaining({ minRarityOverride: 'uncommon' })
    );
    expect(isFirstLootEligible(CHAR_ID)).toBe(false);
    expect(getFirstSessionState(CHAR_ID).firstLootGranted).toBe(true);
  });

  it('ne force rien quand la garantie n est pas éligible', async () => {
    setupMockCharacter(mockCharacter);

    const { result } = renderHook(() => useGame(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.rollLootbox();
    });

    expect(rollLootbox).toHaveBeenCalledWith(
      ITEM_ASSETS,
      expect.objectContaining({ minRarityOverride: null })
    );
    expect(getFirstSessionState(CHAR_ID).firstLootGranted).toBe(false);
  });

  it('conserve le palier de streak quand il est plus élevé', async () => {
    markTrainingCompleted(CHAR_ID);
    vi.mocked(computeNextStreak).mockReturnValue(30);
    vi.mocked(getNewlyReachedMilestones).mockReturnValue([30]);
    setupMockCharacter(mockCharacter);

    const { result } = renderHook(() => useGame(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.rollLootbox();
    });

    expect(rollLootbox).toHaveBeenCalledWith(
      ITEM_ASSETS,
      expect.objectContaining({ minRarityOverride: 'rare' })
    );
    expect(getFirstSessionState(CHAR_ID).firstLootGranted).toBe(true);
  });

  it('ne fait rien quand FIRST_SESSION_GUARANTEE est désactivé', async () => {
    setGuaranteeEnabled(false);
    markTrainingCompleted(CHAR_ID);
    setupMockCharacter(mockCharacter);

    const { result } = renderHook(() => useGame(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.rollLootbox();
    });

    setGuaranteeEnabled(true);

    expect(rollLootbox).toHaveBeenCalledWith(
      ITEM_ASSETS,
      expect.objectContaining({ minRarityOverride: null })
    );
    expect(getFirstSessionState(CHAR_ID).firstLootGranted).toBe(false);
  });
});
