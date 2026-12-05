import { describe, it, expect } from 'vitest';
import {
  formatResetCountdown,
  getDailyResetKey,
  getNextDailyResetAt,
  shouldResetDaily
} from '../../utils/dailyReset';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

describe('shouldResetDaily', () => {
  it('returns true when the last reset was on a previous day', () => {
    const now = Date.UTC(2025, 0, 2, 1, 0, 0); // 02:00 Paris (CET)
    const lastReset = Date.UTC(2025, 0, 1, 22, 0, 0); // 23:00 Paris, previous day
    expect(shouldResetDaily(lastReset, now)).toBe(true);
  });

  it('returns false when the last reset is today', () => {
    const now = Date.UTC(2025, 0, 2, 3, 0, 0); // 04:00 Paris
    const lastReset = Date.UTC(2025, 0, 1, 23, 30, 0); // 00:30 Paris same day
    expect(shouldResetDaily(lastReset, now)).toBe(false);
  });

  it('handles the midnight boundary correctly', () => {
    const now = Date.UTC(2025, 0, 1, 23, 5, 0); // 00:05 Paris Jan 2
    const lastReset = Date.UTC(2025, 0, 1, 22, 59, 59); // 23:59 Paris Jan 1
    expect(shouldResetDaily(lastReset, now)).toBe(true);
  });
});

describe('getNextDailyResetAt', () => {
  it('returns the next Paris midnight from mid-day in winter (CET)', () => {
    const now = Date.UTC(2025, 0, 15, 12, 0, 0); // 13:00 Paris
    expect(getNextDailyResetAt(now)).toBe(Date.UTC(2025, 0, 15, 23, 0, 0));
  });

  it('returns the next Paris midnight from mid-day in summer (CEST)', () => {
    const now = Date.UTC(2025, 6, 15, 12, 0, 0); // 14:00 Paris
    expect(getNextDailyResetAt(now)).toBe(Date.UTC(2025, 6, 15, 22, 0, 0));
  });

  it('handles the UTC-vs-Paris day boundary', () => {
    // 22:30 UTC = 00:30 Paris (CEST) the next day
    const afterParisMidnight = Date.UTC(2025, 6, 15, 22, 30, 0);
    expect(getNextDailyResetAt(afterParisMidnight)).toBe(Date.UTC(2025, 6, 16, 22, 0, 0));

    // 22:30 UTC = 23:30 Paris (CET), still the same reset day
    const beforeParisMidnight = Date.UTC(2025, 0, 15, 22, 30, 0);
    expect(getNextDailyResetAt(beforeParisMidnight)).toBe(Date.UTC(2025, 0, 15, 23, 0, 0));
  });

  it('jumps to the next midnight exactly at reset', () => {
    const atReset = Date.UTC(2025, 0, 15, 23, 0, 0); // 00:00 Paris Jan 16
    expect(getNextDailyResetAt(atReset)).toBe(Date.UTC(2025, 0, 16, 23, 0, 0));
    expect(getNextDailyResetAt(atReset - 1)).toBe(atReset);
  });

  it('stays correct across the spring DST transition', () => {
    // 2025-03-30: 02:00 CET -> 03:00 CEST (a 23h day)
    const beforeTransition = Date.UTC(2025, 2, 29, 23, 30, 0); // 00:30 Paris
    expect(getNextDailyResetAt(beforeTransition)).toBe(Date.UTC(2025, 2, 30, 22, 0, 0));

    const afterTransition = Date.UTC(2025, 2, 30, 10, 0, 0); // 12:00 Paris
    expect(getNextDailyResetAt(afterTransition)).toBe(Date.UTC(2025, 2, 30, 22, 0, 0));
  });

  it('stays correct across the autumn DST transition', () => {
    // 2025-10-26: 03:00 CEST -> 02:00 CET (a 25h day)
    const atFallBackMidnight = Date.UTC(2025, 9, 25, 22, 0, 0); // 00:00 Paris Oct 26
    expect(getNextDailyResetAt(atFallBackMidnight)).toBe(Date.UTC(2025, 9, 26, 23, 0, 0));

    const inRepeatedHour = Date.UTC(2025, 9, 25, 22, 30, 0); // 00:30 Paris
    expect(getNextDailyResetAt(inRepeatedHour)).toBe(Date.UTC(2025, 9, 26, 23, 0, 0));

    const midDay = Date.UTC(2025, 9, 26, 11, 0, 0); // 12:00 Paris
    expect(getNextDailyResetAt(midDay)).toBe(Date.UTC(2025, 9, 26, 23, 0, 0));
  });

  it('returns a target one millisecond before the next reset day', () => {
    const now = Date.UTC(2025, 9, 26, 11, 0, 0); // 12:00 Paris on the fall-back day
    const next = getNextDailyResetAt(now);
    expect(getDailyResetKey(next)).not.toBe(getDailyResetKey(now));
    expect(getDailyResetKey(next - 1)).toBe(getDailyResetKey(now));
  });

  it('supports another time zone', () => {
    const now = Date.UTC(2025, 0, 15, 12, 0, 0);
    expect(getNextDailyResetAt(now, 'UTC')).toBe(Date.UTC(2025, 0, 16, 0, 0, 0));
  });
});

describe('formatResetCountdown', () => {
  const now = Date.UTC(2025, 0, 15, 12, 0, 0);

  it('formats hours and minutes', () => {
    expect(formatResetCountdown(now + 3 * HOUR + 12 * MINUTE, now)).toBe('3h 12m');
  });

  it('formats under one hour as minutes', () => {
    expect(formatResetCountdown(now + 12 * MINUTE, now)).toBe('12m');
  });

  it('keeps the hour marker at exactly one hour', () => {
    expect(formatResetCountdown(now + HOUR, now)).toBe('1h 0m');
  });

  it('floors partial minutes', () => {
    expect(formatResetCountdown(now + 3 * HOUR + 12 * MINUTE + 30_000, now)).toBe('3h 12m');
  });

  it('returns 0m at the target instant', () => {
    expect(formatResetCountdown(now, now)).toBe('0m');
  });

  it('clamps past targets to 0m', () => {
    expect(formatResetCountdown(now - 5 * MINUTE, now)).toBe('0m');
  });
});
