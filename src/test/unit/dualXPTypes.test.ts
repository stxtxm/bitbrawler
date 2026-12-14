import { describe, it, expect } from 'vitest';
import {
  DEFAULT_DUAL_XP_STATE,
  createDualXpState,
  type DualXpGain,
  type DualXpState,
} from '../../types/DualXP';
import type { Character } from '../../types/Character';

const baseCharacter: Character = {
  seed: 'dual-xp-seed',
  name: 'DualBrawler',
  gender: 'male',
  level: 5,
  experience: 500,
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
  lastFightReset: 0,
};

describe('DualXP types', () => {
  it('starts from an empty state', () => {
    expect(DEFAULT_DUAL_XP_STATE).toEqual({ activeXp: 0, passiveXp: 0, streak: 0 });
  });

  it('normalizes a partial persisted state', () => {
    expect(createDualXpState({ activeXp: 42 })).toEqual({
      activeXp: 42,
      passiveXp: 0,
      streak: 0,
    });
  });

  it('preserves provided values', () => {
    const state: DualXpState = createDualXpState({
      activeXp: 10,
      passiveXp: 5,
      streak: 3,
      lastActiveAt: 123,
    });

    expect(state).toEqual({
      activeXp: 10,
      passiveXp: 5,
      streak: 3,
      lastActiveAt: 123,
    });
  });

  it('clamps negative persisted values to zero', () => {
    expect(createDualXpState({ activeXp: -5, passiveXp: -1, streak: -2 })).toEqual({
      activeXp: 0,
      passiveXp: 0,
      streak: 0,
    });
  });

  it('models a gain breakdown per source', () => {
    const gain: DualXpGain = {
      source: 'active',
      baseXp: 100,
      multiplier: 1,
      synergyBonus: 0.2,
      totalXp: 120,
    };

    expect(gain.source).toBe('active');
    expect(gain.totalXp).toBe(120);
  });

  it('lets a character carry both XP pools without touching legacy experience', () => {
    const character: Character = {
      ...baseCharacter,
      dualXp: createDualXpState({ activeXp: 120, passiveXp: 40, streak: 2 }),
    };

    expect(character.experience).toBe(500);
    expect(character.dualXp?.activeXp).toBe(120);
    expect(character.dualXp?.passiveXp).toBe(40);
    expect(character.dualXp?.streak).toBe(2);
  });
});
