import { describe, expect, it } from 'vitest';
import { Character } from '../../types/Character';
import { CombatEvent, CombatResult } from '../../utils/combatUtils';
import { diagnoseFight, COACH_DEFENSE_GAP_RATIO, COACH_MAX_ADVICE } from '../../utils/combatCoach';

function makeCharacter(overrides: Partial<Character> = {}): Character {
  return {
    seed: 'seed',
    name: 'Hero',
    gender: 'male',
    level: 10,
    experience: 0,
    strength: 20,
    vitality: 20,
    dexterity: 20,
    luck: 20,
    intelligence: 20,
    focus: 20,
    hp: 100,
    maxHp: 100,
    wins: 0,
    losses: 0,
    fightsLeft: 5,
    lastFightReset: 0,
    equippedItems: {
      weapon: 'stone_cleaver',
      armor: 'shadow_cloak',
      accessory: 'garnet_ring',
    },
    ...overrides,
  };
}

function makeResult(overrides: Partial<CombatResult> = {}): CombatResult {
  return {
    winner: 'defender',
    rounds: 3,
    details: ['Hero vs Enemy', 'Enemy gagne !'],
    timeline: [{ attackerHp: 40, defenderHp: 20 }],
    events: [],
    ...overrides,
  };
}

function makeEvent(overrides: Partial<CombatEvent> = {}): CombatEvent {
  return {
    round: 1,
    side: 'defender',
    kind: 'hit',
    damage: 10,
    crit: false,
    magic: false,
    superEffective: false,
    counter: false,
    affinityMultiplier: 1,
    attackerHp: 60,
    defenderHp: 90,
    message: 'Enemy hit',
    ...overrides,
  };
}

describe('diagnoseFight', () => {
  it('returns no advice on victory', () => {
    const advice = diagnoseFight(makeResult({ winner: 'attacker' }), makeCharacter(), makeCharacter({ name: 'Enemy' }));
    expect(advice).toEqual([]);
  });

  it('returns no advice on draw', () => {
    const advice = diagnoseFight(makeResult({ winner: 'draw' }), makeCharacter(), makeCharacter({ name: 'Enemy' }));
    expect(advice).toEqual([]);
  });

  it('returns no advice when the fight log is empty', () => {
    const advice = diagnoseFight(makeResult({ details: [] }), makeCharacter(), makeCharacter({ name: 'Enemy' }));
    expect(advice).toEqual([]);
  });

  it('returns no advice when nothing stands out', () => {
    const advice = diagnoseFight(
      makeResult({ timeline: [{ attackerHp: 40, defenderHp: 20 }] }),
      makeCharacter({ strength: 25, vitality: 25, dexterity: 25, luck: 25, intelligence: 25, focus: 25 }),
      makeCharacter({ name: 'Enemy', strength: 25, vitality: 25, dexterity: 25, luck: 25, intelligence: 25, focus: 25 }),
    );
    expect(advice).toEqual([]);
  });

  it('flags a defense gap above the documented threshold', () => {
    const advice = diagnoseFight(
      makeResult(),
      makeCharacter({ vitality: 10 }),
      makeCharacter({ name: 'Enemy', vitality: 40 }),
    );
    const stat = advice.find((a) => a.kind === 'stat');
    expect(stat).toBeDefined();
    expect(stat?.title).toContain('Défense');
    expect(stat?.detail).toContain('VIT');
    expect(COACH_DEFENSE_GAP_RATIO).toBeGreaterThan(0);
  });

  it('does not flag a defense gap below the threshold', () => {
    const advice = diagnoseFight(
      makeResult({ timeline: [{ attackerHp: 40, defenderHp: 20 }] }),
      makeCharacter({ strength: 25, vitality: 25, dexterity: 25, luck: 25, intelligence: 25, focus: 25 }),
      makeCharacter({ name: 'Enemy', strength: 25, vitality: 26, dexterity: 25, luck: 25, intelligence: 25, focus: 25 }),
    );
    expect(advice.find((a) => a.title.includes('Défense'))).toBeUndefined();
  });

  it('advises a stat when HP reached zero', () => {
    const advice = diagnoseFight(
      makeResult({ timeline: [{ attackerHp: 0, defenderHp: 20 }] }),
      makeCharacter({ strength: 25, vitality: 25, dexterity: 25, luck: 25, intelligence: 25, focus: 25 }),
      makeCharacter({ name: 'Enemy', strength: 25, vitality: 25, dexterity: 25, luck: 25, intelligence: 25, focus: 25 }),
    );
    const stat = advice.find((a) => a.kind === 'stat');
    expect(stat).toBeDefined();
    expect(stat?.detail).toContain('VIT');
  });

  it('advises an item when many HP remain at the defeat', () => {
    const advice = diagnoseFight(
      makeResult({ timeline: [{ attackerHp: 90, defenderHp: 80 }] }),
      makeCharacter({ strength: 25, vitality: 25, dexterity: 25, luck: 25, intelligence: 25, focus: 25 }),
      makeCharacter({ name: 'Enemy', strength: 25, vitality: 25, dexterity: 25, luck: 25, intelligence: 25, focus: 25 }),
    );
    const item = advice.find((a) => a.kind === 'item');
    expect(item).toBeDefined();
    expect(item?.detail).toContain('arme');
    expect(advice.find((a) => a.kind === 'stat')).toBeUndefined();
  });

  it('keeps only the highest priority advice per kind', () => {
    const advice = diagnoseFight(
      makeResult({ timeline: [{ attackerHp: 0, defenderHp: 20 }] }),
      makeCharacter({ vitality: 10 }),
      makeCharacter({ name: 'Enemy', vitality: 40 }),
    );
    const stats = advice.filter((a) => a.kind === 'stat');
    expect(stats).toHaveLength(1);
    expect(stats[0].title).toContain('Défense');
  });

  it('flags an element disadvantage revealed by combat events', () => {
    const advice = diagnoseFight(
      makeResult({ events: [makeEvent({ superEffective: true, affinityMultiplier: 1.15 })] }),
      makeCharacter({ strength: 30 }),
      makeCharacter({ name: 'Enemy', vitality: 30 }),
    );
    const element = advice.find((a) => a.kind === 'element');
    expect(element).toBeDefined();
    expect(element?.detail).toMatch(/Feu|Fire|Vent|Wind|Terre|Earth|Eau|Water|Lumière|Light|Ténèbres|Dark/);
  });

  it('flags an element disadvantage from the opponent weapon element', () => {
    const advice = diagnoseFight(
      makeResult(),
      makeCharacter({ vitality: 30 }),
      makeCharacter({ name: 'Enemy', equippedItems: { weapon: 'flame_dagger', armor: null, accessory: null } }),
    );
    const element = advice.find((a) => a.kind === 'element');
    expect(element).toBeDefined();
    expect(element?.title).toContain('élémentaire');
  });

  it('does not flag an element disadvantage without a signal', () => {
    const advice = diagnoseFight(
      makeResult(),
      makeCharacter({ strength: 30 }),
      makeCharacter({ name: 'Enemy', equippedItems: { weapon: 'stone_cleaver', armor: null, accessory: null } }),
    );
    expect(advice.find((a) => a.kind === 'element')).toBeUndefined();
  });

  it('flags an empty equipment slot and names the matching set', () => {
    const advice = diagnoseFight(
      makeResult(),
      makeCharacter({
        equippedItems: { weapon: null, armor: 'shadow_cloak', accessory: null },
      }),
      makeCharacter({ name: 'Enemy' }),
    );
    const item = advice.find((a) => a.kind === 'item');
    expect(item).toBeDefined();
    expect(item?.detail).toContain('Nightveil');
    expect(item?.detail).toContain('arme');
    expect(item?.detail).toContain('accessoire');
  });

  it('suggests an accessible set when nothing is equipped', () => {
    const advice = diagnoseFight(
      makeResult(),
      makeCharacter({ equippedItems: undefined }),
      makeCharacter({ name: 'Enemy' }),
    );
    const item = advice.find((a) => a.kind === 'item');
    expect(item).toBeDefined();
    expect(item?.detail).toContain('Stormbound');
  });

  it('does not flag equipment when every slot is filled', () => {
    const advice = diagnoseFight(makeResult(), makeCharacter(), makeCharacter({ name: 'Enemy' }));
    expect(advice.find((a) => a.title.includes('Équipement'))).toBeUndefined();
  });

  it('flags a stat below its level tier', () => {
    const advice = diagnoseFight(
      makeResult(),
      makeCharacter({ strength: 10, vitality: 10, dexterity: 10, luck: 10, intelligence: 10, focus: 10 }),
      makeCharacter({ name: 'Enemy', strength: 10, vitality: 10, dexterity: 10, luck: 10, intelligence: 10, focus: 10 }),
    );
    const stat = advice.find((a) => a.kind === 'stat');
    expect(stat).toBeDefined();
    expect(stat?.title).toContain('palier');
  });

  it('flags unspent stat points first', () => {
    const advice = diagnoseFight(
      makeResult(),
      makeCharacter({ statPoints: 3 }),
      makeCharacter({ name: 'Enemy' }),
    );
    const stat = advice.find((a) => a.kind === 'stat');
    expect(stat).toBeDefined();
    expect(stat?.title).toContain('Points');
    expect(stat?.detail).toContain('3');
  });

  it('returns at most three advice, sorted by priority', () => {
    const advice = diagnoseFight(
      makeResult({
        timeline: [{ attackerHp: 0, defenderHp: 20 }],
        events: [makeEvent({ superEffective: true, affinityMultiplier: 1.15 })],
      }),
      makeCharacter({
        vitality: 10,
        equippedItems: { weapon: null, armor: null, accessory: null },
      }),
      makeCharacter({ name: 'Enemy', vitality: 40 }),
    );
    expect(advice.length).toBeLessThanOrEqual(COACH_MAX_ADVICE);
    expect(advice.length).toBe(3);
    expect(new Set(advice.map((a) => a.kind)).size).toBe(advice.length);
    for (let i = 1; i < advice.length; i++) {
      expect(advice[i - 1].priority).toBeGreaterThanOrEqual(advice[i].priority);
    }
  });

  it('is deterministic and does not mutate its inputs', () => {
    const fightLog = makeResult({
      timeline: [{ attackerHp: 0, defenderHp: 20 }],
      events: [makeEvent({ superEffective: true, affinityMultiplier: 1.15 })],
    });
    const character = makeCharacter({ statPoints: 2 });
    const opponent = makeCharacter({ name: 'Enemy', vitality: 35 });
    const snapshot = JSON.parse(JSON.stringify({ fightLog, character, opponent }));

    const first = diagnoseFight(fightLog, character, opponent);
    const second = diagnoseFight(fightLog, character, opponent);

    expect(second).toEqual(first);
    expect(JSON.parse(JSON.stringify({ fightLog, character, opponent }))).toEqual(snapshot);
  });

  it('handles an empty timeline without crashing', () => {
    const advice = diagnoseFight(makeResult({ timeline: [] }), makeCharacter(), makeCharacter({ name: 'Enemy' }));
    expect(Array.isArray(advice)).toBe(true);
  });
});
