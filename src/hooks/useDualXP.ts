import { useMemo } from 'react';
import type { Character } from '../types/Character';
import type { PixelItemAsset } from '../types/Item';
import { computeDualXp, type DualXpSnapshot } from '../utils/dualXpUtils';

const IDLE_SNAPSHOT: DualXpSnapshot = {
  activeXp: 0,
  passiveXp: 0,
  activeShare: 0,
  passiveShare: 0,
  passiveRatio: 0,
  passiveAllowed: true,
  activeStreak: 0,
  idleStreak: 0,
  streakMultiplier: 1,
  comboBonus: 0,
  harmony: { elements: [], bonus: 0 },
  synergyMultiplier: 1,
  tier: 'locked',
};

export function useDualXP(
  character: Character | null | undefined,
  equippedItems: PixelItemAsset[] = [],
): DualXpSnapshot {
  const equippedKey = equippedItems.map((item) => `${item.id}:${item.element ?? ''}`).join('|');
  const characterKey = character
    ? [
        character.level,
        character.experience,
        character.idleTotalXp ?? 0,
        character.idleStreak ?? 0,
        (character.fightHistory ?? []).map((entry) => `${entry.date}:${entry.won ? 1 : 0}:${entry.xpGained ?? 0}`).join(','),
      ].join('#')
    : null;

  return useMemo(() => {
    if (!character) return IDLE_SNAPSHOT;
    return computeDualXp(character, equippedItems);
  }, [characterKey, equippedKey]);
}
