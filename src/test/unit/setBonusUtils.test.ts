import { describe, expect, it } from 'vitest';
import { applySetBonusesToCharacter, calculateSetBonuses } from '../../utils/setBonusUtils';
import type { Character } from '../../types/Character';

const makeCharacter = (overrides: Partial<Character> = {}): Character => ({
  seed: 'set-seed',
  name: 'Set Hero',
  gender: 'male',
  level: 10,
  experience: 0,
  strength: 20,
  vitality: 20,
  dexterity: 20,
  luck: 20,
  intelligence: 20,
  focus: 20,
  hp: 200,
  maxHp: 200,
  wins: 0,
  losses: 0,
  fightsLeft: 3,
  lastFightReset: Date.now(),
  inventory: [],
  equippedItems: { weapon: null, armor: null, accessory: null },
  ...overrides,
});

describe('calculateSetBonuses', () => {
  it('returns empty when no items equipped', () => {
    const result = calculateSetBonuses({ weapon: null, armor: null, accessory: null });
    expect(result.activeSet).toBeNull();
    expect(result.pieceCount).toBe(0);
    expect(result.modifiers).toEqual([]);
  });

  it('returns no active bonus for 1 piece', () => {
    const result = calculateSetBonuses({ weapon: 'flame_dagger', armor: null, accessory: null });
    expect(result.activeSet?.id).toBe('ember');
    expect(result.pieceCount).toBe(1);
    expect(result.activeTier).toBe(0);
    expect(result.modifiers).toEqual([]);
  });

  it('activates 2-piece bonus', () => {
    const result = calculateSetBonuses({
      weapon: 'flame_dagger',
      armor: 'dragonhide_vest',
      accessory: null,
    });
    expect(result.activeSet?.id).toBe('ember');
    expect(result.pieceCount).toBe(2);
    expect(result.activeTier).toBe(2);
    expect(result.modifiers).toEqual([{ stat: 'strength', percent: 12 }]);
  });

  it('activates 3-piece bonus and includes 2-piece tier as part of full set identity', () => {
    const result = calculateSetBonuses({
      weapon: 'flame_dagger',
      armor: 'dragonhide_vest',
      accessory: 'garnet_ring',
    });
    expect(result.activeSet?.id).toBe('ember');
    expect(result.pieceCount).toBe(3);
    expect(result.activeTier).toBe(3);
    expect(result.modifiers).toEqual([
      { stat: 'strength', percent: 10 },
      { stat: 'dexterity', percent: 8 },
    ]);
  });

  it('keeps only one active set when two sets have 2 pieces (no double dipping)', () => {
    const result = calculateSetBonuses({
      weapon: 'flame_dagger',
      armor: 'dragonhide_vest',
      accessory: 'obsidian_idol',
    });
    expect(result.pieceCount).toBe(2);
    expect(result.activeTier).toBe(2);
    expect(result.activeSet?.id).toBe('ember');
  });

  it('prefers a 3-piece set over a competing 2-piece set', () => {
    const result = calculateSetBonuses({
      weapon: 'dusk_blade',
      armor: 'shadow_cloak',
      accessory: 'obsidian_idol',
    });
    expect(result.activeSet?.id).toBe('shadow');
    expect(result.pieceCount).toBe(3);
    expect(result.activeTier).toBe(3);
  });

  it('ignores unknown item ids', () => {
    const result = calculateSetBonuses({
      weapon: 'not_real',
      armor: 'also_not_real',
      accessory: 'nope',
    });
    expect(result.activeSet).toBeNull();
    expect(result.pieceCount).toBe(0);
  });
});

describe('applySetBonusesToCharacter', () => {
  it('returns same stats when no set bonus active', () => {
    const base = makeCharacter({
      equippedItems: { weapon: 'rusty_sword', armor: null, accessory: null },
    });
    const boosted = applySetBonusesToCharacter(base);
    expect(boosted.strength).toBe(base.strength);
    expect(boosted.vitality).toBe(base.vitality);
    expect(boosted.maxHp).toBe(base.maxHp);
  });

  it('applies 2-piece percent bonus to the matching stat', () => {
    const base = makeCharacter({
      strength: 100,
      vitality: 50,
      equippedItems: {
        weapon: 'flame_dagger',
        armor: 'dragonhide_vest',
        accessory: null,
      },
    });
    const boosted = applySetBonusesToCharacter(base);
    expect(boosted.strength).toBe(112);
    expect(boosted.vitality).toBe(50);
  });

  it('applies 3-piece bonus modifiers', () => {
    const base = makeCharacter({
      strength: 100,
      dexterity: 100,
      vitality: 50,
      equippedItems: {
        weapon: 'flame_dagger',
        armor: 'dragonhide_vest',
        accessory: 'garnet_ring',
      },
    });
    const boosted = applySetBonusesToCharacter(base);
    expect(boosted.strength).toBe(110);
    expect(boosted.dexterity).toBe(108);
    expect(boosted.vitality).toBe(50);
  });

  it('applies allStats modifier to every stat and hp', () => {
    const base = makeCharacter({
      strength: 100,
      vitality: 100,
      dexterity: 100,
      luck: 100,
      intelligence: 100,
      focus: 100,
      hp: 200,
      maxHp: 200,
      equippedItems: {
        weapon: 'bone_dagger',
        armor: 'novice_wrap',
        accessory: 'lucky_charm',
      },
    });
    const boosted = applySetBonusesToCharacter(base);
    expect(boosted.luck).toBe(115);
    expect(boosted.strength).toBe(105);
    expect(boosted.vitality).toBe(105);
    expect(boosted.dexterity).toBe(105);
    expect(boosted.intelligence).toBe(105);
    expect(boosted.focus).toBe(105);
    expect(boosted.maxHp).toBe(210);
    expect(boosted.hp).toBe(210);
  });

  it('does not reduce stats and rounds down', () => {
    const base = makeCharacter({
      strength: 11,
      equippedItems: {
        weapon: 'flame_dagger',
        armor: 'dragonhide_vest',
        accessory: null,
      },
    });
    const boosted = applySetBonusesToCharacter(base);
    expect(boosted.strength).toBe(12);
  });

  it('clamps current hp to maxHp', () => {
    const base = makeCharacter({
      vitality: 100,
      hp: 250,
      maxHp: 200,
      equippedItems: {
        weapon: 'stone_cleaver',
        armor: 'golem_plate',
        accessory: 'amber_bead',
      },
    });
    const boosted = applySetBonusesToCharacter(base);
    expect(boosted.maxHp).toBe(216);
    expect(boosted.hp).toBe(216);
  });
});
