import { describe, expect, it } from 'vitest';
import { EQUIPMENT_SETS, getSetById, getSetForItem } from '../../data/equipmentSets';

describe('equipmentSets data', () => {
  it('defines 6 sets', () => {
    expect(EQUIPMENT_SETS).toHaveLength(6);
  });

  it('has unique ids and names', () => {
    const ids = EQUIPMENT_SETS.map((s) => s.id);
    const names = EQUIPMENT_SETS.map((s) => s.name);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(names).size).toBe(names.length);
  });

  it('each set covers all 3 slots with 3 pieces', () => {
    for (const set of EQUIPMENT_SETS) {
      expect(set.pieces.weapon).toBeTruthy();
      expect(set.pieces.armor).toBeTruthy();
      expect(set.pieces.accessory).toBeTruthy();
      const ids = Object.values(set.pieces);
      expect(new Set(ids).size).toBe(3);
    }
  });

  it('each set has 2-piece and 3-piece bonuses', () => {
    for (const set of EQUIPMENT_SETS) {
      expect(set.bonuses[2]).toBeDefined();
      expect(set.bonuses[3]).toBeDefined();
      expect(set.bonuses[2].label.length).toBeGreaterThan(0);
      expect(set.bonuses[3].label.length).toBeGreaterThan(0);
    }
  });

  it('references only existing item ids', () => {
    for (const set of EQUIPMENT_SETS) {
      for (const itemId of Object.values(set.pieces)) {
        expect(getSetForItem(itemId)?.id).toBe(set.id);
      }
    }
  });

  it('no item belongs to more than one set', () => {
    const seen = new Map<string, string>();
    for (const set of EQUIPMENT_SETS) {
      for (const itemId of Object.values(set.pieces)) {
        expect(seen.has(itemId)).toBe(false);
        seen.set(itemId, set.id);
      }
    }
  });

  it('getSetById returns the set', () => {
    const set = EQUIPMENT_SETS[0];
    expect(getSetById(set.id)).toBe(set);
    expect(getSetById('missing')).toBeUndefined();
  });
});
