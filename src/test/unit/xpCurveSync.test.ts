import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { getXpRequiredForNextLevel, getTotalXpForLevel } from '../../utils/xpUtils';
import {
  calculateIdleEssence as clientIdleEssence,
  calculateOfflineIdleXp as clientOfflineXp,
  calculateDualOfflineIdleXp as clientDualOfflineXp,
  getIdleActiveContext as clientIdleActiveContext,
} from '../../utils/idleXpUtils';
import {
  EARLY_SHIFT,
  IDLE_MODIFIER,
  OFFLINE_XP_MODIFIER,
  ESSENCE_BASE_RATE,
  ESSENCE_LEVEL_SCALE,
  ESSENCE_EARLY_GAME_MAX_LEVEL,
  ESSENCE_EARLY_GAME_MULT,
  OFFLINE_ESSENCE_MODIFIER,
  IDLE_MONSTER_POWER_MULT,
  DUAL_PASSIVE_XP_MULTIPLIER,
  DUAL_SYNERGY_PER_ACTIVE_FIGHT,
  DUAL_SYNERGY_BONUS,
  DUAL_SYNERGY_FIGHTS_CAP,
  DUAL_MAX_PASSIVE_RATIO,
  xpForNextLevel,
  totalXpForLevel,
  calculateIdleEssence as serverIdleEssence,
  calculateOfflineIdleXp as serverOfflineXp,
  calculateDualOfflineIdleXp as serverDualOfflineXp,
  getDualActiveContext as serverDualActiveContext,
} from '../../../api/idle-processor';
import { IDLE_CONFIG } from '../../config/idleConfig';
import { DUAL_XP_CONFIG } from '../../config/dualXPConfig';

describe('XP curve sync between client and server API', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-09-14T10:00:00Z'))
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks();
  });

  it('should have identical XP curve constants', () => {
    // EARLY_SHIFT must match src/utils/xpUtils.ts (client source of truth).
    // If the client curve changes, this test fails until the server is updated.
    expect(EARLY_SHIFT).toBe(0);
    expect(IDLE_MODIFIER).toBe(IDLE_CONFIG.XP_MODIFIER);
    expect(OFFLINE_XP_MODIFIER).toBe(IDLE_CONFIG.OFFLINE_XP_MODIFIER);
  });

  it('should have matching per-level XP thresholds for levels 1 through 30', () => {
    for (let lvl = 1; lvl <= 30; lvl++) {
      const client = getXpRequiredForNextLevel(lvl);
      const server = xpForNextLevel(lvl);
      expect(server).toBe(client);
    }
  });

  it('should have matching cumulative XP for levels 1 through 30', () => {
    for (let lvl = 1; lvl <= 30; lvl++) {
      const client = getTotalXpForLevel(lvl);
      const server = totalXpForLevel(lvl);
      expect(server).toBe(client);
    }
  });

  it('should award identical offline XP per fight (fixed variance)', () => {
    // Mock Math.random so variance = 1.0 on both sides
    vi.spyOn(Math, 'random').mockReturnValue(0.5);

    for (let lvl = 1; lvl <= 30; lvl++) {
      const clientWin = clientOfflineXp(true, lvl);
      const serverWin = serverOfflineXp(true, lvl);
      expect(serverWin).toBe(clientWin);

      const clientLoss = clientOfflineXp(false, lvl);
      const serverLoss = serverOfflineXp(false, lvl);
      expect(serverLoss).toBe(clientLoss);
    }
  });

  it('should keep the early-game essence constants in sync', () => {
    expect(ESSENCE_EARLY_GAME_MAX_LEVEL).toBe(IDLE_CONFIG.ESSENCE.EARLY_GAME_MAX_LEVEL);
    expect(ESSENCE_EARLY_GAME_MULT).toBe(IDLE_CONFIG.ESSENCE.EARLY_GAME_MULT);
  });

  it('should keep the idle essence base rate and level scale in sync', () => {
    expect(ESSENCE_BASE_RATE).toBe(IDLE_CONFIG.ESSENCE.BASE_RATE);
    expect(ESSENCE_LEVEL_SCALE).toBe(IDLE_CONFIG.ESSENCE.LEVEL_SCALE);
  });

  it('should use the updated essence economy rates on both client and server (#2123, #2156, #2160)', () => {
    expect(ESSENCE_BASE_RATE).toBe(3.25);
    expect(ESSENCE_LEVEL_SCALE).toBe(0.15);
    expect(ESSENCE_EARLY_GAME_MULT).toBe(3);
    expect(IDLE_CONFIG.ESSENCE.BASE_RATE).toBe(3.25);
    expect(IDLE_CONFIG.ESSENCE.LEVEL_SCALE).toBe(0.15);
    expect(IDLE_CONFIG.ESSENCE.EARLY_GAME_MULT).toBe(3);
    expect(serverIdleEssence(true, 10, 10, 10, ESSENCE_BASE_RATE)).toBeCloseTo(
      clientIdleEssence(true, 10, 10, 10) * OFFLINE_ESSENCE_MODIFIER,
      10,
    );
  });

  it('should keep the idle monster difficulty in sync', () => {
    expect(IDLE_MONSTER_POWER_MULT).toBe(IDLE_CONFIG.COMBAT.MONSTER_POWER_MULT);
  });

  it('should award identical early-game essence ratios (client vs server)', () => {
    for (let level = 1; level <= 12; level++) {
      const client = clientIdleEssence(true, level, 10, 10);
      const server = serverIdleEssence(true, level, 10, 10);
      expect(server).toBeCloseTo(client * OFFLINE_ESSENCE_MODIFIER, 10);
    }
  });

  it('should keep the dual XP constants in sync', () => {
    expect(DUAL_PASSIVE_XP_MULTIPLIER).toBe(DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER);
    expect(DUAL_SYNERGY_PER_ACTIVE_FIGHT).toBe(DUAL_XP_CONFIG.SYNERGY_PER_ACTIVE_FIGHT);
    expect(DUAL_SYNERGY_BONUS).toBe(DUAL_XP_CONFIG.SYNERGY_BONUS);
    expect(DUAL_SYNERGY_FIGHTS_CAP).toBe(DUAL_XP_CONFIG.SYNERGY_FIGHTS_CAP);
    expect(DUAL_MAX_PASSIVE_RATIO).toBe(DUAL_XP_CONFIG.MAX_PASSIVE_RATIO);
  });

  it('should extract the same active combat context on both sides', () => {
    const history = [
      { date: new Date('2026-09-14T09:00:00Z').getTime(), won: true, xpGained: 90 },
      { date: new Date('2026-09-14T08:00:00Z').getTime(), won: true, xpGained: 90 },
      { date: new Date('2026-09-14T07:00:00Z').getTime(), won: false, xpGained: 30 },
      { date: new Date('2026-09-13T19:00:00Z').getTime(), won: true, xpGained: 500 },
    ];
    const client = clientIdleActiveContext({ fightHistory: history } as Parameters<typeof clientIdleActiveContext>[0]);
    const server = serverDualActiveContext(history);
    expect(server).toEqual(client);
  });

  it('should award identical dual passive XP offline (fixed variance)', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    for (let level = 1; level <= 30; level++) {
      for (const activeFights of [0, 1, 4, 10]) {
        const context = {
          recentActiveFights: activeFights,
          activeWinStreak: activeFights,
          activeXpReference: activeFights * 100,
        };
        const client = clientDualOfflineXp(true, level, context);
        const server = serverDualOfflineXp(true, level, context);
        expect(server).toBe(client);
      }
    }
  });
});