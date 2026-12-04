import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, fireEvent, screen } from '@testing-library/react';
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

vi.mock('../../context/GameContext', () => ({
  useGame: vi.fn(),
}));

vi.mock('../../hooks/useConnectionGate', () => ({
  useConnectionGate: vi.fn(),
}));

vi.mock('../../hooks/useOnlineStatus', () => ({
  useOnlineStatus: vi.fn(),
}));

vi.mock('../../hooks/useNotification', () => ({
  useNotification: () => ({
    notify: vi.fn(),
    dismiss: vi.fn(),
    clear: vi.fn(),
  }),
}));

vi.mock('../../hooks/useArenaCombat', () => ({
  useArenaCombat: vi.fn(),
}));

vi.mock('../../hooks/useIdleCombat', () => ({
  useIdleCombat: vi.fn(),
}));

vi.mock('../../hooks/useArenaLevelUp', () => ({
  useArenaLevelUp: vi.fn(),
}));

vi.mock('../../hooks/useInventory', () => ({
  useInventory: vi.fn(),
}));

vi.mock('../../hooks/useSettings', () => ({
  useSettings: vi.fn(),
}));

vi.mock('../../hooks/useSound', () => ({
  useSound: vi.fn(),
}));

vi.mock('../../hooks/useModalExitTransition', () => ({
  useModalExitTransition: vi.fn(),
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

const baseCharacter: Character = {
  seed: 'test-seed',
  name: 'Test Hero',
  gender: 'male',
  level: 5,
  experience: 120,
  strength: 8,
  vitality: 6,
  dexterity: 7,
  luck: 5,
  intelligence: 4,
  focus: 5,
  hp: 40,
  maxHp: 40,
  wins: 2,
  losses: 1,
  fightsLeft: 3,
  lastFightReset: Date.now(),
  id: 'test-id',
  lastLootRoll: 0,
  inventory: ['item-1'],
  equippedItems: { weapon: null, armor: null, accessory: null },
};

function renderArena() {
  return render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Arena />
    </MemoryRouter>,
  );
}

describe('Arena Tactical Intel integration', () => {
  const onSuggestCounter = vi.fn();
  const onOpenInventory = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();

    mockUseOnlineStatus.mockReturnValue(true);
    mockUseConnectionGate.mockReturnValue({
      ensureConnection: vi.fn().mockResolvedValue(true),
      openModal: vi.fn(),
      closeModal: vi.fn(),
      connectionModal: { open: false, message: '' },
    });

    mockUseGame.mockReturnValue({
      activeCharacter: baseCharacter,
      logout: vi.fn(),
      useFight: vi.fn(),
      useBossFight: vi.fn(),
      startMatchmaking: vi.fn(),
      findOpponent: vi.fn(),
      lastXpGain: null,
      clearXpNotifications: vi.fn(),
      dbAvailable: true,
      saveStatAllocations: vi.fn(),
      saveEquipment: vi.fn().mockResolvedValue(null),
      rollLootbox: vi.fn(),
      setAutoMode: vi.fn(),
      deleteCharacter: vi.fn(),
      setCharacter: vi.fn(),
      syncCharacterToBackend: vi.fn(),
      pityCount: 0,
      epicPityCount: 0,
      commonStreak: 0,
      pityTriggered: false,
      essence: 0,
      salvageItems: vi.fn(),
      upgradeItem: vi.fn(),
    } as unknown as ReturnType<typeof useGame>);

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
      allocatePoint: vi.fn(),
      resetAllocations: vi.fn(),
      pendingStats: {},
      allocatedPointsCount: 0,
      availablePoints: 0,
    });

    mockUseInventory.mockReturnValue({
      inventoryOpen: false,
      openInventory: vi.fn(),
      openInventoryFiltered: onOpenInventory,
      closeInventory: vi.fn(),
      rollState: { rolling: false, error: null, lastItem: null },
      handleRollLootbox: vi.fn(),
      resetRollState: vi.fn(),
      handleEquipItem: vi.fn(),
      handleUnequipItem: vi.fn(),
      inventoryFilterElement: undefined,
    });

    mockUseSettings.mockReturnValue({
      settingsOpen: false,
      openSettings: vi.fn(),
      closeSettings: vi.fn(),
      combatSpeed: 'normal',
      onToggleCombatSpeed: vi.fn(),
      combinedHistory: [],
      medalProgress: undefined,
    });

    mockUseSound.mockReturnValue({
      play: vi.fn(),
      enabled: true,
      setEnabled: vi.fn(),
    });

    mockUseModalExitTransition.mockReturnValue({ mounted: false, closing: false });

    mockUseArenaCombat.mockReturnValue({
      mode: 'pvp',
      pveMode: false,
      canFight: true,
      matchmaking: false,
      hasPendingFight: false,
      autoMode: false,
      isOfflineMode: false,
      fightsLeft: 3,
      onFight: vi.fn(),
      onModeChange: vi.fn(),
      tacticalOpponent: { name: 'Brute', strength: 20 } as unknown as Character,
      tacticalHint: null,
      tacticalIntel: { archetype: 'BRUTE', advice: 'LES BRUTES CRAIGNENT LES BURSTS DEX' },
      suggestedCounter: null,
      onSuggestCounter,
      combatData: null,
      combatOpponent: null,
      onCombatComplete: vi.fn(),
      onCloseCombat: vi.fn(),
      actionPanelProps: {
        mode: 'pvp',
        pveMode: false,
        canFight: true,
        matchmaking: false,
        hasPendingFight: false,
        autoMode: false,
        isOfflineMode: false,
        fightsLeft: 3,
        onFight: vi.fn(),
        onModeChange: vi.fn(),
        tacticalOpponent: { name: 'Brute', strength: 20 } as unknown as Character,
        tacticalHint: null,
        tacticalIntel: { archetype: 'BRUTE', advice: 'LES BRUTES CRAIGNENT LES BURSTS DEX' },
        suggestedCounter: null,
        onSuggestCounter,
      },
      bossScreenProps: {},
    });
  });

  it('carte visible en PvP avec preview', () => {
    renderArena();
    expect(screen.getByTestId('tactical-intel-card')).toBeInTheDocument();
    expect(screen.getByText('BRUTE')).toBeInTheDocument();
    expect(screen.getByText('LES BRUTES CRAIGNENT LES BURSTS DEX')).toBeInTheDocument();
  });

  it('carte absente en PvE', () => {
    const current = mockUseArenaCombat.mock.results[mockUseArenaCombat.mock.results.length - 1]?.value ?? mockUseArenaCombat();
    mockUseArenaCombat.mockReturnValue({
      ...current,
      mode: 'pve',
      pveMode: true,
      actionPanelProps: {
        ...current.actionPanelProps,
        mode: 'pve',
        pveMode: true,
        tacticalOpponent: null,
        tacticalIntel: null,
        suggestedCounter: null,
        onSuggestCounter: vi.fn(),
      },
    });
    renderArena();
    expect(screen.queryByTestId('tactical-intel-card')).not.toBeInTheDocument();
  });

  it('carte absente en boss', () => {
    const current = mockUseArenaCombat.mock.results[mockUseArenaCombat.mock.results.length - 1]?.value ?? mockUseArenaCombat();
    mockUseArenaCombat.mockReturnValue({
      ...current,
      mode: 'boss',
      pveMode: false,
      actionPanelProps: {
        ...current.actionPanelProps,
        mode: 'boss',
        pveMode: false,
        tacticalOpponent: null,
        tacticalIntel: null,
        suggestedCounter: null,
        onSuggestCounter: vi.fn(),
      },
    });
    renderArena();
    expect(screen.queryByTestId('tactical-intel-card')).not.toBeInTheDocument();
  });

  it('carte absente en auto-mode', () => {
    const current = mockUseArenaCombat.mock.results[mockUseArenaCombat.mock.results.length - 1]?.value ?? mockUseArenaCombat();
    mockUseArenaCombat.mockReturnValue({
      ...current,
      autoMode: true,
      actionPanelProps: {
        ...current.actionPanelProps,
        autoMode: true,
        tacticalOpponent: { name: 'Brute', strength: 20 } as unknown as Character,
        tacticalIntel: { archetype: 'BRUTE', advice: 'LES BRUTES CRAIGNENT LES BURSTS DEX' },
        suggestedCounter: null,
        onSuggestCounter,
      },
    });
    renderArena();
    expect(screen.queryByTestId('tactical-intel-card')).not.toBeInTheDocument();
  });

  it('carte absente si fight en attente (hasPendingFight)', () => {
    const current = mockUseArenaCombat.mock.results[mockUseArenaCombat.mock.results.length - 1]?.value ?? mockUseArenaCombat();
    mockUseArenaCombat.mockReturnValue({
      ...current,
      hasPendingFight: true,
      actionPanelProps: {
        ...current.actionPanelProps,
        hasPendingFight: true,
        tacticalOpponent: { name: 'Brute', strength: 20 } as unknown as Character,
        tacticalIntel: { archetype: 'BRUTE', advice: 'LES BRUTES CRAIGNENT LES BURSTS DEX' },
        suggestedCounter: null,
        onSuggestCounter,
      },
    });
    renderArena();
    expect(screen.queryByTestId('tactical-intel-card')).not.toBeInTheDocument();
  });

  it('tap sur "Contre suggéré": ne modifie ni equippedItems ni inventory ni ne déclenche combat', () => {
    const equippedBefore = JSON.parse(JSON.stringify(baseCharacter.equippedItems));
    const inventoryBefore = [...(baseCharacter.inventory ?? [])];

    renderArena();
    const btn = screen.getByTestId('tactical-intel-suggest-btn');
    fireEvent.click(btn);

    expect(onSuggestCounter).toHaveBeenCalledTimes(1);
    expect(mockUseGame.mock.results[mockUseGame.mock.results.length - 1]?.value.saveEquipment).not.toHaveBeenCalled();
    expect(baseCharacter.equippedItems).toEqual(equippedBefore);
    expect(baseCharacter.inventory).toEqual(inventoryBefore);
  });
});
