import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  WEEKEND_SURGE_EVENTS,
  WEEKEND_SURGE_TIMEZONE,
  addWeekendSurgeKills,
  clearWeekendSurgeKills,
  getWeekendSurgeKills,
  getWeekendSurgeKillsKey,
  getWeekendSurgeModifiers,
  getWeekendSurgeState,
  setWeekendSurgeEnabled,
} from '../../data/events';

function parisToUtc(year: number, month: number, day: number, hour: number, minute: number): Date {
  const guessUtc = Date.UTC(year, month - 1, day, hour, minute, 0);
  const getOffset = (ts: number) => {
    const d = new Date(ts);
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: WEEKEND_SURGE_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    const parts = formatter.formatToParts(d);
    const map: Record<string, string> = {};
    parts.forEach((p) => {
      if (p.type !== 'literal') map[p.type] = p.value;
    });
    const zonedAsUtc = Date.UTC(
      Number(map.year),
      Number(map.month) - 1,
      Number(map.day),
      Number(map.hour),
      Number(map.minute),
      Number(map.second),
    );
    return (zonedAsUtc - ts) / 60000;
  };
  let offset = getOffset(guessUtc);
  let utc = guessUtc - offset * 60000;
  const secondOffset = getOffset(utc);
  if (secondOffset !== offset) {
    offset = secondOffset;
    utc = guessUtc - offset * 60000;
  }
  return new Date(utc);
}

const ON_WEEKEND_FRIDAY = parisToUtc(2026, 9, 4, 19, 0);
const OFF_WEEKEND_FRIDAY = parisToUtc(2026, 9, 11, 19, 0);
const BOSS_BLEED_FRIDAY = ON_WEEKEND_FRIDAY;
const GOBLIN_RUSH_FRIDAY = parisToUtc(2026, 9, 18, 19, 0);
const FORGE_FRENZY_FRIDAY = parisToUtc(2026, 10, 2, 19, 0);
const NEXT_BOSS_BLEED_FRIDAY = parisToUtc(2026, 10, 16, 19, 0);
const NEUTRAL_MODIFIERS = {
  pveEnergyCost: 1,
  pveXpMultiplier: 1,
  upgradeCostMultiplier: 1,
  salvageYieldMultiplier: 1,
  bossHpMultiplier: 1,
  bossConsolationMultiplier: 1,
};

afterEach(() => {
  setWeekendSurgeEnabled(true);
  vi.unstubAllGlobals();
});

describe('Weekend Surge calendar', () => {
  it('exposes Europe/Paris as timezone', () => {
    expect(WEEKEND_SURGE_TIMEZONE).toBe('Europe/Paris');
  });

  it('is inactive Friday 17:59 Paris', () => {
    expect(getWeekendSurgeState(parisToUtc(2026, 9, 4, 17, 59)).active).toBe(false);
  });

  it('is active Friday 18:00 Paris', () => {
    expect(getWeekendSurgeState(parisToUtc(2026, 9, 4, 18, 0)).active).toBe(true);
  });

  it('is active Sunday 23:59 Paris', () => {
    expect(getWeekendSurgeState(parisToUtc(2026, 9, 6, 23, 59)).active).toBe(true);
  });

  it('is inactive Monday 00:00 Paris', () => {
    expect(getWeekendSurgeState(parisToUtc(2026, 9, 7, 0, 0)).active).toBe(false);
  });

  it('alternates one weekend out of two', () => {
    expect(getWeekendSurgeState(ON_WEEKEND_FRIDAY).active).toBe(true);
    expect(getWeekendSurgeState(OFF_WEEKEND_FRIDAY).active).toBe(false);
    expect(getWeekendSurgeState(GOBLIN_RUSH_FRIDAY).active).toBe(true);
  });

  it('keeps the same weekKey from Friday to Sunday', () => {
    const fridayKey = getWeekendSurgeState(parisToUtc(2026, 9, 4, 19, 0)).weekKey;
    expect(getWeekendSurgeState(parisToUtc(2026, 9, 5, 12, 0)).weekKey).toBe(fridayKey);
    expect(getWeekendSurgeState(parisToUtc(2026, 9, 6, 23, 59)).weekKey).toBe(fridayKey);
    expect(getWeekendSurgeState(OFF_WEEKEND_FRIDAY).weekKey).not.toBe(fridayKey);
  });

  it('exposes the Friday 18:00 to Monday 00:00 Paris window', () => {
    const state = getWeekendSurgeState(parisToUtc(2026, 9, 5, 12, 0));
    expect(state.startsAt).toEqual(parisToUtc(2026, 9, 4, 18, 0));
    expect(state.endsAt).toEqual(parisToUtc(2026, 9, 7, 0, 0));
    expect(state.endsAt.getTime() - state.startsAt.getTime()).toBe(54 * 3600 * 1000);
  });

  it('uses 17:00 UTC in winter and 16:00 UTC in summer for the start', () => {
    expect(getWeekendSurgeState(parisToUtc(2026, 1, 9, 12, 0)).startsAt.getUTCHours()).toBe(17);
    expect(getWeekendSurgeState(parisToUtc(2026, 9, 4, 12, 0)).startsAt.getUTCHours()).toBe(16);
  });

  it('handles the spring DST change (53h window)', () => {
    const state = getWeekendSurgeState(parisToUtc(2026, 3, 28, 12, 0));
    expect(state.startsAt).toEqual(parisToUtc(2026, 3, 27, 18, 0));
    expect(state.endsAt).toEqual(parisToUtc(2026, 3, 30, 0, 0));
    expect(state.endsAt.getTime() - state.startsAt.getTime()).toBe(53 * 3600 * 1000);
  });

  it('handles the autumn DST change (55h window)', () => {
    const state = getWeekendSurgeState(parisToUtc(2026, 10, 24, 12, 0));
    expect(state.startsAt).toEqual(parisToUtc(2026, 10, 23, 18, 0));
    expect(state.endsAt).toEqual(parisToUtc(2026, 10, 26, 0, 0));
    expect(state.endsAt.getTime() - state.startsAt.getTime()).toBe(55 * 3600 * 1000);
  });
});

describe('Weekend Surge modifiers', () => {
  it('applies Goblin Rush during its active window', () => {
    expect(getWeekendSurgeModifiers(GOBLIN_RUSH_FRIDAY)).toEqual({
      ...NEUTRAL_MODIFIERS,
      pveEnergyCost: 0,
      pveXpMultiplier: 2,
    });
  });

  it('applies Forge Frenzy during its active window', () => {
    expect(getWeekendSurgeModifiers(FORGE_FRENZY_FRIDAY)).toEqual({
      ...NEUTRAL_MODIFIERS,
      upgradeCostMultiplier: 0.7,
      salvageYieldMultiplier: 1.5,
    });
  });

  it('applies Boss Bleed during its active window', () => {
    expect(getWeekendSurgeModifiers(BOSS_BLEED_FRIDAY)).toEqual({
      ...NEUTRAL_MODIFIERS,
      bossHpMultiplier: 0.75,
      bossConsolationMultiplier: 2,
    });
  });

  it('rotates the active event on each surge weekend', () => {
    expect(getWeekendSurgeState(BOSS_BLEED_FRIDAY).eventId).toBe('boss_bleed');
    expect(getWeekendSurgeState(GOBLIN_RUSH_FRIDAY).eventId).toBe('goblin_rush');
    expect(getWeekendSurgeState(FORGE_FRENZY_FRIDAY).eventId).toBe('forge_frenzy');
    expect(getWeekendSurgeState(NEXT_BOSS_BLEED_FRIDAY).eventId).toBe('boss_bleed');
  });

  it('stays neutral before the window', () => {
    expect(getWeekendSurgeModifiers(parisToUtc(2026, 9, 4, 17, 59))).toEqual(NEUTRAL_MODIFIERS);
  });

  it('stays neutral on the off weekend', () => {
    expect(getWeekendSurgeModifiers(OFF_WEEKEND_FRIDAY)).toEqual(NEUTRAL_MODIFIERS);
    expect(getWeekendSurgeState(OFF_WEEKEND_FRIDAY).eventId).toBeNull();
  });
});

describe('Weekend Surge kill-switch', () => {
  it('disables every modifier and the active state when off', () => {
    const date = FORGE_FRENZY_FRIDAY;
    expect(getWeekendSurgeState(date).active).toBe(true);
    setWeekendSurgeEnabled(false);
    expect(getWeekendSurgeState(date).active).toBe(false);
    expect(getWeekendSurgeModifiers(date)).toEqual(NEUTRAL_MODIFIERS);
  });
});

describe('Weekend Surge event table', () => {
  it('has three active rotation events: Goblin Rush, Forge Frenzy and Boss Bleed', () => {
    expect(WEEKEND_SURGE_EVENTS.filter((event) => event.active).map((event) => event.id)).toEqual([
      'goblin_rush',
      'forge_frenzy',
      'boss_bleed',
    ]);
  });

  it('gives Boss Bleed its boss-only modifiers', () => {
    const event = WEEKEND_SURGE_EVENTS.find((candidate) => candidate.id === 'boss_bleed');
    expect(event).toBeDefined();
    expect(event?.active).toBe(true);
    expect(event?.modifiers).toEqual({
      ...NEUTRAL_MODIFIERS,
      bossHpMultiplier: 0.75,
      bossConsolationMultiplier: 2,
    });
  });
});

describe('Weekend Surge kill counter', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('stores kills per weekKey without leaking to another weekend', () => {
    const onKey = getWeekendSurgeState(ON_WEEKEND_FRIDAY).weekKey;
    const offKey = getWeekendSurgeState(OFF_WEEKEND_FRIDAY).weekKey;
    expect(getWeekendSurgeKillsKey(onKey)).not.toBe(getWeekendSurgeKillsKey(offKey));
    expect(getWeekendSurgeKills(onKey)).toBe(0);
    expect(addWeekendSurgeKills(onKey)).toBe(1);
    expect(addWeekendSurgeKills(onKey, 2)).toBe(3);
    expect(getWeekendSurgeKills(onKey)).toBe(3);
    expect(getWeekendSurgeKills(offKey)).toBe(0);
    clearWeekendSurgeKills(onKey);
    expect(getWeekendSurgeKills(onKey)).toBe(0);
  });

  it('ignores invalid amounts and stored values', () => {
    const key = '2026-09-04';
    expect(addWeekendSurgeKills(key, Number.NaN)).toBe(0);
    expect(addWeekendSurgeKills(key, -5)).toBe(0);
    localStorage.setItem(getWeekendSurgeKillsKey(key), 'not-a-number');
    expect(getWeekendSurgeKills(key)).toBe(0);
  });

  it('tolerates a missing localStorage', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(getWeekendSurgeKills('2026-09-04')).toBe(0);
    expect(addWeekendSurgeKills('2026-09-04')).toBe(1);
    expect(() => clearWeekendSurgeKills('2026-09-04')).not.toThrow();
  });

  it('tolerates a throwing localStorage', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('quota');
      },
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => {
        throw new Error('quota');
      },
    });
    expect(getWeekendSurgeKills('2026-09-04')).toBe(0);
    expect(addWeekendSurgeKills('2026-09-04')).toBe(0);
    expect(() => clearWeekendSurgeKills('2026-09-04')).not.toThrow();
  });
});
