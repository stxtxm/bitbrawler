import { Character } from '../types/Character';
import { GAME_RULES } from '../config/gameRules';
import { getDailyResetKey } from './dailyReset';
import { canRollLootbox } from './lootboxUtils';
import { getRival, isRivalOvertaking, isRivalStale, type RivalState } from './rivalUtils';
import { toFiniteTimestamp } from './timestampUtils';

export const REMINDER_WINDOW_MS = 24 * 60 * 60 * 1000;

export type ReminderType =
  | 'streak_danger'
  | 'lootbox'
  | 'event'
  | 'session_wrap'
  | 'rival_overtake';

export interface ReminderMessage {
  type: ReminderType;
  title: string;
  body: string;
  url: string;
}

export interface ActiveEvent {
  id: string;
  title: string;
  startsAt: number;
  endsAt?: number;
  url?: string;
}

export const createReminderMessage = (type: ReminderType, count: number): ReminderMessage => {
  switch (type) {
    case 'streak_danger':
      return {
        type,
        title: '🔥 Streak en danger !',
        body: `🔥 Ton streak de ${count} jours expire dans 12h !`,
        url: '/',
      };
    case 'lootbox':
      return {
        type,
        title: '🎁 Lootbox quotidienne',
        body: "🎁 Ta lootbox quotidienne t'attend !",
        url: '/arena',
      };
    case 'event':
      return {
        type,
        title: '⚔️ Nouvel event',
        body: '⚔️ Un nouvel event a commencé !',
        url: '/arena',
      };
    case 'session_wrap':
      return {
        type,
        title: '⚡ Énergie pleine',
        body:
          count > 0
            ? `⚡ Ton énergie est pleine — ${count} combats disponibles !`
            : "⚡ Ton énergie est pleine — tes combats t'attendent !",
        url: '/arena',
      };
    case 'rival_overtake':
      return {
        type,
        title: '⚔️ Rival en tête',
        body: '⚔️ Ton rival vient de te dépasser ! Prends ta revanche en PvP.',
        url: '/arena',
      };
  }
};

export const isStreakInDanger = (char: Character, now: number): boolean => {
  const lastActive = toFiniteTimestamp(char.lastActive);
  if (lastActive <= 0) return false;
  return now - lastActive > REMINDER_WINDOW_MS;
};

export const isLootReminderAvailable = (char: Character, now: number): boolean =>
  canRollLootbox(char.lastLootRoll, now);

export const isEventActive = (event: ActiveEvent, now: number): boolean =>
  event.startsAt <= now && (event.endsAt === undefined || event.endsAt >= now);

export const getReminderType = (
  char: Character,
  now: number,
  events: ActiveEvent[] = [],
  rival?: RivalState | null
): ReminderMessage | null => {
  if (isStreakInDanger(char, now)) {
    const streak = char.idleStreak ?? char.lootboxStreak ?? 0;
    return createReminderMessage('streak_danger', streak);
  }
  if (isLootReminderAvailable(char, now)) {
    return createReminderMessage('lootbox', 0);
  }
  if (events.some((event) => isEventActive(event, now))) {
    return createReminderMessage('event', 0);
  }
  const currentRival = rival === undefined ? getRival() : rival;
  if (
    currentRival &&
    !isRivalStale(currentRival, char.level, now) &&
    isRivalOvertaking(currentRival)
  ) {
    return createReminderMessage('rival_overtake', currentRival.wins);
  }
  return null;
};

export const shouldSendToday = (lastSentAt: number | undefined, now: number): boolean =>
  lastSentAt === undefined || getDailyResetKey(lastSentAt) !== getDailyResetKey(now);

export const getSessionWrapReminder = (
  enabled: boolean,
  lastSentAt: number | undefined,
  now: number,
  fightsAvailable: number = GAME_RULES.COMBAT.MAX_DAILY_FIGHTS
): ReminderMessage | null => {
  if (!enabled) return null;
  if (!shouldSendToday(lastSentAt, now)) return null;
  return createReminderMessage('session_wrap', fightsAvailable);
};
