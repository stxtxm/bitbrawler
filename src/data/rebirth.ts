export type RebirthKeptField =
  | 'id'
  | 'codex'
  | 'codexPity'
  | 'shinyCodex'
  | 'medalProgress'
  | 'medalXpBonus'
  | 'medalInventoryBonus'
  | 'medalTitle'
  | 'medalAura'
  | 'achievementProgress'
  | 'achievementTitle'
  | 'achievementXpBonus'
  | 'fightHistory'
  | 'appearance'
  | 'passProgress'
  | 'bossKills'
  | 'legendaryLooted';

export const REBIRTH_CONFIG = {
  MIN_LEVEL: 40,
  XP_PER_EMBER: 0.1,
  MAX_XP_BONUS: 2,
  CURVE: {
    LEVEL_WEIGHT: 100,
    LIFETIME_XP_WEIGHT: 1,
    BOSS_KILL_WEIGHT: 5_000,
    LEGENDARY_WEIGHT: 2_000,
    DIVISOR: 10_000,
  },
  KEEP_ON_REBIRTH: [
    'id',
    'codex',
    'codexPity',
    'shinyCodex',
    'medalProgress',
    'medalXpBonus',
    'medalInventoryBonus',
    'medalTitle',
    'medalAura',
    'achievementProgress',
    'achievementTitle',
    'achievementXpBonus',
    'fightHistory',
    'appearance',
    'passProgress',
    'bossKills',
    'legendaryLooted',
  ] as readonly RebirthKeptField[],
} as const;

export const KEEP_ON_REBIRTH: readonly RebirthKeptField[] = REBIRTH_CONFIG.KEEP_ON_REBIRTH;

export interface SoulEmberInput {
  level?: number | null;
  bossKills?: number | null;
  legendaryLooted?: number | null;
  lifetimeXp?: number | null;
}

function positive(value: number | null | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

export function calcSoulEmbers(input: SoulEmberInput): number {
  const curve = REBIRTH_CONFIG.CURVE;
  const score =
    positive(input.level) ** 2 * curve.LEVEL_WEIGHT +
    positive(input.bossKills) * curve.BOSS_KILL_WEIGHT +
    positive(input.legendaryLooted) * curve.LEGENDARY_WEIGHT +
    positive(input.lifetimeXp) * curve.LIFETIME_XP_WEIGHT;
  return Math.floor(Math.sqrt(score / curve.DIVISOR));
}

export function getRebirthXpMultiplier(soulEmbers?: number | null): number {
  const embers = positive(soulEmbers);
  return 1 + Math.min(embers * REBIRTH_CONFIG.XP_PER_EMBER, REBIRTH_CONFIG.MAX_XP_BONUS);
}

export function canRebirth(character: { level?: number | null } | null | undefined): boolean {
  const level = positive(character?.level);
  return level >= REBIRTH_CONFIG.MIN_LEVEL;
}
