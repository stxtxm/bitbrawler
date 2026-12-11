import { getBiomeRewardMultiplier, type BiomeId } from '../data/biomes';
import { getZonedParts } from './timezoneUtils';

export const BIOME_RUSH_TIMEZONE = 'Europe/Paris';

export const BIOME_RUSH_ROTATION: readonly BiomeId[] = [
  'plains',
  'volcanic',
  'mountain',
  'abyssal',
  'eclipse',
];

export const RUSH_REWARD_BONUS = 0.5;

const MS_PER_WEEK = 7 * 24 * 60 * 60 * 1000;
const EPOCH_MONDAY_UTC = Date.UTC(2026, 0, 5);

function getParisWeekday(date: Date): number {
  const parts = getZonedParts(date, BIOME_RUSH_TIMEZONE);
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
}

function getIsoWeekIndex(date: Date): number {
  const parts = getZonedParts(date, BIOME_RUSH_TIMEZONE);
  const weekday = new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
  const offsetToMonday = (weekday + 6) % 7;
  const mondayUtc = Date.UTC(parts.year, parts.month - 1, parts.day - offsetToMonday);
  return Math.floor((mondayUtc - EPOCH_MONDAY_UTC) / MS_PER_WEEK);
}

export function getRushBiomeId(now: Date = new Date()): BiomeId {
  const length = BIOME_RUSH_ROTATION.length;
  const weekIndex = getIsoWeekIndex(now);
  const index = ((weekIndex % length) + length) % length;
  return BIOME_RUSH_ROTATION[index];
}

export function isRushActive(now: Date = new Date()): boolean {
  const weekday = getParisWeekday(now);
  return weekday === 6 || weekday === 0;
}

export function getRushRewardMultiplier(biomeId: BiomeId, now: Date = new Date()): number {
  const base = getBiomeRewardMultiplier(biomeId);
  if (!isRushActive(now) || getRushBiomeId(now) !== biomeId) return base;
  return base + RUSH_REWARD_BONUS;
}

export function getEffectiveRushBiome(
  unlockedBiomeIds: readonly BiomeId[],
  now: Date = new Date(),
): BiomeId {
  const planned = getRushBiomeId(now);
  return unlockedBiomeIds.includes(planned) ? planned : 'plains';
}
