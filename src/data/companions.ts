import { MONSTER_PALETTES, type MonsterId } from './monsterAssets';

export type CompanionPassiveType = 'xpPercent' | 'dodgeFirstHit' | 'postCombatHeal';

export interface CompanionPassive {
  type: CompanionPassiveType;
  value: number;
}

export interface CompanionTier {
  level: number;
  passive: CompanionPassive;
}

export interface CompanionDef {
  id: MonsterId;
  name: string;
  palette: Record<number, string>;
  tiers: CompanionTier[];
  baseXpPerLevel: number;
  xpGrowth: number;
}

const TIERS_1_50 = (passive: CompanionPassive): CompanionTier[] =>
  Array.from({ length: 50 }, (_, i) => ({ level: i + 1, passive }));

export const COMPANION_DEFS: CompanionDef[] = [
  {
    id: 'goblin',
    name: 'Goblin Scout',
    palette: MONSTER_PALETTES.goblin,
    tiers: TIERS_1_50({ type: 'xpPercent', value: 0.05 }),
    baseXpPerLevel: 60,
    xpGrowth: 1.08,
  },
  {
    id: 'wolf',
    name: 'Shadow Wolf',
    palette: MONSTER_PALETTES.wolf,
    tiers: TIERS_1_50({ type: 'dodgeFirstHit', value: 1 }),
    baseXpPerLevel: 65,
    xpGrowth: 1.08,
  },
  {
    id: 'skeleton',
    name: 'Bone Guard',
    palette: MONSTER_PALETTES.skeleton,
    tiers: TIERS_1_50({ type: 'postCombatHeal', value: 0.08 }),
    baseXpPerLevel: 70,
    xpGrowth: 1.08,
  },
  {
    id: 'slime',
    name: 'Aqua Slime',
    palette: MONSTER_PALETTES.slime,
    tiers: TIERS_1_50({ type: 'xpPercent', value: 0.08 }),
    baseXpPerLevel: 55,
    xpGrowth: 1.07,
  },
  {
    id: 'ogre',
    name: 'Ogre Brute',
    palette: MONSTER_PALETTES.ogre,
    tiers: TIERS_1_50({ type: 'postCombatHeal', value: 0.12 }),
    baseXpPerLevel: 75,
    xpGrowth: 1.09,
  },
  {
    id: 'wraith',
    name: 'Void Wraith',
    palette: MONSTER_PALETTES.wraith,
    tiers: TIERS_1_50({ type: 'xpPercent', value: 0.15 }),
    baseXpPerLevel: 80,
    xpGrowth: 1.1,
  },
];

export const COMPANION_BY_ID: Record<string, CompanionDef> = Object.fromEntries(
  COMPANION_DEFS.map((d) => [d.id, d]),
);

export function getCompanionDef(id: string): CompanionDef | undefined {
  return COMPANION_BY_ID[id];
}

export type CompanionId = (typeof COMPANION_DEFS)[number]['id'];

export const COMPANION_MAX_LEVEL = 50;
