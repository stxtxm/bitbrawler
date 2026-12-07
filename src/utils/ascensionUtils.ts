import { GAME_RULES } from '../config/gameRules';

const ASCENSION_TITLES = [
  'Junkyard Rookie',
  'Junkyard Scrapper',
  'Junkyard Duelist',
  'Junkyard Brawler',
  'Junkyard Veteran',
  'Junkyard Elite',
  'Junkyard Champion',
  'Junkyard Warlord',
  'Junkyard Legend',
  'Junkyard Ascendant',
] as const;

export function isAscensionUnlocked(characterLevel: number): boolean {
  return characterLevel >= GAME_RULES.ASCENSION.UNLOCK_LEVEL;
}

export function clampAscensionLevel(level: number): number {
  if (!Number.isFinite(level)) return 0;
  return Math.max(0, Math.min(GAME_RULES.ASCENSION.MAX_LEVEL, Math.floor(level)));
}

export function nextAscensionLevel(currentLevel: number): number {
  return clampAscensionLevel(currentLevel + 1);
}

export function getAscensionPveMultiplier(level: number | undefined): number {
  const clamped = clampAscensionLevel(level ?? 0);
  return 1 + clamped * GAME_RULES.ASCENSION.PVE_STAT_BONUS_PER_LEVEL;
}

export function getAscensionEssenceMultiplier(level: number | undefined): number {
  const clamped = clampAscensionLevel(level ?? 0);
  const bonus = Math.min(
    GAME_RULES.ASCENSION.ESSENCE_BONUS_CAP,
    clamped * GAME_RULES.ASCENSION.ESSENCE_BONUS_PER_LEVEL,
  );
  return 1 + bonus;
}

export function getAscensionTitle(level: number | undefined): string | null {
  const clamped = clampAscensionLevel(level ?? 0);
  if (clamped <= 0) return null;
  return ASCENSION_TITLES[clamped - 1];
}

export function isTerminalAscension(level: number | undefined): boolean {
  return clampAscensionLevel(level ?? 0) >= GAME_RULES.ASCENSION.MAX_LEVEL;
}
