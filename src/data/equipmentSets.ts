import type { ItemSlot } from '../types/Item';

export type SetId = 'ember' | 'shadow' | 'guardian' | 'tempest' | 'arcane' | 'fortune';

export type SetStatKey =
  | 'strength'
  | 'vitality'
  | 'dexterity'
  | 'luck'
  | 'intelligence'
  | 'focus'
  | 'hp'
  | 'allStats';

export interface SetStatModifier {
  stat: SetStatKey;
  percent: number;
}

export interface SetBonusTier {
  label: string;
  description: string;
  modifiers: SetStatModifier[];
}

export interface EquipmentSetDef {
  id: SetId;
  name: string;
  color: string;
  icon: string;
  pieces: Record<ItemSlot, string>;
  bonuses: {
    2: SetBonusTier;
    3: SetBonusTier;
  };
}

export const EQUIPMENT_SETS: EquipmentSetDef[] = [
  {
    id: 'ember',
    name: 'Emberforged',
    color: '#ff6a3d',
    icon: '🔥',
    pieces: {
      weapon: 'flame_dagger',
      armor: 'dragonhide_vest',
      accessory: 'garnet_ring',
    },
    bonuses: {
      2: {
        label: 'Kindled Edge',
        description: '+12% Strength',
        modifiers: [{ stat: 'strength', percent: 12 }],
      },
      3: {
        label: 'Blazing Core',
        description: '+10% Strength, +8% Dexterity',
        modifiers: [
          { stat: 'strength', percent: 10 },
          { stat: 'dexterity', percent: 8 },
        ],
      },
    },
  },
  {
    id: 'shadow',
    name: 'Nightveil',
    color: '#9b6dff',
    icon: '🌑',
    pieces: {
      weapon: 'dusk_blade',
      armor: 'shadow_cloak',
      accessory: 'obsidian_idol',
    },
    bonuses: {
      2: {
        label: 'Shadow Step',
        description: '+12% Dexterity',
        modifiers: [{ stat: 'dexterity', percent: 12 }],
      },
      3: {
        label: 'Veil Strike',
        description: '+10% Dexterity, +8% Luck',
        modifiers: [
          { stat: 'dexterity', percent: 10 },
          { stat: 'luck', percent: 8 },
        ],
      },
    },
  },
  {
    id: 'guardian',
    name: 'Stoneguard',
    color: '#7fb06a',
    icon: '🛡️',
    pieces: {
      weapon: 'stone_cleaver',
      armor: 'golem_plate',
      accessory: 'amber_bead',
    },
    bonuses: {
      2: {
        label: 'Stone Skin',
        description: '+12% Vitality',
        modifiers: [{ stat: 'vitality', percent: 12 }],
      },
      3: {
        label: 'Unbreakable',
        description: '+10% Vitality, +8% HP',
        modifiers: [
          { stat: 'vitality', percent: 10 },
          { stat: 'hp', percent: 8 },
        ],
      },
    },
  },
  {
    id: 'tempest',
    name: 'Stormbound',
    color: '#58c7ff',
    icon: '⚡',
    pieces: {
      weapon: 'thunder_bow',
      armor: 'shadow_boots',
      accessory: 'storm_amulet',
    },
    bonuses: {
      2: {
        label: 'Quickened',
        description: '+10% Dexterity, +5% Focus',
        modifiers: [
          { stat: 'dexterity', percent: 10 },
          { stat: 'focus', percent: 5 },
        ],
      },
      3: {
        label: 'Eye of the Storm',
        description: '+10% Dexterity, +8% Focus',
        modifiers: [
          { stat: 'dexterity', percent: 10 },
          { stat: 'focus', percent: 8 },
        ],
      },
    },
  },
  {
    id: 'arcane',
    name: 'Runescribed',
    color: '#7dd8ff',
    icon: '🔮',
    pieces: {
      weapon: 'oak_staff',
      armor: 'arcane_robe',
      accessory: 'crystal_pendant',
    },
    bonuses: {
      2: {
        label: 'Runic Focus',
        description: '+12% Intelligence',
        modifiers: [{ stat: 'intelligence', percent: 12 }],
      },
      3: {
        label: 'Arcane Surge',
        description: '+10% Intelligence, +8% Focus',
        modifiers: [
          { stat: 'intelligence', percent: 10 },
          { stat: 'focus', percent: 8 },
        ],
      },
    },
  },
  {
    id: 'fortune',
    name: 'Lucky Charmers',
    color: '#ffd166',
    icon: '🍀',
    pieces: {
      weapon: 'bone_dagger',
      armor: 'novice_wrap',
      accessory: 'lucky_charm',
    },
    bonuses: {
      2: {
        label: 'Lucky Streak',
        description: '+12% Luck',
        modifiers: [{ stat: 'luck', percent: 12 }],
      },
      3: {
        label: 'Fortune\'s Favor',
        description: '+10% Luck, +5% all stats',
        modifiers: [
          { stat: 'luck', percent: 10 },
          { stat: 'allStats', percent: 5 },
        ],
      },
    },
  },
];

export function getSetById(id: string): EquipmentSetDef | undefined {
  return EQUIPMENT_SETS.find((set) => set.id === id);
}

export function getSetForItem(itemId: string): EquipmentSetDef | undefined {
  return EQUIPMENT_SETS.find((set) => Object.values(set.pieces).includes(itemId));
}
