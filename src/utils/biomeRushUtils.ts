import type { BiomeId } from '../data/biomes';
import { getBiomeRewardMultiplier } from '../data/biomes';
import { getZonedMidnightUtc, getZonedParts } from './timezoneUtils';
import type { RushSpawnContext } from './monsterUtils';

export const BIOME_RUSH_BONUS = 0.5;
export const BIOME_RUSH_TIME_ZONE = 'Europe/Paris';

const RUSH_ROTATION: BiomeId[] = ['plains', 'volcanic', 'mountain', 'abyssal', 'eclipse'];

function getIsoWeek(date: Date): number {
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const weekday = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - weekday);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  return Math.ceil((target.getTime() - yearStart.getTime()) / 604800000 + 1);
}

export function getRushBiomeId(now: Date = new Date()): BiomeId {
  return RUSH_ROTATION[(getIsoWeek(now) - 1) % RUSH_ROTATION.length];
}

export function isRushActive(now: Date = new Date()): boolean {
  const parts = getZonedParts(now, BIOME_RUSH_TIME_ZONE);
  const weekday = new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
  if (weekday !== 6 && weekday !== 0) return false;
  const saturdayDay = weekday === 6 ? parts.day : parts.day - 1;
  const start = getZonedMidnightUtc(
    new Date(Date.UTC(parts.year, parts.month - 1, saturdayDay, 12)),
    BIOME_RUSH_TIME_ZONE,
  );
  const end = getZonedMidnightUtc(
    new Date(Date.UTC(parts.year, parts.month - 1, saturdayDay + 2, 12)),
    BIOME_RUSH_TIME_ZONE,
  );
  return now.getTime() >= start && now.getTime() < end;
}

export function getRushRewardMultiplier(biomeId: BiomeId, now: Date = new Date()): number {
  const base = getBiomeRewardMultiplier(biomeId);
  return isRushActive(now) && getRushBiomeId(now) === biomeId ? base + BIOME_RUSH_BONUS : base;
}

export function getEffectiveRushBiome(unlockedBiomeIds: BiomeId[], now: Date = new Date()): BiomeId {
  const scheduled = getRushBiomeId(now);
  return unlockedBiomeIds.includes(scheduled) ? scheduled : 'plains';
}

export function getRushSpawnContext(
  unlockedBiomeIds: BiomeId[],
  now: Date = new Date(),
): RushSpawnContext | undefined {
  if (!isRushActive(now)) return undefined;
  return { biomeId: getRushBiomeId(now), unlockedBiomeIds };
}
