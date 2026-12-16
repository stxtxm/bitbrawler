import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Arena from '../../pages/Arena';
import { useGame } from '../../context/GameContext';
import { useConnectionGate } from '../../hooks/useConnectionGate';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { useArenaCombat } from '../../hooks/useArenaCombat';
import { useIdleCombat } from '../../hooks/useIdleCombat';
import { useArenaLevelUp } from '../../hooks/useArenaLevelUp';
import { useInventory } from '../../hooks/useInventory';
import { useSettings } from '../../hooks/useSettings';
import { useSound } from '../../hooks/useSound';
import { useModalExitTransition } from '../../hooks/useModalExitTransition';
import {
  clearFirstSessionState,
  getFirstSessionState,
  markTrainingCompleted,
} from '../../utils/firstSessionGuarantee';
import type { Character } from '../../types/Character';

vi.mock('../../context/GameContext', () => ({ useGame: vi.fn() }));
vi.mock('../../hooks/useConnectionGate', () => ({ useConnectionGate: vi.fn() }));
vi.mock('../../hooks/useOnlineStatus', () => ({ useOnlineStatus: vi.fn() }));
vi.mock('../../hooks/useArenaCombat', () => ({ useArenaCombat: vi.fn() }));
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
  CombatView: () => <div>COMBAT VIEW</div>,
}));
vi.mock('../../components/arena/BossScreen', () => ({
  BossScreen: () => <div>BOSS SCREEN</div>,
}));

const mockUseGame = useGame as unknown as ReturnType<typeof vi.fn>;
const mockUseConnectionGate = useConnectionGate as unknown as ReturnType<typeof vi.fn>;
const mockUseOnlineStatus = useOnlineStatus as unknown as ReturnType<typeof vi.fn>;
const mockUseArenaCombat = useArenaCombat as unknown as ReturnType<typeof vi.fn>;
const mockUseIdleCombat = useIdleCombat as unknown as ReturnType<typeof vi.fn>;
const mockUseArenaLevelUp = useArenaLevelUp as unknown as ReturnType<typeof vi.fn>;
const mockUseInventory = useInventory as unknown as ReturnType<typeof vi.fn>;
const mockUseSettings = useSettings as unknown as ReturnType<typeof vi.fn>;
const mockUseSound = useSound as unknown as ReturnType<typeof vi.fn>;
const mockUseModalExitTransition = useModalExitTransition as unknown as ReturnType<typeof vi.fn>;

const character: Character = {
  seed: 'fsg-seed',
  name: 'First Hero',
  gender: 'male',
  level: 2,
  experience: 40,
  strength: 8,
  vitality: 7,
  dexterity: 6,
  luck: 5,
  intelligence: 4,
  focus: 5,
  hp: 40,
  maxHp: 40,
  wins: 0,
  losses: 0,
  fightsLeft: 5,
  lastFightReset: Date.now(),
  id: 'fsg-char',
};

const renderArena = () => render(
  <MemoryRouter>
    <Arena />
  </MemoryRouter>,
);

describe('Arena — carte DEMAIN (First Session Guarantee)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    clearFirstSessionState();
    mockUseOnlineStatus.mockReturnValue(true);
    mockUseConnectionGate.mockReturnValue({
      ensureConnection: vi.fn().mockResolvedValue(true),
      openModal: vi.fn(),
      closeModal: vi.fn(),
      connectionModal: { open: false, message: '' },
    });
    mockUseGame.mockReturnValue({
      activeCharacter: character,
      useFight: vi.fn(),
      useBossFight: vi.fn(),
      lastXpGain: null,
      clearXpNotifications: vi.fn(),
      dbAvailable: true,
      setCharacter: vi.fn(),
      syncCharacterToBackend: vi.fn(),
      essence: 20,
      salvageItems: vi.fn(),
      upgradeItem: vi.fn(),
    });
    mockUseIdleCombat.mockReturnValue({
      currentMonster: null,
      scenePhase: 'idle',
      lastCombatResult: null,
      lastCombatXp: 0,
      offlineGains: null,
      clearOfflineGains: vi.fn(),
      currentStreak: 0,
      idleFightsCount: 0,
      totalKills: 0,
      efficiencyData: null,
      remainingSeconds: null,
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
      combatSpeed: 1,
      combinedHistory: [],
      sessionWrapReminder: false,
      onToggleSessionWrapReminder: vi.fn(),
    });
    mockUseSound.mockReturnValue({ play: vi.fn(), enabled: true, setEnabled: vi.fn() });
    mockUseModalExitTransition.mockImplementation((open: boolean) => ({ mounted: open, closing: false }));
    mockUseArenaCombat.mockReturnValue({
      mode: 'pvp',
      pveMode: false,
      pveSubMode: 'field_ops',
      trainingFight: false,
      combatData: null,
      onCombatComplete: vi.fn(),
      onCloseCombat: vi.fn(),
      fightsLeft: 5,
      pveFightsLeft: 5,
      bossAttacksLeft: 3,
      bossProgress: undefined,
      actionPanelProps: { fightsLeft: 5, maxDailyFights: 5, canFight: true, onFight: vi.fn() },
      bossScreenProps: { attacksLeft: 3, canFight: true, onFight: vi.fn() },
    });
  });

  afterEach(() => {
    localStorage.clear();
    clearFirstSessionState();
  });

  it('ne montre pas la carte avant le combat d entraînement', () => {
    renderArena();

    expect(screen.queryByTestId('tomorrow-card')).not.toBeInTheDocument();
  });

  it('montre la carte après le training et la masque une fois vue', () => {
    markTrainingCompleted('fsg-char');
    renderArena();

    expect(screen.getByTestId('tomorrow-card')).toBeInTheDocument();
    expect(screen.getByText('0/3')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Masquer la carte DEMAIN/i }));

    expect(screen.queryByTestId('tomorrow-card')).not.toBeInTheDocument();
    expect(getFirstSessionState('fsg-char').tomorrowCardSeen).toBe(true);
  });

  it('ne remontre pas la carte quand elle a déjà été vue', () => {
    localStorage.setItem(
      'bitbrawler_fsg_fsg-char',
      JSON.stringify({
        trainingCompleted: true,
        firstLootGranted: false,
        tomorrowCardSeen: true,
        sessionFightCount: 1,
        tomorrowObjectiveProgress: 1,
      }),
    );

    renderArena();

    expect(screen.queryByTestId('tomorrow-card')).not.toBeInTheDocument();
  });
});
