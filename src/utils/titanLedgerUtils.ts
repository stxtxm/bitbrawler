const ATTUNEMENT_THRESHOLDS = [5_000, 15_000, 30_000, 60_000] as const;

const ATTUNEMENT_MULTIPLIERS = [1, 1.02, 1.04, 1.06, 1.08] as const;

export function getAttunementTier(totalDamageDealt?: number): number {
  if (totalDamageDealt === undefined || Number.isNaN(totalDamageDealt) || totalDamageDealt <= 0) {
    return 0;
  }
  return ATTUNEMENT_THRESHOLDS.filter((threshold) => totalDamageDealt >= threshold).length;
}

export function getAttunementMultiplier(totalDamageDealt?: number): number {
  return ATTUNEMENT_MULTIPLIERS[getAttunementTier(totalDamageDealt)];
}
