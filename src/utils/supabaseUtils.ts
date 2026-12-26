import { CharacterRow } from '../config/supabase';
import { BuildPreset, BuildPresetSlot, Character } from '../types/Character';
import { parseCharacterDualXp, serializeCharacterDualXp } from '../dualXP/characterState';
import { MAX_BUILD_PRESETS } from './buildPresetUtils';
import { toFiniteTimestamp } from './timestampUtils';

/**
 * Column projections that drastically reduce egress on Supabase free tier
 * (5 GB/month egress budget — the Rankings page used to fetch select('*')
 * on the whole table, which is the main quota burner).
 */
export const RANKINGS_SELECT_COLUMNS = 'id,name,gender,seed,level,appearance';
export const MATCHMAKING_SELECT_COLUMNS =
  'id,name,gender,seed,appearance,level,hp,max_hp,is_bot,strength,vitality,dexterity,luck,intelligence,focus,equipped_items,item_upgrades';

export const SERVER_MERGE_SELECT_COLUMNS =
  'experience,level,hp,max_hp,idle_streak,idle_max_streak,idle_total_kills,idle_total_xp,essence,stat_points,monster_kills,monster_encounters,last_daily_essence_claim,last_loot_roll,lootbox_streak,companion';
export const SERVER_MERGE_SELECT_COLUMNS_NO_LOOTBOX =
  'experience,level,hp,max_hp,idle_streak,idle_max_streak,idle_total_kills,idle_total_xp,essence,stat_points,monster_kills,monster_encounters,last_daily_essence_claim,companion';
export const LEGACY_SERVER_MERGE_SELECT_COLUMNS =
  'experience,level,hp,max_hp,idle_streak,idle_max_streak,idle_total_kills,idle_total_xp,essence,stat_points';

const MONSTER_COUNTER_COLUMN_PATTERN = /monster_(kills|encounters)/;
const DAILY_ESSENCE_COLUMN_PATTERN = /last_daily_essence_claim/;
const COMPANION_COLUMN_PATTERN = /companion/;
const LOOTBOX_COLUMN_PATTERN = /last_loot_roll|lootbox_streak/;
const DUAL_XP_COLUMN_PATTERN = /dual_xp/;
const ASCENSION_COLUMN_PATTERN = /ascension_level/;

export const OPTIONAL_CHARACTER_COLUMNS: ReadonlySet<string> = new Set([
  'appearance',
  'ascension_level',
  'companion',
  'monster_kills',
  'monster_encounters',
  'last_daily_essence_claim',
  'last_loot_roll',
  'lootbox_streak',
  'lootbox_pity',
  'idle_boost_until',
  'idle_boost_mult',
  'build_presets',
  'medal_progress',
  'medal_inventory_bonus',
  'medal_xp_bonus',
  'medal_title',
  'medal_aura',
  'push_endpoint',
  'push_keys',
  'push_subscribed',
  'boss_progress',
  'abyssal_boss_progress',
  'crew_id',
  'crew_contrib',
  'rebirth_count',
  'soul_embers',
  'dual_xp',
  'active_xp',
]);

export function isMissingMonsterCounterColumn(
  error: { code?: string; message?: string } | null | undefined,
): boolean {
  if (!error) return false;
  if (error.code !== 'PGRST204' && error.code !== '42703') return false;
  return MONSTER_COUNTER_COLUMN_PATTERN.test(error.message ?? '');
}

export function omitMonsterCounters<T extends Partial<CharacterRow>>(payload: T): T {
  const clone: Record<string, unknown> = { ...payload };
  delete clone.monster_kills;
  delete clone.monster_encounters;
  return clone as T;
}

export function isMissingDailyEssenceClaimColumn(
  error: { code?: string; message?: string } | null | undefined,
): boolean {
  if (!error) return false;
  if (error.code !== 'PGRST204' && error.code !== '42703') return false;
  return DAILY_ESSENCE_COLUMN_PATTERN.test(error.message ?? '');
}

export function isMissingLootboxColumn(
  error: { code?: string; message?: string } | null | undefined,
): boolean {
  if (!error) return false;
  if (error.code !== 'PGRST204' && error.code !== '42703') return false;
  return LOOTBOX_COLUMN_PATTERN.test(error.message ?? '');
}

export function omitDailyEssenceClaim<T extends Partial<CharacterRow>>(payload: T): T {
  const clone: Record<string, unknown> = { ...payload };
  delete clone.last_daily_essence_claim;
  return clone as T;
}

const MISSING_COLUMN_PATTERNS: readonly RegExp[] = [
  /could not find the ['"]([a-z0-9_]+)['"] column/i,
  /column (?:[a-z0-9_]+\.)?['"]([a-z0-9_]+)['"] does not exist/i,
  /column (?:[a-z0-9_]+\.)?([a-z0-9_]+) does not exist/i,
];

function extractMissingColumn(error: { code?: string; message?: string } | null | undefined): string | null {
  if (!error) return null;
  if (error.code !== 'PGRST204' && error.code !== '42703') return null;
  const message = error.message ?? '';
  for (const pattern of MISSING_COLUMN_PATTERNS) {
    const match = message.match(pattern);
    if (match) return match[1];
  }
  return null;
}

export function getMissingOptionalColumn(
  error: { code?: string; message?: string } | null | undefined,
): string | null {
  const column = extractMissingColumn(error);
  if (!column || !OPTIONAL_CHARACTER_COLUMNS.has(column)) return null;
  return column;
}

export function omitColumn<T extends Partial<CharacterRow>>(payload: T, column: string): T {
  if (!OPTIONAL_CHARACTER_COLUMNS.has(column)) return payload;
  if (!(column in payload)) return payload;
  const clone: Record<string, unknown> = { ...payload };
  delete clone[column];
  return clone as T;
}

export function retryWithoutColumn<T extends Partial<CharacterRow>>(
  payload: T,
  error: { code?: string; message?: string } | null | undefined,
): { payload: T; column: string } | null {
  const column = getMissingOptionalColumn(error);
  if (!column) return null;
  if (!(column in payload)) return null;
  return { payload: omitColumn(payload, column), column };
}

export function isMissingAscensionColumn(
  error: { code?: string; message?: string } | null | undefined,
): boolean {
  if (!error) return false;
  if (error.code !== 'PGRST204' && error.code !== '42703') return false;
  return ASCENSION_COLUMN_PATTERN.test(error.message ?? '');
}

export function omitAscensionColumn<T extends Partial<CharacterRow>>(payload: T): T {
  const clone: Record<string, unknown> = { ...payload };
  delete clone.ascension_level;
  return clone as T;
}

export function isMissingCompanionColumn(
  error: { code?: string; message?: string } | null | undefined,
): boolean {
  if (!error) return false;
  if (error.code !== 'PGRST204' && error.code !== '42703') return false;
  return COMPANION_COLUMN_PATTERN.test(error.message ?? '');
}

export function omitCompanion<T extends Partial<CharacterRow>>(payload: T): T {
  const clone: Record<string, unknown> = { ...payload };
  delete clone.companion;
  return clone as T;
}

export function isMissingDualXpColumn(
  error: { code?: string; message?: string } | null | undefined,
): boolean {
  if (!error) return false;
  if (error.code !== 'PGRST204' && error.code !== '42703') return false;
  return DUAL_XP_COLUMN_PATTERN.test(error.message ?? '');
}

export function omitDualXp<T extends Partial<CharacterRow>>(payload: T): T {
  const clone: Record<string, unknown> = { ...payload };
  delete clone.dual_xp;
  return clone as T;
}

const BUILD_PRESET_SLOTS: readonly BuildPresetSlot[] = ['weapon', 'armor', 'accessory'];

const sanitizeBuildPreset = (raw: unknown): BuildPreset | null => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const entry = raw as Record<string, unknown>;
  if (typeof entry.id !== 'string' || entry.id.length === 0) return null;
  if (typeof entry.name !== 'string') return null;
  const rawItems = entry.equippedItems;
  if (!rawItems || typeof rawItems !== 'object' || Array.isArray(rawItems)) return null;

  const items = rawItems as Record<string, unknown>;
  const equippedItems: Record<BuildPresetSlot, string | null> = {
    weapon: null,
    armor: null,
    accessory: null,
  };
  for (const slot of BUILD_PRESET_SLOTS) {
    const itemId = items[slot];
    if (typeof itemId === 'string' && itemId.length > 0) equippedItems[slot] = itemId;
  }

  return { id: entry.id, name: entry.name, equippedItems };
};

const sanitizeBuildPresets = (raw: unknown): BuildPreset[] => {
  if (!Array.isArray(raw)) return [];
  const presets: BuildPreset[] = [];
  for (const entry of raw) {
    if (presets.length >= MAX_BUILD_PRESETS) break;
    const preset = sanitizeBuildPreset(entry);
    if (preset) presets.push(preset);
  }
  return presets;
};

/** Convert a partial row (light projection) into a combat-ready Character.
 * Heavy state (inventory, histories, medals...) is left as defaults — only
 * combat-critical fields are populated from the row. */
export function convertFromMatchmakingRow(row: Partial<CharacterRow>): Character {
  return {
    name: row.name ?? 'Unknown',
    gender: (row.gender as 'male' | 'female') ?? 'male',
    seed: row.seed ?? 'seed',
    appearance: (row.appearance as any) ?? undefined,
    level: row.level ?? 1,
    hp: row.hp ?? 100,
    maxHp: row.max_hp ?? 100,
    strength: row.strength ?? 10,
    vitality: row.vitality ?? 10,
    dexterity: row.dexterity ?? 10,
    luck: row.luck ?? 10,
    intelligence: row.intelligence ?? 10,
    focus: row.focus ?? 10,
    experience: 0,
    wins: 0,
    losses: 0,
    fightsLeft: 0,
    pveFightsLeft: 5,
    lastFightReset: 0,
    fightHistory: [],
    foughtToday: [],
    statPoints: 0,
    pendingFight: undefined,
    inventory: [],
    lastLootRoll: 0,
    incomingFightHistory: [],
    isBot: row.is_bot ?? false,
    autoMode: false,
    equippedItems: row.equipped_items ?? { weapon: null, armor: null, accessory: null },
    itemUpgrades: row.item_upgrades ?? undefined,
    id: row.id,
  };
}

export function convertFromSupabase(row: CharacterRow): Character {
  const rawBoss: any = row.boss_progress ?? undefined;
  let bossProgress: any = undefined;
  let bossProgresses: any = undefined;
  let abyssalBossProgress: any = undefined;
  if (rawBoss) {
    if ('bossId' in rawBoss && 'bossHp' in rawBoss) {
      bossProgress = rawBoss;
      bossProgresses = { void_titan: rawBoss };
    } else if (typeof rawBoss === 'object') {
      bossProgresses = rawBoss;
      bossProgress = rawBoss.void_titan ?? rawBoss.abyssal_monarch ?? undefined;
      abyssalBossProgress = rawBoss.abyssal_monarch ?? undefined;
      if (!bossProgress && rawBoss.bossId) bossProgress = rawBoss;
    }
  }
  const abyssalFromRow: any = (row as any).abyssal_boss_progress ?? undefined;
  if (abyssalFromRow && !abyssalBossProgress) {
    abyssalBossProgress = abyssalFromRow;
    bossProgresses = { ...(bossProgresses ?? {}), abyssal_monarch: abyssalFromRow };
  }
  const dualXp = parseCharacterDualXp(row.dual_xp);
  return {
    name: row.name,
    gender: row.gender as 'male' | 'female',
    seed: row.seed,
    appearance: (row.appearance as any) ?? undefined,
    level: row.level,
    hp: row.hp,
    maxHp: row.max_hp,
    strength: row.strength,
    vitality: row.vitality,
    dexterity: row.dexterity,
    luck: row.luck,
    intelligence: row.intelligence,
    focus: row.focus,
    experience: row.experience,
    wins: row.wins,
    losses: row.losses,
    fightsLeft: row.fights_left,
    pveFightsLeft: row.pve_fights_left ?? 5,
    lastFightReset: row.last_fight_reset,
    fightHistory: row.fight_history,
    foughtToday: row.fought_today,
    statPoints: row.stat_points,
    pendingFight: row.pending_fight ?? undefined,
    inventory: row.inventory,
    lastLootRoll: row.last_loot_roll,
    lootboxStreak: row.lootbox_streak ?? 0,
    lootboxPityCount: row.lootbox_pity ?? 0,
    incomingFightHistory: row.incoming_fight_history,
    isBot: row.is_bot,
    autoMode: row.auto_mode,
    equippedItems: row.equipped_items ?? { weapon: null, armor: null, accessory: null },
    id: row.id,
    lastIdleCheck: toFiniteTimestamp(row.last_idle_check),
    lastActive: toFiniteTimestamp(row.last_active),
    lastDailyEssenceClaim:
      'last_daily_essence_claim' in row ? (row.last_daily_essence_claim ?? null) : undefined,
    idleBoostUntil: typeof row.idle_boost_until === 'string' ? row.idle_boost_until : undefined,
    idleBoostMult: typeof row.idle_boost_mult === 'number' ? row.idle_boost_mult : undefined,
    ascensionLevel: (row as Partial<CharacterRow>).ascension_level ?? 0,
    monsterKills: row.monster_kills ?? undefined,
    monsterEncounters: row.monster_encounters ?? undefined,
    idleStreak: row.idle_streak ?? 0,
    idleMaxStreak: row.idle_max_streak ?? 0,
    idleTotalKills: row.idle_total_kills ?? 0,
    idleTotalXp: row.idle_total_xp ?? 0,
    activeXp: row.active_xp ?? 0,
    essence: row.essence ?? 0,
    itemUpgrades: row.item_upgrades ?? undefined,
    buildPresets: sanitizeBuildPresets(row.build_presets ?? []),
    medalProgress: row.medal_progress ?? undefined,
    medalInventoryBonus: row.medal_inventory_bonus ?? 0,
    medalXpBonus: row.medal_xp_bonus ?? 0,
    medalTitle: row.medal_title ?? undefined,
    medalAura: row.medal_aura ?? false,
    pushEndpoint: row.push_endpoint ?? null,
    pushKeys: row.push_keys ?? null,
    pushSubscribed: row.push_subscribed ?? false,
    bossProgress,
    bossProgresses,
    abyssalBossProgress,
    ...('companion' in row ? { companion: (row.companion as Character['companion']) ?? undefined } : {}),
    crewId: row.crew_id ?? undefined,
    crewContrib: row.crew_contrib ?? undefined,
    rebirthCount: 'rebirth_count' in row ? (row.rebirth_count ?? 0) : 0,
    soulEmbers: 'soul_embers' in row ? (row.soul_embers ?? 0) : 0,
    ...(dualXp ? { dualXp } : {}),
  } as any;
}

export function convertToSupabase(character: Character, fields?: string[]): Partial<CharacterRow> {
  const allFields: Partial<CharacterRow> = {
    name: character.name,
    gender: character.gender as 'male' | 'female',
    seed: character.seed,
    level: character.level,
    hp: character.hp,
    max_hp: character.maxHp,
    strength: character.strength,
    vitality: character.vitality,
    dexterity: character.dexterity,
    luck: character.luck,
    intelligence: character.intelligence,
    focus: character.focus ?? 10,
    experience: character.experience ?? 0,
    wins: character.wins ?? 0,
    losses: character.losses ?? 0,
    fights_left: character.fightsLeft ?? 5,
    pve_fights_left: character.pveFightsLeft ?? 5,
    last_fight_reset: character.lastFightReset ?? Date.now(),
    fight_history: character.fightHistory ?? [],
    fought_today: character.foughtToday ?? [],
    stat_points: character.statPoints ?? 0,
    pending_fight: character.pendingFight ?? null,
    inventory: character.inventory ?? [],
    last_loot_roll: character.lastLootRoll ?? 0,
    lootbox_streak: character.lootboxStreak ?? 0,
    incoming_fight_history: character.incomingFightHistory ?? [],
    is_bot: typeof character.isBot === 'boolean' ? character.isBot : false,
    auto_mode: character.autoMode ?? false,
    equipped_items: character.equippedItems ?? { weapon: null, armor: null, accessory: null },
    last_idle_check: character.lastIdleCheck ? new Date(character.lastIdleCheck).toISOString() : null,
    last_active: character.lastActive ? new Date(character.lastActive).toISOString() : null,
    ...(character.lastDailyEssenceClaim !== undefined
      ? { last_daily_essence_claim: character.lastDailyEssenceClaim }
      : {}),
    ...(character.idleBoostUntil !== undefined
      ? { idle_boost_until: character.idleBoostUntil }
      : {}),
    ...(character.idleBoostMult !== undefined
      ? { idle_boost_mult: character.idleBoostMult }
      : {}),
    ...(character.ascensionLevel !== undefined ? { ascension_level: character.ascensionLevel } : {}),
    idle_streak: character.idleStreak ?? 0,
    idle_max_streak: character.idleMaxStreak ?? 0,
    idle_total_kills: character.idleTotalKills ?? 0,
    idle_total_xp: character.idleTotalXp ?? 0,
    active_xp: character.activeXp ?? 0,
    ...(character.monsterKills !== undefined ? { monster_kills: character.monsterKills } : {}),
    ...(character.monsterEncounters !== undefined ? { monster_encounters: character.monsterEncounters } : {}),
    ...(character.essence !== undefined ? { essence: character.essence } : {}),
    ...(character.itemUpgrades !== undefined ? { item_upgrades: character.itemUpgrades } : {}),
    ...(character.buildPresets !== undefined ? { build_presets: character.buildPresets } : {}),
    ...(character.medalProgress !== undefined ? { medal_progress: character.medalProgress } : {}),
    ...(character.medalInventoryBonus !== undefined ? { medal_inventory_bonus: character.medalInventoryBonus } : {}),
    ...(character.medalXpBonus !== undefined ? { medal_xp_bonus: character.medalXpBonus } : {}),
    ...(character.medalTitle !== undefined ? { medal_title: character.medalTitle } : {}),
    ...(character.medalAura !== undefined ? { medal_aura: character.medalAura } : {}),
    ...(() => {
      const anyChar: any = character;
      if (anyChar.bossProgresses && Object.keys(anyChar.bossProgresses).length > 0) {
        const keys = Object.keys(anyChar.bossProgresses);
        const hasAbyssal = !!anyChar.bossProgresses.abyssal_monarch || !!anyChar.abyssalBossProgress;
        if (!hasAbyssal && keys.length === 1 && keys[0] === 'void_titan') {
          return { boss_progress: anyChar.bossProgress ?? anyChar.bossProgresses.void_titan };
        }
        const merged: any = { ...anyChar.bossProgresses };
        if (anyChar.abyssalBossProgress) merged.abyssal_monarch = anyChar.abyssalBossProgress;
        return { boss_progress: merged };
      }
      if (anyChar.abyssalBossProgress) {
        const map: any = {};
        if (anyChar.bossProgress) map.void_titan = anyChar.bossProgress;
        map.abyssal_monarch = anyChar.abyssalBossProgress;
        return { boss_progress: map };
      }
      if (anyChar.bossProgress !== undefined) return { boss_progress: anyChar.bossProgress };
      return {};
    })(),
    ...(character.appearance !== undefined ? { appearance: character.appearance as any } : {}),
    ...(character.companion !== undefined ? { companion: character.companion } : {}),
    ...(character.crewId != null ? { crew_id: character.crewId } : {}),
    ...(character.crewContrib != null ? { crew_contrib: character.crewContrib } : {}),
    ...(character.rebirthCount !== undefined ? { rebirth_count: character.rebirthCount } : {}),
    ...(character.soulEmbers !== undefined ? { soul_embers: character.soulEmbers } : {}),
    ...(character.dualXp !== undefined
      ? { dual_xp: serializeCharacterDualXp(character.dualXp) }
      : {}),
  };
  if (fields) {
    const filtered = Object.fromEntries(
      Object.entries(allFields).filter(([key]) => fields.includes(key))
    ) as Partial<CharacterRow>;
    if (fields.includes('push_endpoint')) {
      filtered.push_endpoint = character.pushEndpoint ?? null;
    }
    if (fields.includes('push_keys')) {
      filtered.push_keys = character.pushKeys ?? null;
    }
    if (fields.includes('push_subscribed')) {
      filtered.push_subscribed = character.pushSubscribed ?? false;
    }
    if (fields.includes('lootbox_pity')) {
      filtered.lootbox_pity = character.lootboxPityCount ?? 0;
    }
    return filtered;
  }
  return allFields;
}
