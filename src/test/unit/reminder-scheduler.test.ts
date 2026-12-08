import { afterEach, beforeEach, describe, it, expect } from 'vitest';
import { Character } from '../../types/Character';
import {
  getReminderType,
  shouldSendToday,
  createReminderMessage,
  isStreakInDanger,
  isLootReminderAvailable,
  isEventActive,
  getSessionWrapReminder,
  ActiveEvent,
} from '../../utils/reminderScheduler';
import {
  RIVAL_MAX_AGE_MS,
  assignRival,
  clearRival,
  recordRivalFight,
  type RivalState,
} from '../../utils/rivalUtils';

const NOW = Date.UTC(2025, 0, 2, 1, 0, 0); // 02:00 Paris (CET), Jan 2 2025

const makeChar = (overrides: Partial<Character> = {}): Character => ({
  seed: 'seed-1',
  name: 'Hero',
  gender: 'male',
  level: 1,
  experience: 0,
  strength: 5,
  vitality: 5,
  dexterity: 5,
  luck: 5,
  intelligence: 5,
  focus: 5,
  hp: 50,
  maxHp: 50,
  wins: 0,
  losses: 0,
  fightsLeft: 5,
  lastFightReset: 0,
  ...overrides,
});

const activeEvent: ActiveEvent = { id: 'winter', title: 'Winter Hunt', startsAt: NOW - 3 * 60 * 60 * 1000 };

describe('shouldSendToday', () => {
  it('returns true when never sent before', () => {
    expect(shouldSendToday(undefined, NOW)).toBe(true);
  });

  it('returns true when last sent on a previous day', () => {
    const prevDay = Date.UTC(2025, 0, 1, 1, 0, 0); // previous Paris day
    expect(shouldSendToday(prevDay, NOW)).toBe(true);
  });

  it('returns false when already sent today', () => {
    const today = Date.UTC(2025, 0, 2, 0, 5, 0); // 01:05 Paris, same day
    expect(shouldSendToday(today, NOW)).toBe(false);
  });
});

describe('createReminderMessage', () => {
  it('builds streak_danger message with the streak count', () => {
    const msg = createReminderMessage('streak_danger', 7);
    expect(msg.type).toBe('streak_danger');
    expect(msg.title).toContain('Streak');
    expect(msg.body).toContain('7');
    expect(typeof msg.url).toBe('string');
  });

  it('builds lootbox message', () => {
    const msg = createReminderMessage('lootbox', 0);
    expect(msg.type).toBe('lootbox');
    expect(msg.body).toContain('lootbox');
  });

  it('builds event message', () => {
    const msg = createReminderMessage('event', 0);
    expect(msg.type).toBe('event');
    expect(msg.body).toContain('event');
  });
});

describe('session_wrap reminder', () => {
  it('builds a positive reward message with the fights available', () => {
    const msg = createReminderMessage('session_wrap', 5);
    expect(msg.type).toBe('session_wrap');
    expect(msg.body).toContain('5');
    expect(msg.body).toContain('combats disponibles');
    expect(msg.body.toLowerCase()).toContain('énergie');
    expect(msg.body.toLowerCase()).not.toContain('expire');
  });

  it('is not produced when the local flag is disabled', () => {
    expect(getSessionWrapReminder(false, undefined, NOW)).toBeNull();
  });

  it('is produced when explicitly enabled', () => {
    const msg = getSessionWrapReminder(true, undefined, NOW, 5);
    expect(msg?.type).toBe('session_wrap');
    expect(msg?.body).toContain('5');
  });

  it('is blocked by shouldSendToday on a second call the same day', () => {
    const first = getSessionWrapReminder(true, undefined, NOW);
    expect(first?.type).toBe('session_wrap');
    expect(getSessionWrapReminder(true, NOW, NOW + 60 * 1000)).toBeNull();
  });

  it('is produced again on the next reset day', () => {
    const nextDay = NOW + 24 * 60 * 60 * 1000;
    expect(getSessionWrapReminder(true, NOW, nextDay)?.type).toBe('session_wrap');
  });
});

describe('isStreakInDanger', () => {
  it('is false when char has never been active', () => {
    expect(isStreakInDanger(makeChar({ lastActive: undefined }), NOW)).toBe(false);
    expect(isStreakInDanger(makeChar({ lastActive: 0 }), NOW)).toBe(false);
  });

  it('is false when active within the last 24h', () => {
    expect(isStreakInDanger(makeChar({ lastActive: NOW - 60 * 60 * 1000 }), NOW)).toBe(false);
  });

  it('is true when inactive for more than 24h', () => {
    expect(isStreakInDanger(makeChar({ lastActive: NOW - 25 * 60 * 60 * 1000 }), NOW)).toBe(true);
  });

  it('is true when lastActive is a legacy ISO string older than 24h', () => {
    const legacyIso = new Date(NOW - 25 * 60 * 60 * 1000).toISOString() as unknown as number;
    expect(isStreakInDanger(makeChar({ lastActive: legacyIso }), NOW)).toBe(true);
  });
});

describe('isLootReminderAvailable', () => {
  it('is true when never rolled', () => {
    expect(isLootReminderAvailable(makeChar({ lastLootRoll: undefined }), NOW)).toBe(true);
  });

  it('is true when last roll was a previous day', () => {
    const previousDay = Date.UTC(2025, 0, 1, 1, 0, 0);
    expect(isLootReminderAvailable(makeChar({ lastLootRoll: previousDay }), NOW)).toBe(true);
  });

  it('is false when already rolled today', () => {
    const today = Date.UTC(2025, 0, 2, 0, 5, 0);
    expect(isLootReminderAvailable(makeChar({ lastLootRoll: today }), NOW)).toBe(false);
  });
});

describe('isEventActive', () => {
  it('is true for a started, not ended event', () => {
    expect(isEventActive(activeEvent, NOW)).toBe(true);
  });

  it('is false for a future event', () => {
    expect(isEventActive({ ...activeEvent, startsAt: NOW + 60 * 60 * 1000 }, NOW)).toBe(false);
  });

  it('is false for an ended event', () => {
    expect(isEventActive({ ...activeEvent, endsAt: NOW - 60 * 60 * 1000 }, NOW)).toBe(false);
  });
});

describe('getReminderType', () => {
  it('returns streak_danger with idle streak count', () => {
    const res = getReminderType(
      makeChar({ lastActive: NOW - 30 * 60 * 60 * 1000, idleStreak: 5 }),
      NOW
    );
    expect(res?.type).toBe('streak_danger');
    expect(res?.body).toContain('5');
  });

  it('falls back to lootboxStreak when idleStreak is missing', () => {
    const res = getReminderType(
      makeChar({ lastActive: NOW - 30 * 60 * 60 * 1000, lootboxStreak: 3 }),
      NOW
    );
    expect(res?.type).toBe('streak_danger');
    expect(res?.body).toContain('3');
  });

  it('returns lootbox when streak is safe and a roll is available', () => {
    const res = getReminderType(
      makeChar({ lastActive: NOW - 60 * 60 * 1000, lastLootRoll: Date.UTC(2025, 0, 1, 1, 0, 0) }),
      NOW
    );
    expect(res?.type).toBe('lootbox');
  });

  it('respects priority: streak_danger beats lootbox', () => {
    const res = getReminderType(
      makeChar({
        lastActive: NOW - 30 * 60 * 60 * 1000,
        lastLootRoll: Date.UTC(2025, 0, 1, 1, 0, 0),
      }),
      NOW
    );
    expect(res?.type).toBe('streak_danger');
  });

  it('returns event when loot rolled today and an active event exists', () => {
    const res = getReminderType(
      makeChar({ lastActive: NOW - 60 * 60 * 1000, lastLootRoll: Date.UTC(2025, 0, 2, 0, 5, 0) }),
      NOW,
      [activeEvent]
    );
    expect(res?.type).toBe('event');
  });

  it('returns lootbox before event (priority order)', () => {
    const res = getReminderType(
      makeChar({ lastActive: NOW - 60 * 60 * 1000, lastLootRoll: Date.UTC(2025, 0, 1, 1, 0, 0) }),
      NOW,
      [activeEvent]
    );
    expect(res?.type).toBe('lootbox');
  });

  it('returns null when no condition triggers', () => {
    const res = getReminderType(
      makeChar({ lastActive: NOW - 60 * 60 * 1000, lastLootRoll: Date.UTC(2025, 0, 2, 0, 5, 0) }),
      NOW
    );
    expect(res).toBeNull();
  });
});

describe('rival overtake reminder', () => {
  const makeRival = (overrides: Partial<RivalState> = {}): RivalState => ({
    id: 'bot-kael',
    name: 'Kael',
    seed: 'seed-kael',
    gender: 'male',
    level: 1,
    wins: 0,
    losses: 0,
    assignedAt: NOW,
    updatedAt: NOW,
    ...overrides,
  });

  const idleChar = makeChar({
    lastActive: NOW - 60 * 60 * 1000,
    lastLootRoll: Date.UTC(2025, 0, 2, 0, 5, 0),
  });

  beforeEach(() => {
    localStorage.clear();
    clearRival();
  });

  afterEach(() => {
    localStorage.clear();
    clearRival();
  });

  it('builds a rival_overtake message with a revenge CTA to the arena', () => {
    const msg = createReminderMessage('rival_overtake', 3);

    expect(msg.type).toBe('rival_overtake');
    expect(msg.title.toLowerCase()).toContain('rival');
    expect(msg.body).toContain('dépasser');
    expect(msg.body.toLowerCase()).toContain('revanche');
    expect(msg.url).toBe('/arena');
  });

  it('returns the rival reminder when the rival leads the head-to-head', () => {
    const res = getReminderType(idleChar, NOW, [], makeRival({ wins: 3, losses: 1 }));

    expect(res?.type).toBe('rival_overtake');
  });

  it('does not produce a rival reminder when the rival is not ahead', () => {
    expect(getReminderType(idleChar, NOW, [], makeRival({ wins: 2, losses: 2 }))).toBeNull();
    expect(getReminderType(idleChar, NOW, [], makeRival({ wins: 2, losses: 3 }))).toBeNull();
  });

  it('does not produce a rival reminder when the rival state is explicitly null', () => {
    expect(getReminderType(idleChar, NOW, [], null)).toBeNull();
  });

  it('does not produce a rival reminder for a stale rival', () => {
    const stale = makeRival({ wins: 3, losses: 1, updatedAt: NOW - RIVAL_MAX_AGE_MS });

    expect(getReminderType(idleChar, NOW, [], stale)).toBeNull();
  });

  it('preserves priority: streak danger, lootbox and event beat the rival reminder', () => {
    const leadingRival = makeRival({ wins: 3, losses: 1 });

    const streak = getReminderType(
      makeChar({
        lastActive: NOW - 30 * 60 * 60 * 1000,
        lastLootRoll: Date.UTC(2025, 0, 2, 0, 5, 0),
      }),
      NOW,
      [],
      leadingRival
    );
    expect(streak?.type).toBe('streak_danger');

    const lootbox = getReminderType(
      makeChar({ lastActive: NOW - 60 * 60 * 1000, lastLootRoll: Date.UTC(2025, 0, 1, 1, 0, 0) }),
      NOW,
      [],
      leadingRival
    );
    expect(lootbox?.type).toBe('lootbox');

    const event = getReminderType(idleChar, NOW, [activeEvent], leadingRival);
    expect(event?.type).toBe('event');
  });

  it('reads the rival from localStorage when no rival state is passed', () => {
    const stored = assignRival(
      { id: 'bot-kael', name: 'Kael', seed: 'seed-kael', gender: 'male', level: 1 },
      NOW
    );
    recordRivalFight(stored, false, NOW);

    expect(getReminderType(idleChar, NOW)?.type).toBe('rival_overtake');
  });
});
