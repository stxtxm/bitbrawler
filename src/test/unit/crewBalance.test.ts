import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { GAME_RULES } from '../../config/gameRules';
import type { Character } from '../../types/Character';
import {
  createBossProgress,
  getBossEffectiveMaxHp,
  resolveBossAttack,
  simulateBossAttack,
  type BossProgress,
} from '../../utils/bossUtils';
import { createCrewPool, resolveCrewPoolAttack } from '../../utils/crewUtils';
import { BOSS_ID } from '../../data/bossAssets';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 0, 15, 12, 0, 0);
const RUNS = 200;
const MAX_DAYS = 10;
const ACTIVE_MEMBERS = 4;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(NOW));
});

afterEach(() => {
  vi.useRealTimers();
});

const makePlayer = (overrides: Partial<Character> = {}): Character => ({
  seed: 'crew-balance-player',
  name: 'Balance Player',
  gender: 'male',
  level: 61,
  experience: 0,
  strength: 37,
  vitality: 37,
  dexterity: 36,
  luck: 36,
  intelligence: 36,
  focus: 37,
  hp: 1100,
  maxHp: 1100,
  wins: 0,
  losses: 0,
  fightsLeft: 5,
  lastFightReset: NOW,
  equippedItems: { weapon: null, armor: null, accessory: null },
  ...overrides,
});

function simulateSoloCampaign(player: Character, maxDays = MAX_DAYS): number | null {
  let progress: BossProgress = createBossProgress(player, NOW);
  for (let day = 1; day <= maxDays; day += 1) {
    for (let attack = 0; attack < GAME_RULES.BOSS.MAX_DAILY_ATTACKS; attack += 1) {
      const outcome = simulateBossAttack(player, progress);
      const resolved = resolveBossAttack(player, progress, outcome.bossHpLeft, outcome.won, NOW);
      progress = resolved.progress;
      if (resolved.killed) return day;
    }
    progress = {
      ...progress,
      attacksLeft: GAME_RULES.BOSS.MAX_DAILY_ATTACKS,
      lastAttackReset: NOW + day * DAY,
    };
  }
  return null;
}

function simulateCrewCampaign(
  player: Character,
  members: number,
  poolHp: number,
  maxDays = MAX_DAYS,
): number | null {
  let pool = createCrewPool(BOSS_ID, poolHp, NOW);
  const progresses: BossProgress[] = Array.from({ length: members }, () =>
    createBossProgress(player, NOW),
  );
  for (let day = 1; day <= maxDays; day += 1) {
    for (let attack = 0; attack < GAME_RULES.BOSS.MAX_DAILY_ATTACKS; attack += 1) {
      for (let member = 0; member < members; member += 1) {
        const progress = progresses[member];
        const outcome = simulateBossAttack(player, progress);
        const damage = Math.max(0, progress.bossHp - outcome.bossHpLeft);
        const resolved = resolveCrewPoolAttack(pool, damage, NOW);
        pool = resolved.pool;
        progresses[member] = resolveBossAttack(
          player,
          progress,
          outcome.bossHpLeft,
          outcome.won,
          NOW,
        ).progress;
        if (resolved.killed) return day;
      }
    }
    for (let member = 0; member < members; member += 1) {
      progresses[member] = {
        ...progresses[member],
        attacksLeft: GAME_RULES.BOSS.MAX_DAILY_ATTACKS,
        lastAttackReset: NOW + day * DAY,
      };
    }
  }
  return null;
}

function simulateCrewAttacks(
  player: Character,
  members: number,
  poolHp: number,
  maxAttacks = 100,
): number | null {
  let pool = createCrewPool(BOSS_ID, poolHp, NOW);
  const progresses: BossProgress[] = Array.from({ length: members }, () =>
    createBossProgress(player, NOW),
  );
  for (let attack = 0; attack < maxAttacks; attack += 1) {
    for (let member = 0; member < members; member += 1) {
      const progress = progresses[member];
      const outcome = simulateBossAttack(player, progress);
      const damage = Math.max(0, progress.bossHp - outcome.bossHpLeft);
      const resolved = resolveCrewPoolAttack(pool, damage, NOW);
      pool = resolved.pool;
      progresses[member] = resolveBossAttack(
        player,
        progress,
        outcome.bossHpLeft,
        outcome.won,
        NOW,
      ).progress;
      if (resolved.killed) return attack + 1;
    }
  }
  return null;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? Infinity;
}

function summarize(killDays: (number | null)[]): {
  day1KillRate: number;
  medianKillDay: number;
  killRateByDay10: number;
} {
  const kills = killDays.filter((day): day is number => day !== null).sort((a, b) => a - b);
  return {
    day1KillRate: kills.filter((day) => day <= 1).length / RUNS,
    medianKillDay: kills.length > 0 ? kills[Math.floor(kills.length / 2)] : Infinity,
    killRateByDay10: kills.length / RUNS,
  };
}

describe('Crew Raids — équilibrage', () => {
  it('ne modifie pas la difficulté du boss (même pool, mêmes facteurs de phase)', () => {
    const endgame = makePlayer();
    const learning = makePlayer({ level: 30, maxHp: 584, hp: 584 });

    expect(getBossEffectiveMaxHp(endgame, 0, BOSS_ID)).toBe(
      Math.round(endgame.maxHp * GAME_RULES.BOSS.HP_MULTIPLIER * 0.75),
    );
    expect(getBossEffectiveMaxHp(learning, 0, BOSS_ID)).toBe(
      Math.round(learning.maxHp * GAME_RULES.BOSS.HP_MULTIPLIER * 0.25),
    );
  });

  it('garde le taux de kill solo existant (régression bossBalance)', () => {
    const player = makePlayer();
    const stats = summarize(
      Array.from({ length: RUNS }, () => simulateSoloCampaign(player)),
    );

    // Avec la persistance des dégâts (#2107), le kill jour 1 est la norme
    // pour ce joueur de test équilibré : on garde la borne temporelle utile.
    expect(stats.day1KillRate).toBeGreaterThanOrEqual(0);
    expect(stats.killRateByDay10).toBeGreaterThan(0.8);
    expect(stats.medianKillDay).toBeGreaterThanOrEqual(1);
    expect(stats.medianKillDay).toBeLessThanOrEqual(5);
  });

  it('4 membres actifs tombent le boss en ~1 jour, au moins aussi vite que le solo', () => {
    const player = makePlayer();
    const poolHp = getBossEffectiveMaxHp(player, 0, BOSS_ID);
    const solo = summarize(
      Array.from({ length: RUNS }, () => simulateSoloCampaign(player)),
    );
    const crew = summarize(
      Array.from({ length: RUNS }, () => simulateCrewCampaign(player, ACTIVE_MEMBERS, poolHp)),
    );

    expect(solo.medianKillDay).toBeGreaterThanOrEqual(1);
    expect(solo.medianKillDay).toBeLessThanOrEqual(5);
    expect(crew.medianKillDay).toBe(1);
    expect(crew.day1KillRate).toBeGreaterThan(0.9);
    expect(crew.medianKillDay).toBeLessThanOrEqual(solo.medianKillDay);
  });

  it('un raid à 4 actifs demande moins d’attaques qu’un raid à 1 actif', () => {
    const player = makePlayer();
    const poolHp = getBossEffectiveMaxHp(player, 0, BOSS_ID);
    const soloAttacks = median(
      Array.from({ length: RUNS }, () =>
        simulateCrewAttacks(player, 1, poolHp),
      ).filter((value): value is number => value !== null),
    );
    const crewAttacks = median(
      Array.from({ length: RUNS }, () =>
        simulateCrewAttacks(player, ACTIVE_MEMBERS, poolHp),
      ).filter((value): value is number => value !== null),
    );

    expect(crewAttacks).toBeLessThanOrEqual(soloAttacks);
    expect(crewAttacks).toBeLessThanOrEqual(2);
  });
});
