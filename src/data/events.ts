import { getTimeZoneOffsetMinutes, getZonedParts } from '../utils/timezoneUtils';

export const WEEKEND_SURGE_TIMEZONE = 'Europe/Paris';
export const WEEKEND_SURGE_START_HOUR_PARIS = 18;
export const WEEKEND_SURGE_END_HOUR_PARIS = 0;
export const WEEKEND_SURGE_EPOCH_MONDAY_UTC = Date.UTC(2026, 0, 5);

export type WeekendSurgeEventId = 'goblin_rush' | 'forge_frenzy' | 'boss_bleed';

export type WeekendSurgeModifiers = {
  pveEnergyCost: number;
  pveXpMultiplier: number;
  upgradeCostMultiplier: number;
  salvageYieldMultiplier: number;
  bossHpMultiplier: number;
  bossConsolationMultiplier: number;
};

export type WeekendSurgeEventDef = {
  id: WeekendSurgeEventId;
  label: string;
  active: boolean;
  modifiers: WeekendSurgeModifiers | null;
};

export type WeekendSurgeState = {
  active: boolean;
  eventId: WeekendSurgeEventId | null;
  label: string;
  startsAt: Date;
  endsAt: Date;
  weekKey: string;
};

export const WEEKEND_SURGE_NEUTRAL_MODIFIERS: WeekendSurgeModifiers = {
  pveEnergyCost: 1,
  pveXpMultiplier: 1,
  upgradeCostMultiplier: 1,
  salvageYieldMultiplier: 1,
  bossHpMultiplier: 1,
  bossConsolationMultiplier: 1,
};

export const WEEKEND_SURGE_EVENTS: WeekendSurgeEventDef[] = [
  {
    id: 'goblin_rush',
    label: 'Goblin Rush',
    active: true,
    modifiers: {
      pveEnergyCost: 0,
      pveXpMultiplier: 2,
      upgradeCostMultiplier: 1,
      salvageYieldMultiplier: 1,
      bossHpMultiplier: 1,
      bossConsolationMultiplier: 1,
    },
  },
  {
    id: 'forge_frenzy',
    label: 'Forge Frenzy',
    active: true,
    modifiers: {
      pveEnergyCost: 1,
      pveXpMultiplier: 1,
      upgradeCostMultiplier: 0.7,
      salvageYieldMultiplier: 1.5,
      bossHpMultiplier: 1,
      bossConsolationMultiplier: 1,
    },
  },
  {
    id: 'boss_bleed',
    label: 'Boss Bleed',
    active: true,
    modifiers: {
      pveEnergyCost: 1,
      pveXpMultiplier: 1,
      upgradeCostMultiplier: 1,
      salvageYieldMultiplier: 1,
      bossHpMultiplier: 0.75,
      bossConsolationMultiplier: 2,
    },
  },
];

export let WEEKEND_SURGE_ENABLED = true;

export function setWeekendSurgeEnabled(enabled: boolean): void {
  WEEKEND_SURGE_ENABLED = enabled;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MS_PER_WEEK = 7 * MS_PER_DAY;
const KILLS_KEY_PREFIX = 'bitbrawler_weekend_surge_kills';

type WeekendWindow = {
  startsAt: Date;
  endsAt: Date;
  weekKey: string;
  weekIndex: number;
};

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function getParisWeekday(date: Date): number {
  const parts = getZonedParts(date, WEEKEND_SURGE_TIMEZONE);
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 12, 0, 0)).getUTCDay();
}

function parisLocalToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
): Date {
  const guessUtc = Date.UTC(year, month - 1, day, hour, minute, 0);
  const offset = getTimeZoneOffsetMinutes(new Date(guessUtc), WEEKEND_SURGE_TIMEZONE);
  const utc = guessUtc - offset * 60000;
  const secondOffset = getTimeZoneOffsetMinutes(new Date(utc), WEEKEND_SURGE_TIMEZONE);
  if (secondOffset !== offset) {
    return new Date(guessUtc - secondOffset * 60000);
  }
  return new Date(utc);
}

function getWeekendWindow(date: Date): WeekendWindow {
  const parts = getZonedParts(date, WEEKEND_SURGE_TIMEZONE);
  const weekday = getParisWeekday(date);
  const dayOffset =
    weekday === 5 || weekday === 6 || weekday === 0
      ? -((weekday + 2) % 7)
      : (5 - weekday + 7) % 7;
  const fridayUtc = Date.UTC(parts.year, parts.month - 1, parts.day + dayOffset);
  const friday = new Date(fridayUtc);
  const fridayYear = friday.getUTCFullYear();
  const fridayMonth = friday.getUTCMonth() + 1;
  const fridayDay = friday.getUTCDate();
  const monday = new Date(Date.UTC(fridayYear, fridayMonth - 1, fridayDay + 3));
  return {
    startsAt: parisLocalToUtc(
      fridayYear,
      fridayMonth,
      fridayDay,
      WEEKEND_SURGE_START_HOUR_PARIS,
      0,
    ),
    endsAt: parisLocalToUtc(
      monday.getUTCFullYear(),
      monday.getUTCMonth() + 1,
      monday.getUTCDate(),
      WEEKEND_SURGE_END_HOUR_PARIS,
      0,
    ),
    weekKey: `${fridayYear}-${pad2(fridayMonth)}-${pad2(fridayDay)}`,
    weekIndex: Math.floor((fridayUtc - WEEKEND_SURGE_EPOCH_MONDAY_UTC) / MS_PER_WEEK),
  };
}

function isSurgeWeek(weekIndex: number): boolean {
  return ((weekIndex % 2) + 2) % 2 === 0;
}

function getScheduledEvent(weekIndex: number): WeekendSurgeEventDef | null {
  const activeEvents = WEEKEND_SURGE_EVENTS.filter((event) => event.active);
  if (activeEvents.length === 0) return null;
  const surgeIndex = Math.floor(weekIndex / 2);
  const index = ((surgeIndex % activeEvents.length) + activeEvents.length) % activeEvents.length;
  return activeEvents[index];
}

export function getWeekendSurgeState(date: Date = new Date()): WeekendSurgeState {
  const window = getWeekendWindow(date);
  const scheduled = getScheduledEvent(window.weekIndex);
  const weekendEvent =
    WEEKEND_SURGE_ENABLED && isSurgeWeek(window.weekIndex) ? scheduled : null;
  const inWindow =
    date.getTime() >= window.startsAt.getTime() && date.getTime() < window.endsAt.getTime();
  return {
    active: weekendEvent !== null && inWindow,
    eventId: weekendEvent?.id ?? null,
    label: weekendEvent?.label ?? '',
    startsAt: window.startsAt,
    endsAt: window.endsAt,
    weekKey: window.weekKey,
  };
}

export function getWeekendSurgeModifiers(date: Date = new Date()): WeekendSurgeModifiers {
  const state = getWeekendSurgeState(date);
  if (!state.active || state.eventId === null) {
    return { ...WEEKEND_SURGE_NEUTRAL_MODIFIERS };
  }
  const event = WEEKEND_SURGE_EVENTS.find((candidate) => candidate.id === state.eventId);
  if (!event?.modifiers) {
    return { ...WEEKEND_SURGE_NEUTRAL_MODIFIERS };
  }
  return { ...event.modifiers };
}

function getStorage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function getWeekendSurgeKillsKey(weekKey: string): string {
  return `${KILLS_KEY_PREFIX}_${weekKey}`;
}

export function getWeekendSurgeKills(weekKey: string): number {
  const storage = getStorage();
  if (!storage) return 0;
  try {
    const raw = storage.getItem(getWeekendSurgeKillsKey(weekKey));
    if (!raw) return 0;
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed < 0) return 0;
    return parsed;
  } catch {
    return 0;
  }
}

export function addWeekendSurgeKills(weekKey: string, amount = 1): number {
  const increment = Number.isFinite(amount) ? Math.max(0, Math.floor(amount)) : 0;
  const next = getWeekendSurgeKills(weekKey) + increment;
  const storage = getStorage();
  if (!storage) return next;
  try {
    storage.setItem(getWeekendSurgeKillsKey(weekKey), String(next));
    return next;
  } catch {
    return getWeekendSurgeKills(weekKey);
  }
}

export function clearWeekendSurgeKills(weekKey: string): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(getWeekendSurgeKillsKey(weekKey));
  } catch {
    return;
  }
}
