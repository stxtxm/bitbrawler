import { supabase } from '../config/supabase';
import { CREW_EMOTE_LIST, CREW_RULES, type CrewEmote } from '../config/crewConfig';
import {
  canCrewAttack,
  generateInviteCode,
  isValidInviteCode,
  normalizeInviteCode,
  resolveCrewPoolAttack,
  type Crew,
  type CrewMember,
  type CrewPool,
  type CrewPoolAttackResult,
} from './crewUtils';

interface CrewRow {
  id: string;
  name: string | null;
  invite_code: string | null;
  boss_hp_left: number | null;
  created_at: string | null;
}

interface CrewMemberRow {
  id: string;
  name: string | null;
  crew_contrib: number | null;
  last_active: string | null;
}

interface DbErrorLike {
  code?: string;
  message?: string;
}

interface CrewAttackRpcRow {
  boss_hp_left: number | null;
  damage_dealt: number | null;
  killed: boolean | null;
}

export interface CrewCreateInput {
  name: string;
  creatorId: string;
  creatorName: string;
  bossMaxHp?: number;
  now?: number;
  rng?: () => number;
}

export interface CrewJoinInput {
  code: string;
  characterId: string;
  characterName: string;
  contribution?: number;
  now?: number;
}

export interface CrewAttackInput {
  crewId: string;
  characterId: string;
  damage: number;
  now?: number;
}

const CREWS_TABLE = 'crews';
const CHARACTERS_TABLE = 'characters';
const CREW_COLUMNS = 'id,name,invite_code,boss_hp_left,created_at';
const MEMBER_COLUMNS = 'id,name,crew_contrib,last_active';
const CREW_BOSS_ID = 'void_titan';
const CREW_BOSS_MAX_HP = 84_000;
const CREW_ATTACK_FUNCTION = 'apply_crew_attack';
const MAX_CODE_ATTEMPTS = 5;

function parseTimestamp(value: string | null | undefined): number | undefined {
  if (!value) return undefined;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function isMissingCrewsTable(error: DbErrorLike | null | undefined): boolean {
  if (!error) return false;
  if (error.code === '42P01' || error.code === 'PGRST205') return true;
  const message = error.message ?? '';
  return /crews/i.test(message) && /(does not exist|schema cache|could not find)/i.test(message);
}

export function isMissingCrewAttackFunction(error: DbErrorLike | null | undefined): boolean {
  if (!error) return false;
  if (error.code === 'PGRST202' || error.code === '42883') return true;
  const message = error.message ?? '';
  return (
    /apply_crew_attack/i.test(message) &&
    /(does not exist|could not find|schema cache|undefined function)/i.test(message)
  );
}

export function isValidCrewEmote(value: string): value is CrewEmote {
  return CREW_EMOTE_LIST.includes(value as CrewEmote);
}

function isUniqueViolation(error: DbErrorLike | null | undefined): boolean {
  return error?.code === '23505';
}

function toMember(row: CrewMemberRow, fallbackAt: number): CrewMember {
  return {
    id: row.id,
    name: row.name ?? 'Unknown',
    contribution: Math.max(0, row.crew_contrib ?? 0),
    lastActiveAt: parseTimestamp(row.last_active) ?? fallbackAt,
  };
}

function toPool(row: CrewRow, members: CrewMember[], now: number): CrewPool {
  const hp = Math.max(0, Math.floor(row.boss_hp_left ?? 0));
  const maxHp = Math.max(CREW_BOSS_MAX_HP, hp);
  const createdAt = parseTimestamp(row.created_at) ?? now;
  const lastActivityAt =
    members.length > 0
      ? members.reduce((latest, member) => Math.max(latest, member.lastActiveAt), 0)
      : createdAt;
  return {
    bossId: CREW_BOSS_ID,
    bossMaxHp: maxHp,
    bossHp: hp,
    totalKills: 0,
    lastActivityAt: Math.min(lastActivityAt, now),
  };
}

function toCrew(row: CrewRow, members: CrewMember[], now: number): Crew {
  return {
    id: row.id,
    name: row.name ?? 'Crew',
    inviteCode: row.invite_code ?? '',
    members,
    pool: toPool(row, members, now),
    createdAt: parseTimestamp(row.created_at) ?? now,
  };
}

async function fetchMembers(crewId: string, now: number): Promise<CrewMember[]> {
  try {
    const { data, error } = await supabase
      .from(CHARACTERS_TABLE)
      .select(MEMBER_COLUMNS)
      .eq('crew_id', crewId);
    if (error || !data) return [];
    return (data as CrewMemberRow[]).map((row) => toMember(row, now));
  } catch {
    return [];
  }
}

async function selectCrewRow(column: 'id' | 'invite_code', value: string): Promise<CrewRow | null> {
  try {
    const { data, error } = await supabase
      .from(CREWS_TABLE)
      .select(CREW_COLUMNS)
      .eq(column, value)
      .maybeSingle();
    if (error || !data) return null;
    return data as CrewRow;
  } catch {
    return null;
  }
}

async function hydrateCrew(row: CrewRow, now: number): Promise<Crew> {
  const fallbackAt = parseTimestamp(row.created_at) ?? now;
  const members = await fetchMembers(row.id, fallbackAt);
  return toCrew(row, members, now);
}

export async function fetchCrew(crewId: string, now = Date.now()): Promise<Crew | null> {
  if (!crewId) return null;
  const row = await selectCrewRow('id', crewId);
  if (!row) return null;
  return hydrateCrew(row, now);
}

export async function isCrewsTableAvailable(): Promise<boolean> {
  try {
    const { error } = await supabase.from(CREWS_TABLE).select('id').limit(1);
    return !error;
  } catch {
    return false;
  }
}

export async function createCrew(input: CrewCreateInput): Promise<Crew | null> {
  const name = input.name.trim();
  if (!name || !input.creatorId) return null;
  const now = input.now ?? Date.now();
  const maxHp = Math.max(1, Math.round(input.bossMaxHp ?? CREW_BOSS_MAX_HP));

  for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt += 1) {
    const inviteCode = generateInviteCode(input.rng);
    const { data, error } = await supabase
      .from(CREWS_TABLE)
      .insert({
        name,
        invite_code: inviteCode,
        boss_hp_left: maxHp,
        created_at: new Date(now).toISOString(),
      })
      .select(CREW_COLUMNS)
      .single();

    if (error) {
      if (isUniqueViolation(error)) continue;
      return null;
    }
    if (!data) return null;

    const row = data as CrewRow;
    const { error: memberError } = await supabase
      .from(CHARACTERS_TABLE)
      .update({ crew_id: row.id })
      .eq('id', input.creatorId);
    if (memberError) return null;

    const creator: CrewMember = {
      id: input.creatorId,
      name: input.creatorName.trim() || 'Unknown',
      contribution: 0,
      lastActiveAt: now,
    };
    return toCrew(row, [creator], now);
  }

  return null;
}

export async function joinCrew(input: CrewJoinInput): Promise<Crew | null> {
  if (!input.characterId || !isValidInviteCode(input.code)) return null;
  const code = normalizeInviteCode(input.code);
  const now = input.now ?? Date.now();
  const row = await selectCrewRow('invite_code', code);
  if (!row) return null;

  const crew = await hydrateCrew(row, now);
  if (crew.members.some((member) => member.id === input.characterId)) return crew;
  if (crew.members.length >= CREW_RULES.MAX_SIZE) return null;

  const { error } = await supabase
    .from(CHARACTERS_TABLE)
    .update({ crew_id: crew.id })
    .eq('id', input.characterId);
  if (error) return null;

  const joiner: CrewMember = {
    id: input.characterId,
    name: input.characterName.trim() || 'Unknown',
    contribution: Math.max(0, Math.floor(input.contribution ?? 0)),
    lastActiveAt: now,
  };
  return { ...crew, members: [...crew.members, joiner] };
}

export async function leaveCrew(characterId: string): Promise<boolean> {
  if (!characterId) return false;
  try {
    const { error } = await supabase
      .from(CHARACTERS_TABLE)
      .update({ crew_id: null, crew_contrib: 0 })
      .eq('id', characterId);
    return !error;
  } catch {
    return false;
  }
}

function toAttackResult(
  crew: Crew,
  row: CrewAttackRpcRow,
  now: number,
): CrewPoolAttackResult | null {
  const hp = row.boss_hp_left;
  const dealt = row.damage_dealt;
  if (typeof hp !== 'number' || typeof dealt !== 'number' || dealt <= 0) return null;

  const bossHp = Math.max(0, Math.floor(hp));
  const damageDealt = Math.max(0, Math.floor(dealt));
  const killed = row.killed === true && bossHp === 0;

  return {
    pool: {
      ...crew.pool,
      bossHp,
      lastActivityAt: now,
      totalKills: crew.pool.totalKills + (killed ? 1 : 0),
      lastKillAt: killed ? now : crew.pool.lastKillAt,
    },
    killed,
    damageDealt,
  };
}

async function applyCrewAttackLegacy(
  input: CrewAttackInput,
  crew: Crew,
  now: number,
): Promise<CrewPoolAttackResult | null> {
  const result = resolveCrewPoolAttack(crew.pool, input.damage, now);
  const { error: poolError } = await supabase
    .from(CREWS_TABLE)
    .update({ boss_hp_left: result.pool.bossHp })
    .eq('id', input.crewId);
  if (poolError) return null;

  const previous = crew.members.find((member) => member.id === input.characterId)?.contribution ?? 0;
  const { error: memberError } = await supabase
    .from(CHARACTERS_TABLE)
    .update({
      crew_contrib: previous + result.damageDealt,
      last_active: new Date(now).toISOString(),
    })
    .eq('id', input.characterId);
  if (memberError) return null;

  return result;
}

export async function applyCrewAttack(input: CrewAttackInput): Promise<CrewPoolAttackResult | null> {
  if (!input.crewId || !input.characterId || !Number.isFinite(input.damage)) return null;
  const now = input.now ?? Date.now();
  const crew = await fetchCrew(input.crewId, now);
  if (!crew || !canCrewAttack(crew.pool, now)) return null;

  const damage = Math.max(0, Math.floor(input.damage));
  try {
    const { data, error } = await supabase.rpc(CREW_ATTACK_FUNCTION, {
      p_crew_id: input.crewId,
      p_character_id: input.characterId,
      p_damage: damage,
    });
    if (error) {
      if (isMissingCrewAttackFunction(error)) return applyCrewAttackLegacy(input, crew, now);
      return null;
    }
    const row = (Array.isArray(data) ? data[0] : data) as CrewAttackRpcRow | null | undefined;
    if (!row) return null;
    return toAttackResult(crew, row, now);
  } catch {
    return null;
  }
}
