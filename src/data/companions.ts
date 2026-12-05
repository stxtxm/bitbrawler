import { BOSS_ASSETS, BossId } from './bossAssets';
import { MONSTER_ASSETS, MONSTER_PALETTES, MonsterId } from './monsterAssets';

export type CompanionPassiveType = 'xpPercent' | 'dodgeFirstHit' | 'postCombatHeal';

export interface CompanionPassive {
  type: CompanionPassiveType;
  value: number;
}

export interface CompanionTier {
  level: number;
  passive?: CompanionPassive;
}

export interface CompanionDef {
  id: CompanionId;
  name: string;
  source: 'monster' | 'boss';
  palette: Record<number, string>;
  unlockLevel: number;
  passive: CompanionPassive;
  tiers: CompanionTier[];
}

export type CompanionId = MonsterId | BossId;

export const COMPANION_MAX_LEVEL = 50;

const XP_BASE = 70;
const XP_GROWTH = 1.38;

const MONSTER_BY_ID = Object.fromEntries(MONSTER_ASSETS.map((monster) => [monster.id, monster])) as Record<MonsterId, (typeof MONSTER_ASSETS)[number]>;
const BOSS_BY_ID = Object.fromEntries(BOSS_ASSETS.map((boss) => [boss.id, boss])) as Record<BossId, (typeof BOSS_ASSETS)[number]>;

function buildTiers(passive: CompanionPassive): CompanionTier[] {
  const tiers: CompanionTier[] = [];
  for (let level = 1; level <= COMPANION_MAX_LEVEL; level += 1) {
    tiers.push(level === 1 ? { level, passive } : { level });
  }
  return tiers;
}

function createMonsterCompanion(id: MonsterId, passive: CompanionPassive): CompanionDef {
  const monster = MONSTER_BY_ID[id];
  return {
    id,
    name: monster.name,
    source: 'monster',
    palette: MONSTER_PALETTES[id],
    unlockLevel: 1,
    passive,
    tiers: buildTiers(passive),
  };
}

function createBossCompanion(id: BossId, passive: CompanionPassive): CompanionDef {
  const boss = BOSS_BY_ID[id];
  return {
    id,
    name: boss.name,
    source: 'boss',
    palette: boss.palette,
    unlockLevel: 1,
    passive,
    tiers: buildTiers(passive),
  };
}

export const COMPANION_DEFS: CompanionDef[] = [
  createMonsterCompanion('goblin', { type: 'xpPercent', value: 5 }),
  createMonsterCompanion('slime', { type: 'postCombatHeal', value: 6 }),
  createMonsterCompanion('wolf', { type: 'dodgeFirstHit', value: 8 }),
  createMonsterCompanion('wraith', { type: 'xpPercent', value: 10 }),
  createMonsterCompanion('crystal_stag', { type: 'postCombatHeal', value: 12 }),
  createBossCompanion('void_titan', { type: 'xpPercent', value: 15 }),
];

export const COMPANION_IDS: CompanionId[] = COMPANION_DEFS.map((def) => def.id);

export const COMPANION_BY_ID: Record<string, CompanionDef> = Object.fromEntries(
  COMPANION_DEFS.map((def) => [def.id, def]),
);

export function getCompanionDef(id: string): CompanionDef | undefined {
  return COMPANION_BY_ID[id];
}

export function getCompanionXpForLevel(level: number): number {
  if (level >= COMPANION_MAX_LEVEL) return Infinity;
  if (level < 1) return Math.floor(XP_BASE);
  return Math.floor(XP_BASE * Math.pow(level, XP_GROWTH));
}
