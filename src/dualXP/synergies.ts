import type { Element } from '../types/Item';

export const SYNERGY_CONFIG = {
  COMBO: {
    BONUS_PER_FIGHT: 0.02,
    MAX_BONUS: 0.2,
  },
  STREAK: {
    BONUS_PER_WIN: 0.1,
    MAX_BONUS: 1.0,
  },
  ELEMENTAL: {
    BONUS_PER_EXTRA_ELEMENT: 0.05,
    MAX_DIVERSITY_BONUS: 0.25,
    SAME_ELEMENT_TRIAD_BONUS: 0.15,
  },
  MASTERY: {
    TIERS: [
      { minWins: 0, tier: 'novice', bonus: 0 },
      { minWins: 10, tier: 'apprentice', bonus: 0.03 },
      { minWins: 30, tier: 'veteran', bonus: 0.06 },
      { minWins: 60, tier: 'master', bonus: 0.1 },
      { minWins: 100, tier: 'legend', bonus: 0.15 },
    ],
    MAX_BONUS: 0.15,
  },
  MAX_PASSIVE_MULTIPLIER: 3,
} as const;

export type MasteryTier = (typeof SYNERGY_CONFIG.MASTERY.TIERS)[number]['tier'];

export interface DualXpSynergyInput {
  activeXp: number;
  passiveXp: number;
  winStreak: number;
  activeFights: number;
  activeWins: number;
  equippedElements: ReadonlyArray<Element | null | undefined>;
}

export interface DualXpSynergyBreakdown {
  comboBonus: number;
  streakMultiplier: number;
  elementalBonus: number;
  masteryBonus: number;
}

export interface DualXpSynergyResult {
  activeXp: number;
  basePassiveXp: number;
  passiveXp: number;
  passiveMultiplier: number;
  breakdown: DualXpSynergyBreakdown;
}

function toNonNegativeCount(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
}

function toNonNegativeAmount(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, value);
}

function roundBonus(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export function calculateComboBonus(activeFights: number): number {
  const fights = toNonNegativeCount(activeFights);
  return Math.min(fights * SYNERGY_CONFIG.COMBO.BONUS_PER_FIGHT, SYNERGY_CONFIG.COMBO.MAX_BONUS);
}

export function calculateStreakMultiplier(winStreak: number): number {
  const streak = toNonNegativeCount(winStreak);
  const bonus = Math.min(streak * SYNERGY_CONFIG.STREAK.BONUS_PER_WIN, SYNERGY_CONFIG.STREAK.MAX_BONUS);
  return 1 + bonus;
}

export function calculateElementalHarmony(
  equippedElements: ReadonlyArray<Element | null | undefined>,
): number {
  const elements = equippedElements.filter((element): element is Element => Boolean(element));
  const distinct = new Set(elements);

  const diversityBonus = Math.min(
    Math.max(0, distinct.size - 1) * SYNERGY_CONFIG.ELEMENTAL.BONUS_PER_EXTRA_ELEMENT,
    SYNERGY_CONFIG.ELEMENTAL.MAX_DIVERSITY_BONUS,
  );

  let triadBonus = 0;
  for (const element of distinct) {
    if (elements.filter((candidate) => candidate === element).length >= 3) {
      triadBonus = SYNERGY_CONFIG.ELEMENTAL.SAME_ELEMENT_TRIAD_BONUS;
      break;
    }
  }

  return diversityBonus + triadBonus;
}

function getMasteryEntry(activeWins: number) {
  const wins = toNonNegativeCount(activeWins);
  return [...SYNERGY_CONFIG.MASTERY.TIERS].reverse().find((entry) => wins >= entry.minWins)
    ?? SYNERGY_CONFIG.MASTERY.TIERS[0];
}

export function getMasteryTier(activeWins: number): MasteryTier {
  return getMasteryEntry(activeWins).tier;
}

export function getMasteryBonus(activeWins: number): number {
  return Math.min(getMasteryEntry(activeWins).bonus, SYNERGY_CONFIG.MASTERY.MAX_BONUS);
}

export function calculateDualXpSynergy(input: DualXpSynergyInput): DualXpSynergyResult {
  const activeXp = toNonNegativeAmount(input.activeXp);
  const basePassiveXp = toNonNegativeAmount(input.passiveXp);

  const comboBonus = roundBonus(calculateComboBonus(input.activeFights));
  const streakMultiplier = roundBonus(calculateStreakMultiplier(input.winStreak));
  const elementalBonus = roundBonus(calculateElementalHarmony(input.equippedElements));
  const masteryBonus = roundBonus(getMasteryBonus(input.activeWins));

  const rawMultiplier = (1 + comboBonus) * streakMultiplier * (1 + elementalBonus) * (1 + masteryBonus);
  const passiveMultiplier = Math.min(
    roundBonus(rawMultiplier),
    SYNERGY_CONFIG.MAX_PASSIVE_MULTIPLIER,
  );

  return {
    activeXp,
    basePassiveXp,
    passiveXp: Math.floor(basePassiveXp * passiveMultiplier),
    passiveMultiplier,
    breakdown: { comboBonus, streakMultiplier, elementalBonus, masteryBonus },
  };
}
