import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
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
  CombatView: ({ onComplete }: { onComplete: () => void }) => (
    <button type="button" onClick={() => void onComplete()}>RESOLVE COMBAT</button>
  ),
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
  seed: 'wrap-seed',
  name: 'Wrap Hero',
  gender: 'male',
  level: 12,
  experience: 300,
  strength: 8,
  vitality: 7,
  dexterity: 6,
  luck: 5,
  intelligence: 4,
  focus: 5,
  hp: 40,
  maxHp: 40,
  wins: 4,
  losses: 1,
  fightsLeft: 1,
  lastFightReset: Date.now(),
  id: 'wrap-id',
  fightHistory: [{ date: Date.now(), opponentName: 'RIVAL', won: true, xpGained: 50 }],
};

const onCombatComplete = vi.fn().mockResolvedValue(undefined);
const onToggleSessionWrapReminder = vi.fn();

const setCombat = (overrides: Record<string, unknown> = {}) => {
  mockUseArenaCombat.mockReturnValue({
    mode: 'pvp',
    pveMode: false,
    pveSubMode: 'field_ops',
    combatData: { opponent: character, matchType: 'pvp', candidates: [] },
    onCombatComplete,
    onCloseCombat: vi.fn(),
    fightsLeft: 1,
    pveFightsLeft: 5,
    bossAttacksLeft: 3,
    bossProgress: undefined,
    actionPanelProps: { fightsLeft: 1, maxDailyFights: 5, canFight: true, onFight: vi.fn() },
    bossScreenProps: { attacksLeft: 3, canFight: true, onFight: vi.fn() },
    ...overrides,
  });
};

const renderArena = () => render(
  <MemoryRouter>
    <Arena />
  </MemoryRouter>,
);

const resolveFight = async () => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'RESOLVE COMBAT' }));
  });
};

describe('Arena — session wrap en fin de quota', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    onCombatComplete.mockResolvedValue(undefined);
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
      essence: 120,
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
      onToggleSessionWrapReminder,
    });
    mockUseSound.mockReturnValue({ play: vi.fn(), enabled: true, setEnabled: vi.fn() });
    mockUseModalExitTransition.mockImplementation((open: boolean) => ({ mounted: open, closing: false }));
    setCombat();
  });

  it('ouvre le panneau après la dernière énergie consommée', async () => {
    renderArena();
    expect(screen.queryByText('SESSION COMPLETE')).not.toBeInTheDocument();

    await resolveFight();

    await waitFor(() => expect(screen.getByText('SESSION COMPLETE')).toBeInTheDocument());
    expect(onCombatComplete).toHaveBeenCalledTimes(1);
  });

  it('s’ouvre après la dernière énergie Field Ops (PvE)', async () => {
    setCombat({
      mode: 'pve',
      pveMode: true,
      pveSubMode: 'field_ops',
      pveFightsLeft: 1,
      combatData: { opponent: character, matchType: 'pve', candidates: [] },
      actionPanelProps: { fightsLeft: 5, maxDailyFights: 5, canFight: true, onFight: vi.fn() },
    });
    renderArena();

    await resolveFight();

    await waitFor(() => expect(screen.getByText('SESSION COMPLETE')).toBeInTheDocument());
  });

  it('ne s’ouvre pas quand il reste des combats Field Ops', async () => {
    setCombat({
      mode: 'pve',
      pveMode: true,
      pveSubMode: 'field_ops',
      pveFightsLeft: 2,
      combatData: { opponent: character, matchType: 'pve', candidates: [] },
      actionPanelProps: { fightsLeft: 5, maxDailyFights: 5, canFight: true, onFight: vi.fn() },
    });
    renderArena();

    await resolveFight();

    expect(screen.queryByText('SESSION COMPLETE')).not.toBeInTheDocument();
  });

  it('ne s’ouvre pas quand il reste des combats', async () => {
    setCombat({ fightsLeft: 2, actionPanelProps: { fightsLeft: 2, canFight: true, onFight: vi.fn() } });
    renderArena();

    await resolveFight();

    expect(screen.queryByText('SESSION COMPLETE')).not.toBeInTheDocument();
  });

  it('s’ouvre après la dernière attaque boss', async () => {
    setCombat({
      mode: 'boss',
      combatData: { opponent: character, matchType: 'boss', candidates: [] },
      bossAttacksLeft: 1,
      bossScreenProps: { attacksLeft: 1, canFight: true, onFight: vi.fn() },
    });
    renderArena();

    await resolveFight();

    await waitFor(() => expect(screen.getByText('SESSION COMPLETE')).toBeInTheDocument());
  });

  it('ne se rouvre pas après fermeture', async () => {
    renderArena();
    await resolveFight();
    await waitFor(() => expect(screen.getByText('SESSION COMPLETE')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /CONTINUER/i }));
    expect(screen.queryByText('SESSION COMPLETE')).not.toBeInTheDocument();
    onCombatComplete.mockClear();

    await resolveFight();
    expect(onCombatComplete).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('SESSION COMPLETE')).not.toBeInTheDocument();
  });

  it('passe le récap et le rappel au panneau', async () => {
    renderArena();
    await resolveFight();
    await waitFor(() => expect(screen.getByText('SESSION COMPLETE')).toBeInTheDocument());

    expect(screen.getByTestId('session-wrap-xp')).toHaveTextContent('50');
    expect(screen.getByRole('switch', { name: /Remind me when energy is full/i })).not.toBeChecked();
    fireEvent.click(screen.getByRole('switch', { name: /Remind me when energy is full/i }));
    expect(onToggleSessionWrapReminder).toHaveBeenCalledTimes(1);
  });
});
