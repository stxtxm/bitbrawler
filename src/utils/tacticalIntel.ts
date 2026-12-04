import { Character } from '../types/Character';
import { ItemStats, PixelItemAsset } from '../types/Item';
import { getEquippedItems, getInventoryItems } from './equipmentUtils';

export type IntelArchetype = 'brute' | 'rapide' | 'critique' | 'tank';

export interface IntelOpponentProfile {
  strength?: number;
  vitality?: number;
  dexterity?: number;
  luck?: number;
  focus?: number;
  hp?: number;
  maxHp?: number;
  level?: number;
}

export interface IntelAdvice {
  archetype: IntelArchetype;
  label: string;
  tip: string;
}

export interface IntelCounterSuggestion {
  itemId: string;
  itemName: string;
  reason: string;
}

type ArchetypeScore = {
  archetype: IntelArchetype;
  score: number;
  priority: number;
};

const ARCHETYPE_PRIORITY: Record<IntelArchetype, number> = {
  brute: 0,
  rapide: 1,
  tank: 2,
  critique: 3,
};

const ARCHETYPE_LABELS: Record<IntelArchetype, string> = {
  brute: 'BRUTE',
  rapide: 'RAPIDE',
  critique: 'CRITIQUE',
  tank: 'TANK',
};

const ARCHETYPE_TIPS: Record<IntelArchetype, string> = {
  brute: 'LES BRUTES CRAIGNENT LES BURSTS DEX',
  rapide: 'LES RAPIDES CRAIGNENT LES COUPS LOURDS STR',
  critique: 'LES CRITIQUES CRAIGNENT LES MURS VIT/HP',
  tank: 'LES TANKS CRAIGNENT LES CRITIQUES LUK',
};

const COUNTER_STATS: Record<IntelArchetype, Array<keyof ItemStats>> = {
  brute: ['dexterity', 'focus', 'luck'],
  rapide: ['strength', 'vitality', 'hp'],
  critique: ['vitality', 'hp', 'strength'],
  tank: ['luck', 'dexterity', 'strength'],
};

export function getIntelArchetype(opponent: IntelOpponentProfile): IntelArchetype {
  const strength = opponent.strength ?? 0;
  const vitality = opponent.vitality ?? 0;
  const dexterity = opponent.dexterity ?? 0;
  const luck = opponent.luck ?? 0;
  const focus = opponent.focus ?? 0;
  const maxHp = opponent.maxHp ?? opponent.hp ?? 0;

  const scores: ArchetypeScore[] = [
    { archetype: 'brute', score: strength + vitality, priority: ARCHETYPE_PRIORITY.brute },
    { archetype: 'rapide', score: dexterity + focus, priority: ARCHETYPE_PRIORITY.rapide },
    { archetype: 'critique', score: luck * 2, priority: ARCHETYPE_PRIORITY.critique },
    { archetype: 'tank', score: Math.floor(maxHp / 5), priority: ARCHETYPE_PRIORITY.tank },
  ];

  scores.sort((a, b) => b.score - a.score || a.priority - b.priority);
  return scores[0].archetype;
}

export function getIntelAdvice(archetype: IntelArchetype): IntelAdvice {
  return {
    archetype,
    label: ARCHETYPE_LABELS[archetype],
    tip: ARCHETYPE_TIPS[archetype],
  };
}

function getCounterScore(item: PixelItemAsset, archetype: IntelArchetype): number {
  const relevantStats = COUNTER_STATS[archetype];
  const stats = item.stats;
  let score = 0;
  for (const stat of relevantStats) {
    score += stats[stat] ?? 0;
  }
  return score;
}

function getTotalStatScore(item: PixelItemAsset): number {
  const stats = item.stats;
  return (stats.strength ?? 0)
    + (stats.vitality ?? 0)
    + (stats.dexterity ?? 0)
    + (stats.luck ?? 0)
    + (stats.intelligence ?? 0)
    + (stats.focus ?? 0)
    + (stats.hp ?? 0);
}

function buildReason(item: PixelItemAsset, archetype: IntelArchetype): string {
  const relevantStats = COUNTER_STATS[archetype];
  const parts: string[] = [];
  for (const stat of relevantStats) {
    const value = item.stats[stat] ?? 0;
    if (value > 0) {
      parts.push(`+${value} ${stat.toUpperCase()}`);
    }
  }
  if (parts.length === 0) {
    return `BONUS VS ${ARCHETYPE_LABELS[archetype]}`;
  }
  return `${parts.join(' ')} VS ${ARCHETYPE_LABELS[archetype]}`;
}

export function suggestCounterItem(
  player: Character,
  opponent: IntelOpponentProfile,
): IntelCounterSuggestion | null {
  const archetype = getIntelArchetype(opponent);
  const ownedItems = [...getEquippedItems(player), ...getInventoryItems(player)];

  const uniqueById = new Map<string, PixelItemAsset>();
  for (const item of ownedItems) {
    if (!uniqueById.has(item.id)) {
      uniqueById.set(item.id, item);
    }
  }

  const candidates = Array.from(uniqueById.values())
    .map((item) => ({
      item,
      counterScore: getCounterScore(item, archetype),
      totalScore: getTotalStatScore(item),
    }))
    .filter((entry) => entry.counterScore > 0);

  if (candidates.length === 0) {
    return null;
  }

  candidates.sort((a, b) =>
    b.counterScore - a.counterScore
    || b.totalScore - a.totalScore
    || a.item.name.localeCompare(b.item.name)
    || a.item.id.localeCompare(b.item.id)
  );

  const best = candidates[0];
  return {
    itemId: best.item.id,
    itemName: best.item.name,
    reason: buildReason(best.item, archetype),
  };
}
