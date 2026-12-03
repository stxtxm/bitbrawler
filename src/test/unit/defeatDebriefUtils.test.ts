import { describe, it, expect } from 'vitest';
import { getDefeatDebrief } from '../../utils/defeatDebriefUtils';
import { Character } from '../../types/Character';
import { CombatResult, CombatEvent } from '../../utils/combatUtils';

function makeCharacter(overrides: Partial<Character> = {}): Character {
  return {
    name: 'Hero',
    gender: 'male',
    seed: 'test-seed',
    level: 5,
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
    lastFightReset: Date.now(),
    ...overrides,
  } as Character;
}

function makeResult(overrides: Partial<CombatResult> = {}): CombatResult {
  return {
    winner: 'defender',
    rounds: 5,
    details: [],
    timeline: [{ attackerHp: 0, defenderHp: 50 }],
    events: [],
    ...overrides,
  };
}

function event(overrides: Partial<CombatEvent> & Pick<CombatEvent, 'side' | 'kind'>): CombatEvent {
  return {
    round: 1,
    damage: 0,
    crit: false,
    magic: false,
    superEffective: false,
    counter: false,
    affinityMultiplier: 1,
    attackerHp: 100,
    defenderHp: 100,
    message: '',
    ...overrides,
  };
}

describe('getDefeatDebrief', () => {
  it('returns null for victory', () => {
    const result = makeResult({ winner: 'attacker' });
    expect(getDefeatDebrief({
      result,
      player: makeCharacter(),
      opponent: makeCharacter({ name: 'Goblin' }),
      matchType: 'pve',
    })).toBeNull();
  });

  it('returns null for draw', () => {
    const result = makeResult({ winner: 'draw' });
    expect(getDefeatDebrief({
      result,
      player: makeCharacter(),
      opponent: makeCharacter({ name: 'Goblin' }),
      matchType: 'pve',
    })).toBeNull();
  });

  it('returns boss pool remaining debrief for boss defeat', () => {
    const player = makeCharacter({ name: 'Hero', maxHp: 120, hp: 0 });
    const opponent = makeCharacter({ name: 'Ancient Treant', maxHp: 1000, hp: 720 });
    const result = makeResult({
      winner: 'defender',
      timeline: [
        { attackerHp: 120, defenderHp: 1000 },
        { attackerHp: 0, defenderHp: 720 },
      ],
      events: [
        event({ side: 'defender', kind: 'hit', damage: 30, attackerHp: 90, defenderHp: 1000 }),
        event({ side: 'attacker', kind: 'hit', damage: 280, attackerHp: 90, defenderHp: 720 }),
        event({ side: 'defender', kind: 'hit', damage: 90, attackerHp: 0, defenderHp: 720 }),
      ],
    });

    const debrief = getDefeatDebrief({ result, player, opponent, matchType: 'boss' });
    expect(debrief).toBeTruthy();
    expect(debrief).toContain('Ancient Treant');
    expect(debrief).toContain('72%');
    expect(debrief).toMatch(/niveau|XP/i);
  });

  it('returns damage/defense debrief when incoming damage dominates', () => {
    const player = makeCharacter({ name: 'Hero', maxHp: 100, hp: 0 });
    const opponent = makeCharacter({ name: 'Ogre', maxHp: 150, hp: 120 });
    const result = makeResult({
      winner: 'defender',
      timeline: [
        { attackerHp: 100, defenderHp: 150 },
        { attackerHp: 60, defenderHp: 140 },
        { attackerHp: 0, defenderHp: 130 },
      ],
      events: [
        event({ side: 'attacker', kind: 'hit', damage: 10, round: 1, attackerHp: 100, defenderHp: 140 }),
        event({ side: 'defender', kind: 'hit', damage: 40, round: 1, attackerHp: 60, defenderHp: 140 }),
        event({ side: 'attacker', kind: 'hit', damage: 10, round: 2, attackerHp: 60, defenderHp: 130 }),
        event({ side: 'defender', kind: 'crit', damage: 60, crit: true, round: 2, attackerHp: 0, defenderHp: 130 }),
      ],
    });

    const debrief = getDefeatDebrief({ result, player, opponent, matchType: 'pve' });
    expect(debrief).toBeTruthy();
    expect(debrief).toContain('Ogre');
    expect(debrief).toMatch(/défense|fort/i);
    expect(debrief).toMatch(/VIT/i);
  });

  it('returns miss-rate debrief when player misses a lot', () => {
    const player = makeCharacter({ name: 'Hero', maxHp: 100, hp: 0 });
    const opponent = makeCharacter({ name: 'Wraith', maxHp: 100, hp: 80 });
    const result = makeResult({
      winner: 'defender',
      timeline: [
        { attackerHp: 100, defenderHp: 100 },
        { attackerHp: 0, defenderHp: 80 },
      ],
      events: [
        event({ side: 'attacker', kind: 'miss', round: 1 }),
        event({ side: 'defender', kind: 'hit', damage: 20, round: 1, attackerHp: 80, defenderHp: 100 }),
        event({ side: 'attacker', kind: 'miss', round: 2 }),
        event({ side: 'defender', kind: 'hit', damage: 20, round: 2, attackerHp: 60, defenderHp: 100 }),
        event({ side: 'attacker', kind: 'hit', damage: 20, round: 3, attackerHp: 60, defenderHp: 80 }),
        event({ side: 'defender', kind: 'hit', damage: 60, round: 3, attackerHp: 0, defenderHp: 80 }),
        event({ side: 'attacker', kind: 'miss', round: 4 }),
      ],
    });

    const debrief = getDefeatDebrief({ result, player, opponent, matchType: 'balanced' });
    expect(debrief).toBeTruthy();
    expect(debrief).toMatch(/raté|esquiv/i);
    expect(debrief).toMatch(/FOC|DEX/i);
  });

  it('returns generic fallback when no specific cause matches', () => {
    const player = makeCharacter({ name: 'Hero', maxHp: 100, hp: 0 });
    const opponent = makeCharacter({ name: 'Bandit', maxHp: 100, hp: 10 });
    const result = makeResult({
      winner: 'defender',
      timeline: [
        { attackerHp: 100, defenderHp: 100 },
        { attackerHp: 0, defenderHp: 10 },
      ],
      events: [
        event({ side: 'attacker', kind: 'hit', damage: 45, round: 1, attackerHp: 100, defenderHp: 55 }),
        event({ side: 'defender', kind: 'hit', damage: 45, round: 1, attackerHp: 55, defenderHp: 55 }),
        event({ side: 'attacker', kind: 'hit', damage: 45, round: 2, attackerHp: 55, defenderHp: 10 }),
        event({ side: 'defender', kind: 'hit', damage: 55, round: 2, attackerHp: 0, defenderHp: 10 }),
      ],
    });

    const debrief = getDefeatDebrief({ result, player, opponent, matchType: 'balanced' });
    expect(debrief).toBe('Reviens avec 1 niveau de plus et réessaie.');
  });

  it('is deterministic for same input', () => {
    const input = {
      result: makeResult({
        winner: 'defender' as const,
        timeline: [{ attackerHp: 0, defenderHp: 700 }],
        events: [event({ side: 'defender', kind: 'hit', damage: 100, attackerHp: 0, defenderHp: 700 })],
      }),
      player: makeCharacter({ maxHp: 100 }),
      opponent: makeCharacter({ name: 'Boss', maxHp: 1000 }),
      matchType: 'boss' as const,
    };
    const a = getDefeatDebrief(input);
    const b = getDefeatDebrief(input);
    expect(a).toBe(b);
    expect(a).toBeTruthy();
  });
});
