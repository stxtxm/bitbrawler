import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import type { ComponentProps, ReactNode } from 'react';
import { GameProvider, useGame } from '../../context/GameContext';
import { NotificationContext } from '../../context/NotificationContext';
import { Character } from '../../types/Character';
import { createQueryBuilder, characterToSupabaseRow } from '../../test/utils/supabaseMock';
import { getActiveWinEssence } from '../../config/gameRules';
import { DAILY_CONTRACTS } from '../../data/dailyContracts';
import { loadDailyChallenges } from '../../utils/dailyChallengeUtils';

const { mockSupabaseFrom, mockNotify } = vi.hoisted(() => ({
  mockSupabaseFrom: vi.fn(),
  mockNotify: vi.fn(),
}));

vi.mock('../../config/supabase', () => ({
  supabase: { from: mockSupabaseFrom },
  CharacterRow: {},
}));

vi.mock('../../utils/matchmakingUtils', () => ({
  findOpponent: vi.fn(),
}));

const fighter: Character = {
  name: 'Contract Hunter',
  gender: 'male',
  seed: 'contract-seed',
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
  fightsLeft: 10,
  pveFightsLeft: 10,
  lastFightReset: Date.now() - 86400000,
  id: 'contract-char',
  statPoints: 0,
  inventory: [],
  lastLootRoll: 0,
  essence: 100,
};

const notificationValue: NonNullable<ComponentProps<typeof NotificationContext.Provider>['value']> = {
  notify: mockNotify,
  dismiss: vi.fn(),
  clear: vi.fn(),
  notifications: [],
};

const wrapper = ({ children }: { children: ReactNode }) => (
  <NotificationContext.Provider value={notificationValue}>
    <GameProvider>{children}</GameProvider>
  </NotificationContext.Provider>
);

async function renderGame() {
  localStorage.clear();
  localStorage.setItem('bitbrawler_active_char', JSON.stringify(fighter));
  const builder = createQueryBuilder({
    data: { ...characterToSupabaseRow(fighter), essence: fighter.essence },
  });
  mockSupabaseFrom.mockReturnValue(builder);
  mockNotify.mockClear();

  const rendered = renderHook(() => useGame(), { wrapper });
  await waitFor(() => expect(rendered.result.current.loading).toBe(false));
  return rendered.result;
}

describe('Daily Contracts — wiring GameContext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('tracks the PvE monster and completes the chasseur contract', async () => {
    const game = await renderGame();

    await act(async () => {
      await game.current.useFight(true, 40, 'GOBLIN', '', {
        consumeEnergy: false,
        pveMonsterId: 'GOBLIN',
      });
    });

    const state = loadDailyChallenges(fighter.id!);
    expect(state.challenges.chasseur.monsters).toContain('GOBLIN');
    expect(state.challenges.chasseur.progress).toBe(1);
    expect(state.challenges.chasseur.completed).toBe(true);
  });

  it('credits the contract essence once and emits a toast on completion', async () => {
    const game = await renderGame();
    const fightEssence = getActiveWinEssence(true, fighter.level);
    const reward = DAILY_CONTRACTS.COLLECTION.essenceReward;

    await act(async () => {
      await game.current.useFight(true, 40, 'GOBLIN', '', {
        consumeEnergy: false,
        pveMonsterId: 'GOBLIN',
      });
    });

    expect(game.current.activeCharacter?.essence).toBeCloseTo(
      (fighter.essence ?? 0) + fightEssence + reward,
      2,
    );
    expect(mockNotify).toHaveBeenCalledTimes(1);
    expect(mockNotify).toHaveBeenCalledWith(
      `+${reward} essence — Contrat ${DAILY_CONTRACTS.COLLECTION.label}`,
      'success',
      2500,
    );
  });

  it('does not reward or toast again when the same monster is fought twice', async () => {
    const game = await renderGame();
    const fightEssence = getActiveWinEssence(true, fighter.level);
    const reward = DAILY_CONTRACTS.COLLECTION.essenceReward;

    await act(async () => {
      await game.current.useFight(true, 40, 'GOBLIN', '', {
        consumeEnergy: false,
        pveMonsterId: 'GOBLIN',
      });
    });
    await act(async () => {
      await game.current.useFight(true, 40, 'GOBLIN', '', {
        consumeEnergy: false,
        pveMonsterId: 'GOBLIN',
      });
    });

    expect(loadDailyChallenges(fighter.id!).challenges.chasseur.progress).toBe(1);
    expect(game.current.activeCharacter?.essence).toBeCloseTo(
      (fighter.essence ?? 0) + fightEssence * 2 + reward,
      2,
    );
    expect(mockNotify).toHaveBeenCalledTimes(1);
  });
});
