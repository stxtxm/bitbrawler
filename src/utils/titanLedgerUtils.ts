export const ATTUNEMENT_THRESHOLDS = [5000, 15000, 30000, 60000] as const;

export const ATTUNEMENT_BONUS_PCT_PER_TIER = 2;

const ATTUNEMENT_MULTIPLIERS = [1, 1.02, 1.04, 1.06, 1.08] as const;

export function getAttunementTier(totalDamageDealt?: number): number {
  if (totalDamageDealt == null || Number.isNaN(totalDamageDealt) || totalDamageDealt <= 0) {
    return 0;
  }
  return ATTUNEMENT_THRESHOLDS.reduce(
    (tier, threshold) => (totalDamageDealt >= threshold ? tier + 1 : tier),
    0,
  );
}

export function getAttunementMultiplier(totalDamageDealt?: number): number {
  return ATTUNEMENT_MULTIPLIERS[getAttunementTier(totalDamageDealt)];
}
