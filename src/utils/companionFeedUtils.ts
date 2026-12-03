import { getCompanionDef, COMPANION_MAX_LEVEL, type CompanionDef } from '../data/companions';
import { getCompanionLevel, type CompanionState } from './companionUtils';

export const COMPANION_FEED_COST_BASE = 20;
export const COMPANION_FEED_COST_PER_LEVEL = 2;
export const COMPANION_FEED_XP = 40;
export const COMPANION_PITY_THRESHOLD = 5;

export interface FeedResult {
  companion: CompanionState;
  essenceSpent: number;
  evolved: boolean;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function getFeedCost(companion: CompanionState | undefined | null): number {
  if (!companion?.id) return COMPANION_FEED_COST_BASE;
  const def = getCompanionDef(companion.id);
  const level = clamp(Math.floor(companion.level ?? getCompanionLevel(companion.xp ?? 0, def)), 1, COMPANION_MAX_LEVEL);
  return COMPANION_FEED_COST_BASE + (level - 1) * COMPANION_FEED_COST_PER_LEVEL;
}

function maxXpForDef(def: CompanionDef): number {
  let total = 0;
  for (let l = 1; l < COMPANION_MAX_LEVEL; l++) {
    total += Math.floor(def.baseXpPerLevel * Math.pow(def.xpGrowth, l - 1));
  }
  return total;
}

export function feedCompanion(
  companion: CompanionState | undefined | null,
  essence: number,
): FeedResult {
  const current: CompanionState = companion ? { ...companion, journal: companion.journal ? [...companion.journal] : undefined } : {};
  if (!current.id) {
    return { companion: current, essenceSpent: 0, evolved: false };
  }
  const def = getCompanionDef(current.id);
  if (!def) {
    return { companion: current, essenceSpent: 0, evolved: false };
  }

  const level = clamp(Math.floor(current.level ?? getCompanionLevel(current.xp ?? 0, def)), 1, COMPANION_MAX_LEVEL);
  const xp = Math.max(0, Math.floor(current.xp ?? 0));
  const pity = Math.max(0, Math.floor(current.pity ?? 0));
  const cost = getFeedCost({ ...current, level });
  const essenceAvailable = Number.isFinite(essence) ? Math.max(0, Math.floor(essence)) : 0;

  if (essenceAvailable < cost) {
    return { companion: current, essenceSpent: 0, evolved: false };
  }
  if (level >= COMPANION_MAX_LEVEL) {
    return { companion: { ...current, level: COMPANION_MAX_LEVEL, xp }, essenceSpent: 0, evolved: false };
  }

  const nextPity = pity + 1;
  const shouldEvolve = nextPity >= COMPANION_PITY_THRESHOLD;
  let nextXp = xp + COMPANION_FEED_XP;
  let nextLevel = getCompanionLevel(nextXp, def);
  let evolved = false;
  let finalPity = nextPity;

  if (shouldEvolve && level < COMPANION_MAX_LEVEL) {
    nextLevel = Math.min(COMPANION_MAX_LEVEL, level + 1);
    let total = 0;
    for (let l = 1; l < nextLevel; l++) {
      total += Math.floor(def.baseXpPerLevel * Math.pow(def.xpGrowth, l - 1));
    }
    nextXp = Math.max(nextXp, total);
    evolved = nextLevel > level;
    finalPity = 0;
  }

  if (nextLevel >= COMPANION_MAX_LEVEL) {
    nextLevel = COMPANION_MAX_LEVEL;
    nextXp = Math.max(nextXp, maxXpForDef(def));
  }

  return {
    companion: {
      ...current,
      xp: nextXp,
      level: nextLevel,
      pity: finalPity,
    },
    essenceSpent: cost,
    evolved,
  };
}
