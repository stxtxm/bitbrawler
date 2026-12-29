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
  bossId: string,
  maxDays: number,
  now = Date.UTC(2026, 0, 15, 12, 0, 0),
): CampaignResult {
  const DAY = 24 * 60 * 60 * 1000;
  let progress: BossProgress = createBossProgress(player, now, bossId as any);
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

function summarize(
  campaigns: CampaignResult[],
  runs = 100,
): {
  winRate: number;
  killRate: number;
  medianKillDay: number;
} {
  const killDays = campaigns.map((campaign) => campaign.killDay);
  const kills = killDays.filter((d): d is number => d !== null).sort((a, b) => a - b);
  const wins = campaigns.reduce((sum, campaign) => sum + campaign.wins, 0);
  
  return {
    winRate: wins / (campaigns.reduce((sum, campaign) => sum + campaign.attacks, 0)),
    killRate: kills.length / runs,
    medianKillDay: kills.length ? kills[Math.floor(kills.length / 2)] : Infinity,
  };
}

const RUNS = 100;
const MAX_DAYS = 10;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(Date.UTC(2026, 0, 15, 12, 0, 0)));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Boss win rate balance #2118', () => {
  it('Stone Colossus (level 40+) should have ~25-30% win rate per attack', () => {
    const player = makePlayer({ 
      level: 45,
      strength: 25, vitality: 25, dexterity: 24, luck: 24, intelligence: 24, focus: 25,
      hp: 850, maxHp: 850,
    });
    
    const campaigns = Array.from({ length: RUNS }, () => simulateCampaign(player, 'stone_colossus', MAX_DAYS));
    const stats = summarize(campaigns);

    // Le taux de victoire par attaque devrait être dans la plage cible
    // #2132 : cible relevée par l'ajustement HP/STAT/pity.
    expect(stats.winRate).toBeGreaterThanOrEqual(0.25);
    expect(stats.winRate).toBeLessThanOrEqual(0.45);
    
    console.log(`Stone Colossus win rate: ${(stats.winRate * 100).toFixed(1)}%`);
  });

  it('Abyssal Monarch (level 60+) should have ~25-30% win rate per attack', () => {
    const player = makePlayer({ 
      level: 65,
      strength: 35, vitality: 35, dexterity: 34, luck: 34, intelligence: 34, focus: 35,
      hp: 1200, maxHp: 1200,
    });
    
    const campaigns = Array.from({ length: RUNS }, () => simulateCampaign(player, 'abyssal_monarch', MAX_DAYS));
    const stats = summarize(campaigns);

    // #2132 : cible relevée par l'ajustement HP/STAT/pity.
    expect(stats.winRate).toBeGreaterThanOrEqual(0.25);
    expect(stats.winRate).toBeLessThanOrEqual(0.45);
    
    console.log(`Abyssal Monarch win rate: ${(stats.winRate * 100).toFixed(1)}%`);
  });

  it('Eclipse Warden (level 60+) should have ~25-30% win rate per attack', () => {
    const player = makePlayer({ 
      level: 70,
      strength: 40, vitality: 40, dexterity: 39, luck: 39, intelligence: 39, focus: 40,
      hp: 1500, maxHp: 1500,
    });
    
    const campaigns = Array.from({ length: RUNS }, () => simulateCampaign(player, 'eclipse_warden', MAX_DAYS));
    const stats = summarize(campaigns);

    // #2132 : cible relevée par l'ajustement HP/STAT/pity.
    expect(stats.winRate).toBeGreaterThanOrEqual(0.25);
    expect(stats.winRate).toBeLessThanOrEqual(0.45);
    
    console.log(`Eclipse Warden win rate: ${(stats.winRate * 100).toFixed(1)}%`);
  });
});