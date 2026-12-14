import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { Character } from '../../types/Character';
import { simulateCombat } from '../../utils/combatUtils';
import { BossProgress, createBossProgress, simulateBossAttack } from '../../utils/bossUtils';

vi.mock('../../utils/combatUtils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../utils/combatUtils')>();
  return { ...actual, simulateCombat: vi.fn(actual.simulateCombat) };
});

const makePlayer = (level: number): Character => ({
  seed: 'player-attunement',
  name: 'Test Player',
  gender: 'male' as const,
  level,
  experience: 0,
  strength: 17,
  vitality: 17,
  dexterity: 16,
  luck: 16,
  intelligence: 16,
  focus: 17,
  hp: 584,
  maxHp: 584,
  wins: 10,
  losses: 2,
  fightsLeft: 5,
  lastFightReset: Date.now(),
  ascensionLevel: 0,
  equippedItems: { weapon: null, armor: null, accessory: null },
});

const stageDefense = (bossHpLeft: number): void => {
  vi.mocked(simulateCombat).mockReturnValueOnce({
    winner: 'defender',
    rounds: 5,
    details: [],
    timeline: [{ attackerHp: 0, defenderHp: bossHpLeft }],
    events: [],
  });
};

const progressWith = (player: Character, totalDamageDealt?: number): BossProgress => ({
  ...createBossProgress(player),
  bossHp: 20_000,
  bossMaxHp: 20_000,
  totalDamageDealt,
});

beforeEach(() => {
  vi.mocked(simulateCombat).mockClear();
});

afterEach(() => {
  vi.mocked(simulateCombat).mockClear();
});

describe('simulateBossAttack — attunement', () => {
  it('amplifie les dégâts infligés au boss selon les paliers', () => {
    const player = makePlayer(15);
    const totals = [0, 5_000, 15_000, 30_000, 60_000];
    const expected = [1000, 1300, 1320, 1340, 1360];

    const damages = totals.map((total) => {
      stageDefense(19_000);
      return simulateBossAttack(player, progressWith(player, total)).damageDealt;
    });

    expect(damages).toEqual(expected);
  });

  it('ajoute le bonus de niveau 20+ aux dégâts infligés', () => {
    const player = makePlayer(25);
    stageDefense(19_000);
    const attuned = simulateBossAttack(player, progressWith(player, 5_000));

    expect(attuned.damageDealt).toBe(1430);
    expect(attuned.bossHpLeft).toBe(20_000 - 1430);
  });

  it('transforme une défaite en victoire quand les dégâts amplifiés épuisent le pool', () => {
    const player = makePlayer(25);
    stageDefense(600);
    const outcome = simulateBossAttack(player, progressWith(player, 60_000));

    expect(outcome.won).toBe(true);
    expect(outcome.bossHpLeft).toBe(0);
    expect(outcome.damageDealt).toBe(20_000);
  });

  it('ne laisse jamais de dégâts négatifs ni de PV de boss négatifs', () => {
    const player = makePlayer(65);
    for (const total of [undefined, -5_000, NaN, 0, 60_000]) {
      stageDefense(19_000);
      const outcome = simulateBossAttack(player, progressWith(player, total));

      expect(outcome.damageDealt).toBeGreaterThanOrEqual(0);
      expect(outcome.damageDealt).toBeLessThanOrEqual(20_000);
      expect(outcome.bossHpLeft).toBeGreaterThanOrEqual(0);
    }
  });
});
