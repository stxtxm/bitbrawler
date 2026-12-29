import { describe, it, expect } from 'vitest';
import {
  ACTIVE_XP_MILESTONES,
  GAME_RULES,
  getActiveWinEssence,
  getIdleWinEssence,
  getNewlyUnlockedActiveXpMilestones,
  getNextActiveXpMilestone,
  getUnlockedActiveXpMilestones,
} from '../../config/gameRules';
import { COMBAT_BALANCE } from '../../config/combatBalance';

describe('Game rules', () => {
  it('POINTS_PER_LEVEL is positive', () => {
    expect(GAME_RULES.STATS.POINTS_PER_LEVEL).toBeGreaterThan(0);
  });

  it('COMBAT XP_WIN is greater than XP_LOSS', () => {
    expect(GAME_RULES.COMBAT.XP_WIN).toBeGreaterThan(GAME_RULES.COMBAT.XP_LOSS);
  });

  it('has daily fight limits', () => {
    expect(GAME_RULES.COMBAT.MAX_DAILY_FIGHTS).toBeGreaterThan(0);
    expect(GAME_RULES.COMBAT.MAX_DAILY_PVE_FIGHTS).toBeGreaterThan(0);
  });

  it('COMBAT MAX_DURATION_MS is 30000 (30s cap)', () => {
    expect(GAME_RULES.COMBAT.MAX_DURATION_MS).toBe(30000);
  });

  it('COMBAT MAX_DURATION_MS mirrors COMBAT_BALANCE.maxDurationMs', () => {
    expect(GAME_RULES.COMBAT.MAX_DURATION_MS).toBe(COMBAT_BALANCE.maxDurationMs);
  });

  it('PVE XP modifier gives 200% of PvP XP (bonus rewards to match PvP efficiency)', () => {
    expect(GAME_RULES.PVE.XP_MODIFIER).toBeGreaterThan(0);
    expect(GAME_RULES.PVE.XP_MODIFIER).toBe(2.0);
  });

  it('ASCENSION PVE_STAT_BONUS_PER_LEVEL is 0.10', () => {
    expect(GAME_RULES.ASCENSION.PVE_STAT_BONUS_PER_LEVEL).toBe(0.10);
  });

  it('PVE stat multiplier durcit les monstres aux bas niveaux (#2110)', () => {
    expect(GAME_RULES.PVE.STAT_MULTIPLIER).toBe(2.8);
  });

  it('PVE HP multiplier keeps monster HP at base + level growth (no raw HP inflation)', () => {
    expect(GAME_RULES.PVE.HP_MULTIPLIER).toBe(1.5);
  });

  it('PVE level boost provides challenge', () => {
    expect(GAME_RULES.PVE.LEVEL_BOOST).toBe(4);
  });

  it('boss HP multiplier stays aligned between fallback and void_titan tier (#2061)', () => {
    expect(GAME_RULES.BOSS.HP_MULTIPLIER).toBe(1.5);
    expect(GAME_RULES.BOSS_TIERS.void_titan.HP_MULTIPLIER).toBe(1.5);
  });

  it('boss stat multiplier stays aligned between fallback and void_titan tier (#2132)', () => {
    expect(GAME_RULES.BOSS.STAT_MULTIPLIER).toBe(1.0);
    expect(GAME_RULES.BOSS_TIERS.void_titan.STAT_MULTIPLIER).toBe(1.0);
  });

  it('reduces boss HP, stats and pity parameters across all tiers (#2132)', () => {
    const expected = {
      void_titan: { hp: 1.5, stats: 1.0 },
      stone_colossus: { hp: 2.0, stats: 1.15 },
      abyssal_monarch: { hp: 1.9, stats: 1.1 },
      eclipse_warden: { hp: 1.6, stats: 1.25 },
    } as const;

    for (const [bossId, values] of Object.entries(expected)) {
      const tier = GAME_RULES.BOSS_TIERS[bossId as keyof typeof expected];
      expect(tier.HP_MULTIPLIER).toBe(values.hp);
      expect(tier.STAT_MULTIPLIER).toBe(values.stats);
      expect(tier.PITY_STEP_DEFEATS).toBe(2);
      expect(tier.PITY_STEP_REDUCTION).toBe(0.25);
      expect(tier.PITY_CAP).toBe(0.6);
    }

    expect(GAME_RULES.BOSS.PITY_STEP_DEFEATS).toBe(2);
    expect(GAME_RULES.BOSS.PITY_STEP_REDUCTION).toBe(0.25);
    expect(GAME_RULES.BOSS.PITY_CAP).toBe(0.6);
  });

  it('BOTS config has positive values', () => {
    expect(GAME_RULES.BOTS.MIN_POPULATION).toBeGreaterThan(0);
    expect(GAME_RULES.BOTS.ACTIVITY_RATE).toBeGreaterThan(0);
    expect(GAME_RULES.BOTS.MAX_FIGHTS_PER_RUN).toBeGreaterThan(0);
  });

  it('BOTS population is slightly replenished for high-level matchmaking while staying lean for free tier', () => {
    expect(GAME_RULES.BOTS.GROWTH_CHANCE).toBe(0.07);
    expect(GAME_RULES.BOTS.MIN_LVL1_BOTS).toBeLessThanOrEqual(3);
    expect(GAME_RULES.BOTS.MIN_LVL1_PROTECTED).toBeLessThanOrEqual(3);
    expect(GAME_RULES.BOTS.LVL1_RESERVE_PER_HUMAN).toBeLessThanOrEqual(0.5);
    expect(GAME_RULES.BOTS.LVL1_RESERVE_BUFFER).toBeLessThanOrEqual(2);
    expect(GAME_RULES.BOTS.ACTIVITY_RATE).toBe(0.25);
    expect(GAME_RULES.BOTS.MIN_POPULATION).toBe(5);
    expect(GAME_RULES.BOTS.MAX_FIGHTS_PER_RUN).toBe(1);
  });
});

describe('Essence faucet helpers', () => {
  it('getActiveWinEssence returns 0 on defeat', () => {
    expect(getActiveWinEssence(false, 1)).toBe(0);
    expect(getActiveWinEssence(false, 50)).toBe(0);
  });

  it('getActiveWinEssence follows the expected curve and cap', () => {
    expect(getActiveWinEssence(true, 1)).toBe(2);
    expect(getActiveWinEssence(true, 2)).toBe(2);
    expect(getActiveWinEssence(true, 3)).toBe(3);
    expect(getActiveWinEssence(true, 4)).toBe(3);
    expect(getActiveWinEssence(true, 5)).toBe(3);
    expect(getActiveWinEssence(true, 6)).toBe(3);
    expect(getActiveWinEssence(true, 10)).toBe(5);
    expect(getActiveWinEssence(true, 20)).toBe(8);
    expect(getActiveWinEssence(true, 30)).toBe(12);
    expect(getActiveWinEssence(true, 50)).toBe(19);
    expect(getActiveWinEssence(true, 60)).toBe(20);
    expect(getActiveWinEssence(true, 99)).toBe(20);
  });

  it('boosts active win essence for levels 1-5 without inflating mid/end game', () => {
    const { BASE, EARLY_GAME_BASE, PER_LEVEL, CAP } = GAME_RULES.ESSENCE_FAUCET.ACTIVE;
    expect(EARLY_GAME_BASE).toBe(1.5);
    expect(BASE).toBe(1);
    let earlyBoost = 0;
    let earlyBaseline = 0;
    for (let level = 1; level <= 5; level++) {
      earlyBoost += getActiveWinEssence(true, level);
      earlyBaseline += Math.min(CAP, Math.round(BASE + level * PER_LEVEL));
    }
    expect(earlyBoost).toBeGreaterThan(earlyBaseline);
    for (let level = 6; level <= 99; level++) {
      expect(getActiveWinEssence(true, level)).toBe(
        Math.min(CAP, Math.round(BASE + level * PER_LEVEL)),
      );
    }
  });

  it('getIdleWinEssence returns 0 on defeat', () => {
    expect(getIdleWinEssence(false, 1)).toBe(0);
    expect(getIdleWinEssence(false, 50)).toBe(0);
  });

  it('getIdleWinEssence follows the expected curve and cap', () => {
    expect(getIdleWinEssence(true, 1)).toBe(2.26);
    expect(getIdleWinEssence(true, 20)).toBe(3.4);
    expect(getIdleWinEssence(true, 50)).toBe(5);
    expect(getIdleWinEssence(true, 60)).toBe(5);
    expect(getIdleWinEssence(true, 99)).toBe(5);
  });

  it('defines essence faucet parameters in GAME_RULES', () => {
    expect(GAME_RULES.ESSENCE_FAUCET.ACTIVE.BASE).toBe(1);
    expect(GAME_RULES.ESSENCE_FAUCET.ACTIVE.EARLY_GAME_BASE).toBe(1.5);
    expect(GAME_RULES.ESSENCE_FAUCET.ACTIVE.EARLY_GAME_MAX_LEVEL).toBe(5);
    expect(GAME_RULES.ESSENCE_FAUCET.ACTIVE.PER_LEVEL).toBe(0.35);
    expect(GAME_RULES.ESSENCE_FAUCET.ACTIVE.CAP).toBe(20);
    expect(GAME_RULES.ESSENCE_FAUCET.IDLE.BASE).toBe(2.2);
    expect(GAME_RULES.ESSENCE_FAUCET.IDLE.PER_LEVEL).toBe(0.06);
    expect(GAME_RULES.ESSENCE_FAUCET.IDLE.CAP).toBe(5);
  });

  it('raises new-player faucet constants while keeping unrelated combat constants', () => {
    expect(GAME_RULES.COMBAT.MAX_DAILY_FIGHTS).toBe(5);
    expect(GAME_RULES.BOSS.MAX_DAILY_ATTACKS).toBe(5);
    expect(GAME_RULES.ECONOMY.DAILY_LOGIN_ESSENCE).toBe(10);
    expect(GAME_RULES.ECONOMY.WELCOME_ESSENCE).toBe(40);
    expect(GAME_RULES.PVP_DEFENSE.WIN_ESSENCE_BASE).toBe(5);
  });
});

describe('Active XP milestones', () => {
  it('defines the four thresholds in ascending order', () => {
    expect(GAME_RULES.ACTIVE_XP.MILESTONES).toBe(ACTIVE_XP_MILESTONES);
    expect(ACTIVE_XP_MILESTONES.map((m) => m.threshold)).toEqual([10_000, 50_000, 100_000, 250_000]);
  });

  it('associates each threshold with its reward type, id and label', () => {
    expect(ACTIVE_XP_MILESTONES.map((m) => m.rewardType)).toEqual(['title', 'frame', 'particles', 'emote']);
    expect(new Set(ACTIVE_XP_MILESTONES.map((m) => m.id)).size).toBe(ACTIVE_XP_MILESTONES.length);
    for (const milestone of ACTIVE_XP_MILESTONES) {
      expect(milestone.id.length).toBeGreaterThan(0);
      expect(milestone.title.length).toBeGreaterThan(0);
    }
  });

  it('getUnlockedActiveXpMilestones returns unlocked rewards only', () => {
    expect(getUnlockedActiveXpMilestones(0)).toEqual([]);
    expect(getUnlockedActiveXpMilestones(9_999)).toEqual([]);
    expect(getUnlockedActiveXpMilestones(10_000).map((m) => m.rewardType)).toEqual(['title']);
    expect(getUnlockedActiveXpMilestones(50_000).map((m) => m.rewardType)).toEqual(['title', 'frame']);
    expect(getUnlockedActiveXpMilestones(100_000).map((m) => m.rewardType)).toEqual(['title', 'frame', 'particles']);
    expect(getUnlockedActiveXpMilestones(250_000).map((m) => m.rewardType)).toEqual(['title', 'frame', 'particles', 'emote']);
  });

  it('getUnlockedActiveXpMilestones sanitizes invalid XP values', () => {
    expect(getUnlockedActiveXpMilestones(Number.NaN)).toEqual([]);
    expect(getUnlockedActiveXpMilestones(-10_000)).toEqual([]);
    expect(getUnlockedActiveXpMilestones(50_000.9).map((m) => m.rewardType)).toEqual(['title', 'frame']);
  });

  it('getNextActiveXpMilestone returns the next threshold or null', () => {
    expect(getNextActiveXpMilestone(0)?.threshold).toBe(10_000);
    expect(getNextActiveXpMilestone(10_000)?.threshold).toBe(50_000);
    expect(getNextActiveXpMilestone(100_000)?.threshold).toBe(250_000);
    expect(getNextActiveXpMilestone(250_000)).toBeNull();
    expect(getNextActiveXpMilestone(500_000)).toBeNull();
  });

  it('getNewlyUnlockedActiveXpMilestones detects crossings and ignores regressions', () => {
    expect(getNewlyUnlockedActiveXpMilestones(9_999, 10_000).map((m) => m.rewardType)).toEqual(['title']);
    expect(getNewlyUnlockedActiveXpMilestones(10_000, 250_000).map((m) => m.rewardType)).toEqual(['frame', 'particles', 'emote']);
    expect(getNewlyUnlockedActiveXpMilestones(10_000, 10_000)).toEqual([]);
    expect(getNewlyUnlockedActiveXpMilestones(250_000, 0)).toEqual([]);
  });
});
