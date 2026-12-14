import { describe, it, expect } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useDualXP } from '../../hooks/useDualXP';
import { Character } from '../../types/Character';
import { PixelItemAsset } from '../../types/Item';

const character: Character = {
  seed: 'hook-seed',
  name: 'HookTester',
  gender: 'female',
  level: 9,
  experience: 900,
  strength: 9,
  vitality: 9,
  dexterity: 9,
  luck: 9,
  intelligence: 9,
  focus: 9,
  hp: 90,
  maxHp: 90,
  wins: 4,
  losses: 1,
  fightsLeft: 5,
  lastFightReset: 0,
  fightHistory: [
    { date: 2, opponentName: 'A', won: true, xpGained: 80 },
    { date: 1, opponentName: 'B', won: true, xpGained: 20 },
  ],
  idleTotalXp: 50,
  idleStreak: 4,
};

const equipped: PixelItemAsset[] = [
  {
    id: 'flame_dagger',
    name: 'Flame Dagger',
    slot: 'weapon',
    rarity: 'rare',
    stats: {},
    pixels: [],
    requiredLevel: 1,
    element: 'fire',
  },
];

describe('useDualXP', () => {
  it('returns an idle snapshot when there is no character', () => {
    const { result } = renderHook(() => useDualXP(null));

    expect(result.current).not.toBeNull();
    expect(result.current?.activeXp).toBe(0);
    expect(result.current?.passiveXp).toBe(0);
    expect(result.current?.tier).toBe('locked');
  });

  it('summarises the character dual XP flow', () => {
    const { result } = renderHook(() => useDualXP(character, equipped));

    expect(result.current?.activeXp).toBe(100);
    expect(result.current?.passiveXp).toBe(50);
    expect(result.current?.activeStreak).toBe(2);
    expect(result.current?.idleStreak).toBe(4);
    expect(result.current?.harmony.elements).toEqual(['fire']);
    expect(result.current?.passiveAllowed).toBe(true);
  });

  it('keeps a stable object between renders with equal inputs', () => {
    const { result, rerender } = renderHook(({ char }) => useDualXP(char, equipped), {
      initialProps: { char: character },
    });
    const first = result.current;
    rerender({ char: character });

    expect(result.current).toBe(first);
  });
});
