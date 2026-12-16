import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Arena from '../../pages/Arena';
import { useGame } from '../../context/GameContext';
import { useConnectionGate } from '../../hooks/useConnectionGate';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { useIdleCombat } from '../../hooks/useIdleCombat';
import { useArenaLevelUp } from '../../hooks/useArenaLevelUp';
import { useInventory } from '../../hooks/useInventory';
import { useSettings } from '../../hooks/useSettings';
import { useSound } from '../../hooks/useSound';
import { useModalExitTransition } from '../../hooks/useModalExitTransition';
import { applyEquipmentToCharacter } from '../../utils/equipmentUtils';
import { simulateCombat } from '../../utils/combatUtils';
import { RARITY_RANK, rollLootbox } from '../../utils/lootboxUtils';
import { mulberry32 } from '../../utils/randomUtils';
import { ITEM_ASSETS } from '../../data/itemAssets';
import {
  clearFirstSessionState,
  getFirstSessionState,
  isFirstLootEligible,
  markFirstLootGranted,
  markTrainingCompleted,
  resolveFirstSessionMinRarity,
} from '../../utils/firstSessionGuarantee';
import type { Character } from '../../types/Character';

const combatCapture = vi.hoisted(() => ({
  current: null as null | { player: unknown; opponent: unknown },
}));

vi.mock('../../context/GameContext', () => ({ useGame: vi.fn() }));
vi.mock('../../hooks/useConnectionGate', () => ({ useConnectionGate: vi.fn() }));
vi.mock('../../hooks/useOnlineStatus', () => ({ useOnlineStatus: vi.fn() }));
vi.mock('../../hooks/useIdleCombat', () => ({ useIdleCombat: vi.fn() }));
vi.mock('../../hooks/useArenaLevelUp', () => ({ useArenaLevelUp: vi.fn() }));
vi.mock('../../hooks/useInventory', () => ({ useInventory: vi.fn() }));
vi.mock('../../hooks/useSettings', () => ({ useSettings: vi.fn() }));
vi.mock('../../hooks/useSound', () => ({ useSound: vi.fn() }));
vi.mock('../../hooks/useModalExitTransition', () => ({ useModalExitTransition: vi.fn() }));
vi.mock('../../hooks/useNotification', () => ({
  useNotification: () => ({ notify: vi.fn(), dismiss: vi.fn(), clear: vi.fn() }),
}));
vi.mock('../../components/CombatView', () => ({
  CombatView: ({
    player,
    opponent,
    onComplete,
    onClose,
  }: {
    player: unknown;
    opponent: unknown;
    onComplete: (won: boolean, xpGained: number) => Promise<void>;
    onClose: () => void;
  }) => {
    combatCapture.current = { player, opponent };
    return (
      <button
        type="button"
        onClick={() => {
          void onComplete(true, 60).finally(onClose);
        }}
      >
        RESOLVE COMBAT
      </button>
    );
  },
}));
vi.mock('../../components/arena/BossScreen', () => ({
  BossScreen: () => <div>BOSS SCREEN</div>,
}));

const mockUseGame = useGame as unknown as ReturnType<typeof vi.fn>;
const mockUseConnectionGate = useConnectionGate as unknown as ReturnType<typeof vi.fn>;
const mockUseOnlineStatus = useOnlineStatus as unknown as ReturnType<typeof vi.fn>;
const mockUseIdleCombat = useIdleCombat as unknown as ReturnType<typeof vi.fn>;
const mockUseArenaLevelUp = useArenaLevelUp as unknown as ReturnType<typeof vi.fn>;
const mockUseInventory = useInventory as unknown as ReturnType<typeof vi.fn>;
const mockUseSettings = useSettings as unknown as ReturnType<typeof vi.fn>;
const mockUseSound = useSound as unknown as ReturnType<typeof vi.fn>;
const mockUseModalExitTransition = useModalExitTransition as unknown as ReturnType<typeof vi.fn>;

const makeCharacter = (id: string): Character => ({
  id,
  seed: `${id}-seed`,
  name: `Hero ${id}`,
  gender: 'male',
  level: 2,
  experience: 0,
  strength: 10,
  vitality: 10,
  dexterity: 10,
  luck: 10,
  intelligence: 10,
  focus: 10,
  hp: 30,
  maxHp: 30,
  wins: 0,
  losses: 0,
  fightsLeft: 5,
  pveFightsLeft: 5,
  lastFightReset: 0,
  inventory: [],
  lastLootRoll: 0,
});

const hero = makeCharacter('fsg-hero');

const useFightMock = vi.fn().mockResolvedValue(null);
const startMatchmakingMock = vi.fn().mockResolvedValue(null);
const findOpponentMock = vi.fn().mockResolvedValue(null);

const setGame = (character: Character) => {
  mockUseGame.mockReturnValue({
    activeCharacter: character,
    logout: vi.fn(),
    useFight: useFightMock,
    useBossFight: vi.fn(),
    startMatchmaking: startMatchmakingMock,
    findOpponent: findOpponentMock,
    lastXpGain: null,
    clearXpNotifications: vi.fn(),
    dbAvailable: true,
    saveStatAllocations: vi.fn(),
    saveEquipment: vi.fn(),
    rollLootbox: vi.fn(),
    setAutoMode: vi.fn(),
    deleteCharacter: vi.fn(),
    setCharacter: vi.fn(),
    syncCharacterToBackend: vi.fn(),
    pityCount: 0,
    epicPityCount: 0,
    commonStreak: 0,
    pityTriggered: false,
    essence: 100,
    salvageItems: vi.fn(),
    salvageBatch: vi.fn(),
    upgradeItem: vi.fn(),
    purchaseIdleBoost: vi.fn(),
    setAscensionLevel: vi.fn(),
    performRebirth: vi.fn(),
    crew: undefined,
  });
};

const renderArena = () =>
  render(
    <MemoryRouter>
      <Arena />
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  clearFirstSessionState();
  localStorage.clear();
  combatCapture.current = null;
  useFightMock.mockResolvedValue(null);
  startMatchmakingMock.mockResolvedValue(null);
  findOpponentMock.mockResolvedValue(null);

  setGame(hero);
  mockUseOnlineStatus.mockReturnValue(true);
  mockUseConnectionGate.mockReturnValue({
    ensureConnection: vi.fn().mockResolvedValue(true),
    openModal: vi.fn(),
    closeModal: vi.fn(),
    connectionModal: { open: false, message: '' },
  });
  mockUseIdleCombat.mockReturnValue({
    currentMonster: null,
    scenePhase: 'idle',
    lastCombatResult: null,
    lastCombatXp: 0,
    offlineGains: null,
    clearOfflineGains: vi.fn(),
    doubleOfflineGains: vi.fn(),
    currentStreak: 0,
    streakMilestone: null,
    efficiency: null,
    xpPerMinute: null,
    essencePerMinute: null,
    powerRatio: null,
    idleFightsCount: 0,
    totalKills: 0,
    efficiencyData: null,
    remainingSeconds: null,
    packInfo: null,
    eliteName: null,
    eliteElement: null,
    activeBiomeId: 'forest',
    selectedBiomeId: null,
    unlockedBiomeIds: ['forest'],
    biomeRewardMultiplier: 1,
    selectBiome: vi.fn(),
  });
  mockUseArenaLevelUp.mockReturnValue({
    xpBarAnimating: false,
    showXpGain: false,
    recentLevelUp: null,
    queueLevelUp: vi.fn(),
  });
  mockUseInventory.mockReturnValue({
    inventoryOpen: false,
    inventoryFilterElement: undefined,
    openInventory: vi.fn(),
    openInventoryFiltered: vi.fn(),
  });
  mockUseSettings.mockReturnValue({
    settingsOpen: false,
    openSettings: vi.fn(),
    combatSpeed: 1,
    onToggleCombatSpeed: vi.fn(),
    combinedHistory: [],
    sessionWrapReminder: false,
    onToggleSessionWrapReminder: vi.fn(),
    onReturnToMain: vi.fn(),
  });
  mockUseSound.mockReturnValue({ play: vi.fn(), enabled: true, setEnabled: vi.fn() });
  mockUseModalExitTransition.mockImplementation((open: boolean) => ({ mounted: open, closing: false }));
});

describe('Arena — First Session Guarantee', () => {
  it('joue un premier combat d entraînement non perdable puis affiche la carte DEMAIN une seule fois', async () => {
    renderArena();

    fireEvent.click(screen.getByRole('tab', { name: /PVP/ }));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'FIGHT!' }));
    });

    expect(startMatchmakingMock).not.toHaveBeenCalled();
    expect(combatCapture.current).not.toBeNull();
    const capturedPlayer = combatCapture.current?.player as Character;
    const capturedOpponent = combatCapture.current?.opponent as Character;
    expect(capturedOpponent.name).toBe('TRAINING DROID');

    for (let seed = 0; seed < 100; seed++) {
      const outcome = simulateCombat(capturedPlayer, applyEquipmentToCharacter(capturedOpponent), { seed });
      expect(outcome.winner).not.toBe('defender');
    }

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'RESOLVE COMBAT' }));
    });

    await waitFor(() => expect(screen.getByTestId('tomorrow-card')).toBeInTheDocument());
    expect(screen.getByText('1/3 combats')).toBeInTheDocument();
    expect(useFightMock).toHaveBeenCalledWith(
      true,
      60,
      'TRAINING DROID',
      'training-bot-fsg-hero',
      expect.objectContaining({ opponentLevel: 1 }),
    );

    const persisted = getFirstSessionState('fsg-hero');
    expect(persisted.trainingCompleted).toBe(true);
    expect(persisted.sessionFightCount).toBe(1);

    fireEvent.click(screen.getByTestId('tomorrow-card-seen'));

    expect(screen.queryByTestId('tomorrow-card')).not.toBeInTheDocument();
    const stored = JSON.parse(localStorage.getItem('bitbrawler_fsg_fsg-hero') ?? '{}');
    expect(stored.tomorrowCardSeen).toBe(true);
  });

  it('réinitialise la carte pour un autre personnage', async () => {
    markTrainingCompleted('fsg-hero');
    const seen = renderArena();
    fireEvent.click(screen.getByTestId('tomorrow-card-seen'));
    expect(screen.queryByTestId('tomorrow-card')).not.toBeInTheDocument();
    seen.unmount();

    markTrainingCompleted('fsg-other');
    setGame(makeCharacter('fsg-other'));
    const other = renderArena();

    expect(screen.getByTestId('tomorrow-card')).toBeInTheDocument();
    other.unmount();

    setGame(hero);
    renderArena();
    expect(screen.queryByTestId('tomorrow-card')).not.toBeInTheDocument();
  });

  it('garantit un premier loot au moins uncommon après l entraînement', () => {
    markTrainingCompleted('fsg-loot');

    expect(isFirstLootEligible('fsg-loot')).toBe(true);
    const minRarity = resolveFirstSessionMinRarity('fsg-loot', null);
    expect(minRarity).toBe('uncommon');

    for (let seed = 1; seed <= 40; seed++) {
      const result = rollLootbox(ITEM_ASSETS, {
        level: 5,
        rng: mulberry32(seed),
        minRarityOverride: minRarity,
      });
      if (result.item) {
        expect(RARITY_RANK[result.item.rarity]).toBeGreaterThanOrEqual(RARITY_RANK.uncommon);
      }
    }

    markFirstLootGranted('fsg-loot');
    expect(resolveFirstSessionMinRarity('fsg-loot', null)).toBeNull();
  });
});
