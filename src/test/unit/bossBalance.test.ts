import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { GAME_RULES } from '../../config/gameRules';
import { Character } from '../../types/Character';
import {
  BossProgress,
  createBossProgress,
  resolveBossAttack,
  simulateBossAttack,
} from '../../utils/bossUtils';

const makePlayer = (overrides: Record<string, any> = {}): Character => ({
  seed: 'player-test',
  name: 'Test Player',
  gender: 'male' as const,
  level: overrides.level ?? 30,
  experience: 0,
  strength: overrides.strength ?? 17,
  vitality: overrides.vitality ?? 17,
  dexterity: overrides.dexterity ?? 16,
  luck: overrides.luck ?? 16,
  intelligence: overrides.intelligence ?? 16,
  focus: overrides.focus ?? 17,
  hp: overrides.hp ?? 584,
  maxHp: overrides.maxHp ?? 584,
  wins: 0,
  losses: 0,
  fightsLeft: 5,
  lastFightReset: Date.now(),
  equippedItems: { weapon: null, armor: null, accessory: null },
});

interface CampaignResult {
  killDay: number | null;
  attacks: number;
  wins: number;
}

function simulateCampaign(
  player: Character,
  maxDays: number,
  now = Date.UTC(2026, 0, 15, 12, 0, 0),
): CampaignResult {
  const DAY = 24 * 60 * 60 * 1000;
  let progress: BossProgress = createBossProgress(player, now);
  let attacks = 0;
  let wins = 0;

  for (let day = 1; day <= maxDays; day++) {
    for (let attack = 0; attack < GAME_RULES.BOSS.MAX_DAILY_ATTACKS; attack++) {
      const outcome = simulateBossAttack(player, progress);
      const resolved = resolveBossAttack(player, progress, outcome.bossHpLeft, outcome.won, now + (day - 1) * DAY);
      progress = resolved.progress;
      attacks += 1;
      if (outcome.won) wins += 1;
      if (resolved.killed) return { killDay: day, attacks, wins };
    }
    progress = {
      ...progress,
      attacksLeft: GAME_RULES.BOSS.MAX_DAILY_ATTACKS,
      lastAttackReset: now + day * DAY,
    };
  }
  return { killDay: null, attacks, wins };
}

const RUNS = 200;
const MAX_DAYS = 10;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(Date.UTC(2026, 0, 15, 12, 0, 0)));
});

afterEach(() => {
  vi.useRealTimers();
});

function summarize(
  campaigns: CampaignResult[],
  runs = RUNS,
  maxDays = MAX_DAYS,
): {
  day1KillRate: number;
  medianKillDay: number;
  killRateByDay10: number;
  dailyKillRate: number;
} {
  const killDays = campaigns.map((campaign) => campaign.killDay);
  const kills = killDays.filter((d): d is number => d !== null).sort((a, b) => a - b);
  const day1 = kills.filter((d) => d <= 1).length;
  const daysPlayed = killDays.reduce<number>((sum, day) => sum + (day ?? maxDays), 0);
  return {
    day1KillRate: day1 / runs,
    medianKillDay: kills.length ? kills[Math.floor(kills.length / 2)] : Infinity,
    killRateByDay10: kills.length / runs,
    dailyKillRate: daysPlayed > 0 ? kills.length / daysPlayed : 0,
  };
}

describe('Boss PvE accessibility tiers (#1360)', () => {
  it('Phase 1 (30-40) is accessible for a balanced level-30 player', () => {
    const player = makePlayer({ level: 30 });
    const campaigns = Array.from({ length: RUNS }, () => simulateCampaign(player, MAX_DAYS));
    const stats = summarize(campaigns);

    expect(stats.killRateByDay10).toBeGreaterThan(0.8);
    expect(stats.medianKillDay).toBeLessThanOrEqual(5);
  });

  it('Phase 3 (61+) is challenging but beatable with full-HP attempts and pity', () => {
    const player = makePlayer({
      level: 61,
      strength: 37, vitality: 37, dexterity: 36, luck: 36, intelligence: 36, focus: 37,
      hp: 1100, maxHp: 1100,
    });
    const campaigns = Array.from({ length: RUNS }, () => simulateCampaign(player, MAX_DAYS));
    const stats = summarize(campaigns);

    // Single-attempt fights: not a guaranteed day-1 kill, but pity + 5 tries/day make it reachable.
    expect(stats.day1KillRate).toBeLessThan(0.95);
    expect(stats.killRateByDay10).toBeGreaterThan(0.8);
  });

  it('Phase 3 finishes reliably within 7 days with repeated full-HP attempts', () => {
    const player = makePlayer({
      level: 61,
      strength: 37, vitality: 37, dexterity: 36, luck: 36, intelligence: 36, focus: 37,
      hp: 1100, maxHp: 1100,
    });
    const campaigns = Array.from({ length: RUNS }, () => simulateCampaign(player, 7));
    const stats = summarize(campaigns, RUNS, 7);

    expect(stats.killRateByDay10).toBeGreaterThan(0.85);
    expect(stats.medianKillDay).toBeGreaterThanOrEqual(1);
    expect(stats.medianKillDay).toBeLessThanOrEqual(5);
  });

  it('Phase 3 per-attack win rate lands in the 10-25% band (#1858)', () => {
    const player = makePlayer({
      level: 61,
      strength: 37, vitality: 37, dexterity: 36, luck: 36, intelligence: 36, focus: 37,
      hp: 1100, maxHp: 1100,
    });
    const campaigns = Array.from({ length: RUNS }, () => simulateCampaign(player, MAX_DAYS));
    const attacks = campaigns.reduce((sum, campaign) => sum + campaign.attacks, 0);
    const wins = campaigns.reduce((sum, campaign) => sum + campaign.wins, 0);
    const perAttackWinRate = wins / attacks;

    expect(perAttackWinRate).toBeGreaterThanOrEqual(0.1);
    expect(perAttackWinRate).toBeLessThanOrEqual(0.25);
  });
});
