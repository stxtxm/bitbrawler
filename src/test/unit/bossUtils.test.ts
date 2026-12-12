import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { GAME_RULES } from '../../config/gameRules';
import { BOSS_ID, ECLIPSE_BOSS_ID, getBossDef } from '../../data/bossAssets';
import { setWeekendSurgeEnabled } from '../../data/events';
import { Character } from '../../types/Character';
import { simulateCombat } from '../../utils/combatUtils';
import {
  BossProgress,
  isBossUnlocked,
  buildBossCharacter,
  createBossProgress,
  ensureBossDailyReset,
  getBossAttacksLeft,
  getBossPityReduction,
  getBossPityReductionPct,
  getBossPityStacks,
  isBossUnlockedForCharacter,
  resolveBossAttack,
  getBossConsolationXp,
  getBossEffectiveMaxHp,
  getBossKillXp,
  getBossProgressEstimate,
  getBossRewards,
  simulateBossAttack,
} from '../../utils/bossUtils';

vi.mock('../../utils/combatUtils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../utils/combatUtils')>();
  return { ...actual, simulateCombat: vi.fn(actual.simulateCombat) };
});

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
  wins: overrides.wins ?? 10,
  losses: overrides.losses ?? 2,
  fightsLeft: 5,
  lastFightReset: Date.now(),
  ascensionLevel: overrides.ascensionLevel ?? 0,
  equippedItems: { weapon: null, armor: null, accessory: null },
});

const DAY = 24 * 60 * 60 * 1000;
const OFF_SURGE_DATE = new Date(Date.UTC(2026, 0, 14, 12, 0, 0));
const BOSS_BLEED_DATE = new Date(Date.UTC(2026, 8, 4, 17, 0, 0));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(OFF_SURGE_DATE);
});

afterEach(() => {
  setWeekendSurgeEnabled(true);
  vi.useRealTimers();
});

describe('isBossUnlocked', () => {
  it('locks below the unlock level', () => {
    expect(isBossUnlocked(GAME_RULES.BOSS.UNLOCK_LEVEL - 1)).toBe(false);
    expect(isBossUnlocked(1)).toBe(false);
  });

  it('unlocks at and above the unlock level', () => {
    expect(isBossUnlocked(GAME_RULES.BOSS.UNLOCK_LEVEL)).toBe(true);
    expect(isBossUnlocked(50)).toBe(true);
  });
});

describe('buildBossCharacter', () => {
  it('scales stats off the player (STAT_MULTIPLIER, phase-adjusted)', () => {
    const player = makePlayer({ level: 30 });
    const boss = buildBossCharacter(player);
    const phaseStat = GAME_RULES.BOSS.STAT_MULTIPLIER * 0.5;

    expect(boss.strength).toBe(Math.max(1, Math.round(player.strength * phaseStat)));
    expect(boss.vitality).toBe(Math.max(1, Math.round(player.vitality * phaseStat)));
    expect(boss.dexterity).toBe(Math.max(1, Math.round(player.dexterity * phaseStat)));
    expect(boss.focus).toBe(Math.max(1, Math.round(player.focus * phaseStat)));
  });

  it('uses normal stats in Phase 3', () => {
    const player = makePlayer({ level: 65 });
    const boss = buildBossCharacter(player);

    expect(boss.strength).toBe(Math.max(1, Math.round(player.strength * GAME_RULES.BOSS.STAT_MULTIPLIER)));
  });

  it('sets the persistent HP pool from maxHp * HP_MULTIPLIER (phase-adjusted)', () => {
    const player = makePlayer({ level: 30 });
    const boss = buildBossCharacter(player);

    expect(boss.maxHp).toBe(Math.round(player.maxHp * GAME_RULES.BOSS.HP_MULTIPLIER * 0.25));
  });

  it('applies Phase 3 HP at high level (phase reduction applied)', () => {
    const player = makePlayer({ level: 65 });
    const boss = buildBossCharacter(player);

    expect(boss.maxHp).toBe(Math.round(player.maxHp * GAME_RULES.BOSS.HP_MULTIPLIER * 0.75));
  });

  it('scales the HP pool with the ascension level', () => {
    const ascension = 5;
    const player = makePlayer({ level: 65, ascensionLevel: ascension });
    const boss = buildBossCharacter(player);
    const ascensionMultiplier = 1 + ascension * GAME_RULES.ASCENSION.PVE_STAT_BONUS_PER_LEVEL;

    expect(boss.maxHp).toBe(
      Math.round(player.maxHp * GAME_RULES.BOSS.HP_MULTIPLIER * 0.75 * ascensionMultiplier),
    );
    expect(buildBossCharacter(makePlayer({ level: 65 })).maxHp).toBeLessThan(boss.maxHp);
  });

  it('fights at playerLevel + LEVEL_BOOST', () => {
    const boss = buildBossCharacter(makePlayer({ level: 30 }));
    expect(boss.level).toBe(30 + GAME_RULES.BOSS.LEVEL_BOOST);
  });

  it('uses the provided persistent HP when given', () => {
    const player = makePlayer({ level: 30 });
    const boss = buildBossCharacter(player, 1234);
    expect(boss.hp).toBe(1234);
    expect(boss.maxHp).toBe(Math.round(player.maxHp * GAME_RULES.BOSS.HP_MULTIPLIER * 0.25));
  });

  it('starts at full HP when not provided', () => {
    const player = makePlayer();
    const boss = buildBossCharacter(player);
    expect(boss.hp).toBe(boss.maxHp);
  });

  it('uses the boss asset identity and is a bot without equipment', () => {
    const def = getBossDef()!;
    const boss = buildBossCharacter(makePlayer());
    expect(boss.name).toBe(def.name);
    expect(boss.isBot).toBe(true);
    expect(boss.equippedItems).toEqual({ weapon: null, armor: null, accessory: null });
    expect(boss.seed).toBe(`boss_${def.id}`);
  });
});

describe('createBossProgress', () => {
  it('creates a fresh full-HP cycle with max daily attacks (Phase 1)', () => {
    const player = makePlayer({ level: 30 });
    const now = Date.UTC(2026, 0, 15, 12, 0, 0);
    const progress = createBossProgress(player, now);

    expect(progress.bossId).toBe(BOSS_ID);
    expect(progress.attacksLeft).toBe(GAME_RULES.BOSS.MAX_DAILY_ATTACKS);
    expect(progress.bossHp).toBe(progress.bossMaxHp);
    expect(progress.bossHp).toBe(Math.round(player.maxHp * GAME_RULES.BOSS.HP_MULTIPLIER * 0.25));
    expect(progress.bossLevel).toBe(player.level + GAME_RULES.BOSS.LEVEL_BOOST);
    expect(progress.totalKills).toBe(0);
    expect(progress.lastAttackReset).toBe(now);
    expect(progress.firstEncounterAt).toBe(now);
  });
});

describe('ensureBossDailyReset / getBossAttacksLeft', () => {
  const sameDay = Date.UTC(2026, 0, 15, 12, 0, 0);
  const nextDay = Date.UTC(2026, 0, 16, 12, 0, 0);

  const progress: BossProgress = {
    bossId: BOSS_ID,
    attacksLeft: 2,
    lastAttackReset: sameDay,
    bossHp: 4000,
    bossMaxHp: 7008,
    bossLevel: 32,
    totalKills: 1,
    firstEncounterAt: sameDay,
  };

  it('keeps the gauge when still the same Paris day', () => {
    expect(ensureBossDailyReset(progress, sameDay)).toEqual(progress);
    expect(getBossAttacksLeft(progress, sameDay)).toBe(2);
  });

  it('refills the gauge when the Paris day rolls over', () => {
    const reset = ensureBossDailyReset(progress, nextDay);
    expect(reset.attacksLeft).toBe(GAME_RULES.BOSS.MAX_DAILY_ATTACKS);
    expect(reset.lastAttackReset).toBe(nextDay);
    expect(getBossAttacksLeft(progress, nextDay)).toBe(GAME_RULES.BOSS.MAX_DAILY_ATTACKS);
  });

  it('preserves the boss HP pool across the daily reset', () => {
    const reset = ensureBossDailyReset(progress, nextDay);
    expect(reset.bossHp).toBe(4000);
    expect(reset.bossMaxHp).toBe(7008);
    expect(reset.totalKills).toBe(1);
  });

  it('returns the max gauge when no progress exists yet', () => {
    expect(getBossAttacksLeft(undefined, sameDay)).toBe(GAME_RULES.BOSS.MAX_DAILY_ATTACKS);
  });
});

describe('resolveBossAttack', () => {
  const player = makePlayer({ level: 65 });
  const now = Date.UTC(2026, 0, 15, 12, 0, 0);
  const fullHp = Math.round(player.maxHp * GAME_RULES.BOSS.HP_MULTIPLIER * 0.75);

  const base: BossProgress = {
    bossId: BOSS_ID,
    attacksLeft: 5,
    lastAttackReset: now,
    bossHp: fullHp,
    bossMaxHp: fullHp,
    bossLevel: 67,
    totalKills: 0,
    firstEncounterAt: now,
  };

  it('on a loss: consumes an attack and resets boss HP to full for the next attempt', () => {
    const remainingHp = Math.max(0, fullHp - 500);
    const result = resolveBossAttack(player, base, remainingHp, false, now);

    expect(result.killed).toBe(false);
    expect(result.damageDealt).toBe(fullHp - remainingHp);
    expect(result.progress.attacksLeft).toBe(4);
    expect(result.progress.bossHp).toBe(result.progress.bossMaxHp);
    expect(result.progress.totalKills).toBe(0);
    expect(result.progress.pityStacks).toBe(1);
    expect(result.progress.bossMaxHp).toBe(fullHp);
    expect(result.progress.totalDamageDealt).toBe(fullHp - remainingHp);
  });

  it('on a win: starts a new cycle, counts the kill, and keeps remaining attacks', () => {
    const result = resolveBossAttack(player, base, 0, true, now);

    expect(result.killed).toBe(true);
    expect(result.damageDealt).toBe(fullHp);
    expect(result.progress.attacksLeft).toBe(4);
    expect(result.progress.totalKills).toBe(1);
    expect(result.progress.lastKillAt).toBe(now);
    expect(result.progress.firstEncounterAt).toBe(now);
    expect(result.progress.bossHp).toBe(result.progress.bossMaxHp);
    expect(result.progress.bossHp).toBe(fullHp);
  });

  it('refills the daily gauge before consuming when the day rolled over', () => {
    const nextDay = now + DAY;
    const result = resolveBossAttack(player, { ...base, attacksLeft: 0 }, 3000, false, nextDay);

    expect(result.progress.attacksLeft).toBe(GAME_RULES.BOSS.MAX_DAILY_ATTACKS - 1);
    expect(result.progress.lastAttackReset).toBe(nextDay);
  });

  it('never goes below zero attacks', () => {
    const result = resolveBossAttack(player, { ...base, attacksLeft: 0 }, 3000, false, now);
    expect(result.progress.attacksLeft).toBe(0);
  });

  it('on a loss even at 0 HP dealt, boss HP resets to full for the next attempt', () => {
    const result = resolveBossAttack(player, base, 0, false, now);
    expect(result.progress.bossHp).toBe(result.progress.bossMaxHp);
    expect(result.killed).toBe(false);
  });

  it('a win after a previous kill increments the kill counter from the stored progress', () => {
    const prev = { ...base, totalKills: 3, bossHp: 2000 };
    const result = resolveBossAttack(player, prev, 0, true, now);
    expect(result.progress.totalKills).toBe(4);
  });
});

describe('getBossKillXp / getBossRewards', () => {
  it('pays deterministic XP = XP_WIN * levelScaling * XP_MODIFIER', () => {
    const player = makePlayer({ level: 30 });
    const levelScaling = 1 + (player.level - 1) * 0.06;
    const expected = Math.round(GAME_RULES.COMBAT.XP_WIN * levelScaling * GAME_RULES.BOSS.XP_MODIFIER);

    expect(getBossKillXp(player)).toBe(expected);
  });

  it('scales boss XP with player level', () => {
    expect(getBossKillXp(makePlayer({ level: 40 }))).toBeGreaterThan(getBossKillXp(makePlayer({ level: 30 })));
  });

  it('is a large payout vs a regular fight win', () => {
    expect(getBossKillXp(makePlayer({ level: 30 }))).toBeGreaterThan(GAME_RULES.COMBAT.XP_WIN);
  });

  it('grants phase-aware essence and consolation XP on kill and defeat (capped)', () => {
    const phase1 = makePlayer({ level: 30 });
    const consolationXp = getBossConsolationXp(BOSS_ID);
    expect(getBossRewards(phase1, true)).toEqual({
      xpGained: getBossKillXp(phase1),
      essenceGained: 30,
    });
    expect(getBossRewards(phase1, false)).toEqual({ xpGained: consolationXp, essenceGained: 8 });
    const phase3 = makePlayer({ level: 65 });
    expect(getBossRewards(phase3, true)).toEqual({
      xpGained: getBossKillXp(phase3),
      essenceGained: 60,
    });
    expect(getBossRewards(phase3, false)).toEqual({ xpGained: consolationXp, essenceGained: 15 });
    const cappedProgress: BossProgress = {
      bossId: BOSS_ID,
      attacksLeft: 5,
      lastAttackReset: Date.now(),
      bossHp: 4000,
      bossMaxHp: 7008,
      bossLevel: 32,
      totalKills: 0,
      firstEncounterAt: Date.now(),
      pityStacks: 6,
      consolationCount: GAME_RULES.BOSS_TIERS.void_titan.CONSOLATION_CAP,
    };
    expect(getBossRewards(makePlayer({ level: 30 }), false, cappedProgress)).toEqual({ xpGained: 0, essenceGained: 0 });
  });

  it('exposes the consolation XP payout per tier', () => {
    expect(getBossConsolationXp()).toBe(GAME_RULES.BOSS_TIERS.void_titan.CONSOLATION_XP);
    expect(getBossConsolationXp('abyssal_monarch')).toBeGreaterThan(0);
    expect(getBossConsolationXp('eclipse_warden')).toBe(GAME_RULES.BOSS_TIERS.eclipse_warden.CONSOLATION_XP);
  });

  it('applies the ascension essence bonus to kill rewards', () => {
    const base = makePlayer({ level: 30 });
    const ascended = makePlayer({ level: 30, ascensionLevel: GAME_RULES.ASCENSION.MAX_LEVEL });
    const baseKill = getBossRewards(base, true);
    const ascendedKill = getBossRewards(ascended, true);

    expect(ascendedKill.essenceGained).toBe(Math.round(baseKill.essenceGained * 1.2));
    expect(getBossRewards(ascended, false).essenceGained).toBe(getBossRewards(base, false).essenceGained);
  });
});

describe('Boss Bleed (Weekend Surge)', () => {
  beforeEach(() => {
    vi.setSystemTime(BOSS_BLEED_DATE);
  });

  it('cuts the boss HP pool by 25% during the window', () => {
    const player = makePlayer({ level: 65 });
    const expected = Math.round(player.maxHp * GAME_RULES.BOSS.HP_MULTIPLIER * 0.75 * 0.75);

    expect(buildBossCharacter(player).maxHp).toBe(expected);
    expect(getBossEffectiveMaxHp(player, 0, BOSS_ID)).toBe(expected);
  });

  it('keeps the full HP pool outside the window', () => {
    vi.setSystemTime(OFF_SURGE_DATE);
    const player = makePlayer({ level: 65 });

    expect(buildBossCharacter(player).maxHp).toBe(
      Math.round(player.maxHp * GAME_RULES.BOSS.HP_MULTIPLIER * 0.75),
    );
  });

  it('doubles consolation XP and essence during the window', () => {
    const player = makePlayer({ level: 65 });
    const progress = createBossProgress(player);

    expect(getBossConsolationXp()).toBe(GAME_RULES.BOSS_TIERS.void_titan.CONSOLATION_XP * 2);
    expect(getBossRewards(player, false, progress)).toEqual({
      xpGained: GAME_RULES.BOSS_TIERS.void_titan.CONSOLATION_XP * 2,
      essenceGained: 30,
    });
  });

  it('keeps baseline consolation outside the window', () => {
    vi.setSystemTime(OFF_SURGE_DATE);
    const player = makePlayer({ level: 65 });

    expect(getBossConsolationXp()).toBe(GAME_RULES.BOSS_TIERS.void_titan.CONSOLATION_XP);
    expect(getBossRewards(player, false).essenceGained).toBe(15);
  });

  it('leaves kill rewards unchanged during the window', () => {
    const player = makePlayer({ level: 65 });
    vi.setSystemTime(OFF_SURGE_DATE);
    const base = getBossRewards(player, true);

    vi.setSystemTime(BOSS_BLEED_DATE);
    expect(getBossRewards(player, true)).toEqual(base);
  });

  it('keeps the daily consolation cap during the window', () => {
    const player = makePlayer({ level: 65 });
    const progress = {
      ...createBossProgress(player),
      consolationCount: GAME_RULES.BOSS_TIERS.void_titan.CONSOLATION_CAP,
    };

    expect(getBossRewards(player, false, progress)).toEqual({ xpGained: 0, essenceGained: 0 });
  });

  it('cannot fell a fresh Phase 3 pool in a single attack', () => {
    const player = makePlayer({ level: 65 });
    const progress = createBossProgress(player);
    const outcome = simulateBossAttack(player, progress);

    expect(outcome.won).toBe(false);
    expect(outcome.bossHpLeft).toBeGreaterThan(0);
    expect(outcome.damageDealt).toBeLessThan(progress.bossHp);
  });

  it('stays neutral when the kill switch is off', () => {
    setWeekendSurgeEnabled(false);
    const player = makePlayer({ level: 65 });

    expect(buildBossCharacter(player).maxHp).toBe(
      Math.round(player.maxHp * GAME_RULES.BOSS.HP_MULTIPLIER * 0.75),
    );
    expect(getBossConsolationXp()).toBe(GAME_RULES.BOSS_TIERS.void_titan.CONSOLATION_XP);
  });
});

describe('boss pity & consolation', () => {
  it('applies stepwise pity: -20% at 3 defeats, -40% at 6, capped at -60%', () => {
    const player = makePlayer({ maxHp: 792, hp: 792, level: 65 });
    let progress = createBossProgress(player);
    const baseMax = progress.bossMaxHp;
    expect(baseMax).toBe(Math.round(792 * GAME_RULES.BOSS.HP_MULTIPLIER * 0.75));
    for (let i = 1; i <= 2; i++) {
      progress = resolveBossAttack(player, progress, Math.max(1, progress.bossHp - 100), false).progress;
    }
    expect(progress.bossMaxHp).toBe(baseMax);
    for (let i = 3; i <= 5; i++) {
      progress = resolveBossAttack(player, progress, Math.max(1, progress.bossHp - 100), false).progress;
    }
    expect(progress.pityStacks).toBe(5);
    expect(progress.bossMaxHp).toBe(Math.round(baseMax * 0.8));
    for (let i = 6; i <= 6; i++) {
      progress = resolveBossAttack(player, progress, Math.max(1, progress.bossHp - 10), false).progress;
    }
    expect(progress.pityStacks).toBe(6);
    expect(progress.bossMaxHp).toBe(Math.round(baseMax * 0.6));
    for (let i = 7; i <= 12; i++) {
      progress = resolveBossAttack(player, progress, Math.max(1, progress.bossHp - 10), false).progress;
    }
    expect(progress.bossMaxHp).toBe(Math.round(baseMax * 0.4));
  });

  it('resets pity on kill', () => {
    const player = makePlayer({ level: 30 });
    let progress = createBossProgress(player);
    for (let i = 0; i < 3; i++) {
      progress = resolveBossAttack(player, progress, Math.max(1, progress.bossHp - 50), false).progress;
    }
    expect(progress.pityStacks).toBe(3);
    const killed = resolveBossAttack(player, progress, 0, true);
    expect(killed.progress.pityStacks).toBe(0);
    expect(killed.progress.bossMaxHp).toBe(Math.round(player.maxHp * GAME_RULES.BOSS.HP_MULTIPLIER * 0.25));
    expect(killed.progress.consolationCount).toBe(0);
  });

  it('caps consolation at CONSOLATION_CAP per day and resets on daily reset', () => {
    const player = makePlayer({ level: 65 });
    const now = Date.UTC(2026, 0, 15, 12, 0, 0);
    let progress = createBossProgress(player, now);
    const cap = GAME_RULES.BOSS_TIERS.void_titan.CONSOLATION_CAP;
    const consolation = getBossRewards(player, false, progress, now).essenceGained;
    for (let i = 0; i < cap; i++) {
      const rewards = getBossRewards(player, false, progress, now);
      expect(rewards.essenceGained).toBe(consolation);
      progress = resolveBossAttack(player, progress, progress.bossHp - 10, false, now).progress;
    }
    expect(getBossRewards(player, false, progress, now).essenceGained).toBe(0);
    const nextDay = now + 24 * 60 * 60 * 1000;
    expect(getBossRewards(player, false, progress, nextDay).essenceGained).toBe(consolation);
  });

  it('buildBossCharacter respects pityStacks for maxHp (stepwise)', () => {
    const player = makePlayer({ maxHp: 792, level: 65 });
    const boss0 = buildBossCharacter(player, undefined, 0);
    const boss3 = buildBossCharacter(player, undefined, 3);
    const boss6 = buildBossCharacter(player, undefined, 6);
    expect(boss3.maxHp).toBe(Math.round(boss0.maxHp * 0.8));
    expect(boss6.maxHp).toBe(Math.round(boss0.maxHp * 0.6));
  });
});

describe('simulateBossAttack', () => {
  it('returns a valid outcome with boss HP never above the pool', () => {
    const player = makePlayer();
    const progress = createBossProgress(player);
    const outcome = simulateBossAttack(player, progress);

    expect(['won', 'bossHpLeft', 'damageDealt']).toEqual(Object.keys(outcome));
    expect(outcome.bossHpLeft).toBeGreaterThanOrEqual(0);
    expect(outcome.bossHpLeft).toBeLessThanOrEqual(progress.bossHp);
    expect(outcome.damageDealt).toBeGreaterThanOrEqual(0);
    expect(outcome.damageDealt).toBe(progress.bossHp - outcome.bossHpLeft);
  });

  it('reports a kill (bossHpLeft 0) when the boss HP pool is depleted', () => {
    // A boss whose remaining pool is 1 HP dies on the first hit, even for a
    // normal player — this is the "final blow" of a raid cycle.
    const player = makePlayer();
    const progress = createBossProgress(player);
    const outcome = simulateBossAttack(player, { ...progress, bossHp: 1 });

    expect(outcome.won).toBe(true);
    expect(outcome.bossHpLeft).toBe(0);
    expect(outcome.damageDealt).toBe(1);
  });

  it('damages the boss on a loss (persistent pool drops)', () => {
    const player = makePlayer();
    const progress = createBossProgress(player);
    const outcome = simulateBossAttack(player, progress);

    if (!outcome.won) {
      expect(outcome.bossHpLeft).toBeLessThan(progress.bossHp);
    }
  });
});

describe('simulateBossAttack — attunement Titan Ledger', () => {
  const fixedPlayer = () => makePlayer({ level: 65, maxHp: 792, hp: 792 });
  const fixedProgress = (totalDamageDealt?: number): BossProgress => ({
    ...createBossProgress(fixedPlayer()),
    bossHp: 20000,
    bossMaxHp: 20000,
    totalDamageDealt,
  });
  const combatResult = (defenderHp: number) => ({
    winner: 'defender' as const,
    rounds: 5,
    details: [],
    timeline: [{ attackerHp: 0, defenderHp }],
    events: [],
  });
  const stageDamage = (defenderHp = 19000) => {
    vi.mocked(simulateCombat).mockReturnValueOnce(combatResult(defenderHp));
  };

  beforeEach(() => {
    vi.mocked(simulateCombat).mockClear();
  });

  afterEach(() => {
    vi.mocked(simulateCombat).mockClear();
  });

  it('applique les paliers 1.00 / 1.02 / 1.04 / 1.06 / 1.08 aux dégâts du boss', () => {
    const player = fixedPlayer();
    const totals = [0, 5000, 15000, 30000, 60000];
    const expected = [1000, 1020, 1040, 1060, 1080];

    expect(totals.map((total) => {
      stageDamage();
      return simulateBossAttack(player, fixedProgress(total)).damageDealt;
    })).toEqual(expected);
  });

  it('plafonne le bonus à +8 % au-delà de 60 000 dégâts cumulés', () => {
    const player = fixedPlayer();
    stageDamage();
    const capped = simulateBossAttack(player, fixedProgress(60000));
    stageDamage();
    const overCap = simulateBossAttack(player, fixedProgress(250000));

    expect(capped.damageDealt).toBe(1080);
    expect(overCap.damageDealt).toBe(capped.damageDealt);
    expect(overCap.bossHpLeft).toBe(20000 - overCap.damageDealt);
  });

  it('ignore les cumuls absents, négatifs ou NaN (aucun bonus négatif)', () => {
    const player = fixedPlayer();
    for (const total of [undefined, -5000, Number.NaN]) {
      stageDamage();
      expect(simulateBossAttack(player, fixedProgress(total)).damageDealt).toBe(1000);
    }
  });

  it('ne prélève le bonus que sur la progression du boss attaqué', () => {
    const player = {
      ...fixedPlayer(),
      bossProgresses: {
        abyssal_monarch: { ...fixedProgress(0), bossId: 'abyssal_monarch', totalDamageDealt: 60000 },
      },
    } as Character;

    stageDamage();
    const voidTitan = simulateBossAttack(player, fixedProgress(0));
    stageDamage();
    const attunedOtherBoss = simulateBossAttack(player, {
      ...fixedProgress(0),
      bossId: 'abyssal_monarch',
      totalDamageDealt: 60000,
    });

    expect(voidTitan.damageDealt).toBe(1000);
    expect(attunedOtherBoss.damageDealt).toBe(1080);
  });

  it('laisse le pity indépendant de l attunement', () => {
    const progress = { ...fixedProgress(60000), pityStacks: 3 };

    expect(GAME_RULES.BOSS.PITY_STEP_DEFEATS).toBe(3);
    expect(getBossPityStacks(progress)).toBe(3);
    expect(getBossPityReductionPct(progress)).toBe(20);
    expect(getBossPityReduction(3)).toBe(0.2);
  });

  it('cumule totalDamageDealt sur victoire comme sur défaite', () => {
    const player = fixedPlayer();
    const progress = fixedProgress(5000);

    expect(resolveBossAttack(player, progress, 0, true).progress.totalDamageDealt).toBe(25000);
    expect(resolveBossAttack(player, progress, 19000, false).progress.totalDamageDealt).toBe(6000);
  });
});

describe('getBossProgressEstimate', () => {
  const now = Date.UTC(2026, 0, 15, 12, 0, 0);

  it('reports the share of the pool already dealt and the estimated days to kill', () => {
    const progress: BossProgress = {
      bossId: BOSS_ID,
      attacksLeft: 4,
      lastAttackReset: now,
      bossHp: 6000,
      bossMaxHp: 10000,
      bossLevel: 32,
      totalKills: 0,
      firstEncounterAt: now,
      pityStacks: 2,
      totalDamageDealt: 4000,
    };

    const estimate = getBossProgressEstimate(progress);

    expect(estimate.damagePct).toBe(40);
    expect(estimate.averageDamage).toBe(2000);
    expect(estimate.estimatedDays).toBe(1);
  });

  it('returns a neutral estimate when no attack has landed yet', () => {
    const progress = createBossProgress(makePlayer({ level: 30 }), now);
    const estimate = getBossProgressEstimate(progress);

    expect(estimate.damagePct).toBe(0);
    expect(estimate.averageDamage).toBe(0);
    expect(estimate.estimatedDays).toBeNull();
  });

  it('falls back to the visible pool damage for legacy progress without counters', () => {
    const progress: BossProgress = {
      bossId: BOSS_ID,
      attacksLeft: 3,
      lastAttackReset: now,
      bossHp: 5000,
      bossMaxHp: 10000,
      bossLevel: 32,
      totalKills: 0,
      firstEncounterAt: now,
      pityStacks: 1,
    };

    const estimate = getBossProgressEstimate(progress);

    expect(estimate.damagePct).toBe(50);
    expect(estimate.averageDamage).toBe(5000);
    expect(estimate.estimatedDays).toBe(1);
  });
});

describe('eclipse_warden boss tier', () => {
  it('exposes the tier config above abyssal_monarch', () => {
    const tier = (GAME_RULES.BOSS_TIERS as any).eclipse_warden;
    const abyssal = (GAME_RULES.BOSS_TIERS as any).abyssal_monarch;
    expect(tier.UNLOCK_LEVEL).toBe(60);
    expect(tier.MAX_DAILY_ATTACKS).toBe(5);
    expect(tier.REQUIRES_KILLS).toBe(1);
    expect(tier.REQUIRES_BOSS_ID).toBe('abyssal_monarch');
    expect(tier.PITY_STEP_DEFEATS).toBe(3);
    expect(tier.PITY_STEP_REDUCTION).toBe(0.2);
    expect(tier.PITY_CAP).toBe(0.6);
    expect(tier.ESSENCE_REWARD).toBeGreaterThan(abyssal.ESSENCE_REWARD);
    expect(tier.XP_MODIFIER).toBeGreaterThan(abyssal.XP_MODIFIER);
    expect(tier.CONSOLATION_ESSENCE).toBeGreaterThan(abyssal.CONSOLATION_ESSENCE);
    expect(tier.CONSOLATION_XP).toBeGreaterThan(abyssal.CONSOLATION_XP);
  });

  it('unlocks only after an abyssal_monarch kill at level 60+', () => {
    const locked = makePlayer({ level: 60 });
    expect(isBossUnlockedForCharacter(locked, ECLIPSE_BOSS_ID)).toBe(false);
    const unlocked = {
      ...makePlayer({ level: 60 }),
      bossProgresses: {
        abyssal_monarch: {
          bossId: 'abyssal_monarch',
          attacksLeft: 5,
          lastAttackReset: Date.now(),
          bossHp: 1,
          bossMaxHp: 1,
          bossLevel: 60,
          totalKills: 1,
          firstEncounterAt: 1,
        },
      },
    } as any as Character;
    expect(isBossUnlockedForCharacter(unlocked, ECLIPSE_BOSS_ID)).toBe(true);
    expect(isBossUnlockedForCharacter({ ...unlocked, level: 59 }, ECLIPSE_BOSS_ID)).toBe(false);
  });

  it('computes pity, rewards and boss character from the eclipse tier', () => {
    expect(getBossPityReduction(3, ECLIPSE_BOSS_ID)).toBe(0.2);
    expect(getBossPityReduction(9, ECLIPSE_BOSS_ID)).toBe(0.6);
    const player = makePlayer({ level: 60, maxHp: 1000, hp: 1000 });
    const boss = buildBossCharacter(player, undefined, ECLIPSE_BOSS_ID, 0);
    const tier = (GAME_RULES.BOSS_TIERS as any).eclipse_warden;
    expect(boss.name).toBe('ECLIPSE WARDEN');
    expect(boss.maxHp).toBe(Math.round(player.maxHp * tier.HP_MULTIPLIER));
    const kill = getBossRewards(player, true, ECLIPSE_BOSS_ID);
    expect(kill.essenceGained).toBe(tier.ESSENCE_REWARD);
    expect(kill.xpGained).toBe(getBossKillXp(player, ECLIPSE_BOSS_ID));
    const defeat = getBossRewards(player, false, ECLIPSE_BOSS_ID);
    expect(defeat.essenceGained).toBe(tier.CONSOLATION_ESSENCE);
    expect(defeat.xpGained).toBe(tier.CONSOLATION_XP);
  });
});
