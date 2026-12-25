export const ATTUNEMENT_THRESHOLDS = [5_000, 15_000, 30_000, 60_000] as const;

const ATTUNEMENT_MULTIPLIERS = [1, 1.3, 1.32, 1.34, 1.36] as const;

const ATTUNEMENT_LEVEL_THRESHOLD = 20;
const ATTUNEMENT_LEVEL_BONUS = 1.1;
const ATTUNEMENT_FLOOR = 0.8;

export function getAttunementTier(totalDamageDealt?: number): number {
  if (totalDamageDealt === undefined || Number.isNaN(totalDamageDealt) || totalDamageDealt <= 0) {
    return 0;
  }
  return ATTUNEMENT_THRESHOLDS.filter((threshold) => totalDamageDealt >= threshold).length;
}

export function getAttunementMultiplier(totalDamageDealt?: number, playerLevel?: number): number {
  const tier = getAttunementTier(totalDamageDealt);
  const tierMultiplier = ATTUNEMENT_MULTIPLIERS[tier];
  const levelMultiplier = tier > 0 && playerLevel !== undefined && playerLevel >= ATTUNEMENT_LEVEL_THRESHOLD
    ? ATTUNEMENT_LEVEL_BONUS
    : 1;
  return Math.max(ATTUNEMENT_FLOOR, Math.round(tierMultiplier * levelMultiplier * 100) / 100);
}
