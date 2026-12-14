export const DUAL_XP_CONFIG = {
  ACTIVE_XP_MULTIPLIER: 1.0,
  PASSIVE_XP_MULTIPLIER: 0.3,
  MAX_PASSIVE_RATIO: 2.0,
  SYNERGY_BONUS: 0.2,
  STREAK_MULTIPLIER: 1.1,
} as const;

export type DualXpConfig = typeof DUAL_XP_CONFIG;

export type XpSource = 'active' | 'passive';

export interface DualXpSplit {
  activeXp: number;
  passiveXp: number;
}

export interface DualXpGain {
  source: XpSource;
  baseXp: number;
  multiplier: number;
  synergyBonus: number;
  streakMultiplier: number;
  totalXp: number;
}

export interface DualXpState extends DualXpSplit {
  activeStreak: number;
  passiveRatio: number;
}

export const EMPTY_DUAL_XP_STATE: DualXpState = {
  activeXp: 0,
  passiveXp: 0,
  activeStreak: 0,
  passiveRatio: 0,
};
