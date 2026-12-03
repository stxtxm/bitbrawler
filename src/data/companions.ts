import { BOSS_ASSETS, type BossId } from './bossAssets';
import { MONSTER_ASSETS, type MonsterId } from './monsterAssets';

export type CompanionPassiveEffect =
  | { type: 'xpPercent'; value: number }
  | { type: 'dodgeFirstHit' }
  | { type: 'postCombatHeal'; value: number };

export interface CompanionLevelTier {
  level: number;
  passive?: CompanionPassiveEffect;
}

export type CompanionId = MonsterId | BossId;

export interface CompanionDef {
  id: CompanionId;
  name: string;
  palette: Record<number, string>;
  maxLevel: 50;
  xpCurve: number[];
  tiers: CompanionLevelTier[];
  passive: CompanionPassiveEffect;
}

export const COMPANION_MAX_LEVEL = 50;
export const COMPANION_MAX_XP_BONUS = 0.15;

const MONSTER_PALETTE_BY_ID = Object.fromEntries(
  MONSTER_ASSETS.map((monster) => [monster.id, monster.palette]),
) as Record<MonsterId, Record<number, string>>;

const BOSS_PALETTE_BY_ID = Object.fromEntries(
  BOSS_ASSETS.map((boss) => [boss.id, boss.palette]),
) as Record<BossId, Record<number, string>>;

function buildCompanionXpCurve(): number[] {
  const curve: number[] = [0];
  for (let level = 2; level <= COMPANION_MAX_LEVEL; level += 1) {
    const xp = Math.floor(40 * Math.pow(level - 1, 1.45));
    curve.push(xp);
  }
  return curve;
}

export const COMPANION_XP_CURVE = buildCompanionXpCurve();

function buildTiers(passive: CompanionPassiveEffect): CompanionLevelTier[] {
  return [
    { level: 1 },
    { level: 10, passive },
    { level: 25, passive },
    { level: 50, passive },
  ];
}

export const COMPANION_DEFS: CompanionDef[] = [
  {
    id: 'goblin',
    name: 'Goblin',
    palette: MONSTER_PALETTE_BY_ID.goblin,
    maxLevel: COMPANION_MAX_LEVEL,
    xpCurve: COMPANION_XP_CURVE,
    tiers: buildTiers({ type: 'xpPercent', value: 0.05 }),
    passive: { type: 'xpPercent', value: 0.05 },
  },
  {
    id: 'wolf',
    name: 'Wolf',
    palette: MONSTER_PALETTE_BY_ID.wolf,
    maxLevel: COMPANION_MAX_LEVEL,
    xpCurve: COMPANION_XP_CURVE,
    tiers: buildTiers({ type: 'dodgeFirstHit' }),
    passive: { type: 'dodgeFirstHit' },
  },
  {
    id: 'wraith',
    name: 'Wraith',
    palette: MONSTER_PALETTE_BY_ID.wraith,
    maxLevel: COMPANION_MAX_LEVEL,
    xpCurve: COMPANION_XP_CURVE,
    tiers: buildTiers({ type: 'postCombatHeal', value: 0.08 }),
    passive: { type: 'postCombatHeal', value: 0.08 },
  },
  {
    id: 'magma_golem',
    name: 'Magma Golem',
    palette: MONSTER_PALETTE_BY_ID.magma_golem,
    maxLevel: COMPANION_MAX_LEVEL,
    xpCurve: COMPANION_XP_CURVE,
    tiers: buildTiers({ type: 'postCombatHeal', value: 0.1 }),
    passive: { type: 'postCombatHeal', value: 0.1 },
  },
  {
    id: 'dragon_spawn',
    name: 'Dragon Spawn',
    palette: MONSTER_PALETTE_BY_ID.dragon_spawn,
    maxLevel: COMPANION_MAX_LEVEL,
    xpCurve: COMPANION_XP_CURVE,
    tiers: buildTiers({ type: 'xpPercent', value: 0.12 }),
    passive: { type: 'xpPercent', value: 0.12 },
  },
  {
    id: 'void_titan',
    name: 'VOID TITAN',
    palette: BOSS_PALETTE_BY_ID.void_titan,
    maxLevel: COMPANION_MAX_LEVEL,
    xpCurve: COMPANION_XP_CURVE,
    tiers: buildTiers({ type: 'xpPercent', value: 0.15 }),
    passive: { type: 'xpPercent', value: 0.15 },
  },
];

export const COMPANION_BY_ID: Record<string, CompanionDef> = Object.fromEntries(
  COMPANION_DEFS.map((companion) => [companion.id, companion]),
);

export function getCompanionDef(id: string): CompanionDef | undefined {
  return COMPANION_BY_ID[id];
}
