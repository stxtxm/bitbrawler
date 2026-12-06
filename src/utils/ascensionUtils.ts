import { GAME_RULES } from '../config/gameRules';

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
