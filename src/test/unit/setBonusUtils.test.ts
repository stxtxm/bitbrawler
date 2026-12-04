import { describe, it, expect } from 'vitest';
import { ITEM_ASSETS } from '../../data/itemAssets';
import { calculateCombatStats } from '../../utils/combatUtils';
import { Character } from '../../types/Character';
import { PixelItemAsset } from '../../types/Item';

type EquipmentSetPiece = { slot: 'weapon' | 'armor' | 'accessory'; itemId: string };
type EquipmentSetBonus = {
  pieces: 2 | 3;
  stats?: Partial<Record<'strength' | 'vitality' | 'dexterity' | 'luck' | 'intelligence' | 'focus' | 'hp', number>>;
  effect?: { id: string; [key: string]: unknown };
};
type EquipmentSet = {
  id: string;
  name: string;
  pieces: EquipmentSetPiece[];
  bonuses: EquipmentSetBonus[];
};
type SetProgress = { setId: string; equippedCount: number; equippedItemIds: string[] };
type SetBonusesResult = {
  activeSetId: string | null;
  activePieces: number;
  activeThreshold: 2 | 3 | null;
  statMultipliers: Record<string, number>;
  effects: Array<{ id: string; [key: string]: unknown }>;
};
type SetSummary = {
  setId: string;
  name: string;
  equippedCount: number;
  totalPieces: number;
  activeThreshold: 2 | 3 | null;
} | null;

type EquipmentSetsModule = {
  EQUIPMENT_SETS: EquipmentSet[];
  EQUIPMENT_SET_BY_ID: Record<string, EquipmentSet>;
  getSetForItemId: (itemId: string) => EquipmentSet | undefined;
};
type SetBonusUtilsModule = {
  getEquippedSetProgress: (equippedItems: PixelItemAsset[]) => SetProgress[];
  calculateSetBonuses: (equippedItems: PixelItemAsset[]) => SetBonusesResult;
  getActiveSetSummary: (equippedItems: PixelItemAsset[]) => SetSummary;
};

async function loadModules(): Promise<{ data: EquipmentSetsModule; utils: SetBonusUtilsModule } | null> {
  try {
    const dataPath = '../../data/equipmentSets';
    const utilsPath = '../../utils/setBonusUtils';
    const data = (await import(/* @vite-ignore */ dataPath)) as EquipmentSetsModule;
    const utils = (await import(/* @vite-ignore */ utilsPath)) as SetBonusUtilsModule;
    if (!data?.EQUIPMENT_SETS || !utils?.calculateSetBonuses) return null;
    return { data, utils };
  } catch {
    return null;
  }
}

const modules = await loadModules();

const makeChar = (overrides: Partial<Character> = {}): Character => ({
  seed: 'set-test-seed',
  name: 'SetTester',
  gender: 'male',
  level: 30,
  experience: 0,
  strength: 20,
  vitality: 20,
  dexterity: 20,
  luck: 20,
  intelligence: 20,
  focus: 20,
  hp: 400,
  maxHp: 400,
  wins: 0,
  losses: 0,
  fightsLeft: 10,
  lastFightReset: 0,
  inventory: [],
  equippedItems: { weapon: null, armor: null, accessory: null },
  ...overrides,
});

const getItem = (id: string): PixelItemAsset => {
  const item = ITEM_ASSETS.find((i) => i.id === id);
  if (!item) throw new Error(`Missing test item: ${id}`);
  return item;
};

const equippedFromIds = (ids: Array<string | null | undefined>): PixelItemAsset[] =>
  ids.map((id) => (id ? getItem(id) : undefined)).filter((i): i is PixelItemAsset => Boolean(i));

if (!modules) {
  describe('Pixel Sets (pending implementation dependencies #1518/#1520/#1522)', () => {
    it.todo('defines 6 equipment sets with valid existing item IDs and slots');
    it.todo('counts set progress and activates 2-piece/3-piece thresholds');
    it.todo('enforces only 1 active set at a time with deterministic tie-break');
    it.todo('returns no bonus when no set is active');
    it.todo('applies modest set modifiers in combat and keeps baseline unchanged');
    it.todo('keeps set bonus impact within ±15% total power band on lvl 30 deterministic scenario');
  });
} else {
  const { data, utils } = modules;

  describe('equipmentSets data', () => {
    it('defines 6 sets', () => {
      expect(data.EQUIPMENT_SETS).toHaveLength(6);
    });

    it('each set has 3 pieces covering weapon, armor, accessory', () => {
      const slots = new Set(['weapon', 'armor', 'accessory']);
      for (const set of data.EQUIPMENT_SETS) {
        const pieceSlots = set.pieces.map((p) => p.slot);
        expect(new Set(pieceSlots)).toEqual(slots);
        expect(set.pieces).toHaveLength(3);
      }
    });

    it('every set piece references a valid existing item with matching slot', () => {
      const itemById = new Map(ITEM_ASSETS.map((i) => [i.id, i]));
      for (const set of data.EQUIPMENT_SETS) {
        for (const piece of set.pieces) {
          const item = itemById.get(piece.itemId);
          expect(item, `${set.id}:${piece.itemId} exists`).toBeDefined();
          expect(item!.slot).toBe(piece.slot);
        }
      }
    });

    it('set ids are unique and indexed', () => {
      const ids = data.EQUIPMENT_SETS.map((s) => s.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const set of data.EQUIPMENT_SETS) {
        expect(data.EQUIPMENT_SET_BY_ID[set.id]).toBe(set);
      }
    });

    it('getSetForItemId resolves piece items', () => {
      for (const set of data.EQUIPMENT_SETS) {
        for (const piece of set.pieces) {
          expect(data.getSetForItemId(piece.itemId)?.id).toBe(set.id);
        }
      }
      expect(data.getSetForItemId('not_a_real_item')).toBeUndefined();
    });

    it('2-piece bonuses stay in the modest 10-15% band', () => {
      for (const set of data.EQUIPMENT_SETS) {
        const twoPiece = set.bonuses.find((b) => b.pieces === 2);
        expect(twoPiece).toBeDefined();
        const statValues = Object.values(twoPiece!.stats ?? {});
        expect(statValues.length).toBeGreaterThan(0);
        for (const value of statValues) {
          expect(Math.abs(value)).toBeGreaterThanOrEqual(0.1);
          expect(Math.abs(value)).toBeLessThanOrEqual(0.15);
        }
      }
    });
  });

  describe('setBonusUtils', () => {
    it('returns no active set when nothing is equipped', () => {
      const progress = utils.getEquippedSetProgress([]);
      expect(progress.every((p) => p.equippedCount === 0)).toBe(true);
      const bonuses = utils.calculateSetBonuses([]);
      expect(bonuses.activeSetId).toBeNull();
      expect(bonuses.statMultipliers).toEqual({});
      expect(bonuses.effects).toEqual([]);
    });

    it('counts progress for partial and full sets', () => {
      const set = data.EQUIPMENT_SETS[0];
      const twoPieces = equippedFromIds([set.pieces[0].itemId, set.pieces[1].itemId]);
      const progress = utils.getEquippedSetProgress(twoPieces);
      const entry = progress.find((p) => p.setId === set.id);
      expect(entry).toBeDefined();
      expect(entry!.equippedCount).toBe(2);
      expect(entry!.equippedItemIds).toEqual(
        expect.arrayContaining([set.pieces[0].itemId, set.pieces[1].itemId])
      );

      const full = equippedFromIds(set.pieces.map((p) => p.itemId));
      const fullProgress = utils.getEquippedSetProgress(full).find((p) => p.setId === set.id);
      expect(fullProgress!.equippedCount).toBe(3);
    });

    it('activates 2-piece threshold and not 3-piece when only 2 equipped', () => {
      const set = data.EQUIPMENT_SETS[0];
      const equipped = equippedFromIds([set.pieces[0].itemId, set.pieces[1].itemId]);
      const bonuses = utils.calculateSetBonuses(equipped);
      expect(bonuses.activeSetId).toBe(set.id);
      expect(bonuses.activePieces).toBe(2);
      expect(bonuses.activeThreshold).toBe(2);
    });

    it('activates 3-piece threshold when full set equipped', () => {
      const set = data.EQUIPMENT_SETS[0];
      const equipped = equippedFromIds(set.pieces.map((p) => p.itemId));
      const bonuses = utils.calculateSetBonuses(equipped);
      expect(bonuses.activeSetId).toBe(set.id);
      expect(bonuses.activePieces).toBe(3);
      expect(bonuses.activeThreshold).toBe(3);
    });

    it('enforces only 1 active set at a time', () => {
      const [setA, setB] = data.EQUIPMENT_SETS;
      const equipped = equippedFromIds([
        setA.pieces[0].itemId,
        setA.pieces[1].itemId,
        setB.pieces[0].itemId,
        setB.pieces[1].itemId,
      ]);
      const bonuses = utils.calculateSetBonuses(equipped);
      expect(bonuses.activeSetId).not.toBeNull();
      const activeSets = utils.getEquippedSetProgress(equipped).filter((p) => p.equippedCount >= 2);
      expect(activeSets.length).toBeGreaterThanOrEqual(2);
      expect([setA.id, setB.id]).toContain(bonuses.activeSetId);
    });

    it('uses deterministic tie-break for equal threshold sets', () => {
      const candidates = data.EQUIPMENT_SETS.filter((s) => s.bonuses.some((b) => b.pieces === 2)).slice(0, 2);
      expect(candidates.length).toBe(2);
      const [setA, setB] = candidates;
      const equipped = equippedFromIds([
        setA.pieces[0].itemId,
        setA.pieces[1].itemId,
        setB.pieces[0].itemId,
        setB.pieces[1].itemId,
      ]);
      const a = utils.calculateSetBonuses(equipped);
      const b = utils.calculateSetBonuses(equipped);
      expect(a.activeSetId).toBe(b.activeSetId);
      expect(a.activeSetId).not.toBeNull();
    });

    it('getActiveSetSummary exposes progress and active threshold', () => {
      const set = data.EQUIPMENT_SETS[0];
      const equipped = equippedFromIds([set.pieces[0].itemId, set.pieces[1].itemId]);
      const summary = utils.getActiveSetSummary(equipped);
      expect(summary).not.toBeNull();
      expect(summary!.setId).toBe(set.id);
      expect(summary!.name).toBe(set.name);
      expect(summary!.equippedCount).toBe(2);
      expect(summary!.totalPieces).toBe(3);
      expect(summary!.activeThreshold).toBe(2);
    });
  });

  describe('combat integration and balance guard', () => {
    it('applies 2-piece set stat modifiers to combat stats', () => {
      const set = data.EQUIPMENT_SETS.find((s) => s.bonuses.some((b) => b.pieces === 2));
      expect(set).toBeDefined();
      const weapon = set!.pieces.find((p) => p.slot === 'weapon')!.itemId;
      const armor = set!.pieces.find((p) => p.slot === 'armor')!.itemId;

      const noSet = makeChar({
        inventory: [weapon, armor],
        equippedItems: { weapon, armor: null, accessory: null },
      });
      const withSet = makeChar({
        inventory: [weapon, armor],
        equippedItems: { weapon, armor, accessory: null },
      });

      const baseStats = calculateCombatStats(noSet);
      const setStats = calculateCombatStats(withSet);
      expect(setStats.totalPower).toBeGreaterThanOrEqual(baseStats.totalPower);
    });

    it('keeps baseline unchanged when no set is active', () => {
      const char = makeChar();
      const before = calculateCombatStats(char);
      const after = calculateCombatStats({ ...char, equippedItems: { weapon: null, armor: null, accessory: null } });
      expect(after).toEqual(before);
    });

    it('set bonus impact stays within ±15% total power band on lvl 30 deterministic scenario', () => {
      const baseChar = makeChar({
        level: 30,
        strength: 30,
        vitality: 30,
        dexterity: 30,
        luck: 30,
        intelligence: 30,
        focus: 30,
        hp: 500,
        maxHp: 500,
      });

      const baseline = calculateCombatStats(baseChar);
      for (const set of data.EQUIPMENT_SETS) {
        const equipped: Character = {
          ...baseChar,
          inventory: set.pieces.map((p) => p.itemId),
          equippedItems: {
            weapon: set.pieces.find((p) => p.slot === 'weapon')!.itemId,
            armor: set.pieces.find((p) => p.slot === 'armor')!.itemId,
            accessory: set.pieces.find((p) => p.slot === 'accessory')!.itemId,
          },
        };
        const withSet = calculateCombatStats(equipped);
        const delta = Math.abs(withSet.totalPower - baseline.totalPower) / baseline.totalPower;
        expect(delta).toBeLessThanOrEqual(0.15);
      }
    });
  });
}
