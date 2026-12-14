import type { Character } from '../types/Character';
import { GAME_RULES } from '../config/gameRules';
import {
  KEEP_ON_REBIRTH,
  calcSoulEmbers,
  canRebirth,
  getRebirthXpMultiplier,
  type RebirthKeptField,
} from '../data/rebirth';
import { getEquippedItems, getInventoryItems } from './equipmentUtils';
import { salvageItems } from './forgeUtils';
import { STAT_KEYS, getHpForVitality, type StatKey } from './statUtils';

export const REBIRTH_LOST_FIELDS = [
  'level',
  'experience',
  'idleTotalXp',
  'strength',
  'vitality',
  'dexterity',
  'luck',
  'intelligence',
  'focus',
  'hp',
  'maxHp',
  'statPoints',
  'inventory',
  'equippedItems',
  'itemUpgrades',
  'fightsLeft',
  'pveFightsLeft',
  'lastFightReset',
  'foughtToday',
  'pendingFight',
] as const;

export type RebirthLostField = (typeof REBIRTH_LOST_FIELDS)[number];

export interface RebirthPreview {
  embersToGain: number;
  multiplierBefore: number;
  multiplierAfter: number;
  kept: RebirthKeptField[];
  lost: RebirthLostField[];
}

const getBaseStats = (): Record<StatKey, number> => {
  const stats = {} as Record<StatKey, number>;
  for (const key of STAT_KEYS) {
    stats[key] = GAME_RULES.STATS.BASE_VALUE;
  }
  return stats;
};

const getEmbersToGain = (character: Character): number => {
  if (!canRebirth(character)) {
    return 0;
  }
  return calcSoulEmbers({
    level: character.level ?? 0,
    bossKills: character.bossKills ?? 0,
    legendaryLooted: character.legendaryLooted ?? 0,
    lifetimeXp: character.experience ?? 0,
  });
};

export function getRebirthPreview(character: Character): RebirthPreview {
  const embersToGain = getEmbersToGain(character);
  const currentEmbers = character.soulEmbers ?? 0;

  return {
    embersToGain,
    multiplierBefore: getRebirthXpMultiplier(currentEmbers),
    multiplierAfter: getRebirthXpMultiplier(currentEmbers + embersToGain),
    kept: [...KEEP_ON_REBIRTH],
    lost: [...REBIRTH_LOST_FIELDS],
  };
}

export function applyRebirth(character: Character, now: number = Date.now()): Character {
  const embersToGain = getEmbersToGain(character);
  if (!canRebirth(character) || embersToGain <= 0) {
    return character;
  }

  const soldItems = [...getInventoryItems(character), ...getEquippedItems(character)];
  const soldIds = new Set(soldItems.map((item) => item.id));
  const essenceGain = salvageItems(soldItems);
  const baseStats = getBaseStats();
  const maxHp = getHpForVitality(baseStats.vitality, 1);
  const itemUpgrades = Object.fromEntries(
    Object.entries(character.itemUpgrades ?? {}).filter(([itemId]) => !soldIds.has(itemId))
  );

  return {
    ...character,
    ...baseStats,
    level: 1,
    experience: 0,
    idleTotalXp: 0,
    hp: maxHp,
    maxHp,
    statPoints: 0,
    inventory: (character.inventory ?? []).filter((itemId) => !soldIds.has(itemId)),
    equippedItems: { weapon: null, armor: null, accessory: null },
    itemUpgrades,
    fightsLeft: GAME_RULES.COMBAT.MAX_DAILY_FIGHTS,
    pveFightsLeft: GAME_RULES.COMBAT.MAX_DAILY_PVE_FIGHTS,
    lastFightReset: now,
    foughtToday: [],
    pendingFight: undefined,
    rebirthCount: (character.rebirthCount ?? 0) + 1,
    soulEmbers: (character.soulEmbers ?? 0) + embersToGain,
    essence: (character.essence ?? 0) + essenceGain,
  };
}
