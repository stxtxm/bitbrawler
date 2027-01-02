import { describe, it, expect } from 'vitest';
import { CODEX_ENTRIES, CODEX_IDS, CODEX_BY_ID, CODEX_GRID_COLS, getCodexEntry } from '../../data/codex';
import { ITEM_ASSETS } from '../../data/itemAssets';

describe('codex data', () => {
  it('exports 326 entries', () => {
    expect(CODEX_ENTRIES.length).toBe(326);
    expect(CODEX_IDS.length).toBe(326);
    expect(Object.keys(CODEX_BY_ID).length).toBe(326);
  });

  it('all ids exist in itemAssets', () => {
    const assetIds = new Set(ITEM_ASSETS.map((a) => a.id));
    for (const entry of CODEX_ENTRIES) {
      expect(assetIds.has(entry.id)).toBe(true);
    }
    for (const id of CODEX_IDS) {
      expect(assetIds.has(id)).toBe(true);
    }
  });

  it('CODEX_IDS matches CODEX_ENTRIES order', () => {
    expect(CODEX_IDS).toEqual(CODEX_ENTRIES.map((e) => e.id));
  });

  it('CODEX_BY_ID is indexed correctly', () => {
    for (const entry of CODEX_ENTRIES) {
      expect(CODEX_BY_ID[entry.id]).toEqual(entry);
    }
  });

  it('getCodexEntry returns entry or undefined', () => {
    const first = CODEX_ENTRIES[0];
    expect(getCodexEntry(first.id)).toEqual(first);
    expect(getCodexEntry('unknown_id_xyz')).toBeUndefined();
  });

  it('rarity is coherent with itemAssets', () => {
    const byId = new Map(ITEM_ASSETS.map((a) => [a.id, a]));
    for (const entry of CODEX_ENTRIES) {
      const asset = byId.get(entry.id)!;
      expect(entry.rarity).toBe(asset.rarity);
      expect(entry.element).toBe(asset.element);
      expect(entry.slot).toBe(asset.slot);
      expect(entry.requiredLevel).toBe(asset.requiredLevel);
      expect(entry.name).toBe(asset.name);
    }
  });

  it('shinyEligible = epic/legendary || element defined', () => {
    for (const entry of CODEX_ENTRIES) {
      const expected = entry.rarity === 'epic' || entry.rarity === 'legendary' || entry.element !== undefined;
      expect(entry.shinyEligible).toBe(expected);
    }
  });

  it('setId groups by level tier', () => {
    for (const entry of CODEX_ENTRIES) {
      expect(entry.setId).toBe(`set-lv${entry.requiredLevel}`);
    }
    const distinctLevels = new Set(ITEM_ASSETS.map((a) => a.requiredLevel));
    const distinctSetIds = new Set(CODEX_ENTRIES.map((e) => e.setId));
    expect(distinctSetIds.size).toBe(distinctLevels.size);
  });

  it('is ordered by rarity then level', () => {
    const order: Record<string, number> = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4 };
    for (let i = 1; i < CODEX_ENTRIES.length; i += 1) {
      const prev = CODEX_ENTRIES[i - 1];
      const cur = CODEX_ENTRIES[i];
      const prevRank = order[prev.rarity];
      const curRank = order[cur.rarity];
      if (prevRank !== curRank) {
        expect(prevRank).toBeLessThan(curRank);
      } else if (prev.requiredLevel !== cur.requiredLevel) {
        expect(prev.requiredLevel).toBeLessThanOrEqual(cur.requiredLevel);
      } else {
        expect(prev.id.localeCompare(cur.id)).toBeLessThanOrEqual(0);
      }
    }
  });

  it('grid is complete: 12 cols cover 326 entries', () => {
    expect(CODEX_GRID_COLS).toBe(12);
    const rows = Math.ceil(CODEX_ENTRIES.length / CODEX_GRID_COLS);
    expect(rows).toBe(28);
    expect(CODEX_GRID_COLS * rows).toBeGreaterThanOrEqual(CODEX_ENTRIES.length);
    expect(CODEX_GRID_COLS * rows).toBe(336);
  });

  it('all items have unique ids', () => {
    expect(new Set(CODEX_IDS).size).toBe(326);
  });

  it('registers the tier 41-50 items in the codex', () => {
    const expected = [
      { id: 'slate_charm', level: 42, rarity: 'common', element: 'earth', slot: 'accessory' },
      { id: 'cloudsteel_bracer', level: 44, rarity: 'uncommon', element: 'wind', slot: 'armor' },
      { id: 'glacier_lance', level: 46, rarity: 'rare', element: 'water', slot: 'weapon' },
      { id: 'sunflare_diadem', level: 48, rarity: 'epic', element: 'light', slot: 'accessory' },
      { id: 'solarflare_greatsword', level: 50, rarity: 'legendary', element: 'fire', slot: 'weapon' },
    ];
    expected.forEach(({ id, level, rarity, element, slot }) => {
      const entry = getCodexEntry(id);
      expect(entry).toBeDefined();
      expect(entry).toMatchObject({
        requiredLevel: level,
        setId: `set-lv${level}`,
        rarity,
        element,
        slot,
        shinyEligible: true,
      });
    });
  });

  it('registers the tier 31-40 frost and ember items in the codex', () => {
    const expected = [
      { id: 'glacial_scepter', level: 33, rarity: 'epic', element: 'water', slot: 'weapon' },
      { id: 'emberfall_talisman', level: 36, rarity: 'uncommon', element: 'fire', slot: 'accessory' },
      { id: 'volcanic_core', level: 38, rarity: 'rare', element: 'fire', slot: 'accessory' },
      { id: 'ashen_grimoire', level: 40, rarity: 'legendary', element: 'fire', slot: 'weapon' },
    ];
    expected.forEach(({ id, level, rarity, element, slot }) => {
      expect(getCodexEntry(id)).toMatchObject({
        requiredLevel: level,
        setId: `set-lv${level}`,
        rarity,
        element,
        slot,
        shinyEligible: true,
      });
    });
  });

  it('registers the tier 41-50 rarity-distributed items in the codex', () => {
    const expected = [
      { id: 'slate_charm', level: 42, rarity: 'common', element: 'earth', slot: 'accessory' },
      { id: 'emberweave_vest', level: 45, rarity: 'uncommon', element: 'fire', slot: 'armor' },
      { id: 'coral_reaver', level: 46, rarity: 'rare', element: 'water', slot: 'weapon' },
      { id: 'quakeheart_charm', level: 48, rarity: 'epic', element: 'earth', slot: 'accessory' },
      { id: 'tempest_plate', level: 50, rarity: 'legendary', element: 'wind', slot: 'armor' },
    ];
    expected.forEach(({ id, level, rarity, element, slot }) => {
      expect(getCodexEntry(id)).toMatchObject({
        requiredLevel: level,
        setId: `set-lv${level}`,
        rarity,
        element,
        slot,
        shinyEligible: true,
      });
    });
  });

  it('registers the tier 20-25 fire and ice items in the codex', () => {
    const expected = [
      { id: 'volcanic_hammer', level: 20, rarity: 'rare', element: 'fire', slot: 'weapon' },
      { id: 'infer_shield', level: 21, rarity: 'uncommon', element: 'fire', slot: 'armor' },
      { id: 'frost_blade', level: 22, rarity: 'rare', element: 'water', slot: 'weapon' },
      { id: 'ice_mail', level: 23, rarity: 'uncommon', element: 'water', slot: 'armor' },
      { id: 'arctic_ring', level: 25, rarity: 'rare', element: 'water', slot: 'accessory' },
    ];
    expected.forEach(({ id, level, rarity, element, slot }) => {
      const entry = getCodexEntry(id);
      expect(entry).toBeDefined();
      expect(entry).toMatchObject({
        requiredLevel: level,
        setId: `set-lv${level}`,
        rarity,
        element,
        slot,
        shinyEligible: true,
      });
    });
  });

  it('registers the tier 70 fire and water items in the codex', () => {
    ['hellfire_claymore', 'frostplate_armor', 'ember_ring', 'glacier_signet', 'volatile_wand'].forEach((id) => {
      expect(getCodexEntry(id)).toBeDefined();
      expect(getCodexEntry(id)?.requiredLevel).toBe(70);
      expect(getCodexEntry(id)?.setId).toBe('set-lv70');
    });
  });

  it('registers the tier 80-85 voidforged and chrono items in the codex', () => {
    const expected = [
      { id: 'voidforged_blade', level: 80 },
      { id: 'chrono_shard', level: 82 },
      { id: 'abyssal_mail', level: 83 },
      { id: 'temporal_cloak', level: 84 },
      { id: 'chrono_hammer', level: 85 },
    ];
    expected.forEach(({ id, level }) => {
      expect(getCodexEntry(id)).toBeDefined();
      expect(getCodexEntry(id)?.requiredLevel).toBe(level);
      expect(getCodexEntry(id)?.setId).toBe(`set-lv${level}`);
    });
  });

  it('does not duplicate pixels', () => {
    for (const entry of CODEX_ENTRIES) {
      expect((entry as unknown as Record<string, unknown>).pixels).toBeUndefined();
    }
  });

  it('requiredLevel range valid', () => {
    for (const entry of CODEX_ENTRIES) {
      expect(entry.requiredLevel).toBeGreaterThanOrEqual(1);
      expect(entry.requiredLevel).toBeLessThanOrEqual(99);
    }
  });
});
