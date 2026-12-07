import { describe, it, expect } from 'vitest';
import type { BuildPreset, Character } from '../../types/Character';
import {
  applyPreset,
  capturePreset,
  deletePreset,
  getPresetAffinity,
  renamePreset,
  MAX_BUILD_PRESETS,
  MAX_PRESET_NAME_LENGTH,
} from '../../utils/buildPresetUtils';

const baseCharacter: Character = {
  seed: 'preset-seed',
  name: 'Preset Hero',
  gender: 'male',
  level: 10,
  experience: 500,
  strength: 10,
  vitality: 10,
  dexterity: 10,
  luck: 10,
  intelligence: 10,
  focus: 10,
  hp: 200,
  maxHp: 200,
  wins: 0,
  losses: 0,
  fightsLeft: 5,
  lastFightReset: 0,
  inventory: ['flint_knife', 'flame_gauntlets', 'mystic_ring'],
  equippedItems: { weapon: 'rusty_sword', armor: 'leather_vest', accessory: 'mana_ring' },
};

const makePreset = (overrides: Partial<BuildPreset> = {}): BuildPreset => ({
  id: 'preset-0',
  name: 'PvP',
  equippedItems: { weapon: null, armor: null, accessory: null },
  ...overrides,
});

describe('capturePreset', () => {
  it('snapshots the three equipped item ids with a default name', () => {
    const result = capturePreset(baseCharacter, 0);

    expect(result.buildPresets).toHaveLength(1);
    expect(result.buildPresets?.[0]?.name).toBe('PvP');
    expect(result.buildPresets?.[0]?.equippedItems).toEqual({
      weapon: 'rusty_sword',
      armor: 'leather_vest',
      accessory: 'mana_ring',
    });
  });

  it('uses the default name matching the preset slot', () => {
    const first = capturePreset(baseCharacter, 0);
    const second = capturePreset(first, 1);
    const third = capturePreset(second, 2);

    expect(third.buildPresets?.map((preset) => preset.name)).toEqual(['PvP', 'Boss', 'Farm']);
  });

  it('honors a custom name, trimmed and capped', () => {
    const result = capturePreset(baseCharacter, 0, '  Glass Cannon Extraordinaire  ');

    expect(result.buildPresets?.[0]?.name).toBe('Glass Cannon Ext');
    expect(result.buildPresets?.[0]?.name.length).toBe(MAX_PRESET_NAME_LENGTH);
  });

  it('keeps a stable id when recapturing the same slot', () => {
    const first = capturePreset(baseCharacter, 0);
    const id = first.buildPresets?.[0]?.id;
    const second = capturePreset(
      { ...first, equippedItems: { weapon: 'flint_knife', armor: null, accessory: null } },
      0
    );

    expect(second.buildPresets?.[0]?.id).toBe(id);
    expect(second.buildPresets?.[0]?.equippedItems.weapon).toBe('flint_knife');
  });

  it('generates distinct ids for distinct stances', () => {
    const first = capturePreset(baseCharacter, 0);
    const second = capturePreset(first, 1);

    expect(second.buildPresets?.[0]?.id).not.toBe(second.buildPresets?.[1]?.id);
  });

  it('refuses a fourth stance', () => {
    const first = capturePreset(baseCharacter, 0);
    const second = capturePreset(first, 1);
    const third = capturePreset(second, 2);
    const result = capturePreset(third, MAX_BUILD_PRESETS);

    expect(result).toBe(third);
    expect(result.buildPresets).toHaveLength(MAX_BUILD_PRESETS);
  });

  it('refuses invalid slots', () => {
    expect(capturePreset(baseCharacter, -1)).toBe(baseCharacter);
    expect(capturePreset(baseCharacter, 1.5)).toBe(baseCharacter);
    expect(capturePreset(baseCharacter, 2)).toBe(baseCharacter);
  });

  it('does not mutate the input character', () => {
    const snapshot = JSON.parse(JSON.stringify(baseCharacter));
    capturePreset(baseCharacter, 0);

    expect(baseCharacter).toEqual(snapshot);
    expect(baseCharacter.buildPresets).toBeUndefined();
  });

  it('handles a character without equipped items', () => {
    const result = capturePreset({ ...baseCharacter, equippedItems: undefined }, 0);

    expect(result.buildPresets?.[0]?.equippedItems).toEqual({
      weapon: null,
      armor: null,
      accessory: null,
    });
  });
});

describe('applyPreset', () => {
  it('equips the preset items on a new character', () => {
    const preset = makePreset({
      equippedItems: {
        weapon: 'flint_knife',
        armor: 'flame_gauntlets',
        accessory: 'mystic_ring',
      },
    });

    const result = applyPreset(baseCharacter, preset);

    expect(result).not.toBe(baseCharacter);
    expect(result.equippedItems).toEqual({
      weapon: 'flint_knife',
      armor: 'flame_gauntlets',
      accessory: 'mystic_ring',
    });
    expect(result.inventory?.sort()).toEqual(
      ['rusty_sword', 'leather_vest', 'mana_ring'].sort()
    );
  });

  it('never mutates the input character', () => {
    const snapshot = JSON.parse(JSON.stringify(baseCharacter));
    const preset = makePreset({
      equippedItems: { weapon: 'flint_knife', armor: null, accessory: null },
    });

    applyPreset(baseCharacter, preset);

    expect(baseCharacter).toEqual(snapshot);
  });

  it('ignores unknown item ids without inventing items', () => {
    const preset = makePreset({
      equippedItems: { weapon: 'ghost_blade', armor: 'leather_vest', accessory: null },
    });

    const result = applyPreset(baseCharacter, preset);

    expect(result.equippedItems?.weapon).toBeNull();
    expect(result.equippedItems?.armor).toBe('leather_vest');
    expect(result.equippedItems?.accessory).toBeNull();
    expect(result.inventory).not.toContain('ghost_blade');
  });

  it('ignores items the character does not own', () => {
    const preset = makePreset({
      equippedItems: { weapon: 'voidreaper', armor: null, accessory: null },
    });

    const result = applyPreset(baseCharacter, preset);

    expect(result.equippedItems?.weapon).toBeNull();
  });

  it('applies an empty stance by unequipping everything', () => {
    const result = applyPreset(baseCharacter, makePreset());

    expect(result.equippedItems).toEqual({ weapon: null, armor: null, accessory: null });
    expect(result.inventory?.sort()).toEqual(
      [
        'flint_knife',
        'flame_gauntlets',
        'mystic_ring',
        'rusty_sword',
        'leather_vest',
        'mana_ring',
      ].sort()
    );
  });

  it('handles malformed preset data', () => {
    const result = applyPreset(baseCharacter, {
      id: 'broken',
      name: 'Broken',
      equippedItems: undefined,
    } as unknown as BuildPreset);

    expect(result.equippedItems).toEqual({ weapon: null, armor: null, accessory: null });
  });

  it('handles a character without inventory or equipment', () => {
    const bare = {
      ...baseCharacter,
      inventory: undefined,
      equippedItems: undefined,
    } as Character;
    const preset = makePreset({
      equippedItems: { weapon: 'flint_knife', armor: null, accessory: null },
    });

    const result = applyPreset(bare, preset);

    expect(result.equippedItems).toEqual({ weapon: null, armor: null, accessory: null });
    expect(result.inventory).toEqual([]);
  });
});

describe('renamePreset', () => {
  const withPresets: Character = {
    ...baseCharacter,
    buildPresets: [
      makePreset({ id: 'a', name: 'PvP' }),
      makePreset({ id: 'b', name: 'Boss' }),
    ],
  };

  it('renames the targeted preset, trimmed and capped', () => {
    const result = renamePreset(withPresets, 'b', '  Super Long Stance Name  ');

    expect(result.buildPresets?.[1]?.name).toBe('Super Long Stanc');
    expect(result.buildPresets?.[0]?.name).toBe('PvP');
  });

  it('keeps the previous name when the new one is blank', () => {
    const result = renamePreset(withPresets, 'a', '   ');

    expect(result.buildPresets?.[0]?.name).toBe('PvP');
  });

  it('returns the character unchanged for an unknown id', () => {
    expect(renamePreset(withPresets, 'nope', 'X')).toBe(withPresets);
  });

  it('does not mutate the input character', () => {
    const snapshot = JSON.parse(JSON.stringify(withPresets));
    renamePreset(withPresets, 'a', 'New');

    expect(withPresets).toEqual(snapshot);
  });
});

describe('deletePreset', () => {
  const withPresets: Character = {
    ...baseCharacter,
    buildPresets: [
      makePreset({ id: 'a', name: 'PvP' }),
      makePreset({ id: 'b', name: 'Boss' }),
    ],
  };

  it('removes the targeted preset', () => {
    const result = deletePreset(withPresets, 'a');

    expect(result.buildPresets).toHaveLength(1);
    expect(result.buildPresets?.[0]?.id).toBe('b');
  });

  it('returns the character unchanged for an unknown id', () => {
    expect(deletePreset(withPresets, 'nope')).toBe(withPresets);
  });

  it('does not mutate the input character', () => {
    const snapshot = JSON.parse(JSON.stringify(withPresets));
    deletePreset(withPresets, 'b');

    expect(withPresets).toEqual(snapshot);
  });
});

describe('getPresetAffinity', () => {
  it('returns the dominant element and the archetype it counters', () => {
    const preset = makePreset({
      equippedItems: {
        weapon: 'flint_knife',
        armor: 'flame_gauntlets',
        accessory: 'mystic_ring',
      },
    });

    expect(getPresetAffinity(preset)).toBe('🔥 vs tank');
  });

  it('returns null for an empty stance', () => {
    expect(getPresetAffinity(makePreset())).toBeNull();
  });

  it('ignores unknown items and items without element', () => {
    const preset = makePreset({
      equippedItems: { weapon: 'ghost_blade', armor: 'leather_vest', accessory: 'mystic_ring' },
    });

    expect(getPresetAffinity(preset)).toBe('🌑 vs mage');
  });

  it('breaks ties by slot order', () => {
    const preset = makePreset({
      equippedItems: { weapon: 'flint_knife', armor: 'aqua_shield', accessory: 'mystic_ring' },
    });

    expect(getPresetAffinity(preset)).toBe('🔥 vs tank');
  });

  it('handles malformed preset data', () => {
    const preset = { id: 'broken', name: 'Broken' } as BuildPreset;

    expect(getPresetAffinity(preset)).toBeNull();
  });
});
