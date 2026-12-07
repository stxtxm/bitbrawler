import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ReactNode } from 'react';
import { renderHook, act, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { GameProvider, useGame } from '../../context/GameContext';
import { Character } from '../../types/Character';
import { createQueryBuilder, characterToSupabaseRow } from '../utils/supabaseMock';
import { ROUTER_FUTURE_FLAGS } from '../utils/router';
import { BOSS_ID } from '../../data/bossAssets';
import { DAILY_CONTRACTS } from '../../data/dailyContracts';
import { loadDailyChallenges } from '../../utils/dailyChallengeUtils';

const { mockSupabaseFrom } = vi.hoisted(() => ({
  mockSupabaseFrom: vi.fn(),
}));

vi.mock('../../config/supabase', () => ({
  supabase: { from: mockSupabaseFrom },
  CharacterRow: {},
}));

vi.mock('../../hooks/useOnlineStatus', () => ({
  useOnlineStatus: () => true,
}));

const mockCharacter: Character = {
  name: 'Boss Hunter',
  gender: 'male',
  seed: 'daily-contracts-boss',
  level: 30,
  hp: 584,
  maxHp: 584,
  strength: 17,
  vitality: 17,
  dexterity: 16,
  luck: 16,
  intelligence: 16,
  focus: 17,
  experience: 5000,
  wins: 5,
  losses: 2,
  fightsLeft: 3,
  pveFightsLeft: 5,
  lastFightReset: Date.now(),
  id: 'boss-hunter-id',
  statPoints: 0,
  inventory: [],
  lastLootRoll: 0,
  essence: 100,
};

function setupMocks(char: Character = mockCharacter) {
  vi.clearAllMocks();
  const selectBuilder = createQueryBuilder({
    data: { ...characterToSupabaseRow(char), essence: char.essence },
    error: null,
  });
  const updateBuilder = createQueryBuilder({ data: null, error: null });
  mockSupabaseFrom.mockImplementation((table: string) => {
    if (table === 'characters') {
      const builder: Record<string, unknown> = { ...selectBuilder };
      builder.update = vi.fn(() => ({
        ...updateBuilder,
        eq: vi.fn(() => Promise.resolve({ data: null, error: null })),
      }));
      return builder;
    }
    return selectBuilder;
  });
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.clearAllMocks();
});

const wrapper = ({ children }: { children: ReactNode }) => (
  <GameProvider>
    <MemoryRouter initialEntries={['/arena']} future={ROUTER_FUTURE_FLAGS}>
      {children}
    </MemoryRouter>
  </GameProvider>
);

async function renderGame(char: Character = mockCharacter) {
  setupMocks(char);
  localStorage.setItem(
    'bitbrawler_active_char',
    JSON.stringify({ ...char, experience: char.experience + 1 }),
  );
  const rendered = renderHook(() => useGame(), { wrapper });
  await waitFor(() => expect(rendered.result.current.loading).toBe(false));
  return rendered.result;
}

describe('Daily Contracts — boss fights feed the Chasseur contract', () => {
  it('records the boss id as a hunted monster and credits the contract reward once', async () => {
    const game = await renderGame();

    await act(async () => {
      await game.current.useBossFight(false, 0, 'VOID TITAN', { bossHpLeft: 900 });
    });

    const state = loadDailyChallenges(mockCharacter.id!);
    expect(state.challenges.chasseur.monsters).toEqual([BOSS_ID]);
    expect(state.challenges.chasseur.progress).toBe(1);
    expect(state.challenges.chasseur.completed).toBe(true);

    const bossEssence = game.current.activeCharacter?.fightHistory?.[0]?.essenceGained ?? 0;
    expect(game.current.activeCharacter?.essence).toBeCloseTo(
      (mockCharacter.essence ?? 0) + bossEssence + DAILY_CONTRACTS.COLLECTION.essenceReward,
      2,
    );
  });

  it('does not credit the Chasseur reward again when the same boss is fought twice', async () => {
    const game = await renderGame();

    await act(async () => {
      await game.current.useBossFight(false, 0, 'VOID TITAN', { bossHpLeft: 900 });
    });
    const essenceAfterFirst = game.current.activeCharacter?.essence ?? 0;

    await act(async () => {
      await game.current.useBossFight(false, 0, 'VOID TITAN', { bossHpLeft: 900 });
    });

    const state = loadDailyChallenges(mockCharacter.id!);
    expect(state.challenges.chasseur.monsters).toEqual([BOSS_ID]);
    expect(state.challenges.chasseur.progress).toBe(1);

    const secondBossEssence = game.current.activeCharacter?.fightHistory?.[0]?.essenceGained ?? 0;
    expect(game.current.activeCharacter?.essence).toBeCloseTo(
      essenceAfterFirst + secondBossEssence,
      2,
    );
  });
});
