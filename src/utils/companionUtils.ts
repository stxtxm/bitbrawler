import { COMPANION_BY_ID, COMPANION_MAX_LEVEL, type CompanionDef, type CompanionId, type CompanionPassive } from '../data/companions';
import type { Character, CharacterCompanion, CharacterCompanionJournalEntry } from '../types/Character';
import { mergeMonsterCounters } from './bestiaryUtils';

export type CompanionJournalKind = 'return' | 'bored' | 'evolved';

export interface CompanionJournalLine {
  kind: CompanionJournalKind;
  text: string;
}

const LEGACY_MONSTER_ID_MAP: Record<string, string> = {
  GOBLIN: 'goblin',
  OGRE: 'ogre',
  WRAITH: 'wraith',
};

function clampCompanionLevel(level: number): number {
  if (!Number.isFinite(level)) return 1;
  return Math.max(1, Math.min(COMPANION_MAX_LEVEL, Math.floor(level)));
}

function normalizeCompanionXp(xp: number): number {
  if (!Number.isFinite(xp)) return 0;
  return Math.max(0, Math.floor(xp));
}

function normalizeMonsterKey(key: string): string {
  return LEGACY_MONSTER_ID_MAP[key] ?? key.toLowerCase();
}

function getNormalizedMonsterCounters(counters?: Record<string, number> | null): Record<string, number> {
  const merged = mergeMonsterCounters(counters);
  const normalized: Record<string, number> = {};
  for (const [key, value] of Object.entries(merged)) {
    const normalizedKey = normalizeMonsterKey(key);
    normalized[normalizedKey] = Math.max(normalized[normalizedKey] ?? 0, value);
  }
  return normalized;
}

function getCompanionDefInternal(companion: CompanionDef | CompanionId | null | undefined): CompanionDef | undefined {
  if (!companion) return undefined;
  if (typeof companion === 'string') return COMPANION_BY_ID[companion];
  return companion;
}

const COMPANION_XP_BASE = 70;
const COMPANION_XP_GROWTH = 1.38;

export function getCompanionXpForLevel(level: number): number {
  const clamped = clampCompanionLevel(level);
  return Math.floor(COMPANION_XP_BASE * Math.pow(clamped, COMPANION_XP_GROWTH));
}

export function getCompanionLevel(xp: number): number {
  const safeXp = normalizeCompanionXp(xp);
  let level = 1;
  for (let candidate = 2; candidate <= COMPANION_MAX_LEVEL; candidate += 1) {
    if (safeXp >= getCompanionXpForLevel(candidate)) {
      level = candidate;
    } else {
      break;
    }
  }
  return level;
}

function resolveCompanionDef(
  companion: CompanionDef | CompanionId | CharacterCompanion | null | undefined,
): CompanionDef | undefined {
  if (!companion) return undefined;
  if (typeof companion === 'string') return COMPANION_BY_ID[companion];
  if ('passive' in companion) return companion;
  return typeof companion.id === 'string' ? COMPANION_BY_ID[companion.id] : undefined;
}

export function getCompanionXpMultiplier(
  companion: CompanionDef | CompanionId | CharacterCompanion | null | undefined,
): number {
  const def = resolveCompanionDef(companion);
  if (!def || def.passive.type !== 'xpPercent') return 1;
  const bonus = Math.max(0, Math.min(15, def.passive.value)) / 100;
  return 1 + bonus;
}

export function getCompanionPassiveAtLevel(
  companion: CompanionDef | CompanionId | null | undefined,
  level = 1,
): CompanionPassive | null {
  const def = getCompanionDefInternal(companion);
  if (!def) return null;
  const clampedLevel = clampCompanionLevel(level);
  let activePassive: CompanionPassive | null = null;
  for (const tier of def.tiers) {
    if (tier.level <= clampedLevel && tier.passive) {
      activePassive = tier.passive;
    }
  }
  return activePassive;
}

export function isCompanionUnlocked(
  companionId: CompanionId | string,
  character: Pick<Character, 'monsterKills' | 'monsterEncounters'> | null | undefined,
): boolean {
  const normalizedId = normalizeMonsterKey(companionId);
  const kills = getNormalizedMonsterCounters(character?.monsterKills);
  const encounters = getNormalizedMonsterCounters(character?.monsterEncounters);
  return (kills[normalizedId] ?? 0) > 0 || (encounters[normalizedId] ?? 0) > 0;
}

export function getCompanionJournalLine(
  companion: CompanionDef | CompanionId | null | undefined,
  lastSeenDay: string | null | undefined,
  fightsToday: number,
): CompanionJournalLine | null {
  const def = getCompanionDefInternal(companion);
  const name = def?.name ?? 'Compagnon';
  const safeFightsToday = Number.isFinite(fightsToday) ? Math.max(0, Math.floor(fightsToday)) : 0;

  if (!lastSeenDay) {
    return {
      kind: 'return',
      text: `${name} est ravi de te rejoindre.`,
    };
  }

  if (safeFightsToday === 0) {
    return {
      kind: 'bored',
      text: `${name} s'ennuie, aucun combat aujourd'hui.`,
    };
  }

  return {
    kind: 'return',
    text: `${name} revient après ton absence.`,
  };
}

export function splitCompanionIdleXp(
  companion: CompanionDef | null | undefined,
  idleXp: number,
): { playerXp: number; companionXp: number; totalXp: number } {
  const totalXp = Number.isFinite(idleXp) ? Math.max(0, Math.floor(idleXp)) : 0;
  if (!companion || totalXp === 0) {
    return { playerXp: totalXp, companionXp: 0, totalXp };
  }
  const companionXp = Math.max(0, Math.floor(totalXp * 0.25));
  const playerXp = Math.max(0, totalXp - companionXp);
  return { playerXp, companionXp, totalXp };
}

function toFiniteNonNegative(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
}

export function normalizeCompanionState(raw: unknown): CharacterCompanion | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const source = raw as Record<string, unknown>;
  const id = typeof source.id === 'string' && source.id.trim() ? source.id.trim() : undefined;
  const xp = typeof source.xp === 'number' && Number.isFinite(source.xp)
    ? Math.max(0, Math.floor(source.xp))
    : undefined;
  const level = typeof source.level === 'number' && Number.isFinite(source.level)
    ? Math.max(1, Math.min(COMPANION_MAX_LEVEL, Math.floor(source.level)))
    : undefined;
  const pity = typeof source.pity === 'number' && Number.isFinite(source.pity)
    ? Math.max(0, Math.floor(source.pity))
    : undefined;
  const journal = Array.isArray(source.journal)
    ? source.journal
        .filter((entry): entry is CharacterCompanionJournalEntry => Boolean(entry) && typeof entry === 'object')
        .map((entry) => {
          const e = entry as unknown as Record<string, unknown>;
          const day = typeof e.day === 'string' ? e.day : '';
          const kind: CharacterCompanionJournalEntry['kind'] =
            e.kind === 'return' || e.kind === 'bored' || e.kind === 'evolved' ? e.kind : 'return';
          const text = typeof e.text === 'string' ? e.text : '';
          return { day, kind, text };
        })
        .filter((entry) => entry.day && entry.text)
    : undefined;
  const normalized: CharacterCompanion = {};
  if (id) normalized.id = id;
  if (xp !== undefined) normalized.xp = xp;
  if (level !== undefined) normalized.level = level;
  if (pity !== undefined) normalized.pity = pity;
  if (journal && journal.length > 0) normalized.journal = journal;
  return Object.keys(normalized).length > 0 ? normalized : undefined;
}

export function applyCompanionIdleXp(
  companion: unknown,
  idleXp: number,
): CharacterCompanion | undefined {
  const normalized = normalizeCompanionState(companion);
  if (!normalized?.id) return normalized;
  const gain = toFiniteNonNegative(idleXp);
  const nextXp = (normalized.xp ?? 0) + gain;
  return { ...normalized, xp: nextXp, level: getCompanionLevel(nextXp) };
}

export function mergeCompanionState(
  local: unknown,
  server: unknown,
): CharacterCompanion | undefined {
  const localNormalized = normalizeCompanionState(local);
  const serverNormalized = normalizeCompanionState(server);
  if (!localNormalized && !serverNormalized) return undefined;
  if (!localNormalized) return serverNormalized;
  if (!serverNormalized) return localNormalized;

  const id = localNormalized.id ?? serverNormalized.id;
  const xp = Math.max(localNormalized.xp ?? 0, serverNormalized.xp ?? 0);
  const level = Math.max(
    1,
    Math.min(COMPANION_MAX_LEVEL, Math.max(localNormalized.level ?? 1, serverNormalized.level ?? 1, getCompanionLevel(xp))),
  );
  const pity = Math.max(localNormalized.pity ?? 0, serverNormalized.pity ?? 0);

  const journalMap = new Map<string, CharacterCompanionJournalEntry>();
  for (const entry of [...(serverNormalized.journal ?? []), ...(localNormalized.journal ?? [])]) {
    const key = `${entry.day}:${entry.kind}:${entry.text}`;
    if (!journalMap.has(key)) journalMap.set(key, entry);
  }
  const journal = Array.from(journalMap.values()).slice(-20);

  const merged: CharacterCompanion = {};
  if (id) merged.id = id;
  if (xp > 0) merged.xp = xp;
  merged.level = level;
  if (pity > 0) merged.pity = pity;
  if (journal.length > 0) merged.journal = journal;
  return merged;
}
