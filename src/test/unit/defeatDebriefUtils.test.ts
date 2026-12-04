import { describe, expect, it } from 'vitest';
import { Character } from '../../types/Character';
import { CombatResult } from '../../utils/combatUtils';
import { getDefeatDebrief } from '../../utils/defeatDebriefUtils';

function makeCharacter(overrides: Partial<Character> = {}): Character {
  return {
    seed: 'seed',
    name: 'Hero',
    gender: 'male',
    level: 10,
    experience: 0,
    strength: 10,
    vitality: 10,
    dexterity: 10,
    luck: 10,
    intelligence: 10,
    focus: 10,
    hp: 100,
    maxHp: 100,
    wins: 0,
    losses: 0,
    fightsLeft: 5,
    lastFightReset: Date.now(),
    ...overrides,
  };
}

function makeResult(overrides: Partial<CombatResult>): CombatResult {
  return {
    winner: 'defender',
    rounds: 3,
    details: [],
    timeline: [],
    events: [],
    ...overrides,
  };
}

describe('getDefeatDebrief', () => {
  it('returns null on victory', () => {
    const debrief = getDefeatDebrief({
      combatResult: makeResult({ winner: 'attacker' }),
      player: makeCharacter(),
      opponent: makeCharacter({ name: 'Enemy' }),
      matchType: 'balanced',
    });
    expect(debrief).toBeNull();
  });

  it('returns null on draw', () => {
    const debrief = getDefeatDebrief({
      combatResult: makeResult({ winner: 'draw' }),
      player: makeCharacter(),
      opponent: makeCharacter({ name: 'Enemy' }),
      matchType: 'pve',
    });
    expect(debrief).toBeNull();
  });

  it('returns boss pool debrief when boss survives with high pool', () => {
    const debrief = getDefeatDebrief({
      combatResult: makeResult({
        winner: 'defender',
        timeline: [{ attackerHp: 0, defenderHp: 750 }],
      }),
      player: makeCharacter(),
      opponent: makeCharacter({ name: 'Boss', maxHp: 1000, hp: 1000 }),
      matchType: 'boss',
    });
    expect(debrief).toContain('75% de son pool');
  });

  it('returns defense debrief when damage taken dominates', () => {
    const debrief = getDefeatDebrief({
      combatResult: makeResult({
        winner: 'defender',
        events: [
          { round: 0, side: 'attacker', kind: 'hit', damage: 10, crit: false, magic: false, superEffective: false, counter: false, affinityMultiplier: 1, attackerHp: 80, defenderHp: 90, message: 'Hero hit' },
          { round: 1, side: 'defender', kind: 'hit', damage: 40, crit: false, magic: false, superEffective: false, counter: false, affinityMultiplier: 1, attackerHp: 40, defenderHp: 90, message: 'Enemy hit' },
          { round: 2, side: 'defender', kind: 'hit', damage: 40, crit: false, magic: false, superEffective: false, counter: false, affinityMultiplier: 1, attackerHp: 0, defenderHp: 90, message: 'Enemy hit' },
        ],
        timeline: [{ attackerHp: 0, defenderHp: 90 }],
      }),
      player: makeCharacter(),
      opponent: makeCharacter({ name: 'Ogre' }),
      matchType: 'pve',
    });
    expect(debrief).toContain('beaucoup plus fort que ta défense');
    expect(debrief).toContain('VIT');
  });

  it('returns miss debrief when player misses a lot', () => {
    const debrief = getDefeatDebrief({
      combatResult: makeResult({
        winner: 'defender',
        events: [
          { round: 0, side: 'attacker', kind: 'miss', damage: 0, crit: false, magic: false, superEffective: false, counter: false, affinityMultiplier: 1, attackerHp: 100, defenderHp: 100, message: 'Hero missed' },
          { round: 1, side: 'attacker', kind: 'miss', damage: 0, crit: false, magic: false, superEffective: false, counter: false, affinityMultiplier: 1, attackerHp: 100, defenderHp: 100, message: 'Hero missed' },
          { round: 2, side: 'attacker', kind: 'hit', damage: 5, crit: false, magic: false, superEffective: false, counter: false, affinityMultiplier: 1, attackerHp: 100, defenderHp: 95, message: 'Hero hit' },
          { round: 3, side: 'defender', kind: 'hit', damage: 20, crit: false, magic: false, superEffective: false, counter: false, affinityMultiplier: 1, attackerHp: 80, defenderHp: 95, message: 'Enemy hit' },
        ],
        timeline: [{ attackerHp: 0, defenderHp: 95 }],
      }),
      player: makeCharacter(),
      opponent: makeCharacter({ name: 'Bandit' }),
      matchType: 'balanced',
    });
    expect(debrief).toContain('% de tes attaques ont raté');
  });

  it('returns generic fallback when no specific rule matches', () => {
    const debrief = getDefeatDebrief({
      combatResult: makeResult({
        winner: 'defender',
        events: [
          { round: 0, side: 'attacker', kind: 'hit', damage: 10, crit: false, magic: false, superEffective: false, counter: false, affinityMultiplier: 1, attackerHp: 90, defenderHp: 90, message: 'Hero hit' },
          { round: 1, side: 'defender', kind: 'hit', damage: 15, crit: false, magic: false, superEffective: false, counter: false, affinityMultiplier: 1, attackerHp: 75, defenderHp: 90, message: 'Enemy hit' },
        ],
        timeline: [{ attackerHp: 0, defenderHp: 90 }],
      }),
      player: makeCharacter(),
      opponent: makeCharacter({ name: 'Enemy' }),
      matchType: 'pve',
    });
    expect(debrief).toBe('Reviens avec 1 niveau de plus et réessaie.');
  });

  it('is deterministic for same input', () => {
    const params = {
      combatResult: makeResult({
        winner: 'defender',
        timeline: [{ attackerHp: 0, defenderHp: 600 }],
      }),
      player: makeCharacter(),
      opponent: makeCharacter({ name: 'Boss', maxHp: 1000, hp: 1000 }),
      matchType: 'boss' as const,
    };
    expect(getDefeatDebrief(params)).toBe(getDefeatDebrief(params));
  });
});
