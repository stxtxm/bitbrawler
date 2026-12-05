import type { Character } from '../types/Character';
import type { ItemStats } from '../types/Item';
import { EQUIPMENT_SETS, type EquipmentSetDef, type SetBonusTier, type SetStatModifier } from '../data/equipmentSets';

export type ActiveSetTier = 0 | 2 | 3;

export interface ActiveSetBonus {
  set: EquipmentSetDef;
  pieceCount: number;
  activeTier: ActiveSetTier;
  equippedPieceIds: string[];
  activeBonus: SetBonusTier | null;
}

export interface SetBonusResult {
  activeSet: EquipmentSetDef | null;
  pieceCount: number;
  activeTier: ActiveSetTier;
  equippedPieceIds: string[];
  modifiers: SetStatModifier[];
  activeBonus: SetBonusTier | null;
  bySet: ActiveSetBonus[];
}

interface EquippedSlots {
  weapon: string | null | undefined;
  armor: string | null | undefined;
  accessory: string | null | undefined;
}

const EMPTY_RESULT: SetBonusResult = {
  activeSet: null,
  pieceCount: 0,
  activeTier: 0,
  equippedPieceIds: [],
  modifiers: [],
  activeBonus: null,
  bySet: [],
};

function getEquippedValues(equipped: EquippedSlots): string[] {
  return [equipped.weapon, equipped.armor, equipped.accessory].filter(
    (id): id is string => typeof id === 'string' && id.length > 0,
  );
}

function getTier(pieceCount: number): ActiveSetTier {
  if (pieceCount >= 3) return 3;
  if (pieceCount >= 2) return 2;
  return 0;
}

function getActiveBonus(set: EquipmentSetDef, tier: ActiveSetTier): SetBonusTier | null {
  if (tier === 3) return set.bonuses[3];
  if (tier === 2) return set.bonuses[2];
  return null;
}

function compareCandidates(a: ActiveSetBonus, b: ActiveSetBonus): number {
  if (b.pieceCount !== a.pieceCount) return b.pieceCount - a.pieceCount;
  const aPower = a.activeBonus?.modifiers.reduce((sum, mod) => sum + mod.percent, 0) ?? 0;
  const bPower = b.activeBonus?.modifiers.reduce((sum, mod) => sum + mod.percent, 0) ?? 0;
  if (bPower !== aPower) return bPower - aPower;
  return a.set.id.localeCompare(b.set.id);
}

export function calculateSetBonuses(equipped: EquippedSlots | null | undefined): SetBonusResult {
  if (!equipped) return EMPTY_RESULT;

  const equippedIds = new Set(getEquippedValues(equipped));
  if (equippedIds.size === 0) return EMPTY_RESULT;

  const bySet: ActiveSetBonus[] = EQUIPMENT_SETS.map((set) => {
    const equippedPieceIds = Object.values(set.pieces).filter((id) => equippedIds.has(id));
    const pieceCount = equippedPieceIds.length;
    const activeTier = getTier(pieceCount);
    return {
      set,
      pieceCount,
      activeTier,
      equippedPieceIds,
      activeBonus: getActiveBonus(set, activeTier),
    };
  });

  const best = [...bySet]
    .filter((candidate) => candidate.activeTier > 0)
    .sort(compareCandidates)[0];

  if (!best) {
    const partial = bySet.find((candidate) => candidate.pieceCount > 0) ?? null;
    return {
      activeSet: partial?.set ?? null,
      pieceCount: partial?.pieceCount ?? 0,
      activeTier: 0,
      equippedPieceIds: partial?.equippedPieceIds ?? [],
      modifiers: [],
      activeBonus: null,
      bySet,
    };
  }

  return {
    activeSet: best.set,
    pieceCount: best.pieceCount,
    activeTier: best.activeTier,
    equippedPieceIds: best.equippedPieceIds,
    modifiers: best.activeBonus?.modifiers ?? [],
    activeBonus: best.activeBonus,
    bySet,
  };
}

const STAT_KEYS: (keyof ItemStats)[] = [
  'strength',
  'vitality',
  'dexterity',
  'luck',
  'intelligence',
  'focus',
  'hp',
];

function applyPercent(value: number, percent: number): number {
  if (percent === 0) return value;
  return Math.floor((value * (100 + percent)) / 100);
}

function getPercentForStat(modifiers: SetStatModifier[], key: keyof ItemStats): number {
  let total = 0;
  for (const modifier of modifiers) {
    if (modifier.stat === key || modifier.stat === 'allStats') {
      total += modifier.percent;
    }
  }
  return total;
}

export function applySetBonusesToCharacter(character: Character): Character {
  const result = calculateSetBonuses(character.equippedItems);
  if (result.modifiers.length === 0) return character;

  let strength = character.strength || 0;
  let vitality = character.vitality || 0;
  let dexterity = character.dexterity || 0;
  let luck = character.luck || 0;
  let intelligence = character.intelligence || 0;
  let focus = character.focus || 0;
  let maxHp = character.maxHp || 0;
  let hp = character.hp || 0;

  for (const key of STAT_KEYS) {
    const percent = getPercentForStat(result.modifiers, key);
    if (percent === 0) continue;
    switch (key) {
      case 'strength':
        strength = applyPercent(strength, percent);
        break;
      case 'vitality':
        vitality = applyPercent(vitality, percent);
        break;
      case 'dexterity':
        dexterity = applyPercent(dexterity, percent);
        break;
      case 'luck':
        luck = applyPercent(luck, percent);
        break;
      case 'intelligence':
        intelligence = applyPercent(intelligence, percent);
        break;
      case 'focus':
        focus = applyPercent(focus, percent);
        break;
      case 'hp': {
        const nextMax = applyPercent(maxHp, percent);
        const delta = nextMax - maxHp;
        maxHp = nextMax;
        hp = hp + delta;
        break;
      }
    }
  }

  hp = Math.min(hp, maxHp);

  return {
    ...character,
    strength,
    vitality,
    dexterity,
    luck,
    intelligence,
    focus,
    maxHp,
    hp,
  };
}

export function getSetBonusesForCharacter(character: Character): SetBonusResult {
  return calculateSetBonuses(character.equippedItems);
}
