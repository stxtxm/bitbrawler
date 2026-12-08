import { IDLE_CONFIG } from '../config/idleConfig';
import { getNextDailyResetAt } from './dailyReset';
import { canRollLootbox } from './lootboxUtils';
import { toFiniteTimestamp } from './timestampUtils';

export const IDLE_CAP_MS = IDLE_CONFIG.MAX_OFFLINE_HOURS * 3_600_000;
export const IDLE_CAP_HOURS = `${IDLE_CONFIG.MAX_OFFLINE_HOURS} h`;

export interface IdleCapState {
  reached: boolean;
  capAt: number;
  remainingMs: number;
}

export type IdleSessionReason = 'idle_cap' | 'lootbox';

export interface NextIdleSession {
  at: number;
  reason: IdleSessionReason;
}

export const getIdleCapReachedAt = (lastActive: unknown, now: number = Date.now()): number => {
  const activeAt = toFiniteTimestamp(lastActive);
  return activeAt > 0 ? activeAt + IDLE_CAP_MS : now;
};

export const getIdleCapState = (lastActive: unknown, now: number = Date.now()): IdleCapState => {
  const capAt = getIdleCapReachedAt(lastActive, now);
  const remainingMs = Math.max(0, capAt - now);
  return { reached: remainingMs === 0, capAt, remainingMs };
};

export const getMsUntilIdleCap = (lastActive: unknown, now: number = Date.now()): number =>
  getIdleCapState(lastActive, now).remainingMs;

export const getNextIdleSession = (
  lastActive: unknown,
  lastLootRoll: unknown,
  now: number = Date.now()
): NextIdleSession => {
  if (getIdleCapReachedAt(lastActive, now) <= now) {
    return { at: now, reason: 'idle_cap' };
  }
  if (canRollLootbox(lastLootRoll, now)) {
    return { at: now, reason: 'lootbox' };
  }
  return { at: getNextDailyResetAt(now), reason: 'lootbox' };
};
