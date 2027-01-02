import { describe, it, expect } from 'vitest';
import { ITEM_ASSETS, ITEM_PALETTE } from '../../data/itemAssets';

describe('Item assets', () => {
  it('defines 326 items', () => {
    expect(ITEM_ASSETS.length).toBe(326);
  });

  it('includes the 61-99 endgame content items', () => {
    const expected = [
      { id: 'glacier_fang', name: 'Glacier Fang', slot: 'weapon', rarity: 'rare', element: 'water', requiredLevel: 62, stats: { dexterity: 5, strength: 2 } },
      { id: 'emberfang_axe', name: 'Emberfang Axe', slot: 'weapon', rarity: 'rare', element: 'fire', requiredLevel: 63, stats: { strength: 6, dexterity: 2 } },
      { id: 'basalt_carapace', name: 'Basalt Carapace', slot: 'armor', rarity: 'rare', element: 'earth', requiredLevel: 63, stats: { vitality: 6, hp: 18 } },
      { id: 'gale_signet', name: 'Gale Signet', slot: 'accessory', rarity: 'rare', element: 'wind', requiredLevel: 64, stats: { dexterity: 4, luck: 3 } },
      { id: 'tideglass_mantle', name: 'Tideglass Mantle', slot: 'armor', rarity: 'epic', element: 'water', requiredLevel: 64, stats: { intelligence: 6, focus: 4, hp: 12 } },
      { id: 'dawnprism_amulet', name: 'Dawnprism Amulet', slot: 'accessory', rarity: 'epic', element: 'light', requiredLevel: 65, stats: { luck: 4, focus: 4, intelligence: 2 } },
      { id: 'frostbound_plate', name: 'Frostbound Plate', slot: 'armor', rarity: 'epic', element: 'water', requiredLevel: 66, stats: { vitality: 6, hp: 22, focus: 2 } },
      { id: 'ember_sigil', name: 'Ember Sigil', slot: 'accessory', rarity: 'epic', element: 'fire', requiredLevel: 72, stats: { intelligence: 5, focus: 4, luck: 2 } },
      { id: 'stormpiercer', name: 'Stormpiercer', slot: 'weapon', rarity: 'epic', element: 'wind', requiredLevel: 78, stats: { dexterity: 7, strength: 3, luck: 2 } },
      { id: 'void_crown', name: 'Void Crown', slot: 'accessory', rarity: 'legendary', element: 'dark', requiredLevel: 85, stats: { intelligence: 7, focus: 6, luck: 4, hp: 10 } },
    ];
    expected.forEach((entry) => {
      const item = ITEM_ASSETS.find((candidate) => candidate.id === entry.id);
      expect(item).toBeDefined();
      expect(item).toMatchObject({
        name: entry.name,
        slot: entry.slot,
        rarity: entry.rarity,
        element: entry.element,
        requiredLevel: entry.requiredLevel,
      });
      expect(item?.stats).toEqual(entry.stats);
    });
  });

  it('assigns unlock levels up to 99', () => {
    const levels = ITEM_ASSETS.map((item) => item.requiredLevel);
    levels.forEach((level) => {
      expect(typeof level).toBe('number');
      expect(level).toBeGreaterThanOrEqual(1);
      expect(level).toBeLessThanOrEqual(99);
    });

    for (let level = 1; level <= 10; level += 1) {
      expect(levels.includes(level)).toBe(true);
    }
    expect(levels.includes(25)).toBe(true);
    expect(levels.includes(50)).toBe(true);
    expect(levels.includes(99)).toBe(true);
  });

  it('uses valid 8x8 pixel grids', () => {
    ITEM_ASSETS.forEach((item) => {
      expect(item.pixels.length).toBe(8);
      item.pixels.forEach((row) => {
        expect(row.length).toBe(8);
      });
    });
  });

  it('only references palette colors', () => {
    const paletteKeys = new Set(Object.keys(ITEM_PALETTE));
    ITEM_ASSETS.forEach((item) => {
      item.pixels.flat().forEach((cell) => {
        expect(paletteKeys.has(String(cell))).toBe(true);
      });
    });
  });

  it('has at least 2 epic items available at level 1', () => {
    const level1Epics = ITEM_ASSETS.filter((item) => item.requiredLevel <= 1 && item.rarity === 'epic');
    expect(level1Epics.length).toBeGreaterThanOrEqual(2);
  });

  it('has at least 2 rare items available at level 1', () => {
    const level1Rares = ITEM_ASSETS.filter((item) => item.requiredLevel <= 1 && item.rarity === 'rare');
    expect(level1Rares.length).toBeGreaterThanOrEqual(2);
  });

  it('all items have valid slot types', () => {
    const validSlots = ['weapon', 'armor', 'accessory'];
    ITEM_ASSETS.forEach((item) => {
      expect(validSlots).toContain(item.slot);
    });
  });

  it('all items have valid rarity values', () => {
    const validRarities = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
    ITEM_ASSETS.forEach((item) => {
      expect(validRarities).toContain(item.rarity);
    });
  });

  it('each slot type has at least 40 items', () => {
    const weapons = ITEM_ASSETS.filter((i) => i.slot === 'weapon');
    const armors = ITEM_ASSETS.filter((i) => i.slot === 'armor');
    const accessories = ITEM_ASSETS.filter((i) => i.slot === 'accessory');
    expect(weapons.length).toBeGreaterThanOrEqual(40);
    expect(armors.length).toBeGreaterThanOrEqual(40);
    expect(accessories.length).toBeGreaterThanOrEqual(40);
  });

  it('all items have unique IDs', () => {
    const ids = ITEM_ASSETS.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('all items have unique names', () => {
    const names = ITEM_ASSETS.map((i) => i.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('includes the tier 31-40 frost and ember items', () => {
    const expected = [
      { id: 'glacial_scepter', name: 'Glacial Scepter', slot: 'weapon', rarity: 'epic', element: 'water', requiredLevel: 33, stats: { intelligence: 4, focus: 2, dexterity: 2 } },
      { id: 'emberfall_talisman', name: 'Emberfall Talisman', slot: 'accessory', rarity: 'uncommon', element: 'fire', requiredLevel: 36, stats: { strength: 2, intelligence: 2, luck: 1 } },
      { id: 'volcanic_core', name: 'Volcanic Core', slot: 'accessory', rarity: 'rare', element: 'fire', requiredLevel: 38, stats: { vitality: 4, hp: 12, strength: 2 } },
      { id: 'ashen_grimoire', name: 'Ashen Grimoire', slot: 'weapon', rarity: 'legendary', element: 'fire', requiredLevel: 40, stats: { strength: 8, intelligence: 5, focus: 3, hp: 10 } },
    ];
    expect(new Set(expected.map((entry) => entry.id)).size).toBe(expected.length);
    expected.forEach((entry) => {
      const matches = ITEM_ASSETS.filter((candidate) => candidate.id === entry.id);
      expect(matches).toHaveLength(1);
      expect(matches[0]).toMatchObject({
        name: entry.name,
        slot: entry.slot,
        rarity: entry.rarity,
        element: entry.element,
        requiredLevel: entry.requiredLevel,
      });
      expect(matches[0].stats).toEqual(entry.stats);
    });
  });

  it('legendary items exist at various levels starting from level 1', () => {
    const legendaries = ITEM_ASSETS.filter((i) => i.rarity === 'legendary');
    expect(legendaries.length).toBeGreaterThanOrEqual(5);
    // Low-level players can now get legendaries (level 1-4)
    expect(ITEM_ASSETS.some((i) => i.rarity === 'legendary' && i.requiredLevel === 1)).toBe(true);
    expect(ITEM_ASSETS.some((i) => i.rarity === 'legendary' && i.requiredLevel === 2)).toBe(true);
    expect(ITEM_ASSETS.some((i) => i.rarity === 'legendary' && i.requiredLevel === 3)).toBe(true);
    expect(ITEM_ASSETS.some((i) => i.rarity === 'legendary' && i.requiredLevel === 4)).toBe(true);
  });

  it('all items have at least one stat bonus', () => {
    ITEM_ASSETS.forEach((item) => {
      const values = Object.values(item.stats);
      expect(values.length).toBeGreaterThan(0);
      values.forEach((v) => {
        expect(v).toBeGreaterThan(0);
      });
    });
  });

  it('has water element items', () => {
    const waterItems = ITEM_ASSETS.filter((i) => i.element === 'water');
    expect(waterItems.length).toBeGreaterThanOrEqual(3);
  });

  it('has at least one legendary at each of levels 5, 8, 10, 25, 50, and 99', () => {
    expect(ITEM_ASSETS.some((i) => i.rarity === 'legendary' && i.requiredLevel === 5)).toBe(true);
    expect(ITEM_ASSETS.some((i) => i.rarity === 'legendary' && i.requiredLevel === 8)).toBe(true);
    expect(ITEM_ASSETS.some((i) => i.rarity === 'legendary' && i.requiredLevel === 10)).toBe(true);
    expect(ITEM_ASSETS.some((i) => i.rarity === 'legendary' && i.requiredLevel === 25)).toBe(true);
    expect(ITEM_ASSETS.some((i) => i.rarity === 'legendary' && i.requiredLevel === 50)).toBe(true);
    expect(ITEM_ASSETS.some((i) => i.rarity === 'legendary' && i.requiredLevel === 99)).toBe(true);
  });

  it('tier 10 has at least 5 items', () => {
    const tier10 = ITEM_ASSETS.filter((i) => i.requiredLevel === 10);
    expect(tier10.length).toBeGreaterThanOrEqual(5);
  });

  it('includes the 5 tier 10 equipment items', () => {
    const expected = [
      { id: 'voidreaper', name: 'Voidreaper', slot: 'weapon', rarity: 'epic', element: 'dark', stats: { strength: 4, dexterity: 1 } },
      { id: 'doom_scythe', name: 'Doom Scythe', slot: 'weapon', rarity: 'legendary', element: 'dark', stats: { strength: 4, dexterity: 2, hp: 5 } },
      { id: 'aegis_plate', name: 'Aegis Plate', slot: 'armor', rarity: 'epic', element: 'light', stats: { vitality: 3, hp: 8, focus: 1 } },
      { id: 'frost_guard', name: 'Frostguard', slot: 'armor', rarity: 'rare', element: 'water', stats: { vitality: 2, hp: 4 } },
      { id: 'cinder_blade', name: 'Cinder Blade', slot: 'weapon', rarity: 'epic', element: 'fire', stats: { strength: 3, dexterity: 1 } },
    ];
    expected.forEach((entry) => {
      const matches = ITEM_ASSETS.filter((candidate) => candidate.id === entry.id);
      expect(matches).toHaveLength(1);
      expect(matches[0]).toMatchObject({
        name: entry.name,
        slot: entry.slot,
        rarity: entry.rarity,
        element: entry.element,
        requiredLevel: 10,
      });
      expect(matches[0].stats).toEqual(entry.stats);
    });
  });

  it('tier 60 has at least 9 items', () => {
    const tier60 = ITEM_ASSETS.filter((i) => i.requiredLevel === 60);
    expect(tier60.length).toBeGreaterThanOrEqual(9);
  });

  it('tier 99 has at least 4 items', () => {
    const tier99 = ITEM_ASSETS.filter((i) => i.requiredLevel === 99);
    expect(tier99.length).toBeGreaterThanOrEqual(4);
  });

  it('covers all 6 elements across items', () => {
    const elements = ITEM_ASSETS.filter((i) => i.element).map((i) => i.element);
    expect(new Set(elements).size).toBeGreaterThanOrEqual(6);
  });

  it('includes the new glacier, astral, and void equipment variants', () => {
    expect(ITEM_ASSETS.find((item) => item.id === 'glacier_rapier')?.requiredLevel).toBe(25);
    expect(ITEM_ASSETS.find((item) => item.id === 'astral_plate')?.requiredLevel).toBe(50);
    expect(ITEM_ASSETS.find((item) => item.id === 'voidheart_talisman')?.requiredLevel).toBe(99);
  });

  it('includes the tier 60 abyssal expansion items', () => {
    const expected = ['emberglass_fang', 'tidebound_crest', 'galewoven_cloak', 'moonshard_sigil', 'nightfall_crown'];
    expected.forEach((id) => {
      const item = ITEM_ASSETS.find((entry) => entry.id === id);
      expect(item).toBeDefined();
      expect(item?.requiredLevel).toBe(60);
    });
  });

  it('tier 54 has at least 5 items', () => {
    const tier54 = ITEM_ASSETS.filter((item) => item.requiredLevel === 54);
    expect(tier54.length).toBeGreaterThanOrEqual(5);
    const expected = [
      { id: 'dune_band', name: 'Dune Band', slot: 'accessory', rarity: 'common', stats: { luck: 3 }, element: undefined },
      { id: 'carapace_shield', name: 'Carapace Shield', slot: 'armor', rarity: 'uncommon', stats: { vitality: 3, hp: 8 }, element: 'earth' },
      { id: 'glassfang_dagger', name: 'Glassfang Dagger', slot: 'weapon', rarity: 'rare', stats: { dexterity: 4, strength: 2 }, element: 'water' },
      { id: 'wispfire_orb', name: 'Wispfire Orb', slot: 'accessory', rarity: 'epic', stats: { intelligence: 6, focus: 4 }, element: 'light' },
      { id: 'sandstorm_glaive', name: 'Sandstorm Glaive', slot: 'weapon', rarity: 'legendary', stats: { strength: 8, dexterity: 4, hp: 10 }, element: 'earth' },
    ];
    expected.forEach((entry) => {
      const item = ITEM_ASSETS.find((candidate) => candidate.id === entry.id);
      expect(item).toBeDefined();
      expect(item).toMatchObject({
        name: entry.name,
        slot: entry.slot,
        rarity: entry.rarity,
        requiredLevel: 54,
      });
      expect(item?.element).toBe(entry.element);
      expect(item?.stats).toEqual(entry.stats);
    });
  });

  it('includes the tier 25-30 equipment expansion', () => {
    const expected = [
      { id: 'runic_hammer', name: 'Runic Hammer', slot: 'weapon', rarity: 'rare', element: 'earth', requiredLevel: 25, stats: { strength: 3 } },
      { id: 'mystic_visor', name: 'Mystic Visor', slot: 'accessory', rarity: 'rare', element: 'dark', requiredLevel: 25, stats: { intelligence: 1, focus: 1 } },
      { id: 'tempest_voile', name: 'Tempest Voile', slot: 'accessory', rarity: 'uncommon', element: 'wind', requiredLevel: 26, stats: { dexterity: 1, focus: 1 } },
      { id: 'obsidian_blade', name: 'Obsidian Blade', slot: 'weapon', rarity: 'epic', element: 'dark', requiredLevel: 27, stats: { strength: 3, dexterity: 1 } },
      { id: 'solar_crest', name: 'Solar Crest', slot: 'accessory', rarity: 'legendary', element: 'light', requiredLevel: 30, stats: { intelligence: 2, focus: 2, luck: 1 } },
    ];
    expected.forEach((entry) => {
      const item = ITEM_ASSETS.find((candidate) => candidate.id === entry.id);
      expect(item).toBeDefined();
      expect(item).toMatchObject({
        name: entry.name,
        slot: entry.slot,
        rarity: entry.rarity,
        element: entry.element,
        requiredLevel: entry.requiredLevel,
      });
      expect(item?.stats).toEqual(entry.stats);
    });
  });

  it('includes the tier 26 elemental synergy items', () => {
    const expected = [
      { id: 'mist_pauldrons', name: 'Mist-Clad Pauldrons', slot: 'armor', rarity: 'uncommon', element: 'wind', stats: { vitality: 2, hp: 8 } },
      { id: 'leviathans_tooth', name: "Leviathan's Tooth", slot: 'weapon', rarity: 'rare', element: 'water', stats: { strength: 4, dexterity: 1 } },
      { id: 'runed_circlet', name: 'Runed Circlet', slot: 'accessory', rarity: 'epic', element: 'dark', stats: { intelligence: 2, focus: 1, luck: 1 } },
      { id: 'soul_gaze_dagger', name: 'Soul-Gaze Dagger', slot: 'weapon', rarity: 'uncommon', element: 'fire', stats: { strength: 2, dexterity: 2 } },
      { id: 'eclipse_signet', name: 'Eclipse Signet', slot: 'accessory', rarity: 'legendary', element: 'light', stats: { strength: 1, dexterity: 1, focus: 1, luck: 1 } },
    ];
    expect(ITEM_ASSETS.filter((item) => item.requiredLevel === 26)).toHaveLength(8);
    expected.forEach((entry) => {
      const matches = ITEM_ASSETS.filter((candidate) => candidate.id === entry.id);
      expect(matches).toHaveLength(1);
      expect(matches[0]).toMatchObject({
        name: entry.name,
        slot: entry.slot,
        rarity: entry.rarity,
        element: entry.element,
        requiredLevel: 26,
      });
      expect(matches[0].stats).toEqual(entry.stats);
    });
  });

  it('includes the tier 41-47 mountain biome items', () => {
    const expected = [
      { id: 'granite_edge', name: 'Granite Edge', slot: 'weapon', rarity: 'rare', element: 'earth', requiredLevel: 41, stats: { strength: 4, vitality: 2 } },
      { id: 'mossguard_cloak', name: 'Mossguard Cloak', slot: 'armor', rarity: 'uncommon', element: 'earth', requiredLevel: 41, stats: { vitality: 3, hp: 10, focus: 2 } },
      { id: 'stormglass_orb', name: 'Stormglass Orb', slot: 'accessory', rarity: 'rare', element: 'wind', requiredLevel: 43, stats: { intelligence: 4, focus: 2 } },
      { id: 'cairn_ring', name: 'Cairn Ring', slot: 'accessory', rarity: 'epic', element: 'dark', requiredLevel: 43, stats: { vitality: 4, luck: 2 } },
      { id: 'frostroot_staff', name: 'Frostroot Staff', slot: 'weapon', rarity: 'rare', element: 'water', requiredLevel: 47, stats: { intelligence: 4, focus: 3 } },
    ];
    expected.forEach((entry) => {
      const matches = ITEM_ASSETS.filter((candidate) => candidate.id === entry.id);
      expect(matches).toHaveLength(1);
      expect(matches[0]).toMatchObject({
        name: entry.name,
        slot: entry.slot,
        rarity: entry.rarity,
        element: entry.element,
        requiredLevel: entry.requiredLevel,
      });
      expect(matches[0].stats).toEqual(entry.stats);
    });
  });

  it('includes the tier 29 elemental identity items', () => {
    const expected = [
      { id: 'tidecaller_trident', name: 'Tidecaller Trident', slot: 'weapon', rarity: 'rare', element: 'water', stats: { strength: 5, dexterity: 2 } },
      { id: 'cinderplate_armor', name: 'Cinderplate Armor', slot: 'armor', rarity: 'epic', element: 'fire', stats: { vitality: 5, hp: 15, strength: 2 } },
      { id: 'zephyr_sigil', name: 'Zephyr Sigil', slot: 'accessory', rarity: 'rare', element: 'wind', stats: { dexterity: 4, focus: 2 } },
      { id: 'stoneguard_gauntlets', name: 'Stoneguard Gauntlets', slot: 'armor', rarity: 'uncommon', element: 'earth', stats: { vitality: 4, hp: 8 } },
      { id: 'dawnprism_crown', name: 'Dawnprism Crown', slot: 'accessory', rarity: 'epic', element: 'light', stats: { intelligence: 4, focus: 3, luck: 2 } },
    ];
    expected.forEach((entry) => {
      const item = ITEM_ASSETS.find((candidate) => candidate.id === entry.id);
      expect(item).toBeDefined();
      expect(item).toMatchObject({
        name: entry.name,
        slot: entry.slot,
        rarity: entry.rarity,
        element: entry.element,
        requiredLevel: 29,
      });
      expect(item?.stats).toEqual(entry.stats);
    });
  });

  it('includes the tier 31-40 equipment expansion', () => {
    const expected = [
      { id: 'runic_axe', name: 'Runic Axe', slot: 'weapon', rarity: 'rare', element: 'earth', stats: { strength: 4 } },
      { id: 'sapphire_circlet', name: 'Sapphire Circlet', slot: 'accessory', rarity: 'rare', element: 'light', stats: { intelligence: 2, focus: 1 } },
      { id: 'emberplate_breastplate', name: 'Emberplate Breastplate', slot: 'armor', rarity: 'epic', element: 'fire', stats: { vitality: 3, hp: 8 } },
      { id: 'winters_talon', name: 'Winter\'s Talon', slot: 'weapon', rarity: 'epic', element: 'water', stats: { dexterity: 3, intelligence: 1 } },
      { id: 'celestial_sigil', name: 'Celestial Sigil', slot: 'accessory', rarity: 'legendary', element: 'light', stats: { intelligence: 3, focus: 2, luck: 1 } },
    ];
    expected.forEach((entry) => {
      const item = ITEM_ASSETS.find((candidate) => candidate.id === entry.id);
      expect(item).toBeDefined();
      expect(item).toMatchObject({
        name: entry.name,
        slot: entry.slot,
        rarity: entry.rarity,
        element: entry.element,
        requiredLevel: 31,
      });
      expect(item?.stats).toEqual(entry.stats);
    });
  });

  it('includes the tier 21 elemental synergy expansion', () => {
    const expected = [
      { id: 'runic_hatchet', name: 'Runic Hatchet', slot: 'weapon', rarity: 'uncommon', element: 'earth', stats: { strength: 2 } },
      { id: 'void_sigil', name: 'Void Sigil', slot: 'accessory', rarity: 'rare', element: 'dark', stats: { focus: 2, intelligence: 1 } },
    ];
    expected.forEach((entry) => {
      const item = ITEM_ASSETS.find((candidate) => candidate.id === entry.id);
      expect(item).toBeDefined();
      expect(item).toMatchObject({
        name: entry.name,
        slot: entry.slot,
        rarity: entry.rarity,
        element: entry.element,
        requiredLevel: 21,
      });
      expect(item?.stats).toEqual(entry.stats);
    });
  });

  it('includes the tier 32-34 gap-filling items', () => {
    const expected = [
      { id: 'tideglass_trident', name: 'Tideglass Trident', slot: 'weapon', rarity: 'rare', element: 'water', requiredLevel: 32, stats: { dexterity: 3, intelligence: 1 } },
      { id: 'stormweave_hood', name: 'Stormweave Hood', slot: 'armor', rarity: 'rare', element: 'wind', requiredLevel: 32, stats: { dexterity: 2, focus: 2 } },
      { id: 'obsidian_fang', name: 'Obsidian Fang', slot: 'weapon', rarity: 'epic', element: 'dark', requiredLevel: 33, stats: { strength: 4, luck: 1 } },
      { id: 'verdant_heart', name: 'Verdant Heart', slot: 'accessory', rarity: 'epic', element: 'earth', requiredLevel: 33, stats: { vitality: 3, hp: 8 } },
      { id: 'prism_scepter', name: 'Prism Scepter', slot: 'weapon', rarity: 'legendary', element: 'light', requiredLevel: 34, stats: { intelligence: 4, focus: 2, luck: 1 } },
    ];
    expected.forEach((entry) => {
      const matches = ITEM_ASSETS.filter((candidate) => candidate.id === entry.id);
      expect(matches).toHaveLength(1);
      expect(matches[0]).toMatchObject({
        name: entry.name,
        slot: entry.slot,
        rarity: entry.rarity,
        element: entry.element,
        requiredLevel: entry.requiredLevel,
      });
      expect(matches[0].stats).toEqual(entry.stats);
    });
  });

  it('includes the tier 36-39 gap-filling items', () => {
    const expected = [
      { id: 'cinderbrand_edge', name: 'Cinderbrand Edge', slot: 'weapon', rarity: 'rare', element: 'fire', requiredLevel: 36, stats: { strength: 4, dexterity: 2 } },
      { id: 'emberplate_vest', name: 'Emberplate Vest', slot: 'armor', rarity: 'uncommon', element: 'fire', requiredLevel: 36, stats: { vitality: 4, hp: 12 } },
      { id: 'duskwing_charm', name: 'Duskwing Charm', slot: 'accessory', rarity: 'rare', element: 'light', requiredLevel: 37, stats: { luck: 4, focus: 2 } },
      { id: 'basalt_fists', name: 'Basalt Fists', slot: 'weapon', rarity: 'epic', element: 'earth', requiredLevel: 38, stats: { strength: 5, vitality: 2 } },
      { id: 'veiled_crown', name: 'Veiled Crown', slot: 'armor', rarity: 'legendary', element: 'light', requiredLevel: 39, stats: { intelligence: 4, focus: 3, luck: 2 } },
    ];
    expected.forEach((entry) => {
      const matches = ITEM_ASSETS.filter((candidate) => candidate.id === entry.id);
      expect(matches).toHaveLength(1);
      expect(matches[0]).toMatchObject({
        name: entry.name,
        slot: entry.slot,
        rarity: entry.rarity,
        element: entry.element,
        requiredLevel: entry.requiredLevel,
      });
      expect(matches[0].stats).toEqual(entry.stats);
    });
  });

  it('includes the 42-49 elemental synergy items', () => {
    const expected = [
      { id: 'emberfang_sabre', name: 'Emberfang Sabre', slot: 'weapon', rarity: 'rare', element: 'fire', requiredLevel: 42, stats: { strength: 5, dexterity: 2 } },
      { id: 'tideglass_ward', name: 'Tideglass Ward', slot: 'armor', rarity: 'rare', element: 'water', requiredLevel: 44, stats: { vitality: 5, hp: 12, focus: 2 } },
      { id: 'cyclone_crest', name: 'Cyclone Crest', slot: 'accessory', rarity: 'epic', element: 'wind', requiredLevel: 46, stats: { dexterity: 5, luck: 3 } },
      { id: 'duskshade_band', name: 'Duskshade Band', slot: 'accessory', rarity: 'epic', element: 'dark', requiredLevel: 48, stats: { intelligence: 5, focus: 4, luck: 2 } },
      { id: 'terraheart_maul', name: 'Terraheart Maul', slot: 'weapon', rarity: 'legendary', element: 'earth', requiredLevel: 49, stats: { strength: 8, vitality: 4, hp: 15 } },
    ];
    expected.forEach((entry) => {
      const matches = ITEM_ASSETS.filter((candidate) => candidate.id === entry.id);
      expect(matches).toHaveLength(1);
      expect(matches[0]).toMatchObject({
        name: entry.name,
        slot: entry.slot,
        rarity: entry.rarity,
        element: entry.element,
        requiredLevel: entry.requiredLevel,
      });
      expect(matches[0].stats).toEqual(entry.stats);
    });
    expect(new Set(expected.map((entry) => entry.id)).size).toBe(expected.length);
  });

  it('includes the tier 58 Frostpeak elemental synergy items', () => {
    const expected = [
      { id: 'frostfang_spear', name: 'Frostfang Spear', slot: 'weapon', rarity: 'rare', element: 'water', stats: { dexterity: 5, strength: 3 } },
      { id: 'glacial_bulwark', name: 'Glacial Bulwark', slot: 'armor', rarity: 'epic', element: 'water', stats: { vitality: 7, hp: 20 } },
      { id: 'runehammer', name: 'Runehammer', slot: 'weapon', rarity: 'epic', element: 'earth', stats: { strength: 8, vitality: 3 } },
      { id: 'aurora_locket', name: 'Aurora Locket', slot: 'accessory', rarity: 'rare', element: 'wind', stats: { luck: 4, focus: 4 } },
      { id: 'permafrost_crown', name: 'Permafrost Crown', slot: 'accessory', rarity: 'legendary', element: 'water', stats: { intelligence: 7, focus: 5, hp: 12 } },
    ];
    expect(ITEM_ASSETS.filter((item) => item.requiredLevel === 58)).toHaveLength(expected.length);
    expected.forEach((entry) => {
      const matches = ITEM_ASSETS.filter((candidate) => candidate.id === entry.id);
      expect(matches).toHaveLength(1);
      expect(matches[0]).toMatchObject({
        name: entry.name,
        slot: entry.slot,
        rarity: entry.rarity,
        element: entry.element,
        requiredLevel: 58,
      });
      expect(matches[0].stats).toEqual(entry.stats);
    });
  });

  it('includes the tier 51-59 fire items', () => {
    const expected = [
      { id: 'cinderfang_blade', name: 'Cinderfang Blade', slot: 'weapon', rarity: 'epic', element: 'fire', requiredLevel: 51, stats: { strength: 7, dexterity: 4, hp: 6 } },
      { id: 'ashscale_vest', name: 'Ashscale Vest', slot: 'armor', rarity: 'rare', element: 'fire', requiredLevel: 53, stats: { vitality: 5, hp: 16, focus: 2 } },
      { id: 'pyreheart_charm', name: 'Pyreheart Charm', slot: 'accessory', rarity: 'epic', element: 'fire', requiredLevel: 55, stats: { intelligence: 5, focus: 4, luck: 3 } },
      { id: 'molten_edge', name: 'Molten Edge', slot: 'weapon', rarity: 'legendary', element: 'fire', requiredLevel: 57, stats: { strength: 8, dexterity: 5, hp: 8 } },
      { id: 'inferno_aegis', name: 'Inferno Aegis', slot: 'armor', rarity: 'legendary', element: 'fire', requiredLevel: 59, stats: { vitality: 9, hp: 26, intelligence: 4 } },
    ];
    [51, 53, 55, 57, 59].forEach((level) => {
      expect(ITEM_ASSETS.some((item) => item.requiredLevel === level)).toBe(true);
    });
    expected.forEach((entry) => {
      const matches = ITEM_ASSETS.filter((candidate) => candidate.id === entry.id);
      expect(matches).toHaveLength(1);
      expect(matches[0]).toMatchObject({
        name: entry.name,
        slot: entry.slot,
        rarity: entry.rarity,
        element: entry.element,
        requiredLevel: entry.requiredLevel,
      });
      expect(matches[0].stats).toEqual(entry.stats);
    });
  });

  it('includes the tier 73-77 gap-filling items', () => {
    const expected = [
      { id: 'quarry_heart_plate', name: 'Quarry Heart Plate', slot: 'armor', rarity: 'rare', element: 'earth', requiredLevel: 73, stats: { vitality: 7, hp: 22 } },
      { id: 'cinderfang_glaive', name: 'Cinderfang Glaive', slot: 'weapon', rarity: 'epic', element: 'fire', requiredLevel: 74, stats: { strength: 9, dexterity: 4 } },
      { id: 'tideglass_band', name: 'Tideglass Band', slot: 'accessory', rarity: 'rare', element: 'water', requiredLevel: 75, stats: { intelligence: 5, focus: 4, hp: 8 } },
      { id: 'sunforge_aegis', name: 'Sunforge Aegis', slot: 'armor', rarity: 'epic', element: 'light', requiredLevel: 76, stats: { vitality: 8, focus: 5, hp: 24 } },
      { id: 'umbral_signet', name: 'Umbral Signet', slot: 'accessory', rarity: 'legendary', element: 'dark', requiredLevel: 77, stats: { intelligence: 7, luck: 5, hp: 10 } },
    ];
    expected.forEach((entry) => {
      const matches = ITEM_ASSETS.filter((candidate) => candidate.id === entry.id);
      expect(matches).toHaveLength(1);
      expect(matches[0]).toMatchObject({
        name: entry.name,
        slot: entry.slot,
        rarity: entry.rarity,
        element: entry.element,
        requiredLevel: entry.requiredLevel,
      });
      expect(matches[0].stats).toEqual(entry.stats);
    });
  });

  it('includes the tier 91-95 endgame gap-filling items', () => {
    const expected = [
      { id: 'astral_edge', name: 'Astral Edge', slot: 'weapon', rarity: 'rare', element: 'light', requiredLevel: 91, stats: { strength: 9, dexterity: 5 } },
      { id: 'starlit_aegis', name: 'Starlit Aegis', slot: 'armor', rarity: 'rare', element: 'light', requiredLevel: 92, stats: { vitality: 8, hp: 24 } },
      { id: 'comet_signet', name: 'Comet Signet', slot: 'accessory', rarity: 'epic', element: 'wind', requiredLevel: 93, stats: { dexterity: 7, luck: 5 } },
      { id: 'nebula_veil', name: 'Nebula Veil', slot: 'armor', rarity: 'epic', element: 'dark', requiredLevel: 94, stats: { intelligence: 8, focus: 6, hp: 16 } },
      { id: 'singularity_core', name: 'Singularity Core', slot: 'accessory', rarity: 'epic', element: 'dark', requiredLevel: 95, stats: { intelligence: 7, focus: 7, luck: 4 } },
    ];
    expected.forEach((entry) => {
      const matches = ITEM_ASSETS.filter((candidate) => candidate.id === entry.id);
      expect(matches).toHaveLength(1);
      expect(matches[0]).toMatchObject({
        name: entry.name,
        slot: entry.slot,
        rarity: entry.rarity,
        element: entry.element,
        requiredLevel: entry.requiredLevel,
      });
      expect(matches[0].stats).toEqual(entry.stats);
    });
  });

  it('includes the tier 81-89 gap-filling items', () => {
    const expected = [
      { id: 'tidewrought_blade', name: 'Tidewrought Blade', slot: 'weapon', rarity: 'rare', element: 'water', requiredLevel: 81, stats: { dexterity: 6, strength: 3 } },
      { id: 'galebound_mantle', name: 'Galebound Mantle', slot: 'armor', rarity: 'epic', element: 'wind', requiredLevel: 83, stats: { dexterity: 7, intelligence: 5, hp: 14 } },
      { id: 'obsidian_locket', name: 'Obsidian Locket', slot: 'accessory', rarity: 'rare', element: 'dark', requiredLevel: 86, stats: { luck: 6, focus: 5 } },
      { id: 'eclipse_fang', name: 'Eclipse Fang', slot: 'weapon', rarity: 'epic', element: 'dark', requiredLevel: 88, stats: { strength: 12, dexterity: 6, hp: 10 } },
      { id: 'aegis_of_dawn', name: 'Aegis of Dawn', slot: 'armor', rarity: 'legendary', element: 'light', requiredLevel: 89, stats: { vitality: 13, focus: 7, hp: 32 } },
    ];
    expected.forEach((entry) => {
      const matches = ITEM_ASSETS.filter((candidate) => candidate.id === entry.id);
      expect(matches).toHaveLength(1);
      expect(matches[0]).toMatchObject({
        name: entry.name,
        slot: entry.slot,
        rarity: entry.rarity,
        element: entry.element,
        requiredLevel: entry.requiredLevel,
      });
      expect(matches[0].stats).toEqual(entry.stats);
    });
  });

  it('includes the 79-96 gap-filling items', () => {
    const expected = [
      { id: 'hoarfrost_hammer', name: 'Hoarfrost Hammer', slot: 'weapon', rarity: 'rare', element: 'water', requiredLevel: 79, stats: { strength: 9, vitality: 4 } },
      { id: 'thunderheart_charm', name: 'Thunderheart Charm', slot: 'accessory', rarity: 'rare', element: 'wind', requiredLevel: 82, stats: { dexterity: 6, luck: 5 } },
      { id: 'obsidian_gauntlets', name: 'Obsidian Gauntlets', slot: 'armor', rarity: 'epic', element: 'dark', requiredLevel: 84, stats: { strength: 6, vitality: 6, hp: 18 } },
      { id: 'sunfire_scepter', name: 'Sunfire Scepter', slot: 'weapon', rarity: 'epic', element: 'light', requiredLevel: 87, stats: { intelligence: 9, focus: 6, hp: 8 } },
      { id: 'eclipse_diadem', name: 'Eclipse Diadem', slot: 'accessory', rarity: 'legendary', element: 'dark', requiredLevel: 96, stats: { intelligence: 9, focus: 8, luck: 5 } },
    ];
    expected.forEach((entry) => {
      const matches = ITEM_ASSETS.filter((candidate) => candidate.id === entry.id);
      expect(matches).toHaveLength(1);
      expect(matches[0]).toMatchObject({
        name: entry.name,
        slot: entry.slot,
        rarity: entry.rarity,
        element: entry.element,
        requiredLevel: entry.requiredLevel,
      });
      expect(matches[0].stats).toEqual(entry.stats);
    });
  });

  it('covers the 61-71 item gaps', () => {
    const expected = [
      { id: 'emberforged_ring', name: 'Emberforged Ring', slot: 'accessory', rarity: 'epic', element: 'fire', requiredLevel: 61, stats: { strength: 6, luck: 3, hp: 8 } },
      { id: 'glacier_warden_plate', name: 'Glacier Warden Plate', slot: 'armor', rarity: 'epic', element: 'water', requiredLevel: 67, stats: { vitality: 7, hp: 24, focus: 3 } },
      { id: 'stormcaller_staff', name: 'Stormcaller Staff', slot: 'weapon', rarity: 'epic', element: 'wind', requiredLevel: 68, stats: { intelligence: 7, focus: 5 } },
      { id: 'obsidian_greaves', name: 'Obsidian Greaves', slot: 'armor', rarity: 'rare', element: 'dark', requiredLevel: 69, stats: { vitality: 6, strength: 4, hp: 18 } },
      { id: 'phoenix_heart', name: 'Phoenix Heart', slot: 'accessory', rarity: 'legendary', element: 'fire', requiredLevel: 71, stats: { vitality: 6, luck: 5, intelligence: 3, hp: 20 } },
    ];
    [61, 67, 68, 69, 71].forEach((level) => {
      expect(ITEM_ASSETS.some((item) => item.requiredLevel === level)).toBe(true);
    });
    expected.forEach((entry) => {
      const matches = ITEM_ASSETS.filter((candidate) => candidate.id === entry.id);
      expect(matches).toHaveLength(1);
      expect(matches[0]).toMatchObject({
        name: entry.name,
        slot: entry.slot,
        rarity: entry.rarity,
        element: entry.element,
        requiredLevel: entry.requiredLevel,
      });
      expect(matches[0].stats).toEqual(entry.stats);
    });
  });

  it('includes the mid-late 44-60 content items', () => {
    const galeJavelin = ITEM_ASSETS.find((entry) => entry.id === 'gale_javelin');
    const harpyRing = ITEM_ASSETS.find((entry) => entry.id === 'harpy_talon_ring');
    const runicBulwark = ITEM_ASSETS.find((entry) => entry.id === 'runic_bulwark');
    const quarryMaul = ITEM_ASSETS.find((entry) => entry.id === 'quarry_maul');
    const aeonCharm = ITEM_ASSETS.find((entry) => entry.id === 'aeon_charm');
    expect(galeJavelin).toMatchObject({ slot: 'weapon', rarity: 'rare', requiredLevel: 42, element: 'wind' });
    expect(galeJavelin?.stats).toEqual({ dexterity: 3, strength: 1 });
    expect(harpyRing).toMatchObject({ slot: 'accessory', rarity: 'rare', requiredLevel: 45, element: 'wind' });
    expect(harpyRing?.stats).toEqual({ luck: 2, dexterity: 1 });
    expect(runicBulwark).toMatchObject({ slot: 'armor', rarity: 'epic', requiredLevel: 48, element: 'earth' });
    expect(runicBulwark?.stats).toEqual({ vitality: 3, hp: 8 });
    expect(quarryMaul).toMatchObject({ slot: 'weapon', rarity: 'uncommon', requiredLevel: 52, element: 'earth' });
    expect(quarryMaul?.stats).toEqual({ strength: 3, vitality: 1 });
    expect(aeonCharm).toMatchObject({ slot: 'accessory', rarity: 'epic', requiredLevel: 56, element: 'light' });
    expect(aeonCharm?.stats).toEqual({ focus: 2, intelligence: 2, hp: 4 });
  });

  it('includes the tier 23-24 gap-filling items', () => {
    const expected = [
      { id: 'emberlash', name: 'Emberlash', slot: 'weapon', rarity: 'rare', element: 'fire', requiredLevel: 23, stats: { strength: 4, dexterity: 2, hp: 4 } },
      { id: 'ashen_mantle', name: 'Ashen Mantle', slot: 'armor', rarity: 'uncommon', element: 'fire', requiredLevel: 23, stats: { vitality: 2, hp: 7 } },
      { id: 'zephyr_charm', name: 'Zephyr Charm', slot: 'accessory', rarity: 'rare', element: 'wind', requiredLevel: 23, stats: { dexterity: 2, luck: 2, focus: 1 } },
      { id: 'solar_buckler', name: 'Solar Buckler', slot: 'armor', rarity: 'epic', element: 'light', requiredLevel: 24, stats: { vitality: 4, hp: 12, focus: 2 } },
      { id: 'ashen_fang', name: 'Ashen Fang', slot: 'weapon', rarity: 'rare', element: 'fire', requiredLevel: 24, stats: { strength: 4, dexterity: 3, luck: 1 } },
    ];
    expected.forEach((entry) => {
      const matches = ITEM_ASSETS.filter((candidate) => candidate.id === entry.id);
      expect(matches).toHaveLength(1);
      expect(matches[0]).toMatchObject({
        name: entry.name,
        slot: entry.slot,
        rarity: entry.rarity,
        element: entry.element,
        requiredLevel: entry.requiredLevel,
      });
      expect(matches[0].stats).toEqual(entry.stats);
    });
  });

  it('includes the tier 70 fire and water equipment expansion', () => {
    const expected = [
      { id: 'hellfire_claymore', name: 'Hellfire Claymore', slot: 'weapon', rarity: 'rare', element: 'fire', stats: { strength: 8, dexterity: 4 } },
      { id: 'frostplate_armor', name: 'Frostplate Armor', slot: 'armor', rarity: 'epic', element: 'water', stats: { vitality: 7, hp: 22, focus: 3 } },
      { id: 'ember_ring', name: 'Ember Ring', slot: 'accessory', rarity: 'rare', element: 'fire', stats: { intelligence: 4, focus: 3, luck: 2 } },
      { id: 'glacier_signet', name: 'Glacier Signet', slot: 'accessory', rarity: 'epic', element: 'water', stats: { vitality: 5, focus: 4, intelligence: 3 } },
      { id: 'volatile_wand', name: 'Volatile Wand', slot: 'weapon', rarity: 'rare', element: 'fire', stats: { intelligence: 6, focus: 5 } },
    ];
    expected.forEach((entry) => {
      const matches = ITEM_ASSETS.filter((candidate) => candidate.id === entry.id);
      expect(matches).toHaveLength(1);
      expect(matches[0]).toMatchObject({
        name: entry.name,
        slot: entry.slot,
        rarity: entry.rarity,
        element: entry.element,
        requiredLevel: 70,
      });
      expect(matches[0].stats).toEqual(entry.stats);
    });
  });

  it('includes the tier 80-85 voidforged and chrono equipment', () => {
    const expected = [
      { id: 'voidforged_blade', name: 'Voidforged Blade', slot: 'weapon', rarity: 'epic', element: 'dark', requiredLevel: 80, stats: { strength: 10, dexterity: 6, hp: 20 } },
      { id: 'chrono_shard', name: 'Chrono Shard', slot: 'accessory', rarity: 'rare', element: 'light', requiredLevel: 82, stats: { dexterity: 8, luck: 6, focus: 5 } },
      { id: 'abyssal_mail', name: 'Abyssal Mail', slot: 'armor', rarity: 'epic', element: 'dark', requiredLevel: 83, stats: { vitality: 9, intelligence: 7, hp: 25 } },
      { id: 'temporal_cloak', name: 'Temporal Cloak', slot: 'armor', rarity: 'rare', element: 'light', requiredLevel: 84, stats: { dexterity: 7, luck: 8, focus: 6 } },
      { id: 'chrono_hammer', name: 'Chrono Hammer', slot: 'weapon', rarity: 'legendary', element: 'light', requiredLevel: 85, stats: { strength: 12, vitality: 8, hp: 30 } },
    ];
    expected.forEach((entry) => {
      const matches = ITEM_ASSETS.filter((candidate) => candidate.id === entry.id);
      expect(matches).toHaveLength(1);
      expect(matches[0]).toMatchObject({
        name: entry.name,
        slot: entry.slot,
        rarity: entry.rarity,
        element: entry.element,
        requiredLevel: entry.requiredLevel,
      });
      expect(matches[0].stats).toEqual(entry.stats);
    });
  });

  it('includes the tier 30-35 cinder and void items', () => {
    const expected = [
      { id: 'cinder_cloak', name: 'Cinder Cloak', slot: 'armor', rarity: 'uncommon', element: 'fire', requiredLevel: 30, stats: { vitality: 1, hp: 5 } },
      { id: 'void_talisman', name: 'Void Talisman', slot: 'accessory', rarity: 'rare', element: 'dark', requiredLevel: 31, stats: { focus: 2, intelligence: 1 } },
      { id: 'ashen_blade', name: 'Ashen Blade', slot: 'weapon', rarity: 'epic', element: 'fire', requiredLevel: 32, stats: { strength: 3, dexterity: 1 } },
      { id: 'solar_circlet', name: 'Solar Circlet', slot: 'accessory', rarity: 'legendary', element: 'light', requiredLevel: 33, stats: { strength: 2, intelligence: 2, focus: 1, luck: 1 } },
      { id: 'obsidian_dagger', name: 'Obsidian Dagger', slot: 'weapon', rarity: 'rare', element: 'dark', requiredLevel: 35, stats: { dexterity: 2 } },
    ];
    expect(new Set(expected.map((entry) => entry.id)).size).toBe(expected.length);
    expected.forEach((entry) => {
      const matches = ITEM_ASSETS.filter((candidate) => candidate.id === entry.id);
      expect(matches).toHaveLength(1);
      expect(matches[0]).toMatchObject({
        name: entry.name,
        slot: entry.slot,
        rarity: entry.rarity,
        element: entry.element,
        requiredLevel: entry.requiredLevel,
      });
      expect(matches[0].stats).toEqual(entry.stats);
    });
  });

  it('includes the tier 36-40 volcanic fire items', () => {
    const expected = [
      { id: 'inferno_blade', name: 'Inferno Blade', slot: 'weapon', rarity: 'rare', element: 'fire', requiredLevel: 36, stats: { strength: 8, dexterity: 4 } },
      { id: 'flame_mantle', name: 'Flame Mantle', slot: 'armor', rarity: 'uncommon', element: 'fire', requiredLevel: 37, stats: { vitality: 6, hp: 12 } },
      { id: 'cinder_ring', name: 'Cinder Ring', slot: 'accessory', rarity: 'rare', element: 'fire', requiredLevel: 38, stats: { focus: 5, intelligence: 4, luck: 2 } },
      { id: 'lava_shield', name: 'Lava Shield', slot: 'armor', rarity: 'epic', element: 'fire', requiredLevel: 39, stats: { vitality: 8, hp: 20, strength: 3 } },
      { id: 'fire_crystal_amulet', name: 'Fire Crystal Amulet', slot: 'accessory', rarity: 'epic', element: 'fire', requiredLevel: 40, stats: { intelligence: 7, focus: 6, vitality: 5, hp: 15 } },
    ];
    expect(new Set(expected.map((entry) => entry.id)).size).toBe(expected.length);
    expected.forEach((entry) => {
      const matches = ITEM_ASSETS.filter((candidate) => candidate.id === entry.id);
      expect(matches).toHaveLength(1);
      expect(matches[0]).toMatchObject({
        name: entry.name,
        slot: entry.slot,
        rarity: entry.rarity,
        element: entry.element,
        requiredLevel: entry.requiredLevel,
      });
      expect(matches[0].stats).toEqual(entry.stats);
    });
  });

  it('includes the tier 26-29 magma and flame items', () => {
    const expected = [
      { id: 'cinder_edge', name: 'Cinder Edge', slot: 'weapon', rarity: 'uncommon', element: 'fire', requiredLevel: 26, stats: { strength: 2, dexterity: 1 } },
      { id: 'magma_signet', name: 'Magma Signet', slot: 'accessory', rarity: 'rare', element: 'fire', requiredLevel: 27, stats: { intelligence: 1, focus: 1 } },
      { id: 'magma_plate', name: 'Magma Plate', slot: 'armor', rarity: 'rare', element: 'earth', requiredLevel: 27, stats: { vitality: 2, hp: 6 } },
      { id: 'volcanic_blade', name: 'Volcanic Blade', slot: 'weapon', rarity: 'epic', element: 'fire', requiredLevel: 28, stats: { strength: 4, dexterity: 2 } },
      { id: 'crown_of_flames', name: 'Crown of Flames', slot: 'accessory', rarity: 'legendary', element: 'fire', requiredLevel: 29, stats: { strength: 3, vitality: 1, focus: 1 } },
    ];
    expect(new Set(expected.map((entry) => entry.id)).size).toBe(expected.length);
    expected.forEach((entry) => {
      const matches = ITEM_ASSETS.filter((candidate) => candidate.id === entry.id);
      expect(matches).toHaveLength(1);
      expect(matches[0]).toMatchObject({
        name: entry.name,
        slot: entry.slot,
        rarity: entry.rarity,
        element: entry.element,
        requiredLevel: entry.requiredLevel,
      });
      expect(matches[0].stats).toEqual(entry.stats);
    });
  });

  it('includes the tier 41-50 progression items', () => {
    const expected = [
      { id: 'slate_charm', name: 'Slate Charm', slot: 'accessory', rarity: 'common', element: 'earth', requiredLevel: 42, stats: { luck: 3, vitality: 2 } },
      { id: 'cloudsteel_bracer', name: 'Cloudsteel Bracer', slot: 'armor', rarity: 'uncommon', element: 'wind', requiredLevel: 44, stats: { vitality: 4, hp: 11, dexterity: 2 } },
      { id: 'glacier_lance', name: 'Glacier Lance', slot: 'weapon', rarity: 'rare', element: 'water', requiredLevel: 46, stats: { strength: 6, dexterity: 3 } },
      { id: 'sunflare_diadem', name: 'Sunflare Diadem', slot: 'accessory', rarity: 'epic', element: 'light', requiredLevel: 48, stats: { intelligence: 6, focus: 5, luck: 3 } },
      { id: 'solarflare_greatsword', name: 'Solarflare Greatsword', slot: 'weapon', rarity: 'legendary', element: 'fire', requiredLevel: 50, stats: { strength: 9, dexterity: 5, hp: 18 } },
    ];
    expect(new Set(expected.map((entry) => entry.id)).size).toBe(expected.length);
    expect(new Set(expected.map((entry) => entry.rarity))).toEqual(
      new Set(['common', 'uncommon', 'rare', 'epic', 'legendary']),
    );
    const paletteKeys = new Set(Object.keys(ITEM_PALETTE).map(Number));
    expected.forEach((entry) => {
      const matches = ITEM_ASSETS.filter((candidate) => candidate.id === entry.id);
      expect(matches).toHaveLength(1);
      const item = matches[0];
      expect(item).toMatchObject({
        name: entry.name,
        slot: entry.slot,
        rarity: entry.rarity,
        element: entry.element,
        requiredLevel: entry.requiredLevel,
      });
      expect(item.requiredLevel).toBeGreaterThanOrEqual(41);
      expect(item.requiredLevel).toBeLessThanOrEqual(50);
      expect(['weapon', 'armor', 'accessory']).toContain(item.slot);
      expect(item.stats).toEqual(entry.stats);
      expect(item.pixels).toHaveLength(8);
      item.pixels.forEach((row) => {
        expect(row).toHaveLength(8);
        row.forEach((cell) => {
          expect(paletteKeys.has(cell)).toBe(true);
        });
      });
    });
  });

  it('includes the tier 20-25 fire and ice equipment', () => {
    const expected = [
      { id: 'volcanic_hammer', name: 'Volcanic Hammer', slot: 'weapon', rarity: 'rare', element: 'fire', requiredLevel: 20, stats: { strength: 3, vitality: 2 }, colors: ['#8b0000', '#ff4500', '#ffa500', '#ffffff'] },
      { id: 'infer_shield', name: 'Infer Shield', slot: 'armor', rarity: 'uncommon', element: 'fire', requiredLevel: 21, stats: { vitality: 4, strength: 1 }, colors: ['#8b0000', '#ff4500', '#ffa500', '#ffffff'] },
      { id: 'frost_blade', name: 'Frost Blade', slot: 'weapon', rarity: 'rare', element: 'water', requiredLevel: 22, stats: { dexterity: 3, focus: 2 }, colors: ['#4682b4', '#87ceeb', '#b0e0e6', '#191970'] },
      { id: 'ice_mail', name: 'Ice Mail', slot: 'armor', rarity: 'uncommon', element: 'water', requiredLevel: 23, stats: { vitality: 3, dexterity: 2 }, colors: ['#4682b4', '#87ceeb', '#b0e0e6', '#191970'] },
      { id: 'arctic_ring', name: 'Arctic Ring', slot: 'accessory', rarity: 'rare', element: 'water', requiredLevel: 25, stats: { luck: 3, intelligence: 2 }, colors: ['#c0c0c0', '#87ceeb', '#b0e0e6', '#ffffff'] },
    ];
    expected.forEach((entry) => {
      const matches = ITEM_ASSETS.filter((candidate) => candidate.id === entry.id);
      expect(matches).toHaveLength(1);
      expect(matches[0]).toMatchObject({
        name: entry.name,
        slot: entry.slot,
        rarity: entry.rarity,
        element: entry.element,
        requiredLevel: entry.requiredLevel,
      });
      expect(matches[0].stats).toEqual(entry.stats);
      const colors = Object.values(ITEM_PALETTE);
      entry.colors.forEach((color) => {
        expect(colors).toContain(color);
      });
      const paletteKeys = new Set(Object.keys(ITEM_PALETTE).map(Number));
      matches[0].pixels.flat().forEach((cell) => {
        expect(paletteKeys.has(cell)).toBe(true);
      });
    });
  });

  it('includes the tier 41-50 rarity-distributed items', () => {
    const expected = [
      { id: 'slate_charm', name: 'Slate Charm', slot: 'accessory', rarity: 'common', element: 'earth', requiredLevel: 42, stats: { vitality: 2, luck: 3 } },
      { id: 'emberweave_vest', name: 'Emberweave Vest', slot: 'armor', rarity: 'uncommon', element: 'fire', requiredLevel: 45, stats: { vitality: 4, hp: 12, focus: 2 } },
      { id: 'coral_reaver', name: 'Coral Reaver', slot: 'weapon', rarity: 'rare', element: 'water', requiredLevel: 46, stats: { dexterity: 5, strength: 2 } },
      { id: 'quakeheart_charm', name: 'Quakeheart Charm', slot: 'accessory', rarity: 'epic', element: 'earth', requiredLevel: 48, stats: { strength: 5, vitality: 4, hp: 12 } },
      { id: 'tempest_plate', name: 'Tempest Plate', slot: 'armor', rarity: 'legendary', element: 'wind', requiredLevel: 50, stats: { vitality: 10, dexterity: 5, hp: 28 } },
    ];
    expect(new Set(expected.map((entry) => entry.id)).size).toBe(expected.length);
    expect(new Set(expected.map((entry) => entry.rarity))).toEqual(
      new Set(['common', 'uncommon', 'rare', 'epic', 'legendary']),
    );
    expected.forEach((entry) => {
      const matches = ITEM_ASSETS.filter((candidate) => candidate.id === entry.id);
      expect(matches).toHaveLength(1);
      expect(matches[0]).toMatchObject({
        name: entry.name,
        slot: entry.slot,
        rarity: entry.rarity,
        element: entry.element,
        requiredLevel: entry.requiredLevel,
      });
      expect(matches[0].stats).toEqual(entry.stats);
    });
  });
});
