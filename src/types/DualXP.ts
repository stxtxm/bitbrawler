export type DualXpSource = 'active' | 'passive';

export interface DualXpState {
  activeXp: number;
  passiveXp: number;
  streak: number;
  lastActiveAt?: number;
}

export interface DualXpGain {
  source: DualXpSource;
  baseXp: number;
  multiplier: number;
  synergyBonus: number;
  totalXp: number;
}

export interface DualXpBreakdown {
  activeXp: number;
  passiveXp: number;
  synergyBonus: number;
  totalXp: number;
  passiveRatio: number;
  passiveCapped: boolean;
}

export const DEFAULT_DUAL_XP_STATE: Readonly<DualXpState> = {
  activeXp: 0,
  passiveXp: 0,
  streak: 0,
};

function toNonNegative(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) return 0;
  return Math.max(0, value);
}

export function createDualXpState(state: Partial<DualXpState> = {}): DualXpState {
  return {
    activeXp: toNonNegative(state.activeXp),
    passiveXp: toNonNegative(state.passiveXp),
    streak: toNonNegative(state.streak),
    ...(state.lastActiveAt !== undefined ? { lastActiveAt: state.lastActiveAt } : {}),
  };
}
