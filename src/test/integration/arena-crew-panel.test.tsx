import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import Arena from '../../pages/Arena';
import { useGame } from '../../context/GameContext';
import { useConnectionGate } from '../../hooks/useConnectionGate';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import type { Character } from '../../types/Character';
import type { UseCrewResult } from '../../hooks/useCrew';
import { CREW_EMOTES } from '../../config/crewConfig';
import { renderWithRouter } from '../utils/router';

vi.mock('../../context/GameContext', () => ({ useGame: vi.fn() }));
vi.mock('../../hooks/useConnectionGate', () => ({ useConnectionGate: vi.fn() }));
vi.mock('../../hooks/useOnlineStatus', () => ({ useOnlineStatus: vi.fn() }));
vi.mock('../../hooks/useNotification', () => ({
  useNotification: () => ({ notify: vi.fn(), dismiss: vi.fn(), clear: vi.fn() }),
}));

const mockUseGame = useGame as unknown as ReturnType<typeof vi.fn>;
const mockUseConnectionGate = useConnectionGate as unknown as ReturnType<typeof vi.fn>;
const mockUseOnlineStatus = useOnlineStatus as unknown as ReturnType<typeof vi.fn>;

const character: Character = {
  seed: 'crew-arena-seed',
  name: 'Crew Hero',
  gender: 'male',
  level: 12,
  experience: 300,
  strength: 10,
  vitality: 10,
  dexterity: 10,
  luck: 10,
  intelligence: 10,
  focus: 10,
  hp: 100,
  maxHp: 100,
  wins: 2,
  losses: 1,
  fightsLeft: 3,
  pveFightsLeft: 5,
  lastFightReset: Date.now(),
  id: 'crew-arena-id',
  essence: 50,
  crewId: 'crew-1',
};

const makeCrewState = (): UseCrewResult => ({
  crew: {
    id: 'crew-1',
    name: 'Les Téméraires',
    inviteCode: 'ABC234',
    members: [{ id: 'crew-arena-id', name: 'Crew Hero', contribution: 10, lastActiveAt: Date.now() }],
    pool: {
      bossId: 'void_titan',
      bossMaxHp: 1000,
      bossHp: 700,
      totalKills: 0,
      lastActivityAt: Date.now(),
    },
    createdAt: Date.now(),
  },
  available: true,
  loading: false,
  isFrozen: false,
  contributionPercent: 100,
  lastEmote: null,
  emotes: CREW_EMOTES,
  create: vi.fn().mockResolvedValue(null),
  join: vi.fn().mockResolvedValue(null),
  leave: vi.fn().mockResolvedValue(false),
  attack: vi.fn().mockResolvedValue(null),
  shareCode: vi.fn().mockResolvedValue(false),
  sendEmote: vi.fn().mockReturnValue(true),
  refresh: vi.fn().mockResolvedValue(undefined),
});

describe('Arena — panneau Crew', () => {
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
      activeCharacter: character,
      crew: makeCrewState(),
      logout: vi.fn(),
      useFight: vi.fn(),
      useBossFight: vi.fn(),
      startMatchmaking: vi.fn(),
      findOpponent: vi.fn(),
      lastXpGain: null,
      clearXpNotifications: vi.fn(),
      dbAvailable: true,
      saveStatAllocations: vi.fn(),
      saveEquipment: vi.fn(),
      rollLootbox: vi.fn(),
      setAutoMode: vi.fn(),
      deleteCharacter: vi.fn(),
      setCharacter: vi.fn(),
      syncCharacterToBackend: vi.fn().mockResolvedValue(undefined),
      pityCount: 0,
      epicPityCount: 0,
      commonStreak: 0,
      pityTriggered: false,
      essence: 50,
      salvageItems: vi.fn(),
      upgradeItem: vi.fn(),
      purchaseIdleBoost: vi.fn(),
      setAscensionLevel: vi.fn(),
      performRebirth: vi.fn(),
    });
  });

  it('ouvre le panneau Crew depuis le bouton de l’en-tête', () => {
    renderWithRouter(<Arena />);

    fireEvent.click(screen.getByRole('button', { name: 'Crew Raids' }));

    const dialog = screen.getByRole('dialog', { name: 'Crew Raids' });
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveTextContent('Les Téméraires');
    expect(dialog).toHaveTextContent('ABC234');
  });
});
