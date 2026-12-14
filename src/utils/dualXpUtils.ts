import type { Character } from '../types/Character';
import type { Element, PixelItemAsset } from '../types/Item';
import { ELEMENTS } from '../types/Item';

export const DUAL_XP_RULES = {
  SYNERGY_BONUS: 0.2,
  ELEMENT_HARMONY_BONUS: 0.1,
  MAX_ELEMENT_HARMONY: 0.3,
  STREAK_STEP: 0.05,
  MAX_STREAK_STEPS: 5,
  MAX_PASSIVE_RATIO: 2,
  BALANCED_MIN_SHARE: 0.25,
} as const;

export type DualXpTier = 'locked' | 'building' | 'harmonized';

export interface ElementalHarmony {
  elements: Element[];
  bonus: number;
}

export interface DualXpSnapshot {
  activeXp: number;
  passiveXp: number;
  activeShare: number;
  passiveShare: number;
  passiveRatio: number | null;
  passiveAllowed: boolean;
  activeStreak: number;
  idleStreak: number;
  streakMultiplier: number;
  comboBonus: number;
  harmony: ElementalHarmony;
  synergyMultiplier: number;
  tier: DualXpTier;
}

const finitePositive = (value: number | undefined | null): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;

export function getActiveXp(character: Character): number {
  return (character.fightHistory ?? []).reduce(
    (sum, entry) => sum + finitePositive(entry.xpGained),
    0,
  );
}

export function getPassiveXp(character: Character): number {
  return finitePositive(character.idleTotalXp);
}

export function getActiveWinStreak(character: Character): number {
  const history = character.fightHistory ?? [];
  let streak = 0;
  for (const entry of history) {
    if (!entry.won) break;
    streak++;
  }
  return streak;
}

export function getElementalHarmony(equippedItems: PixelItemAsset[]): ElementalHarmony {
  const present = new Set<Element>();
  for (const item of equippedItems) {
    if (item.element) present.add(item.element);
  }
  const elements = ELEMENTS.filter((element) => present.has(element));
  const steps = Math.max(0, elements.length - 1);
  const bonus = Math.min(steps * DUAL_XP_RULES.ELEMENT_HARMONY_BONUS, DUAL_XP_RULES.MAX_ELEMENT_HARMONY);
  return { elements, bonus };
}

export function computeDualXp(
  character: Character,
  equippedItems: PixelItemAsset[] = [],
): DualXpSnapshot {
  const activeXp = getActiveXp(character);
  const passiveXp = getPassiveXp(character);
  const total = activeXp + passiveXp;
  const activeShare = total > 0 ? activeXp / total : 0;
  const passiveShare = total > 0 ? passiveXp / total : 0;
  const passiveRatio = activeXp > 0 ? passiveXp / activeXp : (passiveXp > 0 ? null : 0);
  const passiveAllowed = passiveXp === 0
    || (activeXp > 0 && passiveRatio !== null && passiveRatio <= DUAL_XP_RULES.MAX_PASSIVE_RATIO);

  const activeStreak = getActiveWinStreak(character);
  const idleStreak = Math.max(0, character.idleStreak ?? 0);
  const streakSteps = Math.min(activeStreak, DUAL_XP_RULES.MAX_STREAK_STEPS);
  const streakMultiplier = 1 + streakSteps * DUAL_XP_RULES.STREAK_STEP;
  const comboBonus = activeXp > 0 && passiveXp > 0
    && activeShare >= DUAL_XP_RULES.BALANCED_MIN_SHARE
    && passiveShare >= DUAL_XP_RULES.BALANCED_MIN_SHARE
    ? DUAL_XP_RULES.SYNERGY_BONUS
    : 0;
  const harmony = getElementalHarmony(equippedItems);
  const synergyMultiplier = 1 + comboBonus + harmony.bonus;

  let tier: DualXpTier = 'locked';
  if (total > 0) tier = comboBonus > 0 && harmony.bonus > 0 ? 'harmonized' : 'building';

  return {
    activeXp,
    passiveXp,
    activeShare,
    passiveShare,
    passiveRatio,
    passiveAllowed,
    activeStreak,
    idleStreak,
    streakMultiplier,
    comboBonus,
    harmony,
    synergyMultiplier,
    tier,
  };
}

export function formatXpCompact(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  if (safe >= 1_000_000) return `${trimZero((safe / 1_000_000).toFixed(1))}M`;
  if (safe >= 1_000) return `${trimZero((safe / 1_000).toFixed(1))}K`;
  return String(safe);
}

function trimZero(value: string): string {
  return value.endsWith('.0') ? value.slice(0, -2) : value;
}
