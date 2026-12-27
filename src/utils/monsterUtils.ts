import { MONSTER_ASSETS, MonsterId, MonsterDef } from '../data/monsterAssets';
import { BiomeId, getBiomeMonsterPool } from '../data/biomes';
import { Character } from '../types/Character';
import { Element } from '../types/Item';
import { GAME_RULES } from '../config/gameRules';
import { getRule } from '../config/remoteConfig';
import { getAscensionPveMultiplier } from './ascensionUtils';

const MONSTER_IDS: MonsterId[] = MONSTER_ASSETS.map(m => m.id);

export type RushSpawnContext = {
  biomeId: BiomeId;
  unlockedBiomeIds?: BiomeId[];
};

export function getMonsterDef(id: MonsterId): MonsterDef | undefined {
  return MONSTER_ASSETS.find(m => m.id === id);
}

function resolveRushBiomeId(rush: RushSpawnContext): BiomeId {
  if (!rush.unlockedBiomeIds || rush.unlockedBiomeIds.includes(rush.biomeId)) return rush.biomeId;
  return 'plains';
}

function applyRushWeight(pool: MonsterId[], rushBiomeId: BiomeId | null): MonsterId[] {
  if (!rushBiomeId) return pool;
  const rushPool = getBiomeMonsterPool(rushBiomeId);
  return pool.flatMap(id => (rushPool.includes(id) ? [id, id] : [id]));
}

export function getRandomMonsterId(
  playerLevel: number,
  biomeId?: BiomeId,
  exclude?: MonsterId,
  rush?: RushSpawnContext,
): MonsterId {
  const rushBiomeId = rush ? resolveRushBiomeId(rush) : null;
  const biomePool = biomeId ? getBiomeMonsterPool(biomeId) : null;
  const pool = MONSTER_IDS.filter(id => {
    if (id === exclude) return false;
    if (biomePool && !biomePool.includes(id)) return false;
    const def = getMonsterDef(id);
    if (!def) return false;
    if (def.minLevel !== undefined && playerLevel < def.minLevel) return false;
    if (def.maxLevel !== undefined && playerLevel > def.maxLevel) return false;
    return true;
  });
  const weightedPool = applyRushWeight(pool, rushBiomeId);
  if (weightedPool.length === 0) {
    const fallback = exclude ? MONSTER_IDS.filter(id => id !== exclude) : MONSTER_IDS;
    const weightedFallback = applyRushWeight(fallback, rushBiomeId);
    return weightedFallback[Math.floor(Math.random() * weightedFallback.length)];
  }
  return weightedPool[Math.floor(Math.random() * weightedPool.length)];
}

export function generateMonster(monsterId: MonsterId, playerLevel: number, ascensionLevel = 0, powerMultiplier = 1): Character {
  const def = getMonsterDef(monsterId);
  if (!def) throw new Error(`Monster not found: ${monsterId}`);

  const level = Math.max(1, playerLevel + GAME_RULES.PVE.LEVEL_BOOST);
  const ascensionMultiplier = getAscensionPveMultiplier(ascensionLevel);
  const { BASE_STAT_MULTIPLIER, BASE_HP_MULTIPLIER, LOW_LEVEL_FULL_LEVEL, LOW_LEVEL_FADE_LEVEL } = GAME_RULES.PVE;
  const lowLevelRamp = Math.max(0, Math.min(1, (LOW_LEVEL_FADE_LEVEL - playerLevel) / (LOW_LEVEL_FADE_LEVEL - LOW_LEVEL_FULL_LEVEL)));
  const localStatMultiplier = BASE_STAT_MULTIPLIER + (GAME_RULES.PVE.STAT_MULTIPLIER - BASE_STAT_MULTIPLIER) * lowLevelRamp;
  const localHpMultiplier = BASE_HP_MULTIPLIER + (GAME_RULES.PVE.HP_MULTIPLIER - BASE_HP_MULTIPLIER) * lowLevelRamp;
  const statMultiplier = getRule('PVE.STAT_MULTIPLIER', localStatMultiplier);
  const powerScale = powerMultiplier > 0 ? powerMultiplier : 1;
  const stat = (base: number, growth: number) => Math.round((base + (level - 1) * growth) * statMultiplier * ascensionMultiplier * powerScale);

  const baseHp = Math.round((def.baseStats.hp + (level - 1) * def.growthRates.vitality * 8) * localHpMultiplier * ascensionMultiplier * powerScale);

  return {
    name: def.name,
    seed: `monster_${monsterId}`,
    gender: 'male',
    level: Math.max(1, playerLevel),
    experience: 0,
    strength: stat(def.baseStats.strength, def.growthRates.strength),
    vitality: stat(def.baseStats.vitality, def.growthRates.vitality),
    dexterity: stat(def.baseStats.dexterity, def.growthRates.dexterity),
    luck: stat(def.baseStats.luck, def.growthRates.luck),
    intelligence: stat(def.baseStats.intelligence, def.growthRates.intelligence),
    focus: stat(def.baseStats.focus, def.growthRates.focus),
    hp: baseHp,
    maxHp: baseHp,
    wins: 0,
    losses: 0,
    fightsLeft: 0,
    lastFightReset: Date.now(),
    isBot: true,
    equippedItems: { weapon: null, armor: null, accessory: null },
  };
}

export function generateMonsterForPlayer(
  playerLevel: number,
  biomeId?: BiomeId,
  ascensionLevel = 0,
  powerMultiplier = 1,
  rush?: RushSpawnContext,
): { character: Character; def: MonsterDef } {
  const id = getRandomMonsterId(playerLevel, biomeId, undefined, rush);
  const def = getMonsterDef(id)!;
  return { character: generateMonster(id, playerLevel, ascensionLevel, powerMultiplier), def };
}

/** Deterministic reference monster for stable efficiency calculation (same monster, same level → same stats). */
export function getReferenceMonster(playerLevel: number, ascensionLevel = 0): Character {
  return generateMonster(MONSTER_IDS[0], playerLevel, ascensionLevel);
}

export function getMonsterElement(monsterId: MonsterId): Element {
  return getMonsterDef(monsterId)!.element;
}
