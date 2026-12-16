import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { GAME_RULES } from '../../config/gameRules';
import { useArenaCombat } from '../../hooks/useArenaCombat';
import {
  clearFirstSessionState,
  getFirstSessionState,
  markTrainingCompleted,
} from '../../utils/firstSessionGuarantee';
import { TRAINING_OPPONENT_NAME } from '../../utils/trainingUtils';
import type { Character } from '../../types/Character';
import type { MatchmakingResult } from '../../utils/matchmakingUtils';

const makeCharacter = (overrides: Partial<Character> = {}): Character => ({
  id: 'fsg-hero',
  seed: 'fsg-seed',
  name: 'Hero',
  gender: 'male',
  level: 2,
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
  pveFightsLeft: 5,
  lastFightReset: 0,
  equippedItems: { weapon: null, armor: null, accessory: null },
  ...overrides,
});

const buildOptions = (overrides: Partial<Parameters<typeof useArenaCombat>[0]> = {}) => ({
  character: makeCharacter(),
  isOfflineMode: false,
  connectionMessage: 'offline',
  ensureConnection: vi.fn().mockResolvedValue(true),
  openModal: vi.fn(),
  startMatchmaking: vi.fn().mockResolvedValue(null),
  findPreviewOpponent: vi.fn().mockResolvedValue(null),
  useFight: vi.fn().mockResolvedValue(null),
  useBossFight: vi.fn().mockResolvedValue(null),
  onLevelUp: vi.fn(),
  salvageItems: vi.fn().mockResolvedValue(null),
  ...overrides,
});

const enterPvp = async (result: { current: ReturnType<typeof useArenaCombat> }) => {
  await act(async () => {
    result.current.actionPanelProps.onModeChange?.('pvp');
  });
  await act(async () => {});
};

describe('useArenaCombat - first session training', () => {
  beforeEach(() => {
    localStorage.clear();
    clearFirstSessionState();
  });

  afterEach(() => {
    localStorage.clear();
    clearFirstSessionState();
  });

  it('routes the first PvP fight to the training bot without matchmaking', async () => {
    const options = buildOptions();
    const { result } = renderHook(() => useArenaCombat(options));

    await enterPvp(result);
    await act(async () => {
      await result.current.onFight();
    });

    expect(result.current.combatData?.opponent.name).toBe(TRAINING_OPPONENT_NAME);
    expect(result.current.trainingFight).toBe(true);
    expect(options.startMatchmaking).not.toHaveBeenCalled();

    await act(async () => {
      await result.current.onCombatComplete(true, 40);
    });

    const state = getFirstSessionState('fsg-hero');
    expect(state.trainingCompleted).toBe(true);
    expect(state.sessionFightCount).toBe(1);
    expect(state.tomorrowObjectiveProgress).toBe(1);
    expect(result.current.trainingFight).toBe(false);
  });

  it('falls back to matchmaking once training is completed', async () => {
    markTrainingCompleted('fsg-hero');
    const opponent = makeCharacter({ id: 'bot-1', seed: 'bot-seed', name: 'Bot' });
    const match: MatchmakingResult = { opponent, matchType: 'balanced', candidates: [] };
    const options = buildOptions({
      findPreviewOpponent: vi.fn().mockResolvedValue(match),
      startMatchmaking: vi.fn().mockResolvedValue(match),
    });
    const { result } = renderHook(() => useArenaCombat(options));

    await enterPvp(result);
    await act(async () => {
      await result.current.onFight();
    });

    expect(result.current.trainingFight).toBe(false);
    expect(result.current.combatData?.opponent.name).toBe('Bot');
  });

  it('skips training above the max training level', async () => {
    const opponent = makeCharacter({ id: 'bot-2', seed: 'bot-seed-2', name: 'Veteran' });
    const match: MatchmakingResult = { opponent, matchType: 'balanced', candidates: [] };
    const options = buildOptions({
      character: makeCharacter({ level: GAME_RULES.FIRST_SESSION_GUARANTEE.MAX_TRAINING_LEVEL + 1 }),
      findPreviewOpponent: vi.fn().mockResolvedValue(match),
      startMatchmaking: vi.fn().mockResolvedValue(match),
    });
    const { result } = renderHook(() => useArenaCombat(options));

    await enterPvp(result);
    await act(async () => {
      await result.current.onFight();
    });

    expect(result.current.trainingFight).toBe(false);
    expect(result.current.combatData?.opponent.name).toBe('Veteran');
  });
});
