import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ReactNode } from 'react';
import { renderHook, act, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { GameProvider, useGame } from '../../context/GameContext';
import type { Character } from '../../types/Character';
import { characterToSupabaseRow } from '../utils/supabaseMock';
import { ROUTER_FUTURE_FLAGS } from '../utils/router';
import { BOSS_ID } from '../../data/bossAssets';
import { DAILY_CONTRACTS } from '../../data/dailyContracts';
import { CREW_RULES } from '../../config/crewConfig';
import type { Crew } from '../../utils/crewUtils';
import { joinCrew } from '../../utils/crewApi';
import { getBossEffectiveMaxHp, type BossProgress } from '../../utils/bossUtils';

const mocks = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));

vi.mock('../../config/supabase', () => ({
  supabase: {
    from: (table: string) => mocks.from(table),
    rpc: (fn: string, args: Record<string, unknown>) => mocks.rpc(fn, args),
  },
  CharacterRow: {},
}));

vi.mock('../../hooks/useOnlineStatus', () => ({
  useOnlineStatus: () => true,
}));

type Row = Record<string, unknown>;

interface DbError {
  code?: string;
  message?: string;
}

interface DbResult {
  data: unknown;
  error: DbError | null;
}

class FakeQuery implements PromiseLike<DbResult> {
  private filters: Array<{ column: string; values: unknown[] }> = [];
  private mode: 'many' | 'single' | 'maybeSingle' = 'many';
  private operation: 'select' | 'insert' | 'update' = 'select';
  private payload: Row | null = null;
  private inserted: Row | null = null;
  private maxRows: number | null = null;

  constructor(private readonly db: FakeSupabase, private readonly table: string) {}

  select(): this {
    return this;
  }

  insert(row: Row): this {
    this.operation = 'insert';
    this.inserted = row;
    return this;
  }

  update(payload: Row): this {
    this.operation = 'update';
    this.payload = payload;
    return this;
  }

  eq(column: string, value: unknown): this {
    this.filters.push({ column, values: [value] });
    return this;
  }

  in(column: string, values: unknown[]): this {
    this.filters.push({ column, values });
    return this;
  }

  limit(count: number): this {
    this.maxRows = count;
    return this;
  }

  single(): Promise<DbResult> {
    this.mode = 'single';
    return this.execute();
  }

  maybeSingle(): Promise<DbResult> {
    this.mode = 'maybeSingle';
    return this.execute();
  }

  then<TResult1 = DbResult, TResult2 = never>(
    onfulfilled?: ((value: DbResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }

  private async execute(): Promise<DbResult> {
    if (this.operation === 'insert') {
      const rows = this.db.table(this.table);
      const row: Row = { id: `${this.table}-${rows.length + 1}`, ...this.inserted };
      rows.push(row);
      return { data: this.mode === 'many' ? [row] : row, error: null };
    }
    const rows = this.db
      .table(this.table)
      .filter((row) => this.filters.every((filter) => filter.values.includes(row[filter.column])));
    if (this.operation === 'update') {
      for (const row of rows) {
        if (this.payload) Object.assign(row, this.payload);
      }
      return { data: null, error: null };
    }
    const limited = this.maxRows === null ? rows : rows.slice(0, this.maxRows);
    if (this.mode === 'single') {
      return limited.length === 1
        ? { data: limited[0], error: null }
        : { data: null, error: { code: 'PGRST116', message: 'no rows' } };
    }
    if (this.mode === 'maybeSingle') {
      return { data: limited[0] ?? null, error: null };
    }
    return { data: limited, error: null };
  }
}

class FakeSupabase {
  readonly tables: Record<string, Row[]> = { characters: [], crews: [] };

  table(name: string): Row[] {
    if (!this.tables[name]) this.tables[name] = [];
    return this.tables[name];
  }

  from(table: string): FakeQuery {
    return new FakeQuery(this, table);
  }

  async rpc(fn: string, args: Record<string, unknown>): Promise<DbResult> {
    if (fn !== 'apply_crew_attack') {
      return { data: null, error: { code: '42883', message: `unknown function ${fn}` } };
    }
    const crew = this.table('crews').find((row) => row.id === args.p_crew_id);
    const character = this.table('characters').find((row) => row.id === args.p_character_id);
    if (!crew || !character) return { data: null, error: null };
    const hp = Number(crew.boss_hp_left ?? 0);
    const requested = Math.max(0, Math.floor(Number(args.p_damage ?? 0)));
    const damage = Math.min(hp, requested);
    const killed = hp > 0 && hp - damage === 0;
    crew.boss_hp_left = hp - damage;
    character.crew_contrib = Number(character.crew_contrib ?? 0) + damage;
    character.last_active = new Date().toISOString();
    return {
      data: [{ boss_hp_left: crew.boss_hp_left, damage_dealt: damage, killed }],
      error: null,
    };
  }
}

const NOW = Date.now();

const makeHero = (overrides: Partial<Character> = {}): Character => ({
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
  lastFightReset: NOW,
  essence: 100,
  ...overrides,
});

const makeBossProgress = (hero: Character): BossProgress => {
  const bossHp = getBossEffectiveMaxHp(hero, 0, BOSS_ID);
  return {
    bossId: BOSS_ID,
    attacksLeft: 5,
    lastAttackReset: NOW,
    bossHp,
    bossMaxHp: bossHp,
    bossLevel: hero.level + 2,
    totalKills: 0,
    firstEncounterAt: NOW,
    pityStacks: 0,
    consolationCount: 0,
  };
};

const crewRow = (overrides: Row = {}): Row => ({
  id: 'crew-1',
  name: 'Les Téméraires',
  invite_code: 'ABC234',
  boss_hp_left: 600,
  created_at: new Date(NOW).toISOString(),
  ...overrides,
});

const memberRow = (id: string, contribution: number, overrides: Row = {}): Row => ({
  id,
  name: id === 'hero-id' ? 'Hero' : 'Mate',
  essence: id === 'hero-id' ? 100 : 50,
  crew_id: 'crew-1',
  crew_contrib: contribution,
  last_active: new Date(NOW).toISOString(),
  achievement_cosmetics: [],
  ...overrides,
});

const heroRow = (character: Character, lastActive: string): Row => ({
  ...characterToSupabaseRow(character),
  essence: character.essence ?? 0,
  crew_id: character.crewId ?? null,
  crew_contrib: character.crewContrib ?? 0,
  last_active: lastActive,
  achievement_cosmetics: [],
});

interface SetupOptions {
  character?: Character;
  crew?: Row | null;
  members?: Row[];
  lastActive?: string;
}

let localCharacter: Character | null = null;

function setup(options: SetupOptions = {}): FakeSupabase {
  vi.clearAllMocks();
  const db = new FakeSupabase();
  const character = options.character ?? makeHero();
  const lastActive = options.lastActive ?? new Date(NOW).toISOString();
  localCharacter = { ...character, experience: (character.experience ?? 0) + 1 };
  db.table('characters').push(heroRow(character, lastActive));
  const crew = options.crew === undefined ? crewRow() : options.crew;
  if (crew) {
    db.table('crews').push(crew);
    for (const member of options.members ?? []) db.table('characters').push(member);
  }
  mocks.from.mockImplementation((table: string) => db.from(table));
  mocks.rpc.mockImplementation((fn: string, args: Record<string, unknown>) => db.rpc(fn, args));
  return db;
}

const createWrapper = () => ({ children }: { children: ReactNode }) => (
  <GameProvider>
    <MemoryRouter initialEntries={['/arena']} future={ROUTER_FUTURE_FLAGS}>
      {children}
    </MemoryRouter>
  </GameProvider>
);

describe('Crew Raids — flux complet', () => {
  beforeEach(() => {
    localCharacter = null;
    Object.defineProperty(window, 'localStorage', {
      value: {
        getItem: vi.fn(() => (localCharacter ? JSON.stringify(localCharacter) : null)),
        setItem: vi.fn(),
        removeItem: vi.fn(),
        clear: vi.fn(),
      },
      writable: true,
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('crée un crew et rattache le créateur', async () => {
    const db = setup({ crew: null });
    const { result } = renderHook(() => useGame(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));
    await waitFor(() => expect(result.current.crew?.available).toBe(true));

    const created: { crew: Crew | null } = { crew: null };
    await act(async () => {
      created.crew = await result.current.crew.create('Les Téméraires');
    });

    expect(created.crew?.inviteCode).toHaveLength(CREW_RULES.INVITE_CODE_LENGTH);
    expect(result.current.crew?.crew?.id).toBe(created.crew?.id);
    expect(result.current.activeCharacter?.crewId).toBe(created.crew?.id);
    expect(result.current.activeCharacter?.crewContrib).toBe(0);
    const hero = db.table('characters').find((row) => row.id === 'hero-id');
    expect(hero?.crew_id).toBe(created.crew?.id);
  });

  it('rejoint un crew par code d’invitation normalisé', async () => {
    setup({ members: [memberRow('mate-id', 300)] });
    const { result } = renderHook(() => useGame(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));
    await waitFor(() => expect(result.current.crew?.available).toBe(true));

    const joined: { crew: Crew | null } = { crew: null };
    await act(async () => {
      joined.crew = await result.current.crew.join(' abc234 ');
    });

    expect(joined.crew?.id).toBe('crew-1');
    expect(joined.crew?.members.map((member) => member.id)).toContain('hero-id');
    expect(result.current.crew?.crew?.id).toBe('crew-1');
    expect(result.current.activeCharacter?.crewId).toBe('crew-1');
  });

  it('refuse les invitations invalides, inconnues ou d’un crew complet', async () => {
    const fullCrew = Array.from({ length: CREW_RULES.MAX_SIZE }, (_, index) =>
      memberRow(`mate-${index}`, 10),
    );
    setup({ members: fullCrew });
    const { result } = renderHook(() => useGame(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));
    await waitFor(() => expect(result.current.crew?.available).toBe(true));

    let invalid: Crew | null = null;
    await act(async () => {
      invalid = await result.current.crew.join('BAD!');
    });
    expect(invalid).toBeNull();
    expect(result.current.activeCharacter?.crewId).toBeFalsy();

    await expect(
      joinCrew({ code: 'ZZZZZZ', characterId: 'rookie', characterName: 'Rookie' }),
    ).resolves.toBeNull();
    await expect(
      joinCrew({ code: 'ABC234', characterId: 'rookie', characterName: 'Rookie' }),
    ).resolves.toBeNull();
  });

  it('quitte le crew en remettant la contribution à zéro', async () => {
    const db = setup({
      character: makeHero({ crewId: 'crew-1', crewContrib: 120 }),
      members: [memberRow('mate-id', 300)],
    });
    const { result } = renderHook(() => useGame(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));
    await waitFor(() => expect(result.current.crew?.crew?.id).toBe('crew-1'));

    let left = false;
    await act(async () => {
      left = await result.current.crew.leave();
    });

    expect(left).toBe(true);
    expect(result.current.crew?.crew).toBeNull();
    expect(result.current.activeCharacter?.crewId).toBeFalsy();
    expect(result.current.activeCharacter?.crewContrib).toBe(0);
    const hero = db.table('characters').find((row) => row.id === 'hero-id');
    expect(hero?.crew_id).toBeNull();
    expect(hero?.crew_contrib).toBe(0);
    const mate = db.table('characters').find((row) => row.id === 'mate-id');
    expect(mate?.crew_contrib).toBe(300);
  });

  it('décrémente le pool partagé et crédite la contribution sans casser le cycle solo', async () => {
    const hero = makeHero({
      crewId: 'crew-1',
      crewContrib: 120,
      bossProgress: makeBossProgress(makeHero()),
    });
    const db = setup({ character: hero, members: [memberRow('mate-id', 300)] });
    const { result } = renderHook(() => useGame(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));
    await waitFor(() => expect(result.current.crew?.crew?.id).toBe('crew-1'));
    const bossHp = result.current.activeCharacter?.bossProgress?.bossHp ?? 0;

    await act(async () => {
      await result.current.useBossFight(false, 0, 'VOID TITAN', { bossHpLeft: bossHp - 300 });
    });

    expect(mocks.rpc).toHaveBeenCalledWith('apply_crew_attack', {
      p_crew_id: 'crew-1',
      p_character_id: 'hero-id',
      p_damage: 300,
    });
    expect(result.current.crew?.crew?.pool.bossHp).toBe(300);
    expect(result.current.activeCharacter?.crewContrib).toBe(420);
    const crew = db.table('crews').find((row) => row.id === 'crew-1');
    expect(crew?.boss_hp_left).toBe(300);
    const progress = result.current.activeCharacter?.bossProgress;
    expect(progress?.attacksLeft).toBe(4);
    expect(progress?.pityStacks).toBe(1);
    // Les dégâts persistent entre tentatives (#2107) : le cycle solo repart
    // des PV restants après l'attaque crew, pas à pleine vie (borné à 0).
    expect(progress?.bossHp).toBe(Math.max(0, bossHp - 300));
    expect(progress?.totalKills).toBe(0);
  });

  it('partage essence et bannière entre les membres au kill du pool', async () => {
    const hero = makeHero({
      crewId: 'crew-1',
      crewContrib: 120,
      bossProgress: makeBossProgress(makeHero()),
    });
    const bossHp = makeBossProgress(makeHero()).bossHp;
    const db = setup({
      character: hero,
      crew: crewRow({ boss_hp_left: bossHp - 1 }),
      members: [memberRow('mate-id', 300)],
    });
    const { result } = renderHook(() => useGame(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));
    await waitFor(() => expect(result.current.crew?.crew?.id).toBe('crew-1'));

    await act(async () => {
      await result.current.useBossFight(true, 0, 'VOID TITAN', { bossHpLeft: 0 });
    });

    const shared = Math.floor(CREW_RULES.REWARD_ESSENCE_PER_KILL / 2);
    expect(result.current.activeCharacter?.essence).toBe(
      100 + shared + DAILY_CONTRACTS.COLLECTION.essenceReward,
    );
    expect(result.current.activeCharacter?.achievementCosmetics).toContain(
      CREW_RULES.REWARD_BANNER_ID,
    );
    expect(result.current.activeCharacter?.bossProgress?.totalKills).toBe(1);
    const mate = db.table('characters').find((row) => row.id === 'mate-id');
    expect(mate?.essence).toBe(50 + shared);
    expect(mate?.achievement_cosmetics).toContain(CREW_RULES.REWARD_BANNER_ID);
  });

  it('gèle un crew inactif sans punir les contributions ni le cycle solo', async () => {
    const inactive = new Date(
      NOW - (CREW_RULES.INACTIVE_DAYS + 1) * 24 * 60 * 60 * 1000,
    ).toISOString();
    const hero = makeHero({
      crewId: 'crew-1',
      crewContrib: 120,
      bossProgress: makeBossProgress(makeHero()),
    });
    setup({
      character: hero,
      members: [memberRow('mate-id', 300, { last_active: inactive })],
      lastActive: inactive,
    });
    const { result } = renderHook(() => useGame(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));
    await waitFor(() => expect(result.current.crew?.crew?.id).toBe('crew-1'));
    expect(result.current.crew?.isFrozen).toBe(true);
    const bossHp = result.current.activeCharacter?.bossProgress?.bossHp ?? 0;

    await act(async () => {
      await result.current.useBossFight(false, 0, 'VOID TITAN', { bossHpLeft: bossHp - 100 });
    });

    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(result.current.crew?.crew?.pool.bossHp).toBe(600);
    expect(result.current.activeCharacter?.crewContrib).toBe(120);
    const progress = result.current.activeCharacter?.bossProgress;
    expect(progress?.attacksLeft).toBe(4);
    expect(progress?.pityStacks).toBe(1);
  });
});
