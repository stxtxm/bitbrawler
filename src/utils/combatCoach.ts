import { Character } from '../types/Character';
import { Element, ELEMENT_LABELS, ItemSlot } from '../types/Item';
import { CombatResult, calculateCombatStats } from './combatUtils';
import { ARCHETYPE_WEAKNESSES, getBotArchetype } from './affinityUtils';
import { getEquippedItems, getItemById } from './equipmentUtils';
import { STAT_KEYS, StatKey } from './statUtils';
import { CODEX_ENTRIES } from '../data/codex';
import { EQUIPMENT_SETS, EquipmentSetDef } from '../data/equipmentSets';
import { GAME_RULES } from '../config/gameRules';

export type CoachAdviceKind = 'stat' | 'item' | 'element';

export interface CoachAdvice {
  kind: CoachAdviceKind;
  priority: number;
  title: string;
  detail: string;
}

export const COACH_MAX_ADVICE = 3;
export const COACH_DEFENSE_GAP_RATIO = 0.25;
export const COACH_HP_REMAINING_HIGH_RATIO = 0.5;

const SLOT_KEYS: ItemSlot[] = ['weapon', 'armor', 'accessory'];

const SLOT_LABELS: Record<ItemSlot, string> = {
  weapon: 'arme',
  armor: 'armure',
  accessory: 'accessoire',
};

const STAT_LABELS: Record<StatKey, string> = {
  strength: 'FOR',
  vitality: 'VIT',
  dexterity: 'DEX',
  luck: 'CHA',
  intelligence: 'INT',
  focus: 'FOC',
};

const PRIORITY = {
  elementDisadvantage: 90,
  emptySlot: 80,
  defenseGap: 70,
  hpRemainingHigh: 60,
  hpZero: 50,
  unspentPoints: 45,
  statTier: 40,
} as const;

function getWeaponElement(character: Character): Element | undefined {
  return getEquippedItems(character).find((item) => item.slot === 'weapon')?.element;
}

function findCounterElement(opponent: Character): Element | undefined {
  const weakness = ARCHETYPE_WEAKNESSES[getBotArchetype(opponent)];
  if (CODEX_ENTRIES.some((entry) => entry.element === weakness)) return weakness;
  return CODEX_ENTRIES.find((entry) => entry.element)?.element;
}

function hasElementThreat(fightLog: CombatResult, character: Character, opponent: Character): boolean {
  const eventThreat = (fightLog.events ?? []).some(
    (event) => event.side === 'defender' && (event.superEffective || event.affinityMultiplier > 1),
  );
  if (eventThreat) return true;
  const opponentElement = getWeaponElement(opponent);
  return opponentElement !== undefined && opponentElement === ARCHETYPE_WEAKNESSES[getBotArchetype(character)];
}

function pickSetForSlots(character: Character, missingSlots: ItemSlot[]): EquipmentSetDef {
  const equippedIds = SLOT_KEYS
    .map((slot) => character.equippedItems?.[slot])
    .filter((id): id is string => Boolean(id));

  let bestSet = EQUIPMENT_SETS[0];
  let bestCount = -1;
  for (const set of EQUIPMENT_SETS) {
    const count = SLOT_KEYS.filter((slot) => equippedIds.includes(set.pieces[slot])).length;
    if (count > bestCount) {
      bestSet = set;
      bestCount = count;
    }
  }
  if (bestCount > 0) return bestSet;

  const candidates = EQUIPMENT_SETS.map((set) => ({
    set,
    level: Math.max(...missingSlots.map((slot) => getItemById(set.pieces[slot])?.requiredLevel ?? 1)),
  }));
  const affordable = candidates
    .filter((candidate) => candidate.level <= character.level)
    .sort((a, b) => b.level - a.level || a.set.id.localeCompare(b.set.id));
  if (affordable.length > 0) return affordable[0].set;

  return [...candidates].sort((a, b) => a.level - b.level || a.set.id.localeCompare(b.set.id))[0].set;
}

function lowestStat(character: Character): StatKey {
  return STAT_KEYS.reduce((lowest, key) => (character[key] < character[lowest] ? key : lowest));
}

export function diagnoseFight(
  fightLog: CombatResult,
  character: Character,
  opponent: Character,
): CoachAdvice[] {
  if (fightLog.winner !== 'defender' || fightLog.details.length === 0) return [];

  const advice: CoachAdvice[] = [];
  const playerStats = calculateCombatStats(character);
  const opponentStats = calculateCombatStats(opponent);
  const elementThreat = hasElementThreat(fightLog, character, opponent);
  const counterElement = findCounterElement(opponent);

  const defenseRatio = opponentStats.defense / Math.max(1, playerStats.defense);
  if (defenseRatio >= 1 + COACH_DEFENSE_GAP_RATIO) {
    const gapPercent = Math.round((defenseRatio - 1) * 100);
    advice.push({
      kind: 'stat',
      priority: PRIORITY.defenseGap,
      title: 'Défense dépassée',
      detail: `${opponent.name} a ${gapPercent}% de défense en plus : monte VIT ou équipe une armure.`,
    });
  }

  const lastSnapshot = fightLog.timeline[fightLog.timeline.length - 1];
  if (lastSnapshot) {
    const maxHp = Math.max(1, character.maxHp);
    const remainingRatio = lastSnapshot.attackerHp / maxHp;
    if (lastSnapshot.attackerHp <= 0) {
      advice.push({
        kind: 'stat',
        priority: PRIORITY.hpZero,
        title: 'Trop fragile',
        detail: 'Tes HP sont tombés à 0 : monte VIT ou équipe une armure.',
      });
    } else if (remainingRatio >= COACH_HP_REMAINING_HIGH_RATIO) {
      const remainingPercent = Math.min(100, Math.round(remainingRatio * 100));
      if (elementThreat && counterElement) {
        advice.push({
          kind: 'element',
          priority: PRIORITY.hpRemainingHigh,
          title: 'Attaque trop lente',
          detail: `Tu avais encore ${remainingPercent}% de HP : passe en ${ELEMENT_LABELS[counterElement]} pour finir plus vite.`,
        });
      } else {
        advice.push({
          kind: 'item',
          priority: PRIORITY.hpRemainingHigh,
          title: 'Attaque trop faible',
          detail: `Tu avais encore ${remainingPercent}% de HP : améliore ton arme pour finir plus vite.`,
        });
      }
    }
  }

  if (elementThreat && counterElement) {
    const opponentElement = getWeaponElement(opponent);
    const threatLabel = opponentElement ? ELEMENT_LABELS[opponentElement] : 'Son élément';
    advice.push({
      kind: 'element',
      priority: PRIORITY.elementDisadvantage,
      title: 'Désavantage élémentaire',
      detail: `${threatLabel} domine ton profil : contre avec ${ELEMENT_LABELS[counterElement]}.`,
    });
  }

  const missingSlots = SLOT_KEYS.filter((slot) => !character.equippedItems?.[slot]);
  if (missingSlots.length > 0) {
    const set = pickSetForSlots(character, missingSlots);
    advice.push({
      kind: 'item',
      priority: PRIORITY.emptySlot,
      title: 'Équipement incomplet',
      detail: `Il te manque ${missingSlots.map((slot) => SLOT_LABELS[slot]).join(', ')} pour compléter le set ${set.name}.`,
    });
  }

  const expectedStat = GAME_RULES.STATS.BASE_VALUE + (character.level - 1) * GAME_RULES.STATS.POINTS_PER_LEVEL;
  const unspentPoints = character.statPoints ?? 0;
  if (unspentPoints > 0) {
    advice.push({
      kind: 'stat',
      priority: PRIORITY.unspentPoints,
      title: 'Points en attente',
      detail: `${unspentPoints} point(s) non dépensé(s) : place-les en VIT ou FOR.`,
    });
  } else {
    const weakest = lowestStat(character);
    if (character[weakest] < expectedStat) {
      advice.push({
        kind: 'stat',
        priority: PRIORITY.statTier,
        title: `${STAT_LABELS[weakest]} sous le palier`,
        detail: `${character[weakest]} / ${expectedStat} attendu au niveau ${character.level} : monte ${STAT_LABELS[weakest]}.`,
      });
    }
  }

  const sorted = advice.sort((a, b) => b.priority - a.priority);
  const bestByKind = new Map<CoachAdviceKind, CoachAdvice>();
  for (const entry of sorted) {
    if (!bestByKind.has(entry.kind)) bestByKind.set(entry.kind, entry);
  }
  return [...bestByKind.values()].slice(0, COACH_MAX_ADVICE);
}
