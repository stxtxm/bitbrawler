import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { GAME_RULES } from '../../config/gameRules';
import { Character } from '../../types/Character';
import {
  BossProgress,
  createBossProgress,
  resolveBossAttack,
  simulateBossAttack,
  buildBossCharacter,
} from '../../utils/bossUtils';
import type { CombatRng } from '../../utils/combatUtils';

function createRng(seed: number): CombatRng {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

const makePlayer = (overrides: Partial<Character> = {}): Character => ({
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
  rng: CombatRng,
  now = Date.UTC(2026, 0, 15, 12, 0, 0),
): CampaignResult {
  const DAY = 24 * 60 * 60 * 1000;
  let progress: BossProgress = createBossProgress(player, now);
  let attacks = 0;
  let wins = 0;

  for (let day = 1; day <= maxDays; day++) {
    for (let attack = 0; attack < GAME_RULES.BOSS.MAX_DAILY_ATTACKS; attack++) {
      const outcome = simulateBossAttack(player, progress, { rng });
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

const RUNS = 100;
const MAX_DAYS = 7;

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
  killRateByDay7: number;
  dailyKillRate: number;
} {
  const killDays = campaigns.map((campaign) => campaign.killDay);
  const kills = killDays.filter((d): d is number => d !== null).sort((a, b) => a - b);
  const day1 = kills.filter((d) => d <= 1).length;
  const daysPlayed = killDays.reduce<number>((sum, day) => sum + (day ?? maxDays), 0);
  return {
    day1KillRate: day1 / runs,
    medianKillDay: kills.length ? kills[Math.floor(kills.length / 2)] : Infinity,
    killRateByDay7: kills.length / runs,
    dailyKillRate: daysPlayed > 0 ? kills.length / daysPlayed : 0,
  };
}

describe('Boss Balance Adjustments (#2088)', () => {
  it('Phase 2 (level 50) boss campaign finishes within 7 days', () => {
    const player = makePlayer({ level: 50 });
    const rng = createRng(1);
    const campaigns = Array.from({ length: RUNS }, () => simulateCampaign(player, MAX_DAYS, rng));
    const stats = summarize(campaigns);

    expect(stats.killRateByDay7).toBeGreaterThan(0.8);
    expect(stats.medianKillDay).toBeLessThanOrEqual(3);
  });

  it('Phase 2 (level 50) win rate stays in the accessible band (#2088, #2132)', () => {
    const player = makePlayer({ level: 50 });
    const rng = createRng(1);
    const campaigns = Array.from({ length: RUNS }, () => simulateCampaign(player, MAX_DAYS, rng));
    const attacks = campaigns.reduce((sum, campaign) => sum + campaign.attacks, 0);
    const wins = campaigns.reduce((sum, campaign) => sum + campaign.wins, 0);
    const perAttackWinRate = wins / attacks;

    expect(perAttackWinRate).toBeGreaterThanOrEqual(0.4);
    expect(perAttackWinRate).toBeLessThanOrEqual(0.95);
  });

  it('Boss parameters remain in the intended range for a level 50 player', () => {
    const player = makePlayer({ level: 50 });
    const boss = buildBossCharacter(player);

    expect(boss.maxHp).toBeGreaterThan(100);
    expect(boss.maxHp).toBeLessThan(1000);
    expect(boss.strength).toBeGreaterThan(5);
    expect(boss.strength).toBeLessThan(30);
  });
});