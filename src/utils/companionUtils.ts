import { getCompanionDef, COMPANION_MAX_LEVEL, type CompanionDef, type CompanionPassive } from '../data/companions';
import { mergeMonsterCounters } from './bestiaryUtils';
import type { Character } from '../types/Character';

export interface CompanionState {
  id?: string;
  xp?: number;
  level?: number;
  pity?: number;
  journal?: Array<{ day: string; kind: 'return' | 'bored' | 'evolved'; text: string }>;
}

const clamp = (v: number, min: number, max: number): number => Math.max(min, Math.min(max, v));

export function getCompanionXpForLevel(level: number, def: CompanionDef): number {
  const lvl = clamp(Math.floor(level), 1, COMPANION_MAX_LEVEL);
  return Math.floor(def.baseXpPerLevel * Math.pow(def.xpGrowth, lvl - 1));
}

export function getCompanionTotalXpForLevel(level: number, def: CompanionDef): number {
  const target = clamp(Math.floor(level), 1, COMPANION_MAX_LEVEL);
  let total = 0;
  for (let l = 1; l < target; l++) total += getCompanionXpForLevel(l, def);
  return total;
}

export function getCompanionLevel(xp: number, def?: CompanionDef): number {
  if (!def) return 1;
  const safeXp = Number.isFinite(xp) ? Math.max(0, Math.floor(xp)) : 0;
  let level = 1;
  let remaining = safeXp;
  while (level < COMPANION_MAX_LEVEL) {
    const need = getCompanionXpForLevel(level, def);
    if (remaining < need) break;
    remaining -= need;
    level += 1;
  }
  return level;
}

export function getCompanionXpMultiplier(companion: CompanionState | undefined | null): number {
  if (!companion?.id) return 1;
  const def = getCompanionDef(companion.id);
  if (!def) return 1;
  const level = clamp(Math.floor(companion.level ?? getCompanionLevel(companion.xp ?? 0, def)), 1, COMPANION_MAX_LEVEL);
  const passive = getCompanionPassiveAtLevel(def, level);
  if (passive?.type !== 'xpPercent') return 1;
  const bonus = clamp(passive.value, 0, 0.15);
  return 1 + bonus;
}

export function getCompanionPassiveAtLevel(def: CompanionDef, level: number): CompanionPassive | undefined {
  const lvl = clamp(Math.floor(level), 1, COMPANION_MAX_LEVEL);
  const tier = def.tiers.find((t) => t.level === lvl) ?? def.tiers[def.tiers.length - 1];
  return tier?.passive;
}

function normalizeMonsterKey(key: string): string {
  return key.toLowerCase();
}

export function isCompanionUnlocked(companionId: string, character: Pick<Character, 'monsterKills' | 'monsterEncounters'>): boolean {
  const merged = mergeMonsterCounters(character.monsterEncounters, character.monsterKills);
  const target = normalizeMonsterKey(companionId);
  for (const [k, v] of Object.entries(merged)) {
    if (normalizeMonsterKey(k) === target && (v ?? 0) > 0) return true;
  }
  return false;
}

export function getCompanionJournalLine(
  companion: CompanionState | undefined | null,
  lastSeenDay: string | undefined,
  fightsToday: number,
): { day: string; kind: 'return' | 'bored'; text: string } | null {
  if (!companion?.id) return null;
  const today = new Date().toISOString().slice(0, 10);
  if (fightsToday <= 0) {
    return { day: today, kind: 'bored', text: 'Votre compagnon s’ennuie… lancez un combat !' };
  }
  if (lastSeenDay && lastSeenDay !== today) {
    return { day: today, kind: 'return', text: 'Votre compagnon est content de vous revoir !' };
  }
  return null;
}

export function applyCompanionIdleXp(
  companion: CompanionState | undefined | null,
  idleXp: number,
): CompanionState | undefined {
  if (!companion?.id) return companion ?? undefined;
  const def = getCompanionDef(companion.id);
  if (!def) return companion;
  const gained = Number.isFinite(idleXp) ? Math.max(0, Math.floor(idleXp)) : 0;
  if (gained <= 0) return { ...companion };
  const currentXp = Math.max(0, Math.floor(companion.xp ?? 0));
  const nextXp = currentXp + gained;
  const nextLevel = getCompanionLevel(nextXp, def);
  return { ...companion, xp: nextXp, level: nextLevel };
}

export function getCompanionViewModel(
  companion: CompanionState | undefined | null,
  character: Pick<Character, 'monsterKills' | 'monsterEncounters'>,
  fightsToday: number,
  lastSeenDay?: string,
) {
  if (!companion?.id) {
    return {
      active: null,
      unlockedIds: [] as string[],
      journal: null as { day: string; kind: 'return' | 'bored'; text: string } | null,
    };
  }
  const def = getCompanionDef(companion.id);
  const level = clamp(Math.floor(companion.level ?? getCompanionLevel(companion.xp ?? 0, def)), 1, COMPANION_MAX_LEVEL);
  const xp = Math.max(0, Math.floor(companion.xp ?? 0));
  const totalForCurrent = def ? getCompanionTotalXpForLevel(level, def) : 0;
  const totalForNext = def && level < COMPANION_MAX_LEVEL ? getCompanionTotalXpForLevel(level + 1, def) : totalForCurrent;
  const xpInLevel = Math.max(0, xp - totalForCurrent);
  const xpToNext = Math.max(0, totalForNext - totalForCurrent);
  const passive = def ? getCompanionPassiveAtLevel(def, level) : undefined;
  const journal = getCompanionJournalLine(companion, lastSeenDay, fightsToday);
  const merged = mergeMonsterCounters(character.monsterEncounters, character.monsterKills);
  const unlockedIds = Object.entries(merged)
    .filter(([, v]) => (v ?? 0) > 0)
    .map(([k]) => normalizeMonsterKey(k));
  return {
    active: {
      id: companion.id,
      name: def?.name ?? companion.id,
      level,
      xp,
      xpInLevel,
      xpToNext,
      maxLevel: COMPANION_MAX_LEVEL,
      passive,
      palette: def?.palette,
      pity: Math.max(0, Math.floor(companion.pity ?? 0)),
    },
    unlockedIds,
    journal,
  };
}
