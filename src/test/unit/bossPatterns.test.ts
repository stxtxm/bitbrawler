import { describe, expect, it } from 'vitest';
import {
  BOSS_PHASE_PATTERNS,
  createBossPatternState,
  getBossAttackDamageMultiplier,
  getBossPhasePattern,
  resolveBossRegeneration,
  rollBossAttack,
} from '../../components/arena/bossPatterns';
import { simulateCombat } from '../../utils/combatUtils';
import type { Character } from '../../types/Character';

const makeChar = (overrides: Partial<Character> = {}): Character => ({
  name: 'Brawler',
  gender: 'male',
  seed: 'brawler-seed',
  level: 1,
  hp: 100,
  maxHp: 100,
  strength: 10,
  vitality: 10,
  dexterity: 10,
  luck: 10,
  intelligence: 10,
  focus: 10,
  experience: 0,
  wins: 0,
  losses: 0,
  fightsLeft: 5,
  lastFightReset: 0,
  ...overrides,
});

describe('bossPatterns phase table', () => {
  it('keeps phase 1 as the neutral baseline', () => {
    const pattern = getBossPhasePattern(1);
    expect(pattern.rhythmMultiplier).toBe(1);
    expect(pattern.damageMultiplier).toBe(1);
    expect(pattern.regenerationRatio).toBe(0);
  });

  it('trades rhythm for heavier hits in phase 2', () => {
    const pattern = getBossPhasePattern(2);
    expect(pattern.rhythmMultiplier).toBeGreaterThan(1);
    expect(pattern.damageMultiplier).toBeGreaterThan(1);
    expect(pattern.regenerationRatio).toBe(0);
  });

  it('adds a one-shot regeneration in phase 3', () => {
    expect(getBossPhasePattern(3).regenerationRatio).toBeGreaterThan(0);
  });

  it('caps heavy-hit damage multipliers to limit one-shot potential (#2088)', () => {
    expect(BOSS_PHASE_PATTERNS[2].damageMultiplier).toBeGreaterThan(1);
    expect(BOSS_PHASE_PATTERNS[2].damageMultiplier).toBeLessThanOrEqual(1.3);
    expect(BOSS_PHASE_PATTERNS[3].damageMultiplier).toBeGreaterThan(1);
    expect(BOSS_PHASE_PATTERNS[3].damageMultiplier).toBeLessThanOrEqual(1.2);
  });

  it('defines a pattern for each of the three phases', () => {
    expect(Object.keys(BOSS_PHASE_PATTERNS).sort()).toEqual(['1', '2', '3']);
  });
});

describe('rollBossAttack', () => {
  it('always strikes normally in phase 1', () => {
    for (const roll of [0, 0.5, 0.99]) {
      expect(rollBossAttack(1, roll)).toEqual({ kind: 'standard', windUp: false });
    }
  });

  it('winds up on low rolls and lands heavy hits otherwise in phase 2', () => {
    expect(rollBossAttack(2, 0)).toEqual({ kind: 'standard', windUp: true });
    expect(rollBossAttack(2, 0.32)).toEqual({ kind: 'standard', windUp: true });
    expect(rollBossAttack(2, 0.5)).toEqual({ kind: 'heavy', windUp: false });
    expect(rollBossAttack(2, 0.99)).toEqual({ kind: 'heavy', windUp: false });
  });

  it('winds up less often in phase 3 than in phase 2', () => {
    expect(rollBossAttack(3, 0.25).windUp).toBe(false);
    expect(rollBossAttack(2, 0.25).windUp).toBe(true);
    expect(rollBossAttack(3, 0.1).windUp).toBe(true);
  });

  it('clamps out-of-range rolls', () => {
    expect(rollBossAttack(2, -1).windUp).toBe(true);
    expect(rollBossAttack(2, 2)).toEqual({ kind: 'heavy', windUp: false });
  });
});

describe('getBossAttackDamageMultiplier', () => {
  it('boosts heavy hits with the phase damage multiplier', () => {
    expect(getBossAttackDamageMultiplier(2, 'heavy')).toBe(getBossPhasePattern(2).damageMultiplier);
    expect(getBossAttackDamageMultiplier(3, 'heavy')).toBe(getBossPhasePattern(3).damageMultiplier);
  });

  it('keeps standard hits at baseline', () => {
    expect(getBossAttackDamageMultiplier(2, 'standard')).toBe(1);
    expect(getBossAttackDamageMultiplier(1, 'heavy')).toBe(1);
  });
});

describe('resolveBossRegeneration', () => {
  it('does nothing before phase 3', () => {
    const result = resolveBossRegeneration(createBossPatternState(), 2, 700, 1000);
    expect(result.regenerated).toBe(0);
    expect(result.hp).toBe(700);
  });

  it('heals once when the boss enters phase 3', () => {
    const state = createBossPatternState();
    const first = resolveBossRegeneration(state, 3, 300, 1000);
    const expected = Math.round(1000 * getBossPhasePattern(3).regenerationRatio);
    expect(first.regenerated).toBe(expected);
    expect(first.hp).toBe(300 + expected);
  });

  it('never regenerates twice in the same fight', () => {
    const first = resolveBossRegeneration(createBossPatternState(), 3, 300, 1000);
    const second = resolveBossRegeneration(first.state, 3, first.hp, 1000);
    expect(second.regenerated).toBe(0);
    expect(second.hp).toBe(first.hp);
  });

  it('clamps the heal to the boss max HP', () => {
    const result = resolveBossRegeneration(createBossPatternState(), 3, 995, 1000);
    expect(result.hp).toBe(1000);
  });
});

describe('simulateCombat with boss patterns', () => {
  const player = makeChar({
    name: 'Hero',
    seed: 'hero',
    level: 30,
    hp: 800,
    maxHp: 800,
    strength: 20,
    vitality: 20,
    dexterity: 20,
    focus: 15,
  });
  const boss = makeChar({
    name: 'VOID TITAN',
    seed: 'boss',
    level: 31,
    hp: 900,
    maxHp: 900,
    strength: 18,
    vitality: 18,
    dexterity: 18,
    isBot: true,
  });

  it('replays identically under the same seed', () => {
    const a = simulateCombat(player, boss, { seed: 7, bossPatterns: true });
    const b = simulateCombat(player, boss, { seed: 7, bossPatterns: true });
    expect(b).toEqual(a);
  });

  it('leaves regular fights untouched when the option is off', () => {
    const result = simulateCombat(player, boss, { seed: 7 });
    expect(result.details.some((detail) => detail.includes('REGENERATES'))).toBe(false);
    expect(result.details.some((detail) => detail.includes('winds up'))).toBe(false);
  });

  it('regenerates exactly once when the boss crosses into phase 3', () => {
    const result = simulateCombat(player, boss, { rng: () => 0, bossPatterns: true });
    const regenLines = result.details.filter((detail) => detail.includes('REGENERATES'));
    expect(regenLines).toHaveLength(1);
    for (const snapshot of result.timeline) {
      expect(snapshot.defenderHp).toBeLessThanOrEqual(boss.maxHp);
    }
  });

  it('emits wind-up rounds and heavy hits in phase 2', () => {
    const result = simulateCombat(player, boss, { rng: () => 0.5, bossPatterns: true });
    expect(result.details.some((detail) => detail.includes('winds up'))).toBe(false);
    expect(result.details.some((detail) => detail.includes('HEAVY!'))).toBe(true);
  });

  it('shows a wind-up round when the boss charges instead of striking', () => {
    const result = simulateCombat(player, boss, { rng: () => 0, bossPatterns: true });
    expect(result.details.some((detail) => detail.includes('winds up'))).toBe(true);
  });
});
