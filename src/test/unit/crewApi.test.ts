import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CREW_RULES, CREW_EMOTES } from '../../config/crewConfig';

const { fromMock, rpcMock } = vi.hoisted(() => ({ fromMock: vi.fn(), rpcMock: vi.fn() }));

vi.mock('../../config/supabase', () => ({
  supabase: {
    from: (table: string) => fromMock(table),
    rpc: (fn: string, args: Record<string, unknown>) => rpcMock(fn, args),
  },
}));

import {
  applyCrewAttack,
  createCrew,
  fetchCrew,
  isCrewsTableAvailable,
  isMissingCrewAttackFunction,
  isMissingCrewsTable,
  isValidCrewEmote,
  joinCrew,
  leaveCrew,
} from '../../utils/crewApi';

type DbError = { code?: string; message?: string } | null;

const CREW_ROW = {
  id: 'crew-1',
  name: 'Les Téméraires',
  invite_code: 'ABC234',
  boss_hp_left: 5000,
  created_at: '2026-12-01T10:00:00.000Z',
};

const makeMemberRow = (id: string, contribution: number, lastActive: string | null = null) => ({
  id,
  name: id === 'hero' ? 'Hero' : `Member ${id}`,
  crew_contrib: contribution,
  last_active: lastActive,
});

function mockCrewSelect(row: unknown, error: DbError = null) {
  const maybeSingle = vi.fn().mockResolvedValue({ data: row, error });
  const eq = vi.fn().mockReturnValue({ maybeSingle });
  const select = vi.fn().mockReturnValue({ eq });
  return { select, eq, maybeSingle };
}

function mockMemberSelect(rows: unknown[] | null, error: DbError = null) {
  const eq = vi.fn().mockResolvedValue({ data: rows, error });
  const select = vi.fn().mockReturnValue({ eq });
  return { select, eq };
}

function mockInsert(result: { data?: unknown; error?: DbError }) {
  const single = vi.fn().mockResolvedValue(result);
  const select = vi.fn().mockReturnValue({ single });
  const insert = vi.fn().mockReturnValue({ select });
  return { insert, select, single };
}

function mockUpdate(error: DbError = null) {
  const eq = vi.fn().mockResolvedValue({ error });
  const update = vi.fn().mockReturnValue({ eq });
  return { update, eq };
}

function mockTable(overrides: Record<string, unknown> = {}) {
  return { select: vi.fn(), insert: vi.fn(), update: vi.fn(), ...overrides };
}

function setupDb(tables: { crews?: Record<string, unknown>; characters?: Record<string, unknown> }) {
  fromMock.mockImplementation((table: string) => {
    if (table === 'crews') return tables.crews ?? mockTable();
    if (table === 'characters') return tables.characters ?? mockTable();
    throw new Error(`unexpected table ${table}`);
  });
}

beforeEach(() => {
  fromMock.mockReset();
  rpcMock.mockReset();
});

describe('isMissingCrewsTable', () => {
  it('detects the missing table error codes', () => {
    expect(isMissingCrewsTable({ code: '42P01' })).toBe(true);
    expect(isMissingCrewsTable({ code: 'PGRST205' })).toBe(true);
    expect(
      isMissingCrewsTable({
        code: 'PGRST205',
        message: "Could not find the table 'public.crews' in the schema cache",
      }),
    ).toBe(true);
    expect(isMissingCrewsTable(null)).toBe(false);
    expect(isMissingCrewsTable({ code: '23505', message: 'duplicate key' })).toBe(false);
  });
});

describe('isMissingCrewAttackFunction', () => {
  it('detects a missing RPC from the error code or the message', () => {
    expect(isMissingCrewAttackFunction({ code: 'PGRST202' })).toBe(true);
    expect(isMissingCrewAttackFunction({ code: '42883' })).toBe(true);
    expect(
      isMissingCrewAttackFunction({
        code: 'PGRST202',
        message: 'Could not find the function public.apply_crew_attack in the schema cache',
      }),
    ).toBe(true);
    expect(isMissingCrewAttackFunction(null)).toBe(false);
    expect(isMissingCrewAttackFunction({ code: '40001', message: 'serialization failure' })).toBe(false);
  });
});

describe('fetchCrew', () => {
  it('maps the crew row, members, contribution and shared pool', async () => {
    const crews = mockCrewSelect(CREW_ROW);
    const characters = mockMemberSelect([
      makeMemberRow('hero', 120, '2026-12-05T10:00:00.000Z'),
      makeMemberRow('mate', 380, '2026-12-04T10:00:00.000Z'),
    ]);
    setupDb({ crews: mockTable({ select: crews.select }), characters: mockTable({ select: characters.select }) });

    const crew = await fetchCrew('crew-1');

    expect(fromMock).toHaveBeenCalledWith('crews');
    expect(crews.eq).toHaveBeenCalledWith('id', 'crew-1');
    expect(fromMock).toHaveBeenCalledWith('characters');
    expect(characters.eq).toHaveBeenCalledWith('crew_id', 'crew-1');
    expect(crew).toMatchObject({
      id: 'crew-1',
      name: 'Les Téméraires',
      inviteCode: 'ABC234',
      createdAt: Date.parse(CREW_ROW.created_at),
    });
    expect(crew?.members).toEqual([
      { id: 'hero', name: 'Hero', contribution: 120, lastActiveAt: Date.parse('2026-12-05T10:00:00.000Z') },
      { id: 'mate', name: 'Member mate', contribution: 380, lastActiveAt: Date.parse('2026-12-04T10:00:00.000Z') },
    ]);
    expect(crew?.pool).toMatchObject({ bossHp: 5000, bossMaxHp: expect.any(Number) });
  });

  it('returns null without throwing when the crews table is missing', async () => {
    const crews = mockCrewSelect(null, { code: 'PGRST205', message: 'table crews missing' });
    setupDb({ crews: mockTable({ select: crews.select }) });

    await expect(fetchCrew('crew-1')).resolves.toBeNull();
  });

  it('returns null when no crew matches the id', async () => {
    const crews = mockCrewSelect(null);
    setupDb({ crews: mockTable({ select: crews.select }) });

    await expect(fetchCrew('unknown')).resolves.toBeNull();
  });

  it('keeps the crew usable when the member projection fails', async () => {
    const crews = mockCrewSelect(CREW_ROW);
    const characters = mockMemberSelect(null, { code: '42703', message: 'crew_contrib column missing' });
    setupDb({ crews: mockTable({ select: crews.select }), characters: mockTable({ select: characters.select }) });

    const crew = await fetchCrew('crew-1');

    expect(crew?.members).toEqual([]);
  });
});

describe('isCrewsTableAvailable', () => {
  it('reports availability when a lightweight select succeeds', async () => {
    const limit = vi.fn().mockResolvedValue({ data: [], error: null });
    const select = vi.fn().mockReturnValue({ limit });
    setupDb({ crews: mockTable({ select }) });

    await expect(isCrewsTableAvailable()).resolves.toBe(true);
    expect(limit).toHaveBeenCalledWith(1);
  });

  it('reports unavailability when the table is absent', async () => {
    const limit = vi.fn().mockResolvedValue({ data: null, error: { code: '42P01' } });
    const select = vi.fn().mockReturnValue({ limit });
    setupDb({ crews: mockTable({ select }) });

    await expect(isCrewsTableAvailable()).resolves.toBe(false);
  });
});

describe('createCrew', () => {
  it('inserts a crew with a valid invite code and attaches the creator', async () => {
    const inserted = { ...CREW_ROW, invite_code: 'ABC234' };
    const crews = mockInsert({ data: inserted, error: null });
    const characters = mockUpdate();
    setupDb({ crews: mockTable({ insert: crews.insert }), characters: mockTable({ update: characters.update }) });

    const crew = await createCrew({
      name: 'Les Téméraires',
      creatorId: 'hero',
      creatorName: 'Hero',
      rng: () => 0,
    });

    expect(crew?.inviteCode).toHaveLength(CREW_RULES.INVITE_CODE_LENGTH);
    expect(crews.insert).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Les Téméraires', invite_code: expect.any(String) }),
    );
    expect(characters.update).toHaveBeenCalledWith({ crew_id: 'crew-1' });
    expect(characters.eq).toHaveBeenCalledWith('id', 'hero');
    expect(crew?.members).toEqual([
      { id: 'hero', name: 'Hero', contribution: 0, lastActiveAt: expect.any(Number) },
    ]);
  });

  it('retries with a fresh code on a unique violation', async () => {
    const first = mockInsert({ data: null, error: { code: '23505', message: 'duplicate invite_code' } });
    const second = mockInsert({ data: CREW_ROW, error: null });
    const insert = vi
      .fn()
      .mockReturnValueOnce(first.insert())
      .mockReturnValueOnce(second.insert());
    const characters = mockUpdate();
    setupDb({ crews: mockTable({ insert }), characters: mockTable({ update: characters.update }) });

    const crew = await createCrew({
      name: 'Les Téméraires',
      creatorId: 'hero',
      creatorName: 'Hero',
      rng: () => 0,
    });

    expect(crew?.id).toBe('crew-1');
    expect(insert).toHaveBeenCalledTimes(2);
  });

  it('returns null when the crews table is missing', async () => {
    const crews = mockInsert({ data: null, error: { code: 'PGRST205', message: 'table crews missing' } });
    setupDb({ crews: mockTable({ insert: crews.insert }) });

    await expect(
      createCrew({ name: 'Crew', creatorId: 'hero', creatorName: 'Hero' }),
    ).resolves.toBeNull();
  });

  it('returns null when the creator membership cannot be persisted', async () => {
    const crews = mockInsert({ data: CREW_ROW, error: null });
    const characters = mockUpdate({ code: '42703', message: 'crew_id column missing' });
    setupDb({ crews: mockTable({ insert: crews.insert }), characters: mockTable({ update: characters.update }) });

    await expect(
      createCrew({ name: 'Crew', creatorId: 'hero', creatorName: 'Hero' }),
    ).resolves.toBeNull();
  });
});

describe('joinCrew', () => {
  it('normalizes the code, resets contribution and adds the joiner', async () => {
    const crews = mockCrewSelect(CREW_ROW);
    const characters = mockUpdate();
    setupDb({
      crews: mockTable({ select: crews.select }),
      characters: mockTable({ update: characters.update }),
    });

    const crew = await joinCrew({ code: ' abc234 ', characterId: 'hero', characterName: 'Hero' });

    expect(crews.eq).toHaveBeenCalledWith('invite_code', 'ABC234');
    expect(characters.update).toHaveBeenCalledWith({ crew_id: 'crew-1' });
    expect(crew?.members).toEqual([{ id: 'hero', name: 'Hero', contribution: 0, lastActiveAt: expect.any(Number) }]);
  });

  it('keeps the joining contribution instead of punishing the member', async () => {
    const crews = mockCrewSelect(CREW_ROW);
    const characters = mockUpdate();
    setupDb({
      crews: mockTable({ select: crews.select }),
      characters: mockTable({ update: characters.update }),
    });

    const crew = await joinCrew({
      code: 'ABC234',
      characterId: 'hero',
      characterName: 'Hero',
      contribution: 42,
    });

    expect(characters.update).toHaveBeenCalledWith({ crew_id: 'crew-1' });
    expect(crew?.members[0]?.contribution).toBe(42);
  });

  it('does not touch the database for an invalid invite code', async () => {
    setupDb({});

    await expect(
      joinCrew({ code: 'BAD!', characterId: 'hero', characterName: 'Hero' }),
    ).resolves.toBeNull();
    expect(fromMock).not.toHaveBeenCalled();
  });

  it('refuses to join a full crew', async () => {
    const fullRow = { ...CREW_ROW, invite_code: 'ABC234' };
    const memberRows = Array.from({ length: CREW_RULES.MAX_SIZE }, (_, i) =>
      makeMemberRow(`m${i}`, 10),
    );
    const crews = mockCrewSelect(fullRow);
    const characters = mockMemberSelect(memberRows);
    setupDb({ crews: mockTable({ select: crews.select }), characters: mockTable({ select: characters.select }) });

    await expect(
      joinCrew({ code: 'ABC234', characterId: 'hero', characterName: 'Hero' }),
    ).resolves.toBeNull();
  });

  it('returns null when the crews table is missing', async () => {
    const crews = mockCrewSelect(null, { code: '42P01', message: 'relation crews does not exist' });
    setupDb({ crews: mockTable({ select: crews.select }) });

    await expect(
      joinCrew({ code: 'ABC234', characterId: 'hero', characterName: 'Hero' }),
    ).resolves.toBeNull();
  });
});

describe('leaveCrew', () => {
  it('clears membership and resets the contribution', async () => {
    const characters = mockUpdate();
    setupDb({ characters: mockTable({ update: characters.update }) });

    await expect(leaveCrew('hero')).resolves.toBe(true);

    expect(characters.update).toHaveBeenCalledWith({ crew_id: null, crew_contrib: 0 });
    expect(characters.eq).toHaveBeenCalledWith('id', 'hero');
  });

  it('returns false on a missing column or table', async () => {
    const characters = mockUpdate({ code: '42703', message: 'crew_id column missing' });
    setupDb({ characters: mockTable({ update: characters.update }) });

    await expect(leaveCrew('hero')).resolves.toBe(false);
  });
});

describe('applyCrewAttack', () => {
  function mockAttackSetup(options: { bossHp?: number; contrib?: number; lastActive?: string } = {}) {
    const row = { ...CREW_ROW, boss_hp_left: options.bossHp ?? 5000 };
    const crewsSelect = mockCrewSelect(row);
    const memberSelect = mockMemberSelect([
      makeMemberRow('hero', options.contrib ?? 100, options.lastActive ?? '2026-12-07T10:00:00.000Z'),
    ]);
    const crewsUpdate = mockUpdate();
    const charactersUpdate = mockUpdate();
    setupDb({
      crews: mockTable({ select: crewsSelect.select, update: crewsUpdate.update }),
      characters: mockTable({ select: memberSelect.select, update: charactersUpdate.update }),
    });
    return { crewsUpdate, charactersUpdate };
  }

  it('applies damage through the atomic RPC without rewriting the pool', async () => {
    const { crewsUpdate, charactersUpdate } = mockAttackSetup({ bossHp: 5000, contrib: 100 });
    rpcMock.mockResolvedValue({
      data: [{ boss_hp_left: 4750, damage_dealt: 250, killed: false }],
      error: null,
    });

    const result = await applyCrewAttack({ crewId: 'crew-1', characterId: 'hero', damage: 250, now: 1000 });

    expect(rpcMock).toHaveBeenCalledWith('apply_crew_attack', {
      p_crew_id: 'crew-1',
      p_character_id: 'hero',
      p_damage: 250,
    });
    expect(result?.damageDealt).toBe(250);
    expect(result?.killed).toBe(false);
    expect(result?.pool.bossHp).toBe(4750);
    expect(crewsUpdate.update).not.toHaveBeenCalled();
    expect(charactersUpdate.update).not.toHaveBeenCalled();
  });

  it('trusts the server verdict when concurrent attacks already consumed the pool', async () => {
    mockAttackSetup({ bossHp: 5000 });
    rpcMock.mockResolvedValue({
      data: [{ boss_hp_left: 0, damage_dealt: 800, killed: true }],
      error: null,
    });

    const result = await applyCrewAttack({ crewId: 'crew-1', characterId: 'hero', damage: 999, now: 2000 });

    expect(result?.damageDealt).toBe(800);
    expect(result?.killed).toBe(true);
    expect(result?.pool.bossHp).toBe(0);
    expect(result?.pool.totalKills).toBe(1);
    expect(result?.pool.lastKillAt).toBe(2000);
  });

  it('ignores the stale local estimate in favor of the capped server damage', async () => {
    mockAttackSetup({ bossHp: 100 });
    rpcMock.mockResolvedValue({
      data: [{ boss_hp_left: 0, damage_dealt: 100, killed: true }],
      error: null,
    });

    const result = await applyCrewAttack({ crewId: 'crew-1', characterId: 'hero', damage: 999, now: 2000 });

    expect(result?.damageDealt).toBe(100);
    expect(rpcMock).toHaveBeenCalledWith(
      'apply_crew_attack',
      expect.objectContaining({ p_damage: 999 }),
    );
  });

  it('returns null when the RPC fails', async () => {
    const { crewsUpdate, charactersUpdate } = mockAttackSetup();
    rpcMock.mockResolvedValue({ data: null, error: { code: '40001', message: 'serialization failure' } });

    await expect(
      applyCrewAttack({ crewId: 'crew-1', characterId: 'hero', damage: 50, now: 1000 }),
    ).resolves.toBeNull();
    expect(crewsUpdate.update).not.toHaveBeenCalled();
    expect(charactersUpdate.update).not.toHaveBeenCalled();
  });

  it('falls back to the legacy writes while the migration is not applied', async () => {
    const { crewsUpdate, charactersUpdate } = mockAttackSetup({ bossHp: 5000, contrib: 100 });
    rpcMock.mockResolvedValue({
      data: null,
      error: { code: 'PGRST202', message: 'Could not find the function public.apply_crew_attack' },
    });

    const result = await applyCrewAttack({ crewId: 'crew-1', characterId: 'hero', damage: 250, now: 1000 });

    expect(result?.damageDealt).toBe(250);
    expect(crewsUpdate.update).toHaveBeenCalledWith({ boss_hp_left: 4750 });
    expect(charactersUpdate.update).toHaveBeenCalledWith(
      expect.objectContaining({ crew_contrib: 350 }),
    );
  });

  it('freezes attacks on an empty or inactive pool before calling the RPC', async () => {
    const { crewsUpdate } = mockAttackSetup({ bossHp: 0 });
    await expect(
      applyCrewAttack({ crewId: 'crew-1', characterId: 'hero', damage: 50, now: 1000 }),
    ).resolves.toBeNull();
    expect(crewsUpdate.update).not.toHaveBeenCalled();

    const old = Date.now() - CREW_RULES.INACTIVE_DAYS * 24 * 60 * 60 * 1000 - 1000;
    const inactive = mockAttackSetup({ bossHp: 5000, lastActive: new Date(old).toISOString() });
    await expect(
      applyCrewAttack({ crewId: 'crew-1', characterId: 'hero', damage: 50, now: Date.now() }),
    ).resolves.toBeNull();
    expect(inactive.crewsUpdate.update).not.toHaveBeenCalled();
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('returns null when the table is absent', async () => {
    const crews = mockCrewSelect(null, { code: 'PGRST205', message: 'table crews missing' });
    setupDb({ crews: mockTable({ select: crews.select }) });

    await expect(
      applyCrewAttack({ crewId: 'crew-1', characterId: 'hero', damage: 50 }),
    ).resolves.toBeNull();
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('accepts only predefined emotes', () => {
    expect(isValidCrewEmote(CREW_EMOTES.GG)).toBe(true);
    expect(isValidCrewEmote('free text')).toBe(false);
    expect(isValidCrewEmote('')).toBe(false);
  });
});
