import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { CREW_EMOTES } from '../../config/crewConfig';
import type { Crew, CrewMember, CrewPool } from '../../utils/crewUtils';
import type { Character } from '../../types/Character';

const mocks = vi.hoisted(() => ({
  useGame: vi.fn(),
  isCrewsTableAvailable: vi.fn(),
  fetchCrew: vi.fn(),
  createCrew: vi.fn(),
  joinCrew: vi.fn(),
  leaveCrew: vi.fn(),
  applyCrewAttack: vi.fn(),
}));

vi.mock('../../context/GameContext', () => ({ useGame: mocks.useGame }));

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

import { useCrew } from '../../hooks/useCrew';

const makeCharacter = (overrides: Partial<Character> = {}): Character => ({
  id: 'hero',
  seed: 'seed-test',
  name: 'Hero',
  gender: 'male',
  level: 5,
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
  lastFightReset: Date.now(),
  essence: 100,
  ...overrides,
});

const makePool = (overrides: Partial<CrewPool> = {}): CrewPool => ({
  bossId: 'void_titan',
  bossMaxHp: 5000,
  bossHp: 5000,
  totalKills: 0,
  lastActivityAt: Date.now(),
  ...overrides,
});

const makeMember = (overrides: Partial<CrewMember> = {}): CrewMember => ({
  id: 'hero',
  name: 'Hero',
  contribution: 100,
  lastActiveAt: Date.now(),
  ...overrides,
});

const makeCrew = (overrides: Partial<Crew> = {}): Crew => ({
  id: 'crew-1',
  name: 'Les Téméraires',
  inviteCode: 'ABC234',
  members: [makeMember(), makeMember({ id: 'mate', name: 'Mate', contribution: 300 })],
  pool: makePool(),
  createdAt: Date.now() - 1000,
  ...overrides,
});

describe('useCrew', () => {
  const setCharacter = vi.fn();
  const syncCharacterToBackend = vi.fn().mockResolvedValue(undefined);

  const mockGame = (character: Character | null) => {
    mocks.useGame.mockReturnValue({ activeCharacter: character, setCharacter, syncCharacterToBackend });
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockGame(makeCharacter());
    mocks.isCrewsTableAvailable.mockResolvedValue(true);
    mocks.fetchCrew.mockResolvedValue(null);
    mocks.createCrew.mockResolvedValue(null);
    mocks.joinCrew.mockResolvedValue(null);
    mocks.leaveCrew.mockResolvedValue(false);
    mocks.applyCrewAttack.mockResolvedValue(null);
  });

  it('starts without a crew and exposes safe defaults', async () => {
    const { result } = renderHook(() => useCrew());

    expect(result.current.crew).toBeNull();
    expect(result.current.isFrozen).toBe(false);
    expect(result.current.contributionPercent).toBe(0);
    expect(result.current.lastEmote).toBeNull();
    await waitFor(() => expect(result.current.available).toBe(true));
  });

  it('loads the crew linked to the active character on mount', async () => {
    const crew = makeCrew();
    mockGame(makeCharacter({ crewId: 'crew-1', crewContrib: 100 }));
    mocks.fetchCrew.mockResolvedValue(crew);

    const { result } = renderHook(() => useCrew());

    await waitFor(() => expect(result.current.crew).toEqual(crew));
    expect(mocks.fetchCrew).toHaveBeenCalledWith('crew-1');
    expect(result.current.contributionPercent).toBe(25);
  });

  it('disables crew actions when the crews table is absent', async () => {
    mocks.isCrewsTableAvailable.mockResolvedValue(false);
    const { result } = renderHook(() => useCrew());
    await waitFor(() => expect(result.current.available).toBe(false));

    let created: Crew | null = makeCrew();
    let joined: Crew | null = makeCrew();
    await act(async () => {
      created = await result.current.create('Crew');
      joined = await result.current.join('ABC234');
    });

    expect(created).toBeNull();
    expect(joined).toBeNull();
    expect(mocks.createCrew).not.toHaveBeenCalled();
    expect(mocks.joinCrew).not.toHaveBeenCalled();
  });

  it('does not load or mutate anything without an active character', async () => {
    mockGame(null);
    const { result } = renderHook(() => useCrew());
    await waitFor(() => expect(result.current.available).toBe(true));

    let created: Crew | null = makeCrew();
    await act(async () => {
      created = await result.current.create('Crew');
    });

    expect(created).toBeNull();
    expect(mocks.createCrew).not.toHaveBeenCalled();
  });

  it('creates a crew and persists membership locally', async () => {
    const crew = makeCrew();
    mocks.createCrew.mockResolvedValue(crew);
    const { result } = renderHook(() => useCrew());
    await waitFor(() => expect(result.current.available).toBe(true));

    let created: Crew | null = null;
    await act(async () => {
      created = await result.current.create('Les Téméraires');
    });

    expect(created).toEqual(crew);
    expect(mocks.createCrew).toHaveBeenCalledWith({
      name: 'Les Téméraires',
      creatorId: 'hero',
      creatorName: 'Hero',
    });
    expect(result.current.crew).toEqual(crew);
    const persisted = setCharacter.mock.calls[setCharacter.mock.calls.length - 1][0] as Character;
    expect(persisted.crewId).toBe('crew-1');
    expect(persisted.crewContrib).toBe(0);
    expect(syncCharacterToBackend).toHaveBeenCalledWith(persisted);
  });

  it('joins a crew without punishing the local contribution', async () => {
    const crew = makeCrew();
    mocks.joinCrew.mockResolvedValue(crew);
    mockGame(makeCharacter({ crewContrib: 999 }));
    const { result } = renderHook(() => useCrew());
    await waitFor(() => expect(result.current.available).toBe(true));

    let joined: Crew | null = null;
    await act(async () => {
      joined = await result.current.join(' abc234 ');
    });

    expect(joined).toEqual(crew);
    expect(mocks.joinCrew).toHaveBeenCalledWith({
      code: ' abc234 ',
      characterId: 'hero',
      characterName: 'Hero',
      contribution: 999,
    });
    const persisted = setCharacter.mock.calls[setCharacter.mock.calls.length - 1][0] as Character;
    expect(persisted.crewContrib).toBe(999);
  });

  it('leaves a crew with a contribution reset and no other member punishment', async () => {
    const crew = makeCrew();
    mocks.fetchCrew.mockResolvedValue(crew);
    mocks.leaveCrew.mockResolvedValue(true);
    mockGame(makeCharacter({ crewId: 'crew-1', crewContrib: 100 }));
    const { result } = renderHook(() => useCrew());
    await waitFor(() => expect(result.current.crew).toEqual(crew));

    let left = false;
    await act(async () => {
      left = await result.current.leave();
    });

    expect(left).toBe(true);
    expect(mocks.leaveCrew).toHaveBeenCalledWith('hero');
    expect(result.current.crew).toBeNull();
    const persisted = setCharacter.mock.calls[setCharacter.mock.calls.length - 1][0] as Character;
    expect(persisted.crewId).toBeUndefined();
    expect(persisted.crewContrib).toBe(0);
    expect(crew.members.find((member) => member.id === 'mate')?.contribution).toBe(300);
  });

  it('refuses to leave without a joined crew', async () => {
    const { result } = renderHook(() => useCrew());
    await waitFor(() => expect(result.current.available).toBe(true));

    let left = true;
    await act(async () => {
      left = await result.current.leave();
    });

    expect(left).toBe(false);
    expect(mocks.leaveCrew).not.toHaveBeenCalled();
  });

  it('reports a frozen pool without freezing or resetting contributions', async () => {
    const crew = makeCrew({
      pool: makePool({ bossHp: 0 }),
      members: [
        makeMember({ contribution: 120 }),
        makeMember({ id: 'mate', name: 'Mate', contribution: 480 }),
      ],
    });
    mocks.fetchCrew.mockResolvedValue(crew);
    mockGame(makeCharacter({ crewId: 'crew-1', crewContrib: 120 }));
    const { result } = renderHook(() => useCrew());
    await waitFor(() => expect(result.current.crew).toEqual(crew));

    expect(result.current.isFrozen).toBe(true);
    expect(result.current.contributionPercent).toBe(20);
    expect(result.current.crew?.members[1]?.contribution).toBe(480);
  });

  it('applies an attack optimistically to the pool and the local contribution', async () => {
    const crew = makeCrew();
    mocks.fetchCrew.mockResolvedValue(crew);
    mocks.applyCrewAttack.mockResolvedValue({
      pool: makePool({ bossHp: 4700 }),
      killed: false,
      damageDealt: 300,
    });
    mockGame(makeCharacter({ crewId: 'crew-1', crewContrib: 100 }));
    const { result } = renderHook(() => useCrew());
    await waitFor(() => expect(result.current.crew).toEqual(crew));

    let damage = 0;
    await act(async () => {
      damage = (await result.current.attack(300))?.damageDealt ?? 0;
    });

    expect(damage).toBe(300);
    expect(result.current.crew?.pool.bossHp).toBe(4700);
    expect(result.current.crew?.members[0]?.contribution).toBe(400);
    const persisted = setCharacter.mock.calls[setCharacter.mock.calls.length - 1][0] as Character;
    expect(persisted.crewContrib).toBe(400);
  });

  it('does not attack a frozen pool', async () => {
    const crew = makeCrew({ pool: makePool({ bossHp: 0 }) });
    mocks.fetchCrew.mockResolvedValue(crew);
    mockGame(makeCharacter({ crewId: 'crew-1' }));
    const { result } = renderHook(() => useCrew());
    await waitFor(() => expect(result.current.crew).toEqual(crew));

    let damage: number | undefined = 1;
    await act(async () => {
      damage = (await result.current.attack(100))?.damageDealt;
    });

    expect(damage).toBeUndefined();
    expect(mocks.applyCrewAttack).not.toHaveBeenCalled();
  });

  it('shares the invite code through the clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const crew = makeCrew();
    mocks.fetchCrew.mockResolvedValue(crew);
    mockGame(makeCharacter({ crewId: 'crew-1' }));
    const { result } = renderHook(() => useCrew());
    await waitFor(() => expect(result.current.crew).toEqual(crew));

    let shared = false;
    await act(async () => {
      shared = await result.current.shareCode();
    });

    expect(shared).toBe(true);
    expect(writeText).toHaveBeenCalledWith('ABC234');
    vi.unstubAllGlobals();
  });

  it('does not share a code without a crew', async () => {
    const { result } = renderHook(() => useCrew());
    await waitFor(() => expect(result.current.available).toBe(true));

    let shared = true;
    await act(async () => {
      shared = await result.current.shareCode();
    });

    expect(shared).toBe(false);
  });

  it('accepts only predefined emotes', async () => {
    const crew = makeCrew();
    mocks.fetchCrew.mockResolvedValue(crew);
    mockGame(makeCharacter({ crewId: 'crew-1' }));
    const { result } = renderHook(() => useCrew());
    await waitFor(() => expect(result.current.crew).toEqual(crew));

    let sent = false;
    let freeTextSent = true;
    act(() => {
      sent = result.current.sendEmote(CREW_EMOTES.GG);
      freeTextSent = result.current.sendEmote('free text');
    });

    expect(sent).toBe(true);
    expect(freeTextSent).toBe(false);
    expect(result.current.lastEmote).toBe(CREW_EMOTES.GG);
  });

  it('keeps the handlers stable across rerenders', async () => {
    const { result, rerender } = renderHook(() => useCrew());
    await waitFor(() => expect(result.current.available).toBe(true));
    const create = result.current.create;
    const join = result.current.join;
    const leave = result.current.leave;

    rerender();

    expect(result.current.create).toBe(create);
    expect(result.current.join).toBe(join);
    expect(result.current.leave).toBe(leave);
  });
});
