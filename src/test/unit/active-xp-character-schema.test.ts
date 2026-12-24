import { describe, it, expect, expectTypeOf } from 'vitest';
import type { Character } from '../../types/Character';

describe('Character active_xp schema', () => {
  it('exposes activeXp as an optional numeric field', () => {
    expectTypeOf<Character>().toHaveProperty('activeXp');
    expectTypeOf<Character['activeXp']>().toEqualTypeOf<number | undefined>();

    const char: Character = {
      seed: 'seed',
      name: 'BRAWLER',
      gender: 'male',
      level: 1,
      experience: 0,
      strength: 5,
      vitality: 5,
      dexterity: 5,
      luck: 5,
      intelligence: 5,
      focus: 5,
      hp: 140,
      maxHp: 140,
      wins: 0,
      losses: 0,
      fightsLeft: 5,
      lastFightReset: 0,
      activeXp: 0,
    };

    expect(char.activeXp).toBe(0);
  });

  it('stays backward compatible for characters created before the column exists', () => {
    const legacy: Character = {
      seed: 'seed',
      name: 'LEGACY',
      gender: 'female',
      level: 12,
      experience: 900,
      strength: 8,
      vitality: 8,
      dexterity: 8,
      luck: 8,
      intelligence: 8,
      focus: 8,
      hp: 164,
      maxHp: 164,
      wins: 10,
      losses: 4,
      fightsLeft: 5,
      lastFightReset: 0,
    };

    expect(legacy.activeXp ?? 0).toBe(0);
  });

  it('accepts a lifetime cumulative active XP amount', () => {
    const veteran: Character = {
      seed: 'seed',
      name: 'VETERAN',
      gender: 'male',
      level: 30,
      experience: 10000,
      strength: 12,
      vitality: 12,
      dexterity: 12,
      luck: 12,
      intelligence: 12,
      focus: 12,
      hp: 196,
      maxHp: 196,
      wins: 80,
      losses: 20,
      fightsLeft: 5,
      lastFightReset: 0,
      activeXp: 250000,
    };

    expect(veteran.activeXp).toBe(250000);
  });
});
