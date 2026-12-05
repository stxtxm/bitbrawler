import { COMPANION_BY_ID, COMPANION_MAX_LEVEL, type CompanionDef, type CompanionId, type CompanionPassive } from '../data/companions';
import type { Character } from '../types/Character';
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

export function getCompanionXpMultiplier(companion: CompanionDef | null | undefined): number {
  if (!companion) return 1;
  if (companion.passive.type !== 'xpPercent') return 1;
  const bonus = Math.max(0, Math.min(15, companion.passive.value)) / 100;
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

export function applyCompanionIdleXp(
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
