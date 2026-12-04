export const COMPANION_MIN_LEVEL = 1;
export const COMPANION_MAX_LEVEL = 50;
export const FEED_PITY_THRESHOLD = 10;
export const FEED_XP_GAIN = 25;
export const FEED_BASE_COST = 20;
export const FEED_COST_PER_LEVEL = 2;
export const FEED_MAX_COST = 120;

export interface CompanionFeedState {
  id?: string;
  xp?: number;
  level?: number;
  pity?: number;
  activePassiveId?: string | null;
}

export interface FeedCompanionResult {
  companion: CompanionFeedState | undefined;
  essenceSpent: number;
}

function toInt(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.floor(value);
}

function clampLevel(level: unknown): number {
  const value = toInt(level, COMPANION_MIN_LEVEL);
  if (value < COMPANION_MIN_LEVEL) return COMPANION_MIN_LEVEL;
  if (value > COMPANION_MAX_LEVEL) return COMPANION_MAX_LEVEL;
  return value;
}

function clampXp(xp: unknown): number {
  const value = toInt(xp, 0);
  return value < 0 ? 0 : value;
}

function clampPity(pity: unknown): number {
  const value = toInt(pity, 0);
  if (value < 0) return 0;
  if (value > FEED_PITY_THRESHOLD) return FEED_PITY_THRESHOLD;
  return value;
}

function getXpForNextLevel(level: number): number {
  const safeLevel = clampLevel(level);
  return 100 + safeLevel * 20;
}

function normalizeCompanion(companion: CompanionFeedState | undefined | null): CompanionFeedState | undefined {
  if (!companion || typeof companion !== 'object') return undefined;
  const level = clampLevel(companion.level);
  return {
    ...companion,
    id: typeof companion.id === 'string' && companion.id.length > 0 ? companion.id : 'unknown',
    xp: clampXp(companion.xp),
    level,
    pity: clampPity(companion.pity),
    activePassiveId:
      typeof companion.activePassiveId === 'string' && companion.activePassiveId.length > 0
        ? companion.activePassiveId
        : null,
  };
}

function resolvePassiveId(companion: CompanionFeedState, level: number): string | null {
  const baseId = typeof companion.id === 'string' && companion.id.length > 0 ? companion.id : 'unknown';
  if (level >= 30) return `${baseId}_passive_3`;
  if (level >= 15) return `${baseId}_passive_2`;
  if (level >= 2) return `${baseId}_passive_1`;
  return companion.activePassiveId ?? null;
}

export function getFeedCost(companion?: CompanionFeedState | null): number {
  const normalized = normalizeCompanion(companion ?? undefined);
  const level = normalized?.level ?? COMPANION_MIN_LEVEL;
  const raw = FEED_BASE_COST + (level - 1) * FEED_COST_PER_LEVEL;
  if (raw < FEED_BASE_COST) return FEED_BASE_COST;
  if (raw > FEED_MAX_COST) return FEED_MAX_COST;
  return raw;
}

export function feedCompanion(
  companion: CompanionFeedState | undefined | null,
  essence: number
): FeedCompanionResult {
  const normalized = normalizeCompanion(companion ?? undefined);
  if (!normalized) {
    return { companion: undefined, essenceSpent: 0 };
  }

  const safeEssence = typeof essence === 'number' && Number.isFinite(essence) ? Math.floor(essence) : 0;
  const cost = getFeedCost(normalized);
  if (safeEssence < cost) {
    return { companion: { ...normalized }, essenceSpent: 0 };
  }

  const next: CompanionFeedState = {
    ...normalized,
    xp: clampXp(normalized.xp),
    level: clampLevel(normalized.level),
    pity: clampPity(normalized.pity),
  };

  let pity = (next.pity ?? 0) + 1;
  let level = next.level ?? COMPANION_MIN_LEVEL;
  let xp = next.xp ?? 0;

  const triggerEvolution = pity >= FEED_PITY_THRESHOLD;
  if (triggerEvolution && level < COMPANION_MAX_LEVEL) {
    level += 1;
    pity = 0;
    xp = 0;
  } else {
    xp += FEED_XP_GAIN;
    while (level < COMPANION_MAX_LEVEL && xp >= getXpForNextLevel(level)) {
      xp -= getXpForNextLevel(level);
      level += 1;
      pity = 0;
    }
    if (level >= COMPANION_MAX_LEVEL) {
      xp = Math.min(xp, getXpForNextLevel(COMPANION_MAX_LEVEL));
      pity = Math.min(pity, FEED_PITY_THRESHOLD);
    }
  }

  next.level = clampLevel(level);
  next.xp = clampXp(xp);
  next.pity = level >= COMPANION_MAX_LEVEL ? 0 : clampPity(pity);
  next.activePassiveId = resolvePassiveId(next, next.level);

  if (next.level >= COMPANION_MAX_LEVEL) {
    next.pity = 0;
  }

  return { companion: next, essenceSpent: cost };
}
