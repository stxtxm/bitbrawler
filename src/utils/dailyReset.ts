import { getZonedMidnightUtc, getZonedParts } from './timezoneUtils';

export const DAILY_RESET_TIMEZONE = 'Europe/Paris';

export const getDailyResetKey = (timestamp: number, timeZone = DAILY_RESET_TIMEZONE) => {
  const parts = getZonedParts(new Date(timestamp), timeZone);
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
};

export const isSameResetDay = (
  left: number,
  right: number,
  timeZone = DAILY_RESET_TIMEZONE
) => getDailyResetKey(left, timeZone) === getDailyResetKey(right, timeZone);

export const shouldResetDaily = (
  lastReset: number,
  now: number = Date.now(),
  timeZone = DAILY_RESET_TIMEZONE
): boolean => !isSameResetDay(lastReset, now, timeZone);

export const getNextDailyResetAt = (
  now: number = Date.now(),
  timeZone = DAILY_RESET_TIMEZONE
): number => {
  const midnight = getZonedMidnightUtc(new Date(now), timeZone);
  if (midnight > now) return midnight;

  const parts = getZonedParts(new Date(now), timeZone);
  const nextDayReference = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + 1, 12));
  return getZonedMidnightUtc(nextDayReference, timeZone);
};

export const formatResetCountdown = (targetMs: number, now: number = Date.now()): string => {
  const remainingMs = Math.max(0, targetMs - now);
  const totalMinutes = Math.floor(remainingMs / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
};
