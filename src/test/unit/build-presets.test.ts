import { describe, it, expect } from 'vitest';
import type { BuildPreset, BuildPresetSlot, Character } from '../../types/Character';
import type { CharacterRow } from '../../config/supabase';

const SLOTS = ['weapon', 'armor', 'accessory'] as const satisfies readonly BuildPresetSlot[];

const makePreset = (name: string): BuildPreset => ({
  id: `preset-${name.toLowerCase()}`,
  name,
  equippedItems: { weapon: null, armor: null, accessory: null },
});

describe('Build preset types', () => {
  it('snapshots exactly the three equipment slots', () => {
    const preset = makePreset('PvP');

    expect(Object.keys(preset.equippedItems).sort()).toEqual([...SLOTS].sort());
  });

  it('keeps buildPresets optional on Character (works before the SQL migration)', () => {
    const character = { name: 'Hero', gender: 'male', seed: 'seed' } as Character;

    expect(character.buildPresets).toBeUndefined();
  });

  it('stores up to three named stances on Character', () => {
    const presets = ['PvP', 'Boss', 'Farm'].map(makePreset);
    const character = {
      name: 'Hero',
      gender: 'male',
      seed: 'seed',
      buildPresets: presets,
    } as unknown as Character;

    expect(character.buildPresets?.map((preset) => preset.name)).toEqual(['PvP', 'Boss', 'Farm']);
  });

  it('keeps build_presets optional on CharacterRow', () => {
    const row = { id: 'row-1' } as CharacterRow;

    expect(row.build_presets).toBeUndefined();
  });

  it('carries preset snapshots through a CharacterRow', () => {
    const preset = makePreset('Farm');
    const row = { id: 'row-1', build_presets: [preset] } as unknown as CharacterRow;

    expect(row.build_presets?.[0]?.equippedItems).toEqual({
      weapon: null,
      armor: null,
      accessory: null,
    });
  });
});
