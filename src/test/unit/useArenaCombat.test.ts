import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { Character } from '../../types/Character';
import type { MatchmakingResult } from '../../utils/matchmakingUtils';
import { MONSTER_ASSETS } from '../../data/monsterAssets';
import { getEffectiveFightsLeft } from '../../data/liveOps';
import { useArenaCombat } from '../../hooks/useArenaCombat';
import { assignRival, clearRival, getRival } from '../../utils/rivalUtils';
import { clearMissionEvents, getSeasonId, readMissionEvents } from '../../utils/passMissionEvents';
import { GAME_RULES } from '../../config/gameRules';
import { calculateCombatStats } from '../../utils/combatUtils';
import {
  clearFirstSessionState,
  getFirstSessionState,
  isTrainingEligible,
  markTrainingCompleted,
} from '../../utils/firstSessionGuarantee';

const { consumeAdMock, canWatchAdMock } = vi.hoisted(() => ({
  consumeAdMock: vi.fn(),
  canWatchAdMock: vi.fn(),
}));

vi.mock('../../utils/rewardedAdUtils', () => ({
  canWatchAd: canWatchAdMock,
  consumeAd: consumeAdMock,
}));

// We'll test the onCombatComplete logic directly via a simulated hook
// that mirrors the production callback from useArenaCombat.ts

interface FightResult {
  xpGained: number;
  leveledUp: boolean;
  levelsGained: number;
  newLevel: number;
}

type UseFightArgs = [won: boolean, xpGained: number, opponentName: string, opponentId: string];
type UseBossFightArgs = [won: boolean, xpGained: number, bossName: string, options?: { bossHpLeft?: number }];
type OnLevelUpArgs = [levelsGained: number, newLevel: number];

const mockFightResult = (overrides?: Partial<FightResult>): FightResult => ({
  xpGained: 50,
  leveledUp: false,
  levelsGained: 0,
  newLevel: 5,
  ...overrides,
});

describe('useArenaCombat - onCombatComplete routing', () => {
  let fightMock: Mock<UseFightArgs, Promise<FightResult | null>>;
  let bossFightMock: Mock<UseBossFightArgs, Promise<FightResult | null>>;
  let onLevelUpMock: Mock<OnLevelUpArgs, void>;

  beforeEach(() => {
    fightMock = vi.fn<UseFightArgs, Promise<FightResult | null>>().mockResolvedValue(mockFightResult());
    bossFightMock = vi.fn<UseBossFightArgs, Promise<FightResult | null>>().mockResolvedValue(mockFightResult());
    onLevelUpMock = vi.fn<OnLevelUpArgs, void>();
  });

  function buildOnCombatComplete(options: {
    matchType?: 'balanced' | 'similar' | 'boss';
    xpGained: number;
    won?: boolean;
    opponentName?: string;
    opponentId?: string;
    bossHpLeft?: number;
    opponentHp?: number;
  }) {
    const {
      matchType = 'balanced',
      xpGained,
      won = true,
      opponentName = 'Monster',
      opponentId = 'opponent-id',
      bossHpLeft,
      opponentHp = 7008,
    } = options;

    // This mirrors the production callback in useArenaCombat.ts
    const onCombatComplete = async () => {
      try {
        const result = matchType === 'boss'
          ? await bossFightMock(won, xpGained, opponentName, { bossHpLeft: bossHpLeft ?? opponentHp })
          : await fightMock(won, xpGained, opponentName, opponentId);

        if ((result as FightResult | null)?.leveledUp) {
          const r = result as FightResult;
          onLevelUpMock(r.levelsGained, r.newLevel);
        }
      } catch {
        // noop
      }
    };

    return onCombatComplete;
  }

  it('routes boss fights to useBossFight with bossHpLeft when provided', async () => {
    const onCombatComplete = buildOnCombatComplete({
      matchType: 'boss',
      xpGained: 0,
      won: false,
      opponentName: 'VOID TITAN',
      bossHpLeft: 4200,
    });

    await act(async () => {
      await onCombatComplete();
    });

    expect(bossFightMock).toHaveBeenCalledWith(
      false,
      0,
      'VOID TITAN',
      expect.objectContaining({ bossHpLeft: 4200 })
    );
    expect(fightMock).not.toHaveBeenCalled();
  });

  it('falls back to opponent.hp when bossHpLeft is not provided', async () => {
    const onCombatComplete = buildOnCombatComplete({
      matchType: 'boss',
      xpGained: 360,
      won: true,
      opponentName: 'VOID TITAN',
      opponentHp: 7008,
    });

    await act(async () => {
      await onCombatComplete();
    });

    expect(bossFightMock).toHaveBeenCalledWith(
      true,
      360,
      'VOID TITAN',
      expect.objectContaining({ bossHpLeft: 7008 })
    );
    expect(fightMock).not.toHaveBeenCalled();
  });

  it('forwards leveledUp from useBossFight to onLevelUp', async () => {
    bossFightMock = vi.fn().mockResolvedValue(mockFightResult({ leveledUp: true, levelsGained: 1, newLevel: 31 }));
    const onCombatComplete = buildOnCombatComplete({
      matchType: 'boss',
      xpGained: 360,
      won: true,
      bossHpLeft: 0,
    });

    await act(async () => {
      await onCombatComplete();
    });

    expect(onLevelUpMock).toHaveBeenCalledWith(1, 31);
  });

  it('routes non-boss fights to useFight with the opponent id', async () => {
    const onCombatComplete = buildOnCombatComplete({
      matchType: 'balanced',
      xpGained: 100,
      won: true,
      opponentName: 'Rival',
      opponentId: 'rival-id',
    });

    await act(async () => {
      await onCombatComplete();
    });

    expect(fightMock).toHaveBeenCalledWith(true, 100, 'Rival', 'rival-id');
    expect(bossFightMock).not.toHaveBeenCalled();
  });

  it('forwards leveledUp from useFight to onLevelUp', async () => {
    fightMock = vi.fn().mockResolvedValue(mockFightResult({ leveledUp: true, levelsGained: 2, newLevel: 12 }));
    const onCombatComplete = buildOnCombatComplete({
      matchType: 'similar',
      xpGained: 100,
      won: true,
    });

    await act(async () => {
      await onCombatComplete();
    });

    expect(onLevelUpMock).toHaveBeenCalledWith(2, 12);
    expect(bossFightMock).not.toHaveBeenCalled();
  });

  it('passes won boolean through to useBossFight on defeat', async () => {
    const onCombatComplete = buildOnCombatComplete({
      matchType: 'boss',
      xpGained: 0,
      won: false,
      opponentName: 'VOID TITAN',
      bossHpLeft: 9000,
    });

    await act(async () => {
      await onCombatComplete();
    });

    expect(bossFightMock).toHaveBeenCalledWith(
      false,
      0,
      'VOID TITAN',
      expect.objectContaining({ bossHpLeft: 9000 })
    );
  });

  it('passes won boolean through to useFight on defeat', async () => {
    const onCombatComplete = buildOnCombatComplete({
      matchType: 'balanced',
      xpGained: 30,
      won: false,
      opponentName: 'Rival',
    });

    await act(async () => {
      await onCombatComplete();
    });

    expect(fightMock).toHaveBeenCalledWith(false, 30, 'Rival', 'opponent-id');
  });

  it('does not emit the legacy PvE XP warning for any fight', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const bossComplete = buildOnCombatComplete({
      matchType: 'boss',
      xpGained: 360,
      won: true,
      bossHpLeft: 0,
    });
    const pvpComplete = buildOnCombatComplete({
      matchType: 'balanced',
      xpGained: 100,
      won: true,
    });

    await act(async () => {
      await bossComplete();
      await pvpComplete();
    });

    expect(warnSpy).not.toHaveBeenCalled();
    warnSpy.mockRestore();
  });
});

describe('useArenaCombat - tactical intel wiring', () => {
  const baseCharacter: Character = {
    seed: 'seed',
    name: 'Hero',
    gender: 'male',
    level: 10,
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
    lastFightReset: 0,
    inventory: ['bone_dagger'],
    equippedItems: { weapon: null, armor: null, accessory: null },
  };

  const opponent: Character = {
    ...baseCharacter,
    id: 'opp-1',
    seed: 'opp-seed',
    name: 'Brute',
    strength: 30,
    vitality: 20,
    dexterity: 5,
    luck: 5,
    focus: 5,
    maxHp: 220,
    hp: 220,
  };

  const match: MatchmakingResult = {
    opponent,
    matchType: 'balanced',
    candidates: [],
  };

  function buildOptions(overrides: Partial<Parameters<typeof useArenaCombat>[0]> = {}) {
    return {
      character: baseCharacter,
      isOfflineMode: false,
      connectionMessage: 'offline',
      ensureConnection: vi.fn().mockResolvedValue(true),
      openModal: vi.fn(),
      startMatchmaking: vi.fn().mockResolvedValue(match),
      findPreviewOpponent: vi.fn().mockResolvedValue(match),
      useFight: vi.fn().mockResolvedValue(null),
      useBossFight: vi.fn().mockResolvedValue(null),
      onLevelUp: vi.fn(),
      salvageItems: vi.fn().mockResolvedValue(null),
      ...overrides,
    };
  }

  it('expose les champs tactical intel dans actionPanelProps', () => {
    const options = buildOptions();
    const { result } = renderHook(() => useArenaCombat(options));

    expect(result.current.actionPanelProps.tacticalIntel).toBeNull();
    expect(result.current.actionPanelProps.suggestedCounter).toBeNull();
    expect(typeof result.current.actionPanelProps.onSuggestCounter).toBe('function');
    expect(result.current.tacticalIntel).toBeNull();
    expect(result.current.suggestedCounter).toBeNull();
  });

  it('onSuggestCounter est un no-op sans adversaire preview', async () => {
    const options = buildOptions({ findPreviewOpponent: vi.fn().mockResolvedValue(null) });
    const { result } = renderHook(() => useArenaCombat(options));

    await act(async () => {
      result.current.onSuggestCounter();
    });

    expect(result.current.suggestedCounter).toBeNull();
    expect(result.current.tacticalIntel).toBeNull();
  });

  it('calcule la suggestion sans muter le personnage via la fonction pure exposee', () => {
    const character = structuredClone(baseCharacter);
    const options = buildOptions({ character });
    const { result } = renderHook(() => useArenaCombat(options));

    expect(result.current.tacticalIntel).toBeNull();
    act(() => {
      result.current.onSuggestCounter();
    });
    expect(result.current.suggestedCounter).toBeNull();
    expect(character).toEqual(baseCharacter);
  });
});

describe('useArenaCombat - FIELD OPS', () => {
  const makeCharacter = (overrides: Partial<Character> = {}): Character => ({
    seed: 'seed',
    name: 'Hero',
    gender: 'male',
    level: 10,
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

  function buildOptions(overrides: Partial<Parameters<typeof useArenaCombat>[0]> = {}) {
    return {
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
    };
  }

  const launchFieldOps = async () => {
    const options = buildOptions();
    const { result } = renderHook(() => useArenaCombat(options));
    expect(result.current.canFight).toBe(true);
    await act(async () => {
      await result.current.onFight();
    });
    return { options, result };
  };

  it('lance un monstre du pool en matchType pve aux niveaux 5-29', async () => {
    const { options, result } = await launchFieldOps();

    expect(result.current.combatData?.matchType).toBe('pve');
    expect(result.current.combatData?.candidates).toEqual([]);
    const monsterId = result.current.pveMonster?.monsterId;
    expect(monsterId).toBeDefined();
    const def = MONSTER_ASSETS.find((monster) => monster.id === monsterId);
    expect(def).toBeDefined();
    expect(result.current.combatData?.opponent.name).toBe(def?.name);
    expect(result.current.combatData?.opponent.level).toBe(10);
    expect(options.startMatchmaking).not.toHaveBeenCalled();
  });

  it('gate le combat FIELD OPS via pveFightsLeft, pas fightsLeft PvP', async () => {
    const options = buildOptions({ character: makeCharacter({ pveFightsLeft: 0, fightsLeft: 5 }) });
    const { result } = renderHook(() => useArenaCombat(options));

    expect(result.current.canFight).toBe(false);
    await act(async () => {
      await result.current.onFight();
    });
    expect(result.current.combatData).toBeNull();

    const pvpOptions = buildOptions({ character: makeCharacter({ pveFightsLeft: 5, fightsLeft: 0 }) });
    const pvp = renderHook(() => useArenaCombat(pvpOptions));
    expect(pvp.result.current.canFight).toBe(true);
  });

  it('ne lance pas FIELD OPS avant le niveau 5', async () => {
    const options = buildOptions({ character: makeCharacter({ level: 4 }) });
    const { result } = renderHook(() => useArenaCombat(options));

    expect(result.current.canFight).toBe(false);
    await act(async () => {
      await result.current.onFight();
    });
    expect(result.current.combatData).toBeNull();
    expect(options.startMatchmaking).not.toHaveBeenCalled();
  });

  it('ne lance pas FIELD OPS au niveau 30+', async () => {
    const options = buildOptions({ character: makeCharacter({ level: 30 }) });
    const { result } = renderHook(() => useArenaCombat(options));

    expect(result.current.canFight).toBe(false);
    await act(async () => {
      await result.current.onFight();
    });
    expect(result.current.combatData).toBeNull();
    expect(options.startMatchmaking).not.toHaveBeenCalled();
  });

  it('conserve le chemin RAID BOSS au niveau 30+', async () => {
    const options = buildOptions({ character: makeCharacter({ level: 30 }) });
    const { result } = renderHook(() => useArenaCombat(options));

    act(() => {
      result.current.actionPanelProps.onModeChange?.('boss');
    });
    expect(result.current.canFight).toBe(true);
    await act(async () => {
      await result.current.onFight();
    });
    expect(result.current.combatData?.matchType).toBe('boss');
    expect(result.current.pveMonster?.monsterId).toBe('void_titan');
  });

  it('transmet pveMonsterId à useFight à la fin du combat FIELD OPS', async () => {
    const useFight = vi.fn().mockResolvedValue(null);
    const options = buildOptions({ useFight });
    const { result } = renderHook(() => useArenaCombat(options));

    await act(async () => {
      await result.current.onFight();
    });
    const monsterId = result.current.pveMonster?.monsterId;
    await act(async () => {
      await result.current.onCombatComplete(true, 120);
    });

    expect(useFight).toHaveBeenCalledWith(
      true,
      120,
      expect.any(String),
      expect.any(String),
      expect.objectContaining({ pveMonsterId: monsterId, consumeEnergy: false }),
    );
    expect(options.useBossFight).not.toHaveBeenCalled();
  });
});

describe('useArenaCombat - rewarded fight bonus (#1598)', () => {
  const DAY_ONE = Date.parse('2026-12-08T08:00:00Z');
  const DAY_TWO = Date.parse('2026-12-09T08:00:00Z');

  const makeCharacter = (fightsLeft: number): Character => ({
    id: 'hero-id',
    seed: 'hero-seed',
    name: 'Hero',
    gender: 'male',
    level: 10,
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
    fightsLeft,
    lastFightReset: 0,
    equippedItems: { weapon: null, armor: null, accessory: null },
  });

  const buildOptions = (fightsLeft: number) => ({
    character: makeCharacter(fightsLeft),
    isOfflineMode: false,
    connectionMessage: 'offline',
    ensureConnection: vi.fn().mockResolvedValue(true),
    openModal: vi.fn(),
    startMatchmaking: vi.fn().mockResolvedValue(null),
    findPreviewOpponent: vi.fn().mockResolvedValue(null),
    useFight: vi.fn().mockResolvedValue(null),
    useBossFight: vi.fn().mockResolvedValue(null),
    onLevelUp: vi.fn(),
  });

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(DAY_ONE);
    localStorage.clear();
    clearFirstSessionState();
    markTrainingCompleted('hero-id');
    vi.clearAllMocks();
    canWatchAdMock.mockReturnValue(true);
    consumeAdMock.mockReturnValue(true);
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  it('conserve le quota de base sans pub récompensée', () => {
    const options = buildOptions(2);
    const { result } = renderHook(() => useArenaCombat(options));

    expect(result.current.fightsLeft).toBe(getEffectiveFightsLeft(2));
    expect(result.current.actionPanelProps.fightsLeft).toBe(result.current.fightsLeft);
    expect(options.character.fightsLeft).toBe(2);
    expect(result.current.canClaimRewardedFight).toBe(false);
    expect(consumeAdMock).not.toHaveBeenCalled();
  });

  it("n'ajoute un combat qu'après consommation réussie de la pub", async () => {
    const options = buildOptions(0);
    const { result } = renderHook(() => useArenaCombat(options));

    expect(result.current.fightsLeft).toBe(getEffectiveFightsLeft(0));
    expect(result.current.canClaimRewardedFight).toBe(true);
    expect(result.current.actionPanelProps.canClaimRewardedFight).toBe(true);

    consumeAdMock.mockReturnValue(false);
    await act(async () => {
      expect(result.current.claimRewardedFight()).toBe(false);
    });
    expect(result.current.fightsLeft).toBe(getEffectiveFightsLeft(0));

    consumeAdMock.mockReturnValue(true);
    await act(async () => {
      expect(result.current.claimRewardedFight()).toBe(true);
    });
    expect(consumeAdMock).toHaveBeenCalledWith('fight_bonus', 'hero-id');
    expect(result.current.fightsLeft).toBe(getEffectiveFightsLeft(0) + 1);
  });

  it('consomme le bonus une seule fois à la première attaque PvP', async () => {
    const opponent = makeCharacter(5);
    const match: MatchmakingResult = { opponent, matchType: 'balanced', candidates: [] };
    const options = {
      ...buildOptions(0),
      startMatchmaking: vi.fn().mockResolvedValue(match),
    };
    const { result } = renderHook(() => useArenaCombat(options));

    await act(async () => {
      expect(result.current.claimRewardedFight()).toBe(true);
    });
    expect(result.current.fightsLeft).toBe(getEffectiveFightsLeft(0) + 1);

    act(() => {
      result.current.actionPanelProps.onModeChange?.('pvp');
    });
    await act(async () => {
      await result.current.onFight();
    });
    expect(result.current.combatData).toEqual(match);
    expect(result.current.fightsLeft).toBe(getEffectiveFightsLeft(0));

    await act(async () => {
      expect(result.current.claimRewardedFight()).toBe(false);
    });
    expect(consumeAdMock).toHaveBeenCalledTimes(1);
    expect(result.current.fightsLeft).toBe(getEffectiveFightsLeft(0));
  });

  it('démarre le combat bonus quand le matchmaking refuse un quota à zéro', async () => {
    const opponent = makeCharacter(5);
    const match: MatchmakingResult = { opponent, matchType: 'balanced', candidates: [] };
    const options = {
      ...buildOptions(0),
      findPreviewOpponent: vi.fn().mockResolvedValue(match),
      startMatchmaking: vi.fn().mockResolvedValue(null),
    };
    const { result } = renderHook(() => useArenaCombat(options));

    await act(async () => {
      expect(result.current.claimRewardedFight()).toBe(true);
    });
    act(() => {
      result.current.actionPanelProps.onModeChange?.('pvp');
    });
    await act(async () => {
      await result.current.onFight();
    });

    expect(result.current.combatData).toEqual(match);
    expect(result.current.fightsLeft).toBe(getEffectiveFightsLeft(0));
    expect(options.findPreviewOpponent).toHaveBeenCalled();
    await act(async () => {
      expect(result.current.claimRewardedFight()).toBe(false);
    });
    expect(consumeAdMock).toHaveBeenCalledTimes(1);
  });

  it('remet le bonus à zéro au reset quotidien', async () => {
    const options = buildOptions(0);
    const { result, rerender } = renderHook(() => useArenaCombat(options));

    await act(async () => {
      expect(result.current.claimRewardedFight()).toBe(true);
    });
    expect(result.current.fightsLeft).toBe(getEffectiveFightsLeft(0) + 1);

    vi.setSystemTime(DAY_TWO);
    rerender();
    expect(result.current.fightsLeft).toBe(getEffectiveFightsLeft(0));
    expect(result.current.canClaimRewardedFight).toBe(true);

    await act(async () => {
      expect(result.current.claimRewardedFight()).toBe(true);
    });
    expect(consumeAdMock).toHaveBeenCalledTimes(2);
    expect(result.current.fightsLeft).toBe(getEffectiveFightsLeft(0) + 1);
  });

  it('masque le bouton rewarded quand aucune pub n’est disponible', () => {
    canWatchAdMock.mockReturnValue(false);
    const options = buildOptions(0);
    const { result } = renderHook(() => useArenaCombat(options));

    expect(result.current.canClaimRewardedFight).toBe(false);
    expect(result.current.actionPanelProps.canClaimRewardedFight).toBe(false);
    expect(canWatchAdMock).toHaveBeenCalledWith('fight_bonus', 'hero-id');
  });
});

describe('useArenaCombat - rival wiring (#1557)', () => {
  const makeCharacter = (overrides: Partial<Character> = {}): Character => ({
    id: 'hero-id',
    seed: 'hero-seed',
    name: 'Hero',
    gender: 'male',
    level: 10,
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

  const makeOpponent = (id: string, overrides: Partial<Character> = {}): Character =>
    makeCharacter({ id, seed: `seed-${id}`, name: 'Kael', ...overrides });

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
    await act(async () => {});
  };

  beforeEach(() => {
    localStorage.clear();
    clearFirstSessionState();
    markTrainingCompleted('hero-id');
    clearRival();
  });

  afterEach(() => {
    localStorage.clear();
    clearFirstSessionState();
    clearRival();
  });

  it('assigne un rival du même niveau au preview PvP quand aucun rival n’existe', async () => {
    const opponent = makeOpponent('bot-kael');
    const match: MatchmakingResult = { opponent, matchType: 'balanced', candidates: [opponent] };
    const options = buildOptions({ findPreviewOpponent: vi.fn().mockResolvedValue(match) });
    const { result } = renderHook(() => useArenaCombat(options));

    await enterPvp(result);

    expect(result.current.previewOpponent?.id).toBe('bot-kael');
    expect(result.current.rival?.id).toBe('bot-kael');
    expect(getRival()?.id).toBe('bot-kael');
    expect(result.current.rivalHeadline).toBe('RIVAL: Kael');
    expect(result.current.isRivalMatch).toBe(true);
  });

  it('conserve un rival récent du même niveau', async () => {
    const existing = assignRival(
      { id: 'kept-rival', name: 'Kept', seed: 'kept-seed', gender: 'female', level: 10 },
      Date.now(),
    );
    const opponent = makeOpponent('bot-kael');
    const match: MatchmakingResult = { opponent, matchType: 'balanced', candidates: [opponent] };
    const options = buildOptions({ findPreviewOpponent: vi.fn().mockResolvedValue(match) });
    const { result } = renderHook(() => useArenaCombat(options));

    await enterPvp(result);

    expect(result.current.rival).toEqual(existing);
    expect(getRival()?.id).toBe('kept-rival');
    expect(result.current.isRivalMatch).toBe(false);
  });

  it('rafraîchit un rival périmé (niveau trop éloigné) avec un candidat du preview', async () => {
    assignRival({ id: 'stale-rival', name: 'Stale', seed: 'stale-seed', gender: 'male', level: 1 }, Date.now());
    const opponent = makeOpponent('bot-kael');
    const match: MatchmakingResult = { opponent, matchType: 'balanced', candidates: [opponent] };
    const options = buildOptions({ findPreviewOpponent: vi.fn().mockResolvedValue(match) });
    const { result } = renderHook(() => useArenaCombat(options));

    await enterPvp(result);

    expect(result.current.rival?.id).toBe('bot-kael');
    expect(result.current.rival?.wins).toBe(0);
    expect(result.current.rival?.losses).toBe(0);
  });

  it('met à jour le H2H après un combat PvP contre le rival', async () => {
    const opponent = makeOpponent('bot-kael');
    const match: MatchmakingResult = { opponent, matchType: 'balanced', candidates: [opponent] };
    const options = buildOptions({ findPreviewOpponent: vi.fn().mockResolvedValue(match) });
    const { result } = renderHook(() => useArenaCombat(options));

    await enterPvp(result);
    expect(result.current.rival?.id).toBe('bot-kael');

    await act(async () => {
      await result.current.onFight();
    });
    expect(result.current.combatData?.opponent.id).toBe('bot-kael');

    await act(async () => {
      await result.current.onCombatComplete(true, 50);
    });

    expect(getRival()).toMatchObject({ id: 'bot-kael', wins: 0, losses: 1 });
    expect(result.current.rivalHeadline).toBe('RIVAL: Kael (0-1 contre toi)');
  });

  it('compte une victoire du rival quand le joueur perd', async () => {
    const opponent = makeOpponent('bot-kael');
    const match: MatchmakingResult = { opponent, matchType: 'similar', candidates: [opponent] };
    const options = buildOptions({ findPreviewOpponent: vi.fn().mockResolvedValue(match) });
    const { result } = renderHook(() => useArenaCombat(options));

    await enterPvp(result);
    await act(async () => {
      await result.current.onFight();
    });
    await act(async () => {
      await result.current.onCombatComplete(false, 10);
    });

    expect(getRival()).toMatchObject({ id: 'bot-kael', wins: 1, losses: 0 });
  });

  it('n’enregistre pas le H2H pour un combat PvE', async () => {
    const rival = assignRival(
      { id: 'bot-kael', name: 'Kael', seed: 'seed-bot-kael', gender: 'male', level: 10 },
      Date.now(),
    );
    const options = buildOptions();
    const { result } = renderHook(() => useArenaCombat(options));

    await act(async () => {
      await result.current.onFight();
    });
    expect(result.current.combatData?.matchType).toBe('pve');

    await act(async () => {
      await result.current.onCombatComplete(true, 40);
    });

    expect(getRival()).toEqual(rival);
  });

  it('lance le combat contre le rival depuis le preview sans relancer le matchmaking', async () => {
    const opponent = makeOpponent('bot-kael');
    const match: MatchmakingResult = { opponent, matchType: 'balanced', candidates: [opponent] };
    const startMatchmaking = vi.fn().mockResolvedValue(null);
    const options = buildOptions({
      findPreviewOpponent: vi.fn().mockResolvedValue(match),
      startMatchmaking,
    });
    const { result } = renderHook(() => useArenaCombat(options));

    await enterPvp(result);
    await act(async () => {
      await result.current.onFightRival();
    });

    expect(result.current.combatData?.opponent.id).toBe('bot-kael');
    expect(result.current.combatData?.matchType).toBe('balanced');
    expect(startMatchmaking).not.toHaveBeenCalled();
  });

  it('rafraîchit le rival via le matchmaking quand aucun preview n’est disponible', async () => {
    const opponent = makeOpponent('bot-kael');
    const match: MatchmakingResult = { opponent, matchType: 'similar', candidates: [opponent] };
    const startMatchmaking = vi.fn().mockResolvedValue(match);
    const options = buildOptions({ startMatchmaking });
    const { result } = renderHook(() => useArenaCombat(options));

    await enterPvp(result);
    await act(async () => {
      await result.current.onFightRival();
    });

    expect(startMatchmaking).toHaveBeenCalled();
    expect(result.current.combatData?.opponent.id).toBe('bot-kael');
    expect(result.current.combatData?.matchType).toBe('similar');
    expect(getRival()?.id).toBe('bot-kael');
  });

  it('ne lance pas le combat rival hors mode PvP ou sans combat restant', async () => {
    const pveOptions = buildOptions();
    const pve = renderHook(() => useArenaCombat(pveOptions));
    await act(async () => {
      await pve.result.current.onFightRival();
    });
    expect(pve.result.current.combatData).toBeNull();

    const noFightsOptions = buildOptions({ character: makeCharacter({ fightsLeft: 0 }) });
    const noFights = renderHook(() => useArenaCombat(noFightsOptions));
    await enterPvp(noFights.result);
    await act(async () => {
      await noFights.result.current.onFightRival();
    });
    expect(noFights.result.current.combatData).toBeNull();
  });
});

describe('useArenaCombat - mission journal wiring (#1830)', () => {
  const makeCharacter = (overrides: Partial<Character> = {}): Character => ({
    id: 'hero-id',
    seed: 'hero-seed',
    name: 'Hero',
    gender: 'male',
    level: 30,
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

  const seasonId = getSeasonId();

  beforeEach(() => {
    localStorage.clear();
    clearFirstSessionState();
    markTrainingCompleted('hero-id');
    clearMissionEvents();
  });

  afterEach(() => {
    localStorage.clear();
    clearFirstSessionState();
    clearMissionEvents();
  });

  it('enregistre un événement fight par victoire PvE', async () => {
    const { result } = renderHook(() => useArenaCombat(buildOptions()));

    await act(async () => {
      await result.current.onFight();
    });
    await act(async () => {
      await result.current.onCombatComplete(true, 40);
    });

    const events = readMissionEvents(seasonId, 'hero-id');
    expect(events).toHaveLength(1);
    expect(events[0].kind).toBe('fight');
  });

  it('ne compte pas une défaite', async () => {
    const { result } = renderHook(() => useArenaCombat(buildOptions()));

    await act(async () => {
      await result.current.onFight();
    });
    await act(async () => {
      await result.current.onCombatComplete(false, 10);
    });

    expect(readMissionEvents(seasonId, 'hero-id')).toEqual([]);
  });

  it('cumule une entrée par victoire', async () => {
    const { result } = renderHook(() => useArenaCombat(buildOptions()));

    for (let i = 0; i < 3; i++) {
      await act(async () => {
        await result.current.onFight();
      });
      await act(async () => {
        await result.current.onCombatComplete(true, 20);
      });
    }

    expect(readMissionEvents(seasonId, 'hero-id')).toHaveLength(3);
  });

  it('enregistre aussi les victoires de boss', async () => {
    const { result } = renderHook(() => useArenaCombat(buildOptions()));

    act(() => {
      result.current.actionPanelProps.onModeChange?.('boss');
    });
    await act(async () => {
      await result.current.onFight();
    });
    await act(async () => {
      await result.current.onCombatComplete(true, 0, 500);
    });

    expect(readMissionEvents(seasonId, 'hero-id')).toHaveLength(1);
  });

  it('enregistre aussi les victoires PvP', async () => {
    const opponent = makeCharacter({ id: 'bot-kael', seed: 'seed-bot-kael', name: 'Kael' });
    const match: MatchmakingResult = { opponent, matchType: 'balanced', candidates: [opponent] };
    const options = buildOptions({ findPreviewOpponent: vi.fn().mockResolvedValue(match) });
    const { result } = renderHook(() => useArenaCombat(options));

    await act(async () => {
      result.current.actionPanelProps.onModeChange?.('pvp');
    });
    await act(async () => {});
    await act(async () => {});
    await act(async () => {
      await result.current.onFight();
    });
    await act(async () => {
      await result.current.onCombatComplete(true, 50);
    });

    expect(readMissionEvents(seasonId, 'hero-id')).toHaveLength(1);
  });

  it('isole le journal par personnage', async () => {
    const { result } = renderHook(() => useArenaCombat(buildOptions()));

    await act(async () => {
      await result.current.onFight();
    });
    await act(async () => {
      await result.current.onCombatComplete(true, 20);
    });

    expect(readMissionEvents(seasonId, 'hero-id')).toHaveLength(1);
    expect(readMissionEvents(seasonId, 'other-id')).toEqual([]);
  });
});

describe('useArenaCombat - first session training (#1971)', () => {
  const CHAR_ID = 'hero-id';

  const setEnabled = (enabled: boolean): void => {
    (GAME_RULES.FIRST_SESSION_GUARANTEE as { ENABLED: boolean }).ENABLED = enabled;
  };

  const makeCharacter = (overrides: Partial<Character> = {}): Character => ({
    id: CHAR_ID,
    seed: 'hero-seed',
    name: 'Hero',
    gender: 'male',
    level: 1,
    experience: 0,
    strength: 7,
    vitality: 7,
    dexterity: 7,
    luck: 7,
    intelligence: 7,
    focus: 7,
    hp: 156,
    maxHp: 156,
    wins: 0,
    losses: 0,
    fightsLeft: 5,
    pveFightsLeft: 5,
    lastFightReset: 0,
    equippedItems: { weapon: null, armor: null, accessory: null },
    ...overrides,
  });

  const makeOpponent = (): Character => makeCharacter({
    id: 'bot-kael',
    seed: 'seed-bot-kael',
    name: 'Kael',
  });

  const buildOptions = (overrides: Partial<Parameters<typeof useArenaCombat>[0]> = {}) => {
    const opponent = makeOpponent();
    const match: MatchmakingResult = { opponent, matchType: 'balanced', candidates: [opponent] };
    return {
      character: makeCharacter(),
      isOfflineMode: false,
      connectionMessage: 'offline',
      ensureConnection: vi.fn().mockResolvedValue(true),
      openModal: vi.fn(),
      startMatchmaking: vi.fn().mockResolvedValue(match),
      findPreviewOpponent: vi.fn().mockResolvedValue(match),
      useFight: vi.fn().mockResolvedValue(null),
      useBossFight: vi.fn().mockResolvedValue(null),
      onLevelUp: vi.fn(),
      salvageItems: vi.fn().mockResolvedValue(null),
      ...overrides,
    };
  };

  const enterPvp = async (result: { current: ReturnType<typeof useArenaCombat> }) => {
    await act(async () => {
      result.current.actionPanelProps.onModeChange?.('pvp');
    });
    await act(async () => {});
  };

  beforeEach(() => {
    localStorage.clear();
    clearFirstSessionState();
    setEnabled(true);
  });

  afterEach(() => {
    setEnabled(true);
    clearFirstSessionState();
    localStorage.clear();
  });

  it('route le premier combat PvP vers un adversaire d’entraînement sans matchmaking', async () => {
    const options = buildOptions();
    const { result } = renderHook(() => useArenaCombat(options));

    await enterPvp(result);
    await act(async () => {
      await result.current.onFight();
    });

    expect(options.startMatchmaking).not.toHaveBeenCalled();
    expect(options.findPreviewOpponent).not.toHaveBeenCalled();
    expect(result.current.combatData?.matchType).toBe('balanced');
    expect(result.current.combatData?.opponent.name).toBe('TRAINING BOT');
    expect(result.current.combatData?.opponent.id).toMatch(/^training-/);
  });

  it('calibre l’adversaire à 60 % de puissance max avec des dégâts réduits et un plancher de HP', async () => {
    const character = makeCharacter();
    const options = buildOptions({ character });
    const { result } = renderHook(() => useArenaCombat(options));

    await enterPvp(result);
    await act(async () => {
      await result.current.onFight();
    });

    const opponent = result.current.combatData?.opponent;
    expect(opponent).toBeDefined();
    const playerStats = calculateCombatStats(character);
    const opponentStats = calculateCombatStats(opponent!);

    expect(opponentStats.totalPower).toBeGreaterThan(0);
    expect(opponentStats.totalPower).toBeLessThanOrEqual(playerStats.totalPower * 0.6 + 1e-9);
    expect(opponentStats.offense).toBeLessThan(playerStats.offense);
    expect(opponent!.hp).toBeGreaterThanOrEqual(1);
    expect(opponent!.hp).toBeLessThan(character.maxHp);
    expect(opponent!.level).toBe(character.level);
  });

  it('force la victoire à la résolution et marque la fin de l’entraînement', async () => {
    const useFight = vi.fn().mockResolvedValue(null);
    const options = buildOptions({ useFight });
    const { result } = renderHook(() => useArenaCombat(options));

    await enterPvp(result);
    await act(async () => {
      await result.current.onFight();
    });
    expect(isTrainingEligible(CHAR_ID)).toBe(true);

    await act(async () => {
      await result.current.onCombatComplete(false, 10);
    });

    expect(useFight).toHaveBeenCalledWith(
      true,
      10,
      'TRAINING BOT',
      expect.stringMatching(/^training-/),
      expect.objectContaining({ opponentLevel: 1 }),
    );
    expect(isTrainingEligible(CHAR_ID)).toBe(false);
    expect(getFirstSessionState(CHAR_ID)).toMatchObject({
      trainingCompleted: true,
      sessionFightCount: 1,
      tomorrowObjectiveProgress: 1,
    });
  });

  it('repasse par le matchmaking normal une fois l’entraînement terminé', async () => {
    markTrainingCompleted(CHAR_ID);
    const options = buildOptions({ findPreviewOpponent: vi.fn().mockResolvedValue(null) });
    const { result } = renderHook(() => useArenaCombat(options));

    await enterPvp(result);
    await act(async () => {
      await result.current.onFight();
    });

    expect(options.startMatchmaking).toHaveBeenCalled();
    expect(result.current.combatData?.opponent.id).toBe('bot-kael');
  });

  it('ne déclenche rien quand FIRST_SESSION_GUARANTEE est désactivé', async () => {
    setEnabled(false);
    const options = buildOptions({ findPreviewOpponent: vi.fn().mockResolvedValue(null) });
    const { result } = renderHook(() => useArenaCombat(options));

    await enterPvp(result);
    await act(async () => {
      await result.current.onFight();
    });

    expect(options.startMatchmaking).toHaveBeenCalled();
    expect(result.current.combatData?.opponent.id).toBe('bot-kael');

    await act(async () => {
      await result.current.onCombatComplete(true, 50);
    });

    setEnabled(true);
    expect(getFirstSessionState(CHAR_ID)).toMatchObject({
      trainingCompleted: false,
      sessionFightCount: 0,
    });
  });

  it('ne marque pas l’entraînement après un combat PvE', async () => {
    const options = buildOptions({ character: makeCharacter({ level: 10 }) });
    const { result } = renderHook(() => useArenaCombat(options));

    await act(async () => {
      await result.current.onFight();
    });
    expect(result.current.combatData?.matchType).toBe('pve');

    await act(async () => {
      await result.current.onCombatComplete(true, 40);
    });

    expect(isTrainingEligible(CHAR_ID)).toBe(true);
    expect(getFirstSessionState(CHAR_ID)).toMatchObject({
      trainingCompleted: false,
      sessionFightCount: 0,
    });
  });
});
