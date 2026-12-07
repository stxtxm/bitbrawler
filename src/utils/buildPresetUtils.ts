import type { BuildPreset, BuildPresetSlot, Character } from '../types/Character';
import type { Element } from '../types/Item';
import { equipItem, getItemById, unequipItem } from './equipmentUtils';
import { ARCHETYPE_LABELS, ELEMENT_ADVANTAGES } from './affinityUtils';

export const MAX_BUILD_PRESETS = 3;
export const MAX_PRESET_NAME_LENGTH = 16;
export const DEFAULT_PRESET_NAMES: readonly string[] = ['PvP', 'Boss', 'Farm'];

const PRESET_SLOTS: readonly BuildPresetSlot[] = ['weapon', 'armor', 'accessory'];

const ELEMENT_EMOJI: Record<Element, string> = {
  fire: '🔥',
  water: '🌊',
  wind: '🌪',
  earth: '🪨',
  light: '✨',
  dark: '🌑',
};

const normalizePresetName = (name: string | undefined, fallback: string): string => {
  const trimmed = (name ?? '').trim();
  if (!trimmed) return fallback;
  return Array.from(trimmed).slice(0, MAX_PRESET_NAME_LENGTH).join('');
};

const createPresetId = (presets: readonly BuildPreset[], slot: number): string => {
  const used = new Set(presets.map((preset) => preset.id));
  const base = `preset-${slot}`;
  if (!used.has(base)) return base;
  let suffix = 2;
  while (used.has(`${base}-${suffix}`)) suffix += 1;
  return `${base}-${suffix}`;
};

export const capturePreset = (character: Character, slot: number, name?: string): Character => {
  if (!Number.isInteger(slot) || slot < 0 || slot >= MAX_BUILD_PRESETS) return character;

  const presets = character.buildPresets ?? [];
  if (slot > presets.length) return character;

  const previous = presets[slot];
  const equipped = character.equippedItems ?? { weapon: null, armor: null, accessory: null };
  const preset: BuildPreset = {
    id: previous?.id ?? createPresetId(presets, slot),
    name: normalizePresetName(name, previous?.name ?? DEFAULT_PRESET_NAMES[slot]),
    equippedItems: {
      weapon: equipped.weapon ?? null,
      armor: equipped.armor ?? null,
      accessory: equipped.accessory ?? null,
    },
  };

  const buildPresets = [...presets];
  if (slot === presets.length) buildPresets.push(preset);
  else buildPresets[slot] = preset;

  return { ...character, buildPresets };
};

export const applyPreset = (character: Character, preset: BuildPreset): Character => {
  let next = character;

  for (const slot of PRESET_SLOTS) next = unequipItem(next, slot);
  for (const slot of PRESET_SLOTS) {
    const itemId = preset.equippedItems?.[slot];
    if (itemId) next = equipItem(next, itemId, slot);
  }

  return {
    ...next,
    inventory: [...(next.inventory ?? [])],
    equippedItems: {
      weapon: next.equippedItems?.weapon ?? null,
      armor: next.equippedItems?.armor ?? null,
      accessory: next.equippedItems?.accessory ?? null,
    },
  };
};

export const renamePreset = (character: Character, presetId: string, name: string): Character => {
  const presets = character.buildPresets ?? [];
  const target = presets.find((preset) => preset.id === presetId);
  if (!target) return character;

  const nextName = normalizePresetName(name, target.name);
  return {
    ...character,
    buildPresets: presets.map((preset) =>
      preset.id === presetId ? { ...preset, name: nextName } : preset
    ),
  };
};

export const deletePreset = (character: Character, presetId: string): Character => {
  const presets = character.buildPresets ?? [];
  if (!presets.some((preset) => preset.id === presetId)) return character;

  return {
    ...character,
    buildPresets: presets.filter((preset) => preset.id !== presetId),
  };
};

export const getPresetAffinity = (preset: BuildPreset): string | null => {
  const counts = new Map<Element, number>();

  for (const slot of PRESET_SLOTS) {
    const element = getItemById(preset.equippedItems?.[slot])?.element;
    if (!element) continue;
    counts.set(element, (counts.get(element) ?? 0) + 1);
  }

  let dominant: Element | null = null;
  let best = 0;
  for (const [element, count] of counts) {
    if (count > best) {
      dominant = element;
      best = count;
    }
  }
  if (!dominant) return null;

  const archetype = ELEMENT_ADVANTAGES[dominant];
  return `${ELEMENT_EMOJI[dominant]} vs ${ARCHETYPE_LABELS[archetype].toLowerCase()}`;
};
