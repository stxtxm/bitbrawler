export const IDLE_BOOSTS = [
  { id: 'surge', label: 'Surge', cost: 30, xpMult: 2, durationMin: 240 },
  { id: 'overdrive', label: 'Overdrive', cost: 60, xpMult: 3, durationMin: 120 },
] as const;

export type IdleBoostId = (typeof IDLE_BOOSTS)[number]['id'];
export type IdleBoostConfig = (typeof IDLE_BOOSTS)[number];
