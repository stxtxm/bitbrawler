import type { Element } from '../types/Item';

export const ELEMENT_COUNTERS: Record<Element, Element> = {
  fire: 'wind',
  wind: 'earth',
  earth: 'water',
  water: 'fire',
  light: 'dark',
  dark: 'light',
};

export const SYNERGY_CONFIG = {
  COMBO: {
    DURATION_MS: 5 * 60 * 1000,
    BONUS_PER_WIN: 0.05,
    MAX_STACKS: 5,
  },
  STREAK: {
    BONUS_PER_WIN: 0.1,
    MAX_MULTIPLIER: 2,
  },
  HARMONY: {
    RESONANCE_BONUS: 0.1,
    COUNTER_BONUS: 0.15,
    MAX_BONUS: 0.2,
  },
  MASTERY: {
    MAX_BONUS: 0.2,
    FAST_FIGHT_MS: 8000,
    WINDOW: 10,
  },
  MAX_TOTAL_MULTIPLIER: 2.5,
} as const;

export interface ActiveFightOutcome {
  won: boolean;
  playerElement?: Element | null;
  opponentElement?: Element | null;
  hpRemainingRatio?: number;
  durationMs?: number;
}

export interface SynergyState {
  comboStacks: number;
  lastWinAt: number | null;
  winStreak: number;
  harmonyElement: Element | null;
  harmonyBonus: number;
  masteryScore: number;
  masteryFights: number;
}

export function createSynergyState(): SynergyState {
  return {
    comboStacks: 0,
    lastWinAt: null,
    winStreak: 0,
    harmonyElement: null,
    harmonyBonus: 0,
    masteryScore: 0,
    masteryFights: 0,
  };
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function calculateFightMastery(outcome: ActiveFightOutcome): number {
  if (!outcome.won) return 0;
  const speed = outcome.durationMs === undefined
    ? 0.5
    : clamp01(SYNERGY_CONFIG.MASTERY.FAST_FIGHT_MS / Math.max(outcome.durationMs, 1));
  const survival = outcome.hpRemainingRatio === undefined ? 0.5 : clamp01(outcome.hpRemainingRatio);
  return clamp01(0.5 * speed + 0.5 * survival);
}

export function recordActiveFight(
  state: SynergyState,
  outcome: ActiveFightOutcome,
  now: number = Date.now(),
): SynergyState {
  const masteryFights = state.masteryFights + 1;
  const weight = 1 / Math.min(masteryFights, SYNERGY_CONFIG.MASTERY.WINDOW);
  const masteryScore = clamp01(
    state.masteryScore + (calculateFightMastery(outcome) - state.masteryScore) * weight,
  );
  const base = { ...state, masteryFights, masteryScore };

  if (!outcome.won) {
    return { ...base, comboStacks: 0, winStreak: 0, harmonyElement: null, harmonyBonus: 0 };
  }

  return {
    ...base,
    comboStacks: Math.min(getComboStacks(state, now) + 1, SYNERGY_CONFIG.COMBO.MAX_STACKS),
    lastWinAt: now,
    winStreak: state.winStreak + 1,
    harmonyElement: outcome.playerElement ?? null,
    harmonyBonus: getElementalHarmonyBonus(outcome.playerElement, outcome.opponentElement),
  };
}

export function getComboStacks(state: SynergyState, now: number = Date.now()): number {
  if (state.comboStacks <= 0 || state.lastWinAt === null) return 0;
  if (now - state.lastWinAt > SYNERGY_CONFIG.COMBO.DURATION_MS) return 0;
  return state.comboStacks;
}

export function getComboMultiplier(state: SynergyState, now: number = Date.now()): number {
  return 1 + getComboStacks(state, now) * SYNERGY_CONFIG.COMBO.BONUS_PER_WIN;
}

export function getStreakMultiplier(state: SynergyState): number {
  return Math.min(1 + state.winStreak * SYNERGY_CONFIG.STREAK.BONUS_PER_WIN, SYNERGY_CONFIG.STREAK.MAX_MULTIPLIER);
}

export function getElementalHarmonyBonus(
  playerElement?: Element | null,
  opponentElement?: Element | null,
): number {
  if (!playerElement || !opponentElement) return 0;
  if (playerElement === opponentElement) return SYNERGY_CONFIG.HARMONY.RESONANCE_BONUS;
  if (ELEMENT_COUNTERS[playerElement] === opponentElement) {
    return SYNERGY_CONFIG.HARMONY.COUNTER_BONUS;
  }
  return 0;
}

export function getElementalHarmonyMultiplier(state: SynergyState): number {
  return 1 + Math.min(state.harmonyBonus, SYNERGY_CONFIG.HARMONY.MAX_BONUS);
}

export function getMasteryMultiplier(state: SynergyState): number {
  return 1 + clamp01(state.masteryScore) * SYNERGY_CONFIG.MASTERY.MAX_BONUS;
}

export function calculateSynergyMultiplier(state: SynergyState, now: number = Date.now()): number {
  const combined =
    getComboMultiplier(state, now) *
    getStreakMultiplier(state) *
    getElementalHarmonyMultiplier(state) *
    getMasteryMultiplier(state);
  return Math.min(combined, SYNERGY_CONFIG.MAX_TOTAL_MULTIPLIER);
}

export function applySynergyToPassiveXp(
  passiveXp: number,
  state: SynergyState,
  now: number = Date.now(),
): number {
  if (!Number.isFinite(passiveXp) || passiveXp <= 0) return 0;
  return Math.floor(passiveXp * calculateSynergyMultiplier(state, now));
}

export interface SynergyBreakdown {
  combo: number;
  streak: number;
  harmony: number;
  mastery: number;
  total: number;
  comboStacks: number;
  winStreak: number;
  harmonyElement: Element | null;
}

export function getSynergyBreakdown(state: SynergyState, now: number = Date.now()): SynergyBreakdown {
  return {
    combo: getComboMultiplier(state, now),
    streak: getStreakMultiplier(state),
    harmony: getElementalHarmonyMultiplier(state),
    mastery: getMasteryMultiplier(state),
    total: calculateSynergyMultiplier(state, now),
    comboStacks: getComboStacks(state, now),
    winStreak: state.winStreak,
    harmonyElement: state.harmonyElement,
  };
}
