const ATTUNEMENT_THRESHOLDS = [5000, 15000, 30000, 60000] as const;
const ATTUNEMENT_MULTIPLIERS = [1, 1.02, 1.04, 1.06, 1.08] as const;

export function getAttunementTier(totalDamageDealt?: number): number {
  if (!Number.isFinite(totalDamageDealt) || (totalDamageDealt as number) < 0) return 0;
  let tier = 0;
  for (const threshold of ATTUNEMENT_THRESHOLDS) {
    if ((totalDamageDealt as number) < threshold) break;
    tier += 1;
  }
  return tier;
}

export function getAttunementMultiplier(totalDamageDealt?: number): number {
  return ATTUNEMENT_MULTIPLIERS[getAttunementTier(totalDamageDealt)];
}
