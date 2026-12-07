import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ReactNode } from 'react';
import { renderHook, act, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { GameProvider, useGame } from '../../context/GameContext';
import type { Character } from '../../types/Character';
import { createQueryBuilder, characterToSupabaseRow } from '../utils/supabaseMock';
import { ROUTER_FUTURE_FLAGS } from '../utils/router';
import { BOSS_ID } from '../../data/bossAssets';
import { DAILY_CONTRACTS } from '../../data/dailyContracts';
import type { Crew, CrewPool } from '../../utils/crewUtils';
import { CREW_RULES } from '../../config/crewConfig';
import { getBossEffectiveMaxHp, getBossRewards } from '../../utils/bossUtils';

const mocks = vi.hoisted(() => ({
  mockSupabaseFrom: vi.fn(),
  isCrewsTableAvailable: vi.fn(),
  fetchCrew: vi.fn(),
  applyCrewAttack: vi.fn(),
  createCrew: vi.fn(),
  joinCrew: vi.fn(),
  leaveCrew: vi.fn(),
}));

vi.mock('../../config/supabase', () => ({
  supabase: { from: mocks.mockSupabaseFrom },
  CharacterRow: {},
}));

vi.mock('../../hooks/useOnlineStatus', () => ({
  useOnlineStatus: () => true,
}));

vi.mock('../../utils/crewApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../utils/crewApi')>();
  return {
    ...actual,
    isCrewsTableAvailable: mocks.isCrewsTableAvailable,
    fetchCrew: mocks.fetchCrew,
    createCrew: mocks.createCrew,
    joinCrew: mocks.joinCrew,
    leaveCrew: mocks.leaveCrew,
    applyCrewAttack: mocks.applyCrewAttack,
  };
});

const hero: Character = {
  id: 'hero-id',
  seed: 'crew-hero',
  name: 'Hero',
  gender: 'male',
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
  fightsLeft: 5,
  pveFightsLeft: 5,
  lastFightReset: Date.now(),
  essence: 100,
  crewId: 'crew-1',
  crewContrib: 120,
  bossProgress: {
    bossId: BOSS_ID,
    attacksLeft: 5,
    lastAttackReset: Date.now(),
    bossHp: 900,
    bossMaxHp: 7008,
    bossLevel: 32,
    totalKills: 0,
    firstEncounterAt: Date.now(),
  },
};

const makePool = (overrides: Partial<CrewPool> = {}): CrewPool => ({
  bossId: BOSS_ID,
  bossMaxHp: 84000,
  bossHp: 84000,
  totalKills: 0,
  lastActivityAt: Date.now(),
  ...overrides,
});

const makeCrew = (overrides: Partial<Crew> = {}): Crew => ({
  id: 'crew-1',
  name: 'Les Téméraires',
  inviteCode: 'ABC234',
  members: [
    { id: 'hero-id', name: 'Hero', contribution: 120, lastActiveAt: Date.now() },
    { id: 'mate-id', name: 'Mate', contribution: 300, lastActiveAt: Date.now() },
  ],
  pool: makePool(),
  createdAt: Date.now(),
  ...overrides,
});

type UpdateEntry = { table: string; id: string | null; payload: Record<string, unknown> };

function setupMocks(character: Character = hero) {
  vi.clearAllMocks();
  const row = {
    ...characterToSupabaseRow(character),
    essence: character.essence,
    crew_id: character.crewId ?? null,
    crew_contrib: character.crewContrib ?? 0,
  };
  const updates: UpdateEntry[] = [];
  mocks.mockSupabaseFrom.mockImplementation((table: string) => {
    const builder = createQueryBuilder({ data: row, error: null });
    let pending: { table: string; payload: Record<string, unknown> } | null = null;
    builder.eq = vi.fn((column: string, value: unknown) => {
      if (column === 'id' && pending) {
        updates.push({ table, id: String(value), payload: pending.payload });
        pending = null;
      }
      return builder;
    });
    builder.update = vi.fn((payload: Record<string, unknown>) => {
      pending = { table, payload };
      return builder;
    });
    return builder;
  });
  mocks.isCrewsTableAvailable.mockResolvedValue(true);
  mocks.fetchCrew.mockResolvedValue(makeCrew());
  mocks.applyCrewAttack.mockResolvedValue(null);
  return { updates };
}

const createWrapper = () => ({ children }: { children: ReactNode }) => (
  <GameProvider>
    <MemoryRouter initialEntries={['/arena']} future={ROUTER_FUTURE_FLAGS}>
      {children}
    </MemoryRouter>
  </GameProvider>
);

describe('Crew Raids — câblage GameContext', () => {
  let updates: UpdateEntry[];

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(Date.UTC(2026, 0, 14, 12, 0, 0)));
    updates = setupMocks().updates;
    Object.defineProperty(window, 'localStorage', {
      value: {
        getItem: vi.fn(() => JSON.stringify({ ...hero, experience: hero.experience + 1 })),
        setItem: vi.fn(),
        removeItem: vi.fn(),
        clear: vi.fn(),
      },
      writable: true,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('expose l’état du crew via useGame et charge le crew du personnage', async () => {
    const { result } = renderHook(() => useGame(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.loading).toBe(false));
    await waitFor(() => expect(result.current.crew?.crew?.id).toBe('crew-1'));

    expect(result.current.crew?.available).toBe(true);
    expect(result.current.crew?.contributionPercent).toBe(120 / 420 * 100);
    expect(mocks.fetchCrew).toHaveBeenCalledWith('crew-1');
  });

  it('envoie les dégâts de l’attaque au pool sans modifier le cycle solo', async () => {
    const pool = makePool({ bossHp: 83700 });
    mocks.fetchCrew.mockResolvedValue(makeCrew({ pool }));
    mocks.applyCrewAttack.mockResolvedValue({
      pool: { ...pool, bossHp: 83400 },
      killed: false,
      damageDealt: 300,
    });
    const { result } = renderHook(() => useGame(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.crew?.crew?.id).toBe('crew-1'));

    await act(async () => {
      await result.current.useBossFight(false, 0, 'VOID TITAN', { bossHpLeft: 600 });
    });

    expect(mocks.applyCrewAttack).toHaveBeenCalledWith({
      crewId: 'crew-1',
      characterId: 'hero-id',
      damage: 300,
    });
    const progress = result.current.activeCharacter?.bossProgress;
    expect(progress?.attacksLeft).toBe(4);
    expect(progress?.bossHp).toBe(getBossEffectiveMaxHp(hero, 1, BOSS_ID));
    expect(progress?.bossMaxHp).toBe(getBossEffectiveMaxHp(hero, 1, BOSS_ID));
    expect(progress?.totalKills).toBe(0);
    expect(progress?.pityStacks).toBe(1);
    expect(progress?.consolationCount).toBe(1);
    expect(result.current.activeCharacter?.crewContrib).toBe(420);
    expect(result.current.activeCharacter?.essence).toBe(
      100 + getBossRewards(hero, false, hero.bossProgress!).essenceGained +
        DAILY_CONTRACTS.COLLECTION.essenceReward,
    );
  });

  it('distribue essence et bannière aux membres au kill du pool', async () => {
    const pool = makePool({ bossHp: 300 });
    mocks.fetchCrew.mockResolvedValue(makeCrew({ pool }));
    mocks.applyCrewAttack.mockResolvedValue({
      pool: { ...pool, bossHp: 0, totalKills: 1, lastKillAt: Date.now() },
      killed: true,
      damageDealt: 300,
    });
    const { result } = renderHook(() => useGame(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.crew?.crew?.id).toBe('crew-1'));

    await act(async () => {
      await result.current.useBossFight(true, 0, 'VOID TITAN', { bossHpLeft: 600 });
    });

    expect(result.current.activeCharacter?.essence).toBe(
      100 + CREW_RULES.REWARD_ESSENCE_PER_KILL / 2 + DAILY_CONTRACTS.COLLECTION.essenceReward,
    );
    expect(result.current.activeCharacter?.achievementCosmetics).toContain(CREW_RULES.REWARD_BANNER_ID);

    const mateUpdate = updates.find(
      (entry) => entry.id === 'mate-id' && typeof entry.payload.essence === 'number',
    );
    expect(mateUpdate).toBeDefined();
    expect(mateUpdate?.payload.essence).toBeGreaterThan(0);
    expect(mateUpdate?.payload.achievement_cosmetics).toContain(CREW_RULES.REWARD_BANNER_ID);
  });

  it('garde la boucle solo inchangée pour un personnage sans crew', async () => {
    const soloHero: Character = { ...hero, crewId: undefined, crewContrib: 0 };
    setupMocks(soloHero);
    (localStorage.getItem as ReturnType<typeof vi.fn>).mockReturnValue(
      JSON.stringify({ ...soloHero, experience: soloHero.experience + 1 }),
    );

    const { result } = renderHook(() => useGame(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.crew?.crew).toBeNull();

    await act(async () => {
      await result.current.useBossFight(true, 0, 'VOID TITAN', { bossHpLeft: 0 });
    });

    expect(mocks.applyCrewAttack).not.toHaveBeenCalled();
    const progress = result.current.activeCharacter?.bossProgress;
    expect(progress?.totalKills).toBe(1);
    expect(progress?.attacksLeft).toBe(4);
    expect(result.current.activeCharacter?.essence).toBe(
      130 + DAILY_CONTRACTS.COLLECTION.essenceReward,
    );
  });

  it('n’applique pas de dégâts au pool quand la table crew est absente', async () => {
    mocks.isCrewsTableAvailable.mockResolvedValue(false);
    const { result } = renderHook(() => useGame(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));
    await waitFor(() => expect(result.current.crew?.available).toBe(false));

    await act(async () => {
      await result.current.useBossFight(false, 0, 'VOID TITAN', { bossHpLeft: 700 });
    });

    expect(mocks.fetchCrew).not.toHaveBeenCalled();
    expect(mocks.applyCrewAttack).not.toHaveBeenCalled();
    expect(result.current.activeCharacter?.bossProgress?.attacksLeft).toBe(4);
  });
});
