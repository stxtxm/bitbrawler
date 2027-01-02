import { PixelItemAsset } from '../types/Item';

export const ITEM_PALETTE: Record<number, string> = {
  0: 'transparent',
  1: '#111111', // outline
  2: '#c0c0c0', // metal
  3: '#8b5a2b', // wood
  4: '#ffcc00', // gold
  5: '#ff4d4d', // red
  6: '#4cd964', // green
  7: '#63b3ff', // blue
  8: '#9b59b6', // purple
  9: '#c49a6c', // leather
  10: '#8b0000',
  11: '#ff4500',
  12: '#ffa500',
  13: '#ffffff',
  14: '#4682b4',
  15: '#87ceeb',
  16: '#b0e0e6',
  17: '#191970',
};

type ItemTier = {
  level: number;
  items: Omit<PixelItemAsset, 'requiredLevel'>[];
};

const ITEM_TIERS: ItemTier[] = [
  {
    level: 1,
    items: [
      {
        id: 'rusty_sword',
        name: 'Rusty Sword',
        slot: 'weapon',
        rarity: 'common',
        stats: { strength: 1 },
        pixels: [
          [0, 0, 0, 1, 0, 0, 0, 0],
          [0, 0, 0, 2, 0, 0, 0, 0],
          [0, 0, 0, 2, 0, 0, 0, 0],
          [0, 0, 0, 2, 0, 0, 0, 0],
          [0, 0, 1, 1, 1, 0, 0, 0],
          [0, 0, 0, 3, 0, 0, 0, 0],
          [0, 0, 0, 3, 0, 0, 0, 0],
          [0, 0, 0, 1, 0, 0, 0, 0],
        ],
      },
      {
        id: 'lucky_charm',
        name: 'Lucky Charm',
        slot: 'accessory',
        rarity: 'common',
        stats: { luck: 1 },
        pixels: [
          [0, 0, 0, 6, 6, 0, 0, 0],
          [0, 0, 6, 6, 6, 6, 0, 0],
          [0, 0, 6, 6, 6, 6, 0, 0],
          [0, 0, 0, 6, 6, 0, 0, 0],
          [0, 0, 0, 4, 0, 0, 0, 0],
          [0, 0, 0, 4, 0, 0, 0, 0],
          [0, 0, 4, 4, 0, 0, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
        ],
      },
      {
        id: 'worn_bracers',
        name: 'Worn Bracers',
        slot: 'armor',
        rarity: 'common',
        stats: { focus: 1 },
        pixels: [
          [0, 0, 0, 0, 0, 0, 0, 0],
          [0, 9, 9, 0, 0, 9, 9, 0],
          [0, 1, 9, 0, 0, 9, 1, 0],
          [0, 9, 9, 0, 0, 9, 9, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
        ],
      },
      {
        id: 'novice_wrap',
        name: 'Novice Wrap',
        slot: 'armor',
        rarity: 'uncommon',
        stats: { vitality: 1 },
        pixels: [
          [0, 0, 0, 0, 0, 0, 0, 0],
          [0, 6, 6, 6, 6, 6, 6, 0],
          [0, 6, 9, 6, 6, 9, 6, 0],
          [0, 6, 6, 6, 6, 6, 6, 0],
          [0, 6, 6, 6, 6, 6, 6, 0],
          [0, 0, 6, 6, 6, 6, 0, 0],
          [0, 0, 6, 0, 0, 6, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
        ],
      },
      {
        id: 'chipped_wand',
        name: 'Chipped Wand',
        slot: 'weapon',
        rarity: 'uncommon',
        stats: { intelligence: 1 },
        pixels: [
          [0, 0, 0, 7, 0, 0, 0, 0],
          [0, 0, 0, 1, 0, 0, 0, 0],
          [0, 0, 0, 3, 0, 0, 0, 0],
          [0, 0, 0, 3, 0, 0, 0, 0],
          [0, 0, 0, 3, 0, 0, 0, 0],
          [0, 0, 0, 3, 0, 0, 0, 0],
          [0, 0, 0, 1, 0, 0, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
        ],
      },
      {
        id: 'wooden_talisman',
        name: 'Wooden Talisman',
        slot: 'accessory',
        rarity: 'rare',
        stats: { luck: 2 },
        pixels: [
          [0, 0, 0, 0, 0, 0, 0, 0],
          [0, 0, 0, 3, 0, 0, 0, 0],
          [0, 0, 1, 3, 1, 0, 0, 0],
          [0, 1, 3, 4, 3, 1, 0, 0],
          [0, 1, 3, 3, 3, 1, 0, 0],
          [0, 0, 1, 1, 1, 0, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
        ],
      },
      {
        id: 'stone_cleaver',
        name: 'Stone Cleaver',
        slot: 'weapon',
        rarity: 'rare',
        stats: { strength: 2 },
        element: 'earth',
        pixels: [
          [0, 0, 0, 0, 3, 3, 0, 0],
          [0, 0, 0, 3, 3, 3, 0, 0],
          [0, 0, 0, 3, 3, 3, 0, 0],
          [0, 0, 0, 0, 1, 1, 0, 0],
          [0, 0, 0, 0, 3, 0, 0, 0],
          [0, 0, 0, 0, 3, 0, 0, 0],
          [0, 0, 0, 0, 3, 0, 0, 0],
          [0, 0, 0, 0, 1, 0, 0, 0],
        ],
      },
      {
        id: 'flame_dagger',
        name: 'Flame Dagger',
        slot: 'weapon',
        rarity: 'epic',
        stats: { dexterity: 2, strength: 1 },
        element: 'fire',
        pixels: [
          [0, 0, 0, 0, 5, 0, 0, 0],
          [0, 0, 0, 5, 4, 0, 0, 0],
          [0, 0, 0, 5, 5, 0, 0, 0],
          [0, 0, 0, 5, 5, 0, 0, 0],
          [0, 0, 1, 1, 1, 0, 0, 0],
          [0, 0, 0, 9, 0, 0, 0, 0],
          [0, 0, 0, 9, 0, 0, 0, 0],
          [0, 0, 0, 1, 0, 0, 0, 0],
        ],
      },
      {
        id: 'crystal_pendant',
        name: 'Crystal Pendant',
        slot: 'accessory',
        rarity: 'epic',
        stats: { intelligence: 1, focus: 1 },
        element: 'light',
        pixels: [
          [0, 0, 0, 0, 0, 0, 0, 0],
          [0, 0, 0, 4, 0, 0, 0, 0],
          [0, 0, 4, 7, 4, 0, 0, 0],
          [0, 0, 4, 7, 4, 0, 0, 0],
          [0, 0, 0, 4, 0, 0, 0, 0],
          [0, 0, 0, 1, 0, 0, 0, 0],
          [0, 0, 1, 4, 1, 0, 0, 0],
          [0, 0, 0, 1, 0, 0, 0, 0],
        ],
      },
      {
        id: 'glimmer_blade',
        name: 'Glimmer Blade',
        slot: 'weapon',
        rarity: 'legendary',
        stats: { strength: 2, dexterity: 1 },
        pixels: [
          [0, 0, 0, 0, 4, 0, 0, 0],
          [0, 0, 0, 4, 7, 0, 0, 0],
          [0, 0, 0, 4, 7, 0, 0, 0],
          [0, 0, 0, 4, 7, 0, 0, 0],
          [0, 0, 1, 1, 1, 0, 0, 0],
          [0, 0, 0, 4, 0, 0, 0, 0],
          [0, 0, 0, 4, 0, 0, 0, 0],
          [0, 0, 0, 1, 0, 0, 0, 0],
        ],
      },
      {
        id: 'lucky_coin',
        name: 'Lucky Coin',
        slot: 'accessory',
        rarity: 'legendary',
        stats: { luck: 2, focus: 1 },
        pixels: [
          [0, 0, 0, 0, 0, 0, 0, 0],
          [0, 0, 4, 4, 4, 4, 0, 0],
          [0, 4, 4, 4, 4, 4, 4, 0],
          [0, 4, 4, 4, 4, 4, 4, 0],
          [0, 4, 4, 4, 4, 4, 4, 0],
          [0, 0, 4, 4, 4, 4, 0, 0],
          [0, 0, 0, 4, 4, 0, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
        ],
      },
    ],
  },
  {
    level: 2,
    items: [
      {
        id: 'bone_dagger',
        name: 'Bone Dagger',
        slot: 'weapon',
        rarity: 'common',
        stats: { dexterity: 1 },
        pixels: [
          [0, 0, 0, 0, 2, 0, 0, 0],
          [0, 0, 0, 2, 2, 0, 0, 0],
          [0, 0, 0, 2, 2, 0, 0, 0],
          [0, 0, 0, 2, 2, 0, 0, 0],
          [0, 0, 0, 1, 1, 0, 0, 0],
          [0, 0, 0, 9, 0, 0, 0, 0],
          [0, 0, 0, 9, 0, 0, 0, 0],
          [0, 0, 0, 1, 0, 0, 0, 0],
        ],
      },
      {
        id: 'leather_vest',
        name: 'Leather Vest',
        slot: 'armor',
        rarity: 'common',
        stats: { vitality: 1 },
        pixels: [
          [0, 0, 0, 0, 0, 0, 0, 0],
          [0, 9, 9, 0, 0, 9, 9, 0],
          [9, 9, 9, 9, 9, 9, 9, 9],
          [9, 9, 9, 9, 9, 9, 9, 9],
          [9, 9, 9, 9, 9, 9, 9, 9],
          [0, 9, 9, 9, 9, 9, 9, 0],
          [0, 0, 9, 9, 9, 9, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
        ],
      },
      {
        id: 'flint_knife',
        name: 'Flint Knife',
        slot: 'weapon',
        rarity: 'rare',
        stats: { dexterity: 2, luck: 1 },
        element: 'fire',
        pixels: [
          [0, 0, 0, 4, 0, 0, 0, 0],
          [0, 0, 0, 5, 2, 0, 0, 0],
          [0, 0, 0, 5, 2, 0, 0, 0],
          [0, 0, 0, 5, 2, 0, 0, 0],
          [0, 0, 1, 1, 1, 0, 0, 0],
          [0, 0, 0, 9, 0, 0, 0, 0],
          [0, 0, 0, 9, 0, 0, 0, 0],
          [0, 0, 0, 1, 0, 0, 0, 0],
        ],
      },
      {
        id: 'mystic_ring',
        name: 'Mystic Ring',
        slot: 'accessory',
        rarity: 'epic',
        stats: { intelligence: 1, focus: 1 },
        element: 'dark',
        pixels: [
          [0, 0, 0, 0, 0, 0, 0, 0],
          [0, 0, 4, 4, 4, 4, 0, 0],
          [0, 4, 8, 8, 8, 8, 4, 0],
          [4, 8, 8, 8, 8, 8, 8, 4],
          [4, 8, 8, 8, 8, 8, 8, 4],
          [0, 4, 8, 8, 8, 8, 4, 0],
          [0, 0, 4, 4, 4, 4, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
        ],
      },
      {
        id: 'shadowstep_boots',
        name: 'Shadowstep Boots',
        slot: 'armor',
        rarity: 'legendary',
        stats: { dexterity: 2, vitality: 1 },
        pixels: [
          [0, 0, 0, 0, 0, 0, 0, 0],
          [0, 0, 8, 0, 0, 8, 0, 0],
          [0, 8, 8, 8, 8, 8, 8, 0],
          [0, 8, 8, 8, 8, 8, 8, 0],
          [0, 8, 0, 0, 0, 0, 8, 0],
          [0, 8, 0, 0, 0, 0, 8, 0],
          [0, 0, 8, 8, 8, 8, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
        ],
      },
    ],
  },
  {
    level: 3,
    items: [
      {
        id: 'iron_helm',
        name: 'Iron Helm',
        slot: 'armor',
        rarity: 'common',
        stats: { vitality: 1, hp: 2 },
        pixels: [
          [0, 0, 2, 2, 2, 0, 0, 0],
          [0, 2, 2, 2, 2, 2, 0, 0],
          [2, 2, 2, 2, 2, 2, 2, 0],
          [2, 2, 1, 2, 1, 2, 2, 0],
          [2, 2, 2, 2, 2, 2, 2, 0],
          [0, 2, 2, 2, 2, 2, 0, 0],
          [0, 0, 2, 2, 2, 0, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
        ],
      },
      {
        id: 'oak_staff',
        name: 'Oak Staff',
        slot: 'weapon',
        rarity: 'common',
        stats: { intelligence: 1 },
        element: 'earth',
        pixels: [
          [0, 0, 0, 7, 7, 0, 0, 0],
          [0, 0, 0, 7, 7, 0, 0, 0],
          [0, 0, 0, 1, 0, 0, 0, 0],
          [0, 0, 0, 3, 0, 0, 0, 0],
          [0, 0, 0, 3, 0, 0, 0, 0],
          [0, 0, 0, 3, 0, 0, 0, 0],
          [0, 0, 0, 3, 0, 0, 0, 0],
          [0, 0, 0, 1, 0, 0, 0, 0],
        ],
      },
      {
        id: 'spiked_gauntlets',
        name: 'Spiked Gauntlets',
        slot: 'armor',
        rarity: 'rare',
        stats: { strength: 1, vitality: 1 },
        element: 'earth',
        pixels: [
          [0, 0, 0, 0, 0, 0, 0, 0],
          [0, 5, 0, 0, 0, 0, 5, 0],
          [0, 1, 2, 2, 2, 2, 1, 0],
          [0, 2, 5, 2, 2, 5, 2, 0],
          [0, 2, 2, 2, 2, 2, 2, 0],
          [0, 2, 2, 2, 2, 2, 2, 0],
          [0, 0, 1, 2, 2, 1, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
        ],
      },
      {
        id: 'vitality_ring',
        name: 'Vitality Ring',
        slot: 'accessory',
        rarity: 'common',
        stats: { hp: 5 },
        pixels: [
          [0, 0, 0, 0, 0, 0, 0, 0],
          [0, 0, 6, 6, 6, 6, 0, 0],
          [0, 6, 6, 6, 6, 6, 6, 0],
          [0, 6, 6, 1, 1, 6, 6, 0],
          [0, 6, 6, 1, 1, 6, 6, 0],
          [0, 0, 6, 6, 6, 6, 0, 0],
          [0, 0, 0, 6, 6, 0, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
        ],
      },
      {
        id: 'might_pendant',
        name: 'Might Pendant',
        slot: 'accessory',
        rarity: 'legendary',
        stats: { strength: 2, vitality: 1 },
        pixels: [
          [0, 0, 0, 0, 0, 0, 0, 0],
          [0, 0, 0, 4, 0, 0, 0, 0],
          [0, 0, 4, 5, 4, 0, 0, 0],
          [0, 4, 5, 5, 5, 4, 0, 0],
          [0, 0, 4, 5, 4, 0, 0, 0],
          [0, 0, 0, 1, 0, 0, 0, 0],
          [0, 0, 1, 4, 1, 0, 0, 0],
          [0, 0, 0, 1, 0, 0, 0, 0],
        ],
      },
    ],
  },
  {
    level: 4,
    items: [
      {
        id: 'bronze_axe',
        name: 'Bronze Axe',
        slot: 'weapon',
        rarity: 'uncommon',
        stats: { strength: 2 },
        pixels: [
          [0, 0, 0, 2, 2, 0, 0, 0],
          [0, 0, 2, 2, 2, 0, 0, 0],
          [0, 0, 2, 2, 2, 0, 0, 0],
          [0, 0, 0, 2, 2, 0, 0, 0],
          [0, 0, 0, 3, 0, 0, 0, 0],
          [0, 0, 0, 3, 0, 0, 0, 0],
          [0, 0, 0, 3, 0, 0, 0, 0],
          [0, 0, 0, 1, 0, 0, 0, 0],
        ],
      },
      {
        id: 'swift_boots',
        name: 'Swift Boots',
        slot: 'accessory',
        rarity: 'uncommon',
        stats: { dexterity: 1, focus: 1 },
        element: 'wind',
        pixels: [
          [0, 0, 0, 0, 0, 0, 0, 0],
          [0, 0, 9, 9, 0, 9, 9, 0],
          [0, 9, 9, 9, 9, 9, 9, 0],
          [0, 9, 6, 9, 9, 6, 9, 0],
          [0, 9, 9, 9, 9, 9, 9, 0],
          [0, 9, 9, 0, 0, 9, 9, 0],
          [0, 0, 9, 9, 9, 9, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
        ],
      },
      {
        id: 'hunter_bow',
        name: 'Hunter Bow',
        slot: 'weapon',
        rarity: 'uncommon',
        stats: { dexterity: 2 },
        element: 'wind',
        pixels: [
          [0, 0, 3, 0, 0, 3, 0, 0],
          [0, 3, 0, 0, 0, 0, 3, 0],
          [3, 0, 0, 0, 0, 0, 0, 3],
          [3, 0, 0, 0, 0, 0, 0, 3],
          [3, 0, 0, 0, 0, 0, 0, 3],
          [0, 3, 0, 0, 0, 0, 3, 0],
          [0, 0, 3, 2, 2, 3, 0, 0],
          [0, 0, 0, 2, 2, 0, 0, 0],
        ],
      },
      {
        id: 'spirit_orb',
        name: 'Spirit Orb',
        slot: 'accessory',
        rarity: 'epic',
        stats: { intelligence: 2, focus: 1, hp: 2 },
        element: 'light',
        pixels: [
          [0, 0, 0, 0, 0, 0, 0, 0],
          [0, 0, 4, 4, 4, 0, 0, 0],
          [0, 4, 8, 7, 8, 4, 0, 0],
          [0, 4, 7, 4, 7, 4, 0, 0],
          [0, 4, 8, 7, 8, 4, 0, 0],
          [0, 0, 4, 4, 4, 0, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
        ],
      },
      {
        id: 'tidal_blade',
        name: 'Tidal Blade',
        slot: 'weapon',
        rarity: 'uncommon',
        stats: { dexterity: 1, strength: 1 },
        element: 'water',
        pixels: [
          [0, 0, 0, 0, 7, 0, 0, 0],
          [0, 0, 0, 7, 7, 0, 0, 0],
          [0, 0, 0, 7, 7, 0, 0, 0],
          [0, 0, 0, 2, 7, 0, 0, 0],
          [0, 0, 1, 1, 1, 0, 0, 0],
          [0, 0, 0, 7, 0, 0, 0, 0],
          [0, 0, 0, 7, 0, 0, 0, 0],
          [0, 0, 0, 1, 0, 0, 0, 0],
        ],
      },
      {
        id: 'frost_band',
        name: 'Frost Band',
        slot: 'accessory',
        rarity: 'legendary',
        stats: { intelligence: 2, focus: 1 },
        element: 'water',
        pixels: [
          [0, 0, 0, 0, 0, 0, 0, 0],
          [0, 0, 7, 7, 7, 7, 0, 0],
          [0, 7, 7, 7, 7, 7, 7, 0],
          [0, 7, 7, 2, 2, 7, 7, 0],
          [0, 7, 7, 2, 2, 7, 7, 0],
          [0, 0, 7, 7, 7, 7, 0, 0],
          [0, 0, 0, 7, 7, 0, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
        ],
      },
    ],
  },
  {
    level: 5,
    items: [
      {
        id: 'arcane_robe',
        name: 'Arcane Robe',
        slot: 'armor',
        rarity: 'uncommon',
        stats: { intelligence: 1, focus: 1 },
        pixels: [
          [0, 0, 0, 0, 0, 0, 0, 0],
          [0, 7, 7, 0, 0, 7, 7, 0],
          [0, 7, 7, 7, 7, 7, 7, 0],
          [0, 7, 8, 7, 7, 8, 7, 0],
          [0, 7, 7, 7, 7, 7, 7, 0],
          [0, 7, 7, 7, 7, 7, 7, 0],
          [0, 0, 7, 7, 7, 7, 0, 0],
          [0, 0, 0, 7, 7, 0, 0, 0],
        ],
      },
      {
        id: 'guardian_shield',
        name: 'Guardian Shield',
        slot: 'armor',
        rarity: 'uncommon',
        stats: { vitality: 1, hp: 3 },
        element: 'earth',
        pixels: [
          [0, 0, 2, 2, 2, 0, 0, 0],
          [0, 2, 2, 4, 2, 2, 0, 0],
          [2, 2, 4, 4, 4, 2, 2, 0],
          [2, 4, 4, 4, 4, 4, 2, 0],
          [2, 2, 4, 4, 4, 2, 2, 0],
          [0, 2, 2, 4, 2, 2, 0, 0],
          [0, 0, 2, 2, 2, 0, 0, 0],
          [0, 0, 0, 2, 0, 0, 0, 0],
        ],
      },
      {
        id: 'ember_blade',
        name: 'Ember Blade',
        slot: 'weapon',
        rarity: 'rare',
        stats: { strength: 3 },
        element: 'fire',
        pixels: [
          [0, 0, 0, 4, 0, 0, 0, 0],
          [0, 0, 0, 5, 0, 0, 0, 0],
          [0, 0, 0, 5, 0, 0, 0, 0],
          [0, 0, 0, 5, 0, 0, 0, 0],
          [0, 0, 1, 1, 1, 0, 0, 0],
          [0, 0, 0, 3, 0, 0, 0, 0],
          [0, 0, 0, 3, 0, 0, 0, 0],
          [0, 0, 0, 1, 0, 0, 0, 0],
        ],
      },
      {
        id: 'reinforced_vest',
        name: 'Reinforced Vest',
        slot: 'armor',
        rarity: 'common',
        stats: { vitality: 1, hp: 5 },
        pixels: [
          [0, 0, 0, 0, 0, 0, 0, 0],
          [0, 2, 2, 0, 0, 2, 2, 0],
          [0, 2, 2, 2, 2, 2, 2, 0],
          [0, 2, 2, 2, 2, 2, 2, 0],
          [0, 2, 2, 2, 2, 2, 2, 0],
          [0, 0, 2, 2, 2, 2, 0, 0],
          [0, 0, 0, 2, 2, 0, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
        ],
      },
      {
        id: 'thunder_bow',
        name: 'Thunder Bow',
        slot: 'weapon',
        rarity: 'legendary',
        stats: { dexterity: 5 },
        element: 'wind',
        pixels: [
          [0, 0, 4, 0, 0, 4, 0, 0],
          [0, 4, 7, 0, 0, 7, 4, 0],
          [4, 7, 0, 0, 0, 0, 7, 4],
          [4, 7, 0, 0, 0, 0, 7, 4],
          [4, 7, 0, 0, 0, 0, 7, 4],
          [0, 4, 7, 0, 0, 7, 4, 0],
          [0, 0, 4, 2, 2, 4, 0, 0],
          [0, 0, 0, 2, 2, 0, 0, 0],
        ],
      },
    ],
  },
  {
    level: 6,
    items: [
      {
        id: 'mana_ring',
        name: 'Mana Ring',
        slot: 'accessory',
        rarity: 'uncommon',
        stats: { intelligence: 2 },
        pixels: [
          [0, 0, 0, 4, 4, 0, 0, 0],
          [0, 0, 4, 7, 7, 4, 0, 0],
          [0, 4, 7, 7, 7, 7, 4, 0],
          [0, 4, 7, 7, 7, 7, 4, 0],
          [0, 0, 4, 7, 7, 4, 0, 0],
          [0, 0, 0, 4, 4, 0, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
        ],
      },
      {
        id: 'storm_amulet',
        name: 'Storm Amulet',
        slot: 'accessory',
        rarity: 'rare',
        stats: { focus: 2, intelligence: 1 },
        element: 'wind',
        pixels: [
          [0, 0, 0, 4, 4, 0, 0, 0],
          [0, 0, 4, 7, 7, 4, 0, 0],
          [0, 4, 7, 7, 7, 7, 4, 0],
          [0, 4, 7, 7, 7, 7, 4, 0],
          [0, 0, 4, 7, 7, 4, 0, 0],
          [0, 0, 0, 4, 4, 0, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
        ],
      },
      {
        id: 'battle_axe',
        name: 'Battle Axe',
        slot: 'weapon',
        rarity: 'common',
        stats: { strength: 2 },
        pixels: [
          [0, 0, 0, 2, 2, 0, 0, 0],
          [0, 0, 2, 2, 2, 0, 0, 0],
          [0, 0, 2, 2, 2, 0, 0, 0],
          [0, 0, 0, 2, 2, 0, 0, 0],
          [0, 0, 0, 1, 0, 0, 0, 0],
          [0, 0, 0, 1, 0, 0, 0, 0],
          [0, 0, 0, 1, 0, 0, 0, 0],
          [0, 0, 0, 1, 0, 0, 0, 0],
        ],
      },
      {
        id: 'aqua_shield',
        name: 'Aqua Shield',
        slot: 'armor',
        rarity: 'rare',
        stats: { vitality: 2, hp: 3 },
        element: 'water',
        pixels: [
          [0, 0, 7, 7, 7, 0, 0, 0],
          [0, 7, 7, 7, 7, 7, 0, 0],
          [7, 7, 1, 7, 1, 7, 7, 0],
          [7, 7, 7, 7, 7, 7, 7, 0],
          [7, 7, 7, 7, 7, 7, 7, 0],
          [0, 7, 7, 7, 7, 7, 0, 0],
          [0, 0, 7, 7, 7, 0, 0, 0],
          [0, 0, 0, 7, 0, 0, 0, 0],
        ],
      },
    ],
  },
  {
    level: 7,
    items: [
      {
        id: 'dragon_blade',
        name: 'Dragon Blade',
        slot: 'weapon',
        rarity: 'legendary',
        stats: { strength: 4 },
        pixels: [
          [0, 0, 0, 4, 0, 0, 0, 0],
          [0, 0, 0, 4, 5, 0, 0, 0],
          [0, 0, 0, 5, 4, 0, 0, 0],
          [0, 0, 0, 5, 0, 0, 0, 0],
          [0, 0, 1, 1, 1, 0, 0, 0],
          [0, 0, 0, 4, 0, 0, 0, 0],
          [0, 0, 0, 4, 0, 0, 0, 0],
          [0, 0, 0, 1, 0, 0, 0, 0],
        ],
      },
      {
        id: 'shadow_cloak',
        name: 'Shadow Cloak',
        slot: 'armor',
        rarity: 'rare',
        stats: { dexterity: 1, luck: 2 },
        element: 'dark',
        pixels: [
          [0, 0, 0, 8, 8, 0, 0, 0],
          [0, 0, 8, 8, 8, 8, 0, 0],
          [0, 8, 8, 1, 1, 8, 8, 0],
          [0, 8, 8, 8, 8, 8, 8, 0],
          [0, 8, 8, 8, 8, 8, 8, 0],
          [0, 0, 8, 8, 8, 8, 0, 0],
          [0, 0, 8, 8, 8, 8, 0, 0],
          [0, 0, 0, 8, 8, 0, 0, 0],
        ],
      },
      {
        id: 'golem_plate',
        name: 'Golem Plate',
        slot: 'armor',
        rarity: 'rare',
        stats: { vitality: 2, hp: 4 },
        element: 'earth',
        pixels: [
          [0, 2, 2, 2, 2, 2, 2, 0],
          [2, 2, 2, 4, 4, 2, 2, 2],
          [2, 2, 2, 2, 2, 2, 2, 2],
          [2, 2, 2, 2, 2, 2, 2, 2],
          [2, 2, 2, 2, 2, 2, 2, 2],
          [0, 2, 2, 2, 2, 2, 2, 0],
          [0, 0, 2, 2, 2, 2, 0, 0],
          [0, 0, 0, 2, 2, 0, 0, 0],
        ],
      },
      {
        id: 'silver_ring',
        name: 'Silver Ring',
        slot: 'accessory',
        rarity: 'common',
        stats: { luck: 2 },
        pixels: [
          [0, 0, 0, 0, 0, 0, 0, 0],
          [0, 0, 2, 2, 2, 2, 0, 0],
          [0, 2, 2, 2, 2, 2, 2, 0],
          [0, 2, 2, 1, 1, 2, 2, 0],
          [0, 2, 2, 1, 1, 2, 2, 0],
          [0, 0, 2, 2, 2, 2, 0, 0],
          [0, 0, 0, 2, 2, 0, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
        ],
      },
      {
        id: 'wand_of_storms',
        name: 'Wand of Storms',
        slot: 'weapon',
        rarity: 'epic',
        stats: { intelligence: 3, dexterity: 1 },
        element: 'wind',
        pixels: [
          [0, 0, 0, 4, 7, 0, 0, 0],
          [0, 0, 0, 4, 7, 0, 0, 0],
          [0, 0, 0, 1, 4, 0, 0, 0],
          [0, 0, 0, 3, 0, 0, 0, 0],
          [0, 0, 0, 3, 0, 0, 0, 0],
          [0, 0, 0, 3, 0, 0, 0, 0],
          [0, 0, 0, 1, 0, 0, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
        ],
      },
      {
        id: 'life_amulet',
        name: 'Life Amulet',
        slot: 'accessory',
        rarity: 'rare',
        stats: { hp: 10, vitality: 1 },
        pixels: [
          [0, 0, 0, 0, 0, 0, 0, 0],
          [0, 0, 6, 6, 6, 6, 0, 0],
          [0, 6, 6, 6, 6, 6, 6, 0],
          [0, 6, 6, 6, 6, 6, 6, 0],
          [0, 6, 6, 6, 6, 6, 6, 0],
          [0, 0, 6, 6, 6, 6, 0, 0],
          [0, 0, 0, 4, 4, 0, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
        ],
      },
    ],
  },
  {
    level: 8,
    items: [
      {
        id: 'sun_spear',
        name: 'Sun Spear',
        slot: 'weapon',
        rarity: 'rare',
        stats: { strength: 2, focus: 1 },
        element: 'light',
        pixels: [
          [0, 0, 0, 4, 0, 0, 0, 0],
          [0, 0, 0, 4, 0, 0, 0, 0],
          [0, 0, 0, 4, 0, 0, 0, 0],
          [0, 0, 0, 4, 0, 0, 0, 0],
          [0, 0, 1, 1, 1, 0, 0, 0],
          [0, 0, 0, 3, 0, 0, 0, 0],
          [0, 0, 0, 3, 0, 0, 0, 0],
          [0, 0, 0, 1, 0, 0, 0, 0],
        ],
      },
      {
        id: 'celestial_robe',
        name: 'Celestial Robe',
        slot: 'armor',
        rarity: 'rare',
        stats: { intelligence: 2, focus: 1 },
        element: 'light',
        pixels: [
          [0, 0, 0, 0, 0, 0, 0, 0],
          [0, 7, 7, 0, 0, 7, 7, 0],
          [0, 7, 4, 7, 7, 4, 7, 0],
          [0, 7, 7, 7, 7, 7, 7, 0],
          [0, 7, 7, 7, 7, 7, 7, 0],
          [0, 7, 4, 7, 7, 4, 7, 0],
          [0, 0, 7, 7, 7, 7, 0, 0],
          [0, 0, 0, 7, 7, 0, 0, 0],
        ],
      },
      {
        id: 'dusk_blade',
        name: 'Dusk Blade',
        slot: 'weapon',
        rarity: 'rare',
        stats: { dexterity: 2, strength: 1 },
        element: 'dark',
        pixels: [
          [0, 0, 0, 0, 8, 0, 0, 0],
          [0, 0, 0, 8, 8, 0, 0, 0],
          [0, 0, 0, 8, 8, 0, 0, 0],
          [0, 0, 0, 8, 2, 0, 0, 0],
          [0, 0, 1, 1, 1, 0, 0, 0],
          [0, 0, 0, 8, 0, 0, 0, 0],
          [0, 0, 0, 8, 0, 0, 0, 0],
          [0, 0, 0, 1, 0, 0, 0, 0],
        ],
      },
      {
        id: 'eternal_crown',
        name: 'Eternal Crown',
        slot: 'accessory',
        rarity: 'legendary',
        stats: { intelligence: 2, focus: 2, luck: 2 },
        element: 'light',
        pixels: [
          [0, 4, 0, 4, 0, 4, 0, 0],
          [0, 4, 7, 4, 7, 4, 0, 0],
          [0, 4, 4, 4, 4, 4, 0, 0],
          [0, 0, 4, 4, 4, 4, 0, 0],
          [0, 0, 4, 4, 4, 4, 0, 0],
          [0, 0, 0, 4, 4, 0, 0, 0],
          [0, 0, 0, 4, 4, 0, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
        ],
      },
      {
        id: 'tsunami_orb',
        name: 'Tsunami Orb',
        slot: 'accessory',
        rarity: 'epic',
        stats: { intelligence: 2, focus: 1, dexterity: 1 },
        element: 'water',
        pixels: [
          [0, 0, 0, 4, 4, 0, 0, 0],
          [0, 0, 4, 7, 7, 4, 0, 0],
          [0, 4, 7, 7, 7, 7, 4, 0],
          [0, 4, 7, 7, 7, 7, 4, 0],
          [0, 4, 7, 7, 7, 7, 4, 0],
          [0, 0, 4, 7, 7, 4, 0, 0],
          [0, 0, 0, 4, 4, 0, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
        ],
      },
      {
        id: 'shadow_boots',
        name: 'Shadow Boots',
        slot: 'armor',
        rarity: 'uncommon',
        stats: { dexterity: 2, luck: 1 },
        element: 'dark',
        pixels: [
          [0, 0, 0, 0, 0, 0, 0, 0],
          [0, 0, 8, 0, 0, 8, 0, 0],
          [0, 8, 8, 8, 8, 8, 8, 0],
          [0, 8, 8, 8, 8, 8, 8, 0],
          [0, 8, 0, 0, 0, 0, 8, 0],
          [0, 8, 0, 0, 0, 0, 8, 0],
          [0, 0, 8, 8, 8, 8, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
        ],
      },
    ],
  },
  {
    level: 9,
    items: [
      {
        id: 'phoenix_talisman',
        name: 'Phoenix Talisman',
        slot: 'accessory',
        rarity: 'epic',
        stats: { luck: 3, hp: 3 },
        element: 'fire',
        pixels: [
          [0, 0, 0, 5, 0, 0, 0, 0],
          [0, 0, 5, 5, 5, 0, 0, 0],
          [0, 5, 5, 4, 5, 5, 0, 0],
          [0, 5, 4, 4, 4, 5, 0, 0],
          [0, 0, 5, 4, 5, 0, 0, 0],
          [0, 0, 0, 4, 0, 0, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
        ],
      },
      {
        id: 'phoenix_amulet',
        name: 'Phoenix Amulet',
        slot: 'accessory',
        rarity: 'legendary',
        stats: { strength: 3, vitality: 3, dexterity: 3, luck: 3, intelligence: 3, focus: 3 },
        pixels: [
          [0, 0, 0, 4, 0, 0, 0, 0],
          [0, 0, 5, 4, 5, 0, 0, 0],
          [0, 5, 4, 4, 4, 5, 0, 0],
          [0, 5, 5, 4, 5, 5, 0, 0],
          [0, 0, 5, 4, 5, 0, 0, 0],
          [0, 0, 0, 4, 0, 0, 0, 0],
          [0, 0, 4, 4, 4, 0, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
        ],
      },
      {
        id: 'titan_helm',
        name: 'Titan Helm',
        slot: 'armor',
        rarity: 'rare',
        stats: { vitality: 2, hp: 5 },
        element: 'earth',
        pixels: [
          [0, 0, 4, 4, 4, 0, 0, 0],
          [0, 4, 2, 2, 2, 4, 0, 0],
          [4, 2, 2, 2, 2, 2, 4, 0],
          [4, 2, 2, 1, 2, 2, 4, 0],
          [4, 2, 2, 2, 2, 2, 4, 0],
          [0, 4, 2, 2, 2, 4, 0, 0],
          [0, 0, 4, 2, 4, 0, 0, 0],
          [0, 0, 0, 4, 0, 0, 0, 0],
        ],
      },
      {
        id: 'flame_gauntlets',
        name: 'Flame Gauntlets',
        slot: 'armor',
        rarity: 'uncommon',
        stats: { strength: 2, vitality: 1 },
        element: 'fire',
        pixels: [
          [0, 0, 0, 0, 0, 0, 0, 0],
          [0, 5, 0, 0, 0, 0, 5, 0],
          [0, 1, 5, 5, 5, 5, 1, 0],
          [0, 5, 4, 5, 5, 4, 5, 0],
          [0, 5, 5, 5, 5, 5, 5, 0],
          [0, 5, 5, 5, 5, 5, 5, 0],
          [0, 0, 1, 5, 5, 1, 0, 0],
          [0, 0, 0, 0, 0, 0, 0, 0],
        ],
      },
    ],
  },
  {
    level: 10,
    items: [
      {
        id: 'voidreaper',
        name: 'Voidreaper',
        slot: 'weapon',
        rarity: 'epic',
        stats: { strength: 4, dexterity: 1 },
        element: 'dark',
        pixels: [
          [0, 0, 8, 8, 0, 0, 0, 0],
          [0, 8, 8, 2, 0, 0, 0, 0],
          [0, 0, 2, 2, 0, 0, 0, 0],
          [0, 0, 2, 2, 0, 0, 0, 0],
          [0, 0, 1, 1, 1, 0, 0, 0],
          [0, 0, 0, 3, 0, 0, 0, 0],
          [0, 0, 0, 3, 0, 0, 0, 0],
          [0, 0, 0, 1, 0, 0, 0, 0],
        ],
      },
      {
        id: 'doom_scythe',
        name: 'Doom Scythe',
        slot: 'weapon',
        rarity: 'legendary',
        stats: { strength: 4, dexterity: 2, hp: 5 },
        element: 'dark',
        pixels: [
          [0, 0, 8, 8, 0, 0, 0, 0],
          [0, 8, 8, 5, 8, 0, 0, 0],
          [8, 8, 5, 5, 8, 0, 0, 0],
          [0, 0, 8, 8, 8, 0, 0, 0],
          [0, 0, 1, 1, 1, 0, 0, 0],
          [0, 0, 0, 8, 0, 0, 0, 0],
          [0, 0, 0, 8, 0, 0, 0, 0],
          [0, 0, 0, 1, 0, 0, 0, 0],
        ],
      },
      {
        id: 'aegis_plate',
        name: 'Aegis Plate',
        slot: 'armor',
        rarity: 'epic',
        stats: { vitality: 3, hp: 8, focus: 1 },
        element: 'light',
        pixels: [
          [0, 4, 4, 4, 4, 4, 4, 0],
          [4, 4, 7, 4, 4, 7, 4, 4],
          [4, 4, 4, 4, 4, 4, 4, 4],
          [4, 4, 4, 4, 4, 4, 4, 4],
          [4, 4, 4, 4, 4, 4, 4, 4],
          [0, 4, 4, 4, 4, 4, 4, 0],
          [0, 0, 4, 4, 4, 4, 0, 0],
          [0, 0, 0, 4, 4, 0, 0, 0],
        ],
      },
      {
        id: 'frost_guard',
        name: 'Frostguard',
        slot: 'armor',
        rarity: 'rare',
        stats: { vitality: 2, hp: 4 },
        element: 'water',
        pixels: [
          [0, 0, 0, 0, 0, 0, 0, 0],
          [0, 7, 7, 0, 0, 7, 7, 0],
          [7, 7, 2, 7, 7, 2, 7, 7],
          [7, 7, 7, 7, 7, 7, 7, 7],
          [7, 7, 2, 7, 7, 2, 7, 7],
          [0, 7, 7, 7, 7, 7, 7, 0],
          [0, 0, 7, 7, 7, 7, 0, 0],
          [0, 0, 0, 7, 7, 0, 0, 0],
        ],
      },
      {
        id: 'cinder_blade',
        name: 'Cinder Blade',
        slot: 'weapon',
        rarity: 'epic',
        stats: { strength: 3, dexterity: 1 },
        element: 'fire',
        pixels: [
          [0, 0, 0, 0, 5, 0, 0, 0],
          [0, 0, 0, 5, 4, 5, 0, 0],
          [0, 0, 0, 5, 5, 4, 0, 0],
          [0, 0, 5, 5, 4, 0, 0, 0],
          [0, 0, 1, 1, 1, 0, 0, 0],
          [0, 0, 0, 9, 0, 0, 0, 0],
          [0, 0, 0, 9, 0, 0, 0, 0],
          [0, 0, 0, 1, 0, 0, 0, 0],
        ],
      },
    ],
  },
  { level: 11, items: [
    { id: 'iron_rapier', name: 'Iron Rapier', slot: 'weapon', rarity: 'common', stats: { strength: 2 }, pixels: [
      [0,0,0,0,2,0,0,0],[0,0,0,0,2,0,0,0],[0,0,0,0,2,0,0,0],[0,0,0,0,2,0,0,0],
      [0,0,0,1,1,1,0,0],[0,0,0,0,2,0,0,0],[0,0,0,0,2,0,0,0],[0,0,0,0,1,0,0,0],
    ]},
    { id: 'studded_vest', name: 'Studded Vest', slot: 'armor', rarity: 'uncommon', stats: { vitality: 1, hp: 5 }, pixels: [
      [0,0,0,0,0,0,0,0],[0,9,9,0,0,9,9,0],[9,9,9,9,9,9,9,9],[9,4,9,9,9,9,4,9],
      [9,9,9,9,9,9,9,9],[0,9,9,9,9,9,9,0],[0,0,9,9,9,9,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'moonstone_ring', name: 'Moonstone Ring', slot: 'accessory', rarity: 'rare', stats: { focus: 2, intelligence: 1 }, element: 'light', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,4,4,0,0,0],[0,0,4,7,7,4,0,0],[0,4,7,1,1,7,4,0],
      [0,4,7,7,7,7,4,0],[0,0,4,7,7,4,0,0],[0,0,0,4,4,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'flamberge', name: 'Flamberge', slot: 'weapon', rarity: 'epic', stats: { strength: 3, dexterity: 2 }, element: 'fire', pixels: [
      [0,0,0,5,0,0,0,0],[0,0,5,4,5,0,0,0],[0,0,0,5,5,0,0,0],[0,0,5,5,0,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,9,0,0,0,0],[0,0,0,9,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'mithril_coat', name: 'Mithril Coat', slot: 'armor', rarity: 'legendary', stats: { vitality: 3, hp: 10, dexterity: 1 }, element: 'light', pixels: [
      [0,0,0,0,0,0,0,0],[0,2,2,0,0,2,2,0],[2,2,7,2,2,7,2,2],[2,2,2,2,2,2,2,2],
      [2,2,2,2,2,2,2,2],[0,2,2,2,2,2,2,0],[0,0,2,2,2,2,0,0],[0,0,0,2,2,0,0,0],
    ]},
  ]},
  { level: 12, items: [
    { id: 'iron_cuirass', name: 'Iron Cuirass', slot: 'armor', rarity: 'common', stats: { vitality: 1, hp: 5 }, pixels: [
      [0,0,0,0,0,0,0,0],[0,0,2,2,2,2,0,0],[0,2,2,2,2,2,2,0],[2,2,2,2,2,2,2,2],
      [2,2,2,1,1,2,2,2],[0,2,2,2,2,2,2,0],[0,0,2,2,2,2,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'opal_pendant', name: 'Opal Pendant', slot: 'accessory', rarity: 'uncommon', stats: { intelligence: 2 }, element: 'light', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,4,0,0,0,0],[0,0,4,7,4,0,0,0],[0,4,7,7,7,4,0,0],
      [0,0,4,7,4,0,0,0],[0,0,0,4,0,0,0,0],[0,0,0,1,0,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'war_scythe', name: 'War Scythe', slot: 'weapon', rarity: 'rare', stats: { strength: 3, dexterity: 1 }, element: 'wind', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,0,0,2,2,0],[0,0,0,0,2,2,0,0],[0,0,0,2,2,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,3,0,0,0,0],[0,0,0,3,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'obsidian_idol', name: 'Obsidian Idol', slot: 'accessory', rarity: 'epic', stats: { luck: 3, focus: 2, hp: 5 }, element: 'dark', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,8,0,0,0,0],[0,0,8,8,8,0,0,0],[0,8,8,4,8,8,0,0],
      [0,8,8,8,8,8,0,0],[0,0,8,8,8,0,0,0],[0,0,0,8,0,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'inferno_brand', name: 'Inferno Brand', slot: 'weapon', rarity: 'legendary', stats: { strength: 5, dexterity: 3 }, element: 'fire', pixels: [
      [0,0,0,0,4,5,0,0],[0,0,0,4,5,0,0,0],[0,0,0,5,4,0,0,0],[0,0,0,5,5,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,9,0,0,0,0],[0,0,0,9,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
  ]},
  { level: 13, items: [
// ── Armes (slot: weapon) ──
    {
      id: 'iron_club',
      name: 'Iron Club',
      slot: 'weapon',
      rarity: 'common',
      stats: { strength: 2 },
      pixels: [
        [0,0,0,0,0,0,0,0],
        [0,0,0,1,0,0,0,0],
        [0,0,1,2,1,0,0,0],
        [0,1,2,2,2,1,0,0],
        [1,2,2,2,2,2,1,0],
        [0,1,2,2,2,1,0,0],
        [0,0,1,2,1,0,0,0],
        [0,0,0,1,0,0,0,0],
      ],
    },
    {
      id: 'frost_fern_wand',
      name: 'Frost Fern Wand',
      slot: 'weapon',
      rarity: 'uncommon',
      stats: { strength: 3 },
      element: 'water',
      pixels: [
        [0,0,0,0,2,0,0,0],
        [0,0,0,2,2,2,0,0],
        [0,0,2,7,7,2,0,0],
        [0,2,7,7,7,7,2,0],
        [0,2,7,4,7,7,2,0],
        [0,2,7,7,7,7,2,0],
        [0,0,2,7,7,2,0,0],
        [0,0,0,0,2,0,0,0],
      ],
    },
    {
      id: 'emberfall_katana',
      name: 'Emberfall Katana',
      slot: 'weapon',
      rarity: 'rare',
      stats: { strength: 5 },
      element: 'fire',
      pixels: [
        [0,0,0,0,7,0,0,0],
        [0,0,0,7,7,7,0,0],
        [0,0,7,4,7,0,0,0],
        [0,0,4,7,4,0,0,0],
        [0,7,4,4,7,7,0,0],
        [7,4,7,7,7,4,7,0],
        [0,4,4,7,4,4,0,0],
        [0,0,0,0,0,0,0,0],
      ],
    },
    // ── Armures (slot: armor) ──
    {
      id: 'briarmail_vest',
      name: 'Briarmail Vest',
      slot: 'armor',
      rarity: 'uncommon',
      stats: { strength: 3, hp: 2 },
      pixels: [
        [0,0,0,0,0,0,0,0],
        [2,1,2,1,2,1,2,0],
        [2,4,2,4,2,4,2,4],
        [2,2,2,2,2,2,2,2],
        [2,2,2,2,2,2,2,2],
        [0,2,2,4,4,2,2,0],
        [0,0,2,2,2,2,0,0],
        [0,0,0,0,0,0,0,0],
      ],
    },
    {
      id: 'stone_scale_plate',
      name: 'Stone Scale Plate',
      slot: 'armor',
      rarity: 'rare',
      stats: { strength: 6 },
      element: 'earth',
      pixels: [
        [0,0,0,0,0,0,0,0],
        [2,2,2,2,2,2,2,0],
        [2,3,3,3,3,3,2,0],
        [2,3,3,3,3,3,2,0],
        [2,4,4,4,4,4,2,0],
        [2,4,4,4,4,4,2,0],
        [0,2,2,2,2,2,0,0],
        [0,0,0,0,0,0,0,0],
      ],
    },
    // ── Accessoires (slot: accessory) ──
    {
      id: 'raven_eye',
      name: 'Raven Eye',
      slot: 'accessory',
      rarity: 'uncommon',
      stats: { strength: 1 },
      pixels: [
        [0,0,0,1,1,0,0,0],
        [0,0,1,2,2,1,0,0],
        [0,1,2,7,7,2,1,0],
        [0,1,2,8,8,2,1,0],
        [0,0,1,2,2,1,0,0],
        [0,0,0,1,1,0,0,0],
        [0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0],
      ],
    },
    {
      id: 'amber_heart',
      name: 'Amber Heart',
      slot: 'accessory',
      rarity: 'rare',
      stats: { strength: 1, hp: 3 },
      element: 'light',
      pixels: [
        [0,0,0,0,0,0,0,0],
        [0,0,0,4,4,0,0,0],
        [0,0,4,7,7,4,0,0],
        [0,4,7,8,8,7,4,0],
        [0,4,7,7,4,7,4,0],
        [0,0,4,7,7,4,0,0],
        [0,0,0,4,4,0,0,0],
        [0,0,0,0,0,0,0,0],
      ],
    },
    { id: 'spiked_club', name: 'Spiked Club', slot: 'weapon', rarity: 'common', stats: { strength: 3 }, pixels: [
      [0,0,0,3,3,0,0,0],[0,0,3,3,3,3,0,0],[0,0,0,3,3,0,0,0],[0,0,0,3,3,0,0,0],
      [0,0,1,3,3,1,0,0],[0,0,0,3,0,0,0,0],[0,0,0,3,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'scale_mail', name: 'Scale Mail', slot: 'armor', rarity: 'uncommon', stats: { vitality: 2, hp: 3 }, pixels: [
      [0,0,0,0,0,0,0,0],[0,2,0,2,2,0,2,0],[2,2,2,2,2,2,2,2],[2,0,2,2,2,2,0,2],
      [2,2,2,2,2,2,2,2],[0,2,2,2,2,2,2,0],[0,0,2,2,2,2,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'amber_bead', name: 'Amber Bead', slot: 'accessory', rarity: 'rare', stats: { luck: 3, focus: 1 }, element: 'earth', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,4,0,0,0,0],[0,0,4,4,4,0,0,0],[0,4,4,4,4,4,0,0],
      [0,0,4,4,4,0,0,0],[0,0,0,4,0,0,0,0],[0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'frostbrand', name: 'Frostbrand', slot: 'weapon', rarity: 'epic', stats: { dexterity: 4, intelligence: 2 }, element: 'water', pixels: [
      [0,0,0,0,7,0,0,0],[0,0,0,7,7,0,0,0],[0,0,7,7,7,0,0,0],[0,0,0,7,7,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,7,0,0,0,0],[0,0,0,7,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'demon_hide', name: 'Demon Hide', slot: 'armor', rarity: 'legendary', stats: { vitality: 4, strength: 2, hp: 8 }, element: 'dark', pixels: [
      [0,0,0,0,0,0,0,0],[0,5,5,0,0,5,5,0],[5,5,8,5,5,8,5,5],[5,5,5,5,5,5,5,5],
      [5,5,5,5,5,5,5,5],[0,5,8,5,5,8,5,0],[0,0,5,5,5,5,0,0],[0,0,0,5,5,0,0,0],
    ]},
  ]},
  { level: 14, items: [
    { id: 'copper_band', name: 'Copper Band', slot: 'accessory', rarity: 'common', stats: { luck: 2 }, pixels: [
      [0,0,0,0,0,0,0,0],[0,0,9,9,9,9,0,0],[0,9,9,9,9,9,9,0],[0,9,9,1,1,9,9,0],
      [0,9,9,1,1,9,9,0],[0,0,9,9,9,9,0,0],[0,0,0,9,9,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'curved_scimitar', name: 'Curved Scimitar', slot: 'weapon', rarity: 'uncommon', stats: { dexterity: 2, strength: 1 }, pixels: [
      [0,0,0,0,2,0,0,0],[0,0,0,2,2,0,0,0],[0,0,2,2,0,0,0,0],[0,0,0,2,2,0,0,0],
      [0,0,0,1,1,1,0,0],[0,0,0,0,9,0,0,0],[0,0,0,0,9,0,0,0],[0,0,0,0,1,0,0,0],
    ]},
    { id: 'dragonhide_vest', name: 'Dragonhide Vest', slot: 'armor', rarity: 'rare', stats: { vitality: 3, dexterity: 1, hp: 5 }, element: 'fire', pixels: [
      [0,0,0,0,0,0,0,0],[0,6,6,0,0,6,6,0],[6,6,4,6,6,4,6,6],[6,6,6,6,6,6,6,6],
      [6,6,6,6,6,6,6,6],[0,6,6,4,4,6,6,0],[0,0,6,6,6,6,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'sapphire_orb', name: 'Sapphire Orb', slot: 'accessory', rarity: 'epic', stats: { intelligence: 4, focus: 2 }, element: 'water', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,7,7,0,0,0],[0,0,7,7,7,7,0,0],[0,7,7,7,7,7,7,0],
      [0,7,7,7,7,7,7,0],[0,0,7,7,7,7,0,0],[0,0,0,7,7,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'heavens_edge', name: 'Heaven\'s Edge', slot: 'weapon', rarity: 'legendary', stats: { strength: 5, dexterity: 2, focus: 2 }, element: 'light', pixels: [
      [0,0,0,0,4,0,0,0],[0,0,0,4,7,0,0,0],[0,0,0,4,7,0,0,0],[0,0,0,4,7,0,0,0],
      [0,0,4,4,4,4,0,0],[0,0,0,4,0,0,0,0],[0,0,0,4,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
  ]},
  { level: 15, items: [
    { id: 'linen_robe', name: 'Linen Robe', slot: 'armor', rarity: 'common', stats: { focus: 2 }, pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],[0,7,7,0,0,7,7,0],[7,7,7,7,7,7,7,7],
      [7,7,7,7,7,7,7,7],[0,7,7,7,7,7,7,0],[0,0,7,7,7,7,0,0],[0,0,0,7,7,0,0,0],
    ]},
    { id: 'iron_mace', name: 'Iron Mace', slot: 'weapon', rarity: 'uncommon', stats: { strength: 3 }, pixels: [
      [0,0,0,0,0,0,0,0],[0,0,2,2,2,0,0,0],[0,0,2,2,2,0,0,0],[0,0,2,2,2,0,0,0],
      [0,0,1,2,1,0,0,0],[0,0,0,2,0,0,0,0],[0,0,0,2,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'garnet_ring', name: 'Garnet Ring', slot: 'accessory', rarity: 'rare', stats: { luck: 2, strength: 2 }, element: 'fire', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,4,4,4,0,0,0],[0,4,5,5,5,4,0,0],[0,4,5,4,5,4,0,0],
      [0,4,5,5,5,4,0,0],[0,0,4,4,4,0,0,0],[0,0,0,4,0,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'tempest_blade', name: 'Tempest Blade', slot: 'weapon', rarity: 'epic', stats: { dexterity: 4, intelligence: 2 }, element: 'wind', pixels: [
      [0,0,0,0,7,0,0,0],[0,0,0,7,4,0,0,0],[0,0,7,4,0,0,0,0],[0,0,0,7,4,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,7,0,0,0,0],[0,0,0,7,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'titan_plate', name: 'Titan Plate', slot: 'armor', rarity: 'legendary', stats: { vitality: 5, hp: 15, strength: 2 }, element: 'earth', pixels: [
      [0,0,0,0,0,0,0,0],[0,4,4,0,0,4,4,0],[4,4,3,4,4,3,4,4],[4,4,4,4,4,4,4,4],
      [4,4,4,4,4,4,4,4],[0,4,4,4,4,4,4,0],[0,0,4,4,4,4,0,0],[0,0,0,4,4,0,0,0],
    ]},
  ]},
  { level: 16, items: [
    { id: 'short_spear', name: 'Short Spear', slot: 'weapon', rarity: 'common', stats: { dexterity: 2, strength: 1 }, pixels: [
      [0,0,0,0,2,0,0,0],[0,0,0,2,2,2,0,0],[0,0,0,0,2,0,0,0],[0,0,0,0,2,0,0,0],
      [0,0,0,1,1,1,0,0],[0,0,0,0,3,0,0,0],[0,0,0,0,3,0,0,0],[0,0,0,0,1,0,0,0],
    ]},
    { id: 'chainmail_coif', name: 'Chainmail Coif', slot: 'armor', rarity: 'uncommon', stats: { vitality: 2, hp: 5 }, pixels: [
      [0,0,0,0,0,0,0,0],[0,0,2,2,2,2,0,0],[0,2,2,2,2,2,2,0],[2,2,2,2,2,2,2,2],
      [2,2,2,0,0,2,2,2],[2,2,2,0,0,2,2,2],[0,2,2,2,2,2,2,0],[0,0,2,2,2,2,0,0],
    ]},
    { id: 'jade_amulet', name: 'Jade Amulet', slot: 'accessory', rarity: 'rare', stats: { focus: 3, intelligence: 2 }, element: 'earth', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,6,0,0,0,0],[0,0,6,6,6,0,0,0],[0,6,6,4,6,6,0,0],
      [0,0,6,6,6,0,0,0],[0,0,0,6,0,0,0,0],[0,0,0,1,0,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'void_robe', name: 'Void Robe', slot: 'armor', rarity: 'epic', stats: { intelligence: 4, focus: 2, hp: 5 }, element: 'dark', pixels: [
      [0,0,0,0,0,0,0,0],[0,8,8,0,0,8,8,0],[8,8,8,8,8,8,8,8],[8,8,8,8,8,8,8,8],
      [8,8,8,8,8,8,8,8],[0,8,8,8,8,8,8,0],[0,0,8,8,8,8,0,0],[0,0,0,8,8,0,0,0],
    ]},
    { id: 'starfall_bow', name: 'Starfall Bow', slot: 'weapon', rarity: 'legendary', stats: { dexterity: 6, intelligence: 3 }, element: 'light', pixels: [
      [0,0,4,0,0,4,0,0],[0,4,7,0,0,7,4,0],[4,7,0,0,0,0,7,4],[0,4,7,0,0,7,4,0],
      [0,0,4,0,0,4,0,0],[0,0,0,4,4,0,0,0],[0,0,0,7,7,0,0,0],[0,0,0,1,1,0,0,0],
    ]},
  ]},
  { level: 17, items: [
    { id: 'tin_charm', name: 'Tin Charm', slot: 'accessory', rarity: 'common', stats: { luck: 3 }, pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,2,0,0,0,0],[0,0,2,2,2,0,0,0],[0,2,2,2,2,2,0,0],
      [0,0,2,2,2,0,0,0],[0,0,0,2,0,0,0,0],[0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'broad_axe', name: 'Broad Axe', slot: 'weapon', rarity: 'uncommon', stats: { strength: 3 }, pixels: [
      [0,0,0,2,2,0,0,0],[0,0,2,2,2,0,0,0],[0,0,2,2,2,0,0,0],[0,0,0,2,2,0,0,0],
      [0,0,0,1,1,1,0,0],[0,0,0,0,3,0,0,0],[0,0,0,0,3,0,0,0],[0,0,0,0,1,0,0,0],
    ]},
    { id: 'bone_plate', name: 'Bone Plate', slot: 'armor', rarity: 'rare', stats: { vitality: 3, hp: 8 }, element: 'earth', pixels: [
      [0,0,0,0,0,0,0,0],[0,2,2,0,0,2,2,0],[2,2,2,2,2,2,2,2],[2,2,2,2,2,2,2,2],
      [2,2,2,2,2,2,2,2],[0,2,2,2,2,2,2,0],[0,0,2,2,2,2,0,0],[0,0,0,2,2,0,0,0],
    ]},
    { id: 'rift_crystal', name: 'Rift Crystal', slot: 'accessory', rarity: 'epic', stats: { focus: 4, intelligence: 3 }, element: 'dark', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,8,0,0,0,0],[0,0,8,8,8,0,0,0],[0,8,8,8,8,8,0,0],
      [0,0,8,8,8,0,0,0],[0,0,0,8,8,0,0,0],[0,0,0,0,8,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'soulreaper', name: 'Soulreaper', slot: 'weapon', rarity: 'legendary', stats: { strength: 6, dexterity: 3, hp: 10 }, element: 'dark', pixels: [
      [0,0,8,8,0,0,0,0],[0,8,8,5,8,0,0,0],[8,8,5,5,8,0,0,0],[0,0,8,8,8,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,8,0,0,0,0],[0,0,0,8,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
  ]},
  { level: 18, items: [
    { id: 'iron_knuckles', name: 'Iron Knuckles', slot: 'weapon', rarity: 'common', stats: { strength: 3 }, pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],[0,2,2,0,0,2,2,0],[0,2,2,2,2,2,2,0],
      [0,0,1,2,2,1,0,0],[0,0,0,2,2,0,0,0],[0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'brigandine', name: 'Brigandine', slot: 'armor', rarity: 'uncommon', stats: { vitality: 3, hp: 5 }, pixels: [
      [0,0,0,0,0,0,0,0],[0,2,2,0,0,2,2,0],[2,2,9,2,2,9,2,2],[2,2,2,2,2,2,2,2],
      [2,2,2,2,2,2,2,2],[0,2,2,9,9,2,2,0],[0,0,2,2,2,2,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'ruby_ring', name: 'Ruby Ring', slot: 'accessory', rarity: 'rare', stats: { luck: 3, strength: 2 }, element: 'fire', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,4,4,4,0,0,0],[0,4,5,5,5,4,0,0],[0,4,5,5,5,4,0,0],
      [0,4,5,5,5,4,0,0],[0,0,4,4,4,0,0,0],[0,0,0,4,0,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'sage_robe', name: 'Sage Robe', slot: 'armor', rarity: 'epic', stats: { intelligence: 5, focus: 3 }, element: 'water', pixels: [
      [0,0,0,0,0,0,0,0],[0,7,7,0,0,7,7,0],[7,7,7,7,7,7,7,7],[7,7,7,7,7,7,7,7],
      [7,7,4,7,7,4,7,7],[0,7,7,7,7,7,7,0],[0,0,7,7,7,7,0,0],[0,0,0,7,7,0,0,0],
    ]},
    { id: 'worldsplitter', name: 'Worldsplitter', slot: 'weapon', rarity: 'legendary', stats: { strength: 7, vitality: 3, hp: 10 }, element: 'earth', pixels: [
      [0,0,0,0,4,0,0,0],[0,0,0,4,3,0,0,0],[0,0,4,3,4,0,0,0],[0,0,0,4,3,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,4,0,0,0,0],[0,0,0,4,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
  ]},
  { level: 19, items: [
    { id: 'iron_greaves', name: 'Iron Greaves', slot: 'armor', rarity: 'common', stats: { vitality: 2, hp: 8 }, pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],[0,0,2,2,2,2,0,0],[0,2,2,2,2,2,2,0],
      [0,2,2,0,0,2,2,0],[0,2,2,0,0,2,2,0],[0,0,2,2,2,2,0,0],[0,0,0,2,2,0,0,0],
    ]},
    { id: 'pearl_necklace', name: 'Pearl Necklace', slot: 'accessory', rarity: 'uncommon', stats: { focus: 3 }, element: 'water', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],[0,0,2,0,0,2,0,0],[0,2,2,0,0,2,2,0],
      [2,2,0,0,0,0,2,2],[0,2,0,0,0,0,2,0],[0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'glaive', name: 'Glaive', slot: 'weapon', rarity: 'rare', stats: { dexterity: 4, strength: 2 }, element: 'wind', pixels: [
      [0,0,0,0,0,2,2,0],[0,0,0,0,2,2,2,0],[0,0,0,2,2,0,0,0],[0,0,0,0,2,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,3,0,0,0,0],[0,0,0,3,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'pyrite_orb', name: 'Pyrite Orb', slot: 'accessory', rarity: 'epic', stats: { luck: 5, focus: 2, hp: 5 }, element: 'fire', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,4,4,0,0,0],[0,0,4,4,4,4,0,0],[0,4,4,4,4,4,4,0],
      [0,4,4,4,4,4,4,0],[0,0,4,4,4,4,0,0],[0,0,0,4,4,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'celestial_mantle', name: 'Celestial Mantle', slot: 'armor', rarity: 'legendary', stats: { intelligence: 6, focus: 4, hp: 10 }, element: 'light', pixels: [
      [0,0,0,0,0,0,0,0],[0,4,7,0,0,7,4,0],[7,7,7,7,7,7,7,7],[7,7,7,7,7,7,7,7],
      [7,7,7,7,7,7,7,7],[0,7,7,4,4,7,7,0],[0,0,7,7,7,7,0,0],[0,0,0,7,7,0,0,0],
    ]},
  ]},
  { level: 20, items: [
    { id: 'volcanic_hammer', name: 'Volcanic Hammer', slot: 'weapon', rarity: 'rare', stats: { strength: 3, vitality: 2 }, element: 'fire', pixels: [
      [0,0,1,11,11,1,0,0],[0,1,11,12,13,11,1,0],[1,11,11,11,11,12,11,1],[0,1,11,10,10,11,1,0],
      [0,0,1,1,1,1,0,0],[0,0,0,10,12,0,0,0],[0,0,0,10,12,0,0,0],[0,0,0,1,1,0,0,0],
    ]},
    { id: 'brass_ring', name: 'Brass Ring', slot: 'accessory', rarity: 'common', stats: { luck: 3 }, pixels: [
      [0,0,0,0,0,0,0,0],[0,0,4,4,4,0,0,0],[0,4,4,4,4,4,0,0],[0,4,4,0,0,4,4,0],
      [0,4,4,0,0,4,4,0],[0,0,4,4,4,0,0,0],[0,0,0,4,0,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'warpick', name: 'Warpick', slot: 'weapon', rarity: 'uncommon', stats: { strength: 4 }, pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,2,2,2,0,0],[0,0,0,0,2,2,0,0],[0,0,0,0,2,0,0,0],
      [0,0,0,1,1,1,0,0],[0,0,0,0,2,0,0,0],[0,0,0,0,2,0,0,0],[0,0,0,0,1,0,0,0],
    ]},
    { id: 'adamant_plate', name: 'Adamant Plate', slot: 'armor', rarity: 'rare', stats: { vitality: 4, hp: 10 }, element: 'earth', pixels: [
      [0,0,0,0,0,0,0,0],[0,2,2,0,0,2,2,0],[2,2,2,2,2,2,2,2],[2,2,2,2,2,2,2,2],
      [2,2,1,2,2,1,2,2],[0,2,2,2,2,2,2,0],[0,0,2,2,2,2,0,0],[0,0,0,2,2,0,0,0],
    ]},
    { id: 'witchblade', name: 'Witchblade', slot: 'weapon', rarity: 'epic', stats: { intelligence: 5, dexterity: 3 }, element: 'dark', pixels: [
      [0,0,0,0,8,0,0,0],[0,0,0,8,4,0,0,0],[0,0,8,4,8,0,0,0],[0,0,0,8,8,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,8,0,0,0,0],[0,0,0,8,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'sovereign_crown', name: 'Sovereign Crown', slot: 'accessory', rarity: 'legendary', stats: { strength: 4, intelligence: 4, focus: 4, luck: 4 }, element: 'light', pixels: [
      [0,4,0,4,0,4,0,0],[0,4,7,4,7,4,0,0],[0,4,4,4,4,4,0,0],[0,0,4,4,4,4,0,0],
      [0,0,4,4,4,4,0,0],[0,0,0,4,4,0,0,0],[0,0,0,4,4,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
  ]},
  { level: 21, items: [
    { id: 'infer_shield', name: 'Infer Shield', slot: 'armor', rarity: 'uncommon', stats: { vitality: 4, strength: 1 }, element: 'fire', pixels: [
      [0,0,10,10,10,10,0,0],[0,10,11,12,12,11,10,0],[10,11,12,13,13,12,11,10],[10,11,12,11,11,12,11,10],
      [10,10,11,12,12,11,10,10],[0,10,11,11,11,11,10,0],[0,0,10,11,11,10,0,0],[0,0,0,10,10,0,0,0],
    ]},
    { id: 'runic_hatchet', name: 'Runic Hatchet', slot: 'weapon', rarity: 'uncommon', stats: { strength: 2 }, element: 'earth', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,2,2,2,0,0],[0,0,2,2,6,2,0,0],[0,0,2,6,2,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,3,0,0,0,0],[0,0,0,3,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'void_sigil', name: 'Void Sigil', slot: 'accessory', rarity: 'rare', stats: { focus: 2, intelligence: 1 }, element: 'dark', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,8,0,0,0,0],[0,0,8,4,8,0,0,0],[0,8,8,8,8,8,0,0],
      [0,0,8,4,8,0,0,0],[0,0,0,8,0,0,0,0],[0,0,0,1,0,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
  ]},
  { level: 22, items: [
    { id: 'frost_blade', name: 'Frost Blade', slot: 'weapon', rarity: 'rare', stats: { dexterity: 3, focus: 2 }, element: 'water', pixels: [
      [0,0,0,0,16,0,0,0],[0,0,0,14,15,0,0,0],[0,0,14,15,16,0,0,0],[0,14,15,16,14,0,0,0],
      [0,0,17,17,17,0,0,0],[0,0,0,15,0,0,0,0],[0,0,0,16,0,0,0,0],[0,0,0,17,0,0,0,0],
    ]},
    { id: 'gale_spear', name: 'Gale Spear', slot: 'weapon', rarity: 'rare', stats: { strength: 3, dexterity: 2 }, element: 'wind', pixels: [
      [0,0,0,0,2,0,0,0],[0,0,0,2,2,2,0,0],[0,0,0,0,2,0,0,0],[0,0,0,0,2,0,0,0],
      [0,0,0,1,1,1,0,0],[0,0,0,0,3,0,0,0],[0,0,0,0,3,0,0,0],[0,0,0,0,1,0,0,0],
    ]},
    { id: 'boulder_maul', name: 'Boulder Maul', slot: 'weapon', rarity: 'epic', stats: { strength: 5, vitality: 2, hp: 5 }, element: 'earth', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,4,4,4,4,0,0],[0,4,4,4,4,4,4,0],[0,4,4,4,4,4,4,0],
      [0,0,4,4,4,4,0,0],[0,0,0,1,1,0,0,0],[0,0,0,4,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'mire_hide', name: 'Mire Hide', slot: 'armor', rarity: 'rare', stats: { vitality: 3, hp: 8 }, element: 'water', pixels: [
      [0,0,0,0,0,0,0,0],[0,7,7,0,0,7,7,0],[7,7,7,7,7,7,7,7],[7,7,7,7,7,7,7,7],
      [7,7,7,7,7,7,7,7],[0,7,7,7,7,7,7,0],[0,0,7,7,7,7,0,0],[0,0,0,7,7,0,0,0],
    ]},
    { id: 'storm_pendant', name: 'Storm Pendant', slot: 'accessory', rarity: 'epic', stats: { intelligence: 3, focus: 2, dexterity: 1 }, element: 'wind', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,7,0,0,0,0],[0,0,7,4,7,0,0,0],[0,7,4,7,7,4,0,0],
      [0,0,7,4,7,0,0,0],[0,0,0,7,0,0,0,0],[0,0,0,1,0,0,0,0],[0,0,0,4,0,0,0,0],
    ]},
    { id: 'zephyr_band', name: 'Zephyr Band', slot: 'accessory', rarity: 'uncommon', stats: { dexterity: 2, focus: 1 }, element: 'wind', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,7,7,7,7,0,0],[0,7,7,7,7,7,7,0],[0,7,7,2,2,7,7,0],
      [0,7,7,2,2,7,7,0],[0,0,7,7,7,7,0,0],[0,0,0,7,7,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
  ]},
  { level: 23, items: [
    { id: 'ice_mail', name: 'Ice Mail', slot: 'armor', rarity: 'uncommon', stats: { vitality: 3, dexterity: 2 }, element: 'water', pixels: [
      [0,0,0,0,0,0,0,0],[0,17,17,0,0,17,17,0],[14,15,14,14,14,14,15,14],[14,16,14,15,15,14,16,14],
      [14,14,14,14,14,14,14,14],[0,14,16,14,14,16,14,0],[0,0,14,15,15,14,0,0],[0,0,0,17,17,0,0,0],
    ]},
    { id: 'emberlash', name: 'Emberlash', slot: 'weapon', rarity: 'rare', stats: { strength: 4, dexterity: 2, hp: 4 }, element: 'fire', pixels: [
      [0,0,0,0,5,0,0,0],[0,0,0,5,5,0,0,0],[0,0,5,4,5,0,0,0],[0,0,0,4,5,0,0,0],
      [0,1,1,1,1,1,0,0],[0,0,0,9,0,0,0,0],[0,0,0,9,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'ashen_mantle', name: 'Ashen Mantle', slot: 'armor', rarity: 'uncommon', stats: { vitality: 2, hp: 7 }, element: 'fire', pixels: [
      [0,0,0,0,0,0,0,0],[0,9,9,0,0,9,9,0],[9,9,5,9,9,5,9,9],[9,9,9,9,9,9,9,9],
      [9,9,9,5,5,9,9,9],[0,9,9,9,9,9,9,0],[0,0,9,9,9,9,0,0],[0,0,0,9,9,0,0,0],
    ]},
    { id: 'zephyr_charm', name: 'Zephyr Charm', slot: 'accessory', rarity: 'rare', stats: { dexterity: 2, luck: 2, focus: 1 }, element: 'wind', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,7,0,0,0,0],[0,0,7,7,7,0,0,0],[0,7,7,4,7,7,0,0],
      [0,0,7,7,7,0,0,0],[0,0,0,7,0,0,0,0],[0,0,0,1,0,0,0,0],[0,0,0,4,0,0,0,0],
    ]},
  ]},
  { level: 24, items: [
    { id: 'solar_buckler', name: 'Solar Buckler', slot: 'armor', rarity: 'epic', stats: { vitality: 4, hp: 12, focus: 2 }, element: 'light', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,4,4,4,4,0,0],[0,4,4,7,7,4,4,0],[0,4,7,4,4,7,4,0],
      [0,4,4,4,4,4,4,0],[0,0,4,7,7,4,0,0],[0,0,0,4,4,0,0,0],[0,0,0,0,1,0,0,0],
    ]},
    { id: 'ashen_fang', name: 'Ashen Fang', slot: 'weapon', rarity: 'rare', stats: { strength: 4, dexterity: 3, luck: 1 }, element: 'fire', pixels: [
      [0,0,0,5,0,0,0,0],[0,0,5,2,0,0,0,0],[0,0,5,2,5,0,0,0],[0,0,0,2,5,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,9,0,0,0,0],[0,0,0,9,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
  ]},
  { level: 25, items: [
    { id: 'arctic_ring', name: 'Arctic Ring', slot: 'accessory', rarity: 'rare', stats: { luck: 3, intelligence: 2 }, element: 'water', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,2,2,2,2,0,0],[0,2,16,16,16,16,2,0],[0,2,16,15,15,16,2,0],
      [0,2,16,15,13,16,2,0],[0,2,16,16,16,16,2,0],[0,0,2,2,2,2,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'dire_cleaver', name: 'Dire Cleaver', slot: 'weapon', rarity: 'rare', stats: { strength: 5, vitality: 2, hp: 10 }, element: 'earth', pixels: [
      [0,0,0,2,2,0,0,0],[0,0,2,2,2,0,0,0],[0,0,2,2,2,0,0,0],[0,0,0,2,2,0,0,0],
      [0,0,1,1,1,1,0,0],[0,0,0,4,0,0,0,0],[0,0,0,4,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'wardens_plate', name: 'Warden\'s Plate', slot: 'armor', rarity: 'epic', stats: { vitality: 5, hp: 15, focus: 2 }, element: 'earth', pixels: [
      [0,0,0,0,0,0,0,0],[0,3,3,0,0,3,3,0],[3,3,4,3,3,4,3,3],[3,3,3,3,3,3,3,3],
      [3,3,3,3,3,3,3,3],[0,3,3,4,4,3,3,0],[0,0,3,3,3,3,0,0],[0,0,0,3,3,0,0,0],
    ]},
    { id: 'rune_stone', name: 'Rune Stone', slot: 'accessory', rarity: 'epic', stats: { luck: 4, focus: 4, intelligence: 3 }, element: 'wind', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,4,4,0,0,0],[0,0,4,4,4,4,0,0],[0,4,4,4,4,4,4,0],
      [0,4,4,4,4,4,4,0],[0,0,4,4,4,4,0,0],[0,0,0,4,4,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'eclipse_blade', name: 'Eclipse Blade', slot: 'weapon', rarity: 'legendary', stats: { strength: 7, dexterity: 5 }, element: 'dark', pixels: [
      [0,0,0,0,4,0,0,0],[0,0,0,4,8,0,0,0],[0,0,4,8,8,0,0,0],[0,0,0,4,8,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,8,0,0,0,0],[0,0,0,8,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'glacier_rapier', name: 'Glacier Rapier', slot: 'weapon', rarity: 'epic', stats: { strength: 7, dexterity: 5 }, element: 'water', pixels: [
      [0,0,0,0,7,0,0,0],[0,0,0,7,7,0,0,0],[0,0,7,6,7,0,0,0],[0,0,0,7,7,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,2,0,0,0,0],[0,0,0,2,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'runic_hammer', name: 'Runic Hammer', slot: 'weapon', rarity: 'rare', stats: { strength: 3 }, element: 'earth', pixels: [
      [0,0,0,0,0,0,0,0],[0,2,2,2,2,2,0,0],[2,2,7,2,7,2,2,0],[2,2,2,2,2,2,2,0],
      [0,0,1,1,1,0,0,0],[0,0,0,3,0,0,0,0],[0,0,0,3,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'mystic_visor', name: 'Mystic Visor', slot: 'accessory', rarity: 'rare', stats: { intelligence: 1, focus: 1 }, element: 'dark', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,8,8,8,0,0,0],[0,8,8,7,8,8,0,0],[8,8,7,4,7,8,8,0],
      [0,8,8,7,8,8,0,0],[0,0,8,8,8,0,0,0],[0,0,0,1,0,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'obsidian_edge', name: 'Obsidian Edge', slot: 'weapon', rarity: 'rare', stats: { strength: 4, dexterity: 2 }, element: 'earth', pixels: [
      [0,0,0,0,1,0,0,0],[0,0,0,1,3,0,0,0],[0,0,1,3,3,0,0,0],[0,0,1,3,1,0,0,0],
      [0,0,0,1,0,0,0,0],[0,0,4,1,4,0,0,0],[0,0,0,3,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
  ]},
  { level: 26, items: [
    { id: 'tempest_voile', name: 'Tempest Voile', slot: 'accessory', rarity: 'uncommon', stats: { dexterity: 1, focus: 1 }, element: 'wind', pixels: [
      [0,0,0,0,0,0,0,0],[0,7,7,7,7,7,0,0],[7,7,6,7,6,7,7,0],[0,7,7,7,7,7,0,0],
      [0,7,6,7,6,7,0,0],[0,0,7,7,7,0,0,0],[0,0,0,7,0,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'mist_pauldrons', name: 'Mist-Clad Pauldrons', slot: 'armor', rarity: 'uncommon', stats: { vitality: 2, hp: 8 }, element: 'wind', pixels: [
      [0,0,0,0,0,0,0,0],[0,7,7,0,0,7,7,0],[7,7,2,7,7,2,7,7],[7,2,2,7,7,2,2,7],
      [0,7,7,7,7,7,7,0],[0,0,7,2,2,7,0,0],[0,0,0,7,7,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'leviathans_tooth', name: 'Leviathan\'s Tooth', slot: 'weapon', rarity: 'rare', stats: { strength: 4, dexterity: 1 }, element: 'water', pixels: [
      [0,0,0,2,0,0,0,0],[0,0,2,2,2,0,0,0],[0,2,2,7,2,0,0,0],[0,2,7,7,2,2,0,0],
      [0,0,2,7,7,2,0,0],[0,0,0,2,7,2,0,0],[0,0,0,0,2,2,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'runed_circlet', name: 'Runed Circlet', slot: 'accessory', rarity: 'epic', stats: { intelligence: 2, focus: 1, luck: 1 }, element: 'dark', pixels: [
      [0,0,0,0,0,0,0,0],[0,4,0,4,0,4,0,0],[0,8,8,8,8,8,0,0],[8,8,4,8,4,8,8,0],
      [8,8,8,8,8,8,8,0],[0,8,8,4,8,8,0,0],[0,0,8,8,8,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'soul_gaze_dagger', name: 'Soul-Gaze Dagger', slot: 'weapon', rarity: 'uncommon', stats: { strength: 2, dexterity: 2 }, element: 'fire', pixels: [
      [0,0,0,0,5,0,0,0],[0,0,0,5,5,0,0,0],[0,0,5,2,5,0,0,0],[0,0,0,2,2,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,2,0,0,0,0],[0,0,0,9,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'eclipse_signet', name: 'Eclipse Signet', slot: 'accessory', rarity: 'legendary', stats: { strength: 1, dexterity: 1, focus: 1, luck: 1 }, element: 'light', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,4,4,4,4,0,0],[0,4,4,7,7,4,4,0],[4,4,7,4,4,7,4,0],
      [4,4,7,4,4,7,4,0],[0,4,4,7,7,4,4,0],[0,0,4,4,4,4,0,0],[0,0,0,4,4,0,0,0],
    ]},
    { id: 'ember_scale_amulet', name: 'Ember Scale Amulet', slot: 'accessory', rarity: 'epic', stats: { intelligence: 2, focus: 1, hp: 3 }, element: 'fire', pixels: [
      [0,0,0,4,4,0,0,0],[0,0,4,1,1,4,0,0],[0,4,1,5,5,1,4,0],[0,4,1,5,4,5,1,4],
      [0,0,4,1,5,1,4,0],[0,0,0,4,1,4,0,0],[0,0,0,0,4,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'cinder_edge', name: 'Cinder Edge', slot: 'weapon', rarity: 'uncommon', stats: { strength: 2, dexterity: 1 }, element: 'fire', pixels: [
      [0,0,0,0,5,0,0,0],[0,0,0,5,4,0,0,0],[0,0,0,5,5,0,0,0],[0,0,0,4,5,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,9,0,0,0,0],[0,0,0,9,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
  ]},
  { level: 27, items: [
    { id: 'obsidian_blade', name: 'Obsidian Blade', slot: 'weapon', rarity: 'epic', stats: { strength: 3, dexterity: 1 }, element: 'dark', pixels: [
      [0,0,0,8,0,0,0,0],[0,0,0,8,2,0,0,0],[0,0,0,8,2,0,0,0],[0,0,0,8,2,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,9,0,0,0,0],[0,0,0,9,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'frost_ward_ring', name: 'Frost Ward Ring', slot: 'accessory', rarity: 'rare', stats: { focus: 2, intelligence: 1 }, element: 'water', pixels: [
      [0,0,0,7,7,0,0,0],[0,0,0,7,7,0,0,0],[0,0,4,2,2,4,0,0],[0,2,2,0,0,2,2,0],
      [0,2,0,0,0,0,2,0],[0,0,2,0,0,2,0,0],[0,0,0,2,2,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'magma_signet', name: 'Magma Signet', slot: 'accessory', rarity: 'rare', stats: { intelligence: 1, focus: 1 }, element: 'fire', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,4,4,4,4,0,0],[0,4,5,4,4,5,4,0],[4,5,4,5,5,4,5,4],
      [4,4,5,4,4,5,4,4],[0,4,5,4,4,5,4,0],[0,0,4,4,4,4,0,0],[0,0,0,4,4,0,0,0],
    ]},
    { id: 'magma_plate', name: 'Magma Plate', slot: 'armor', rarity: 'rare', stats: { vitality: 2, hp: 6 }, element: 'earth', pixels: [
      [0,0,0,0,0,0,0,0],[0,2,2,0,0,2,2,0],[2,2,3,2,2,3,2,2],[2,3,5,3,3,5,3,2],
      [2,3,3,4,4,3,3,2],[0,2,5,4,4,5,2,0],[0,0,2,3,3,2,0,0],[0,0,0,2,2,0,0,0],
    ]},
  ]},
  { level: 28, items: [
    { id: 'rime_reaver', name: 'Rime Reaver', slot: 'weapon', rarity: 'epic', stats: { dexterity: 5, strength: 3 }, element: 'water', pixels: [
      [0,0,0,0,7,0,0,0],[0,0,0,7,4,0,0,0],[0,0,7,4,7,0,0,0],[0,0,0,7,7,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,7,0,0,0,0],[0,0,0,7,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'storm_hammer', name: 'Storm Hammer', slot: 'weapon', rarity: 'rare', stats: { strength: 4, vitality: 1, focus: 1 }, element: 'wind', pixels: [
      [0,0,7,7,7,7,0,0],[0,7,7,7,7,7,7,0],[7,7,4,7,7,4,7,7],[7,7,7,7,7,7,7,7],
      [0,0,7,7,7,7,0,0],[0,0,0,1,1,0,0,0],[0,0,0,3,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'barkhide_cuirass', name: 'Barkhide Cuirass', slot: 'armor', rarity: 'rare', stats: { vitality: 4, hp: 10 }, element: 'earth', pixels: [
      [0,0,0,0,0,0,0,0],[0,3,3,0,0,3,3,0],[3,3,9,3,3,9,3,3],[3,3,3,3,3,3,3,3],
      [3,3,3,3,3,3,3,3],[0,3,3,9,9,3,3,0],[0,0,3,3,3,3,0,0],[0,0,0,3,3,0,0,0],
    ]},
    { id: 'void_pendant', name: 'Void Pendant', slot: 'accessory', rarity: 'epic', stats: { luck: 4, focus: 3, hp: 5 }, element: 'dark', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,8,0,0,0,0],[0,0,8,8,8,0,0,0],[0,8,8,4,8,8,0,0],
      [0,8,8,8,8,8,0,0],[0,0,8,8,8,0,0,0],[0,0,0,8,0,0,0,0],[0,0,0,4,0,0,0,0],
    ]},
    { id: 'gale_idol', name: 'Gale Idol', slot: 'accessory', rarity: 'rare', stats: { dexterity: 3, luck: 2 }, element: 'wind', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,7,0,0,0,0],[0,0,7,7,7,0,0,0],[0,7,7,4,7,7,0,0],
      [0,0,7,7,7,0,0,0],[0,0,0,7,0,0,0,0],[0,0,0,1,0,0,0,0],[0,0,0,4,0,0,0,0],
    ]},
    { id: 'titansteel_greatsword', name: 'Titansteel Greatsword', slot: 'weapon', rarity: 'legendary', stats: { strength: 6, dexterity: 1, hp: 5 }, element: 'earth', pixels: [
      [0,0,0,0,2,0,0,0],[0,0,0,2,4,2,0,0],[0,0,0,2,4,2,0,0],[0,0,0,2,4,2,0,0],
      [0,0,0,2,2,2,0,0],[0,0,4,4,4,4,4,0],[0,0,0,3,1,3,0,0],[0,0,0,0,4,0,0,0],
    ]},
    { id: 'volcanic_blade', name: 'Volcanic Blade', slot: 'weapon', rarity: 'epic', stats: { strength: 4, dexterity: 2 }, element: 'fire', pixels: [
      [0,0,0,0,5,0,0,0],[0,0,0,4,5,0,0,0],[0,0,0,5,5,0,0,0],[0,0,4,5,4,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,4,0,0,0,0],[0,0,0,9,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
  ]},
  { level: 29, items: [
    { id: 'tidecaller_trident', name: 'Tidecaller Trident', slot: 'weapon', rarity: 'rare', stats: { strength: 5, dexterity: 2 }, element: 'water', pixels: [
      [0,0,7,0,7,0,7,0],[0,0,7,0,7,0,7,0],[0,0,7,7,7,7,7,0],[0,0,0,0,2,0,0,0],
      [0,0,0,0,3,0,0,0],[0,0,0,0,3,0,0,0],[0,0,0,0,3,0,0,0],[0,0,0,0,1,0,0,0],
    ]},
    { id: 'cinderplate_armor', name: 'Cinderplate Armor', slot: 'armor', rarity: 'epic', stats: { vitality: 5, hp: 15, strength: 2 }, element: 'fire', pixels: [
      [0,0,0,0,0,0,0,0],[0,2,2,0,0,2,2,0],[2,1,1,2,2,1,1,2],[2,1,5,1,1,5,1,2],
      [2,1,1,4,4,1,1,2],[0,2,5,4,4,5,2,0],[0,0,1,5,5,1,0,0],[0,0,0,2,2,0,0,0],
    ]},
    { id: 'zephyr_sigil', name: 'Zephyr Sigil', slot: 'accessory', rarity: 'rare', stats: { dexterity: 4, focus: 2 }, element: 'wind', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,6,6,6,6,0,0],[0,6,0,0,0,0,6,0],[6,0,6,6,6,0,0,6],
      [6,0,0,2,6,0,0,6],[0,6,0,0,0,6,6,0],[0,0,6,6,6,6,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'stoneguard_gauntlets', name: 'Stoneguard Gauntlets', slot: 'armor', rarity: 'uncommon', stats: { vitality: 4, hp: 8 }, element: 'earth', pixels: [
      [0,0,0,0,0,0,0,0],[0,9,9,0,0,9,9,0],[9,3,3,9,9,3,3,9],[9,3,4,3,3,4,3,9],
      [9,3,3,3,3,3,3,9],[0,9,3,3,3,3,9,0],[0,0,9,3,3,9,0,0],[0,0,0,9,9,0,0,0],
    ]},
    { id: 'dawnprism_crown', name: 'Dawnprism Crown', slot: 'accessory', rarity: 'epic', stats: { intelligence: 4, focus: 3, luck: 2 }, element: 'light', pixels: [
      [0,0,0,0,0,0,0,0],[0,4,0,4,0,4,0,0],[0,4,8,4,8,4,0,0],[0,4,4,8,4,4,0,0],
      [4,4,4,8,4,4,4,0],[4,4,2,4,2,4,4,0],[0,4,4,4,4,4,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'celestial_focus_stone', name: 'Celestial Focus Stone', slot: 'accessory', rarity: 'epic', stats: { focus: 3, intelligence: 2 }, element: 'light', pixels: [
      [0,0,4,0,0,4,0,0],[0,0,0,4,4,0,0,0],[0,4,4,7,7,4,4,0],[4,0,7,4,4,7,0,4],
      [0,4,4,7,7,4,4,0],[0,0,0,4,4,0,0,0],[0,0,4,0,0,4,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'crown_of_flames', name: 'Crown of Flames', slot: 'accessory', rarity: 'legendary', stats: { strength: 3, vitality: 1, focus: 1 }, element: 'fire', pixels: [
      [0,5,0,5,0,5,0,0],[0,8,5,4,5,8,0,0],[0,8,8,4,8,8,0,0],[8,8,5,4,5,8,8,0],
      [8,8,4,8,4,8,8,0],[0,4,4,4,4,4,0,0],[0,0,8,8,8,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
  ]},
  { level: 30, items: [
    { id: 'guardian_helm', name: 'Guardian Helm', slot: 'armor', rarity: 'rare', stats: { vitality: 5, hp: 15 }, element: 'earth', pixels: [
      [0,0,2,2,2,2,0,0],[0,2,2,2,2,2,2,0],[2,2,2,2,2,2,2,2],[2,2,2,1,1,2,2,2],
      [2,2,2,2,2,2,2,2],[0,2,2,2,2,2,2,0],[0,0,2,2,2,2,0,0],[0,0,0,2,2,0,0,0],
    ]},
    { id: 'bloodfang', name: 'Bloodfang', slot: 'weapon', rarity: 'epic', stats: { strength: 7, dexterity: 3, hp: 10 }, element: 'fire', pixels: [
      [0,0,0,0,5,0,0,0],[0,0,0,5,4,0,0,0],[0,0,5,4,5,0,0,0],[0,0,0,5,5,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,5,0,0,0,0],[0,0,0,5,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'starlight_crystal', name: 'Starlight Crystal', slot: 'accessory', rarity: 'epic', stats: { intelligence: 5, focus: 5, luck: 3 }, element: 'light', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,7,0,0,0,0],[0,0,7,4,7,0,0,0],[0,7,4,4,4,7,0,0],
      [0,0,7,4,7,0,0,0],[0,0,0,7,0,0,0,0],[0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'dragonscale_mail', name: 'Dragonscale Mail', slot: 'armor', rarity: 'legendary', stats: { vitality: 7, strength: 4, hp: 20 }, element: 'fire', pixels: [
      [0,0,0,0,0,0,0,0],[0,5,5,0,0,5,5,0],[5,5,4,5,5,4,5,5],[5,5,5,5,5,5,5,5],
      [5,5,5,5,5,5,5,5],[0,5,5,4,4,5,5,0],[0,0,5,5,5,5,0,0],[0,0,0,5,5,0,0,0],
    ]},
    { id: 'solar_crest', name: 'Solar Crest', slot: 'accessory', rarity: 'legendary', stats: { intelligence: 2, focus: 2, luck: 1 }, element: 'light', pixels: [
      [0,0,4,0,0,4,0,0],[0,0,0,4,4,0,0,0],[4,0,0,4,4,0,0,4],[0,4,4,4,4,4,4,0],
      [0,4,4,4,4,4,4,0],[4,0,0,4,4,0,0,4],[0,0,0,4,4,0,0,0],[0,0,4,0,0,4,0,0],
    ]},
    { id: 'cinder_cloak', name: 'Cinder Cloak', slot: 'armor', rarity: 'uncommon', stats: { vitality: 1, hp: 5 }, element: 'fire', pixels: [
      [0,0,1,1,1,1,0,0],[0,1,9,5,5,9,1,0],[1,9,5,9,9,5,9,1],[1,9,5,9,4,9,5,1],
      [1,9,9,5,5,9,9,1],[0,1,9,5,5,9,1,0],[0,1,5,1,1,5,1,0],[0,0,1,0,0,1,0,0],
    ]},
  ]},
  { level: 31, items: [
    {
      id: 'runic_axe',
      name: 'Runic Axe',
      slot: 'weapon',
      rarity: 'rare',
      stats: { strength: 4 },
      element: 'earth',
      pixels: [
        [0,0,0,0,0,0,0,0],
        [0,0,2,2,6,0,0,0],
        [0,2,2,2,6,2,0,0],
        [0,2,2,6,2,2,0,0],
        [0,0,1,1,1,0,0,0],
        [0,0,0,3,0,0,0,0],
        [0,0,0,3,0,0,0,0],
        [0,0,0,1,0,0,0,0],
      ],
    },
    {
      id: 'sapphire_circlet',
      name: 'Sapphire Circlet',
      slot: 'accessory',
      rarity: 'rare',
      stats: { intelligence: 2, focus: 1 },
      element: 'light',
      pixels: [
        [0,0,0,0,0,0,0,0],
        [0,0,0,7,7,0,0,0],
        [0,0,7,7,7,7,0,0],
        [0,4,4,4,4,4,4,0],
        [0,4,4,4,4,4,4,0],
        [0,0,4,4,4,4,0,0],
        [0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0],
      ],
    },
    {
      id: 'emberplate_breastplate',
      name: 'Emberplate Breastplate',
      slot: 'armor',
      rarity: 'epic',
      stats: { vitality: 3, hp: 8 },
      element: 'fire',
      pixels: [
        [0,0,0,0,0,0,0,0],
        [0,5,5,0,0,5,5,0],
        [5,5,4,5,5,4,5,5],
        [5,5,5,5,5,5,5,5],
        [5,5,5,4,4,5,5,5],
        [0,5,5,5,5,5,5,0],
        [0,0,5,5,5,5,0,0],
        [0,0,0,5,5,0,0,0],
      ],
    },
    {
      id: 'winters_talon',
      name: 'Winter\'s Talon',
      slot: 'weapon',
      rarity: 'epic',
      stats: { dexterity: 3, intelligence: 1 },
      element: 'water',
      pixels: [
        [0,0,0,0,7,0,0,0],
        [0,0,0,7,4,0,0,0],
        [0,0,7,4,7,0,0,0],
        [0,0,0,7,7,0,0,0],
        [0,0,1,1,1,0,0,0],
        [0,0,0,2,0,0,0,0],
        [0,0,0,2,0,0,0,0],
        [0,0,0,1,0,0,0,0],
      ],
    },
    {
      id: 'celestial_sigil',
      name: 'Celestial Sigil',
      slot: 'accessory',
      rarity: 'legendary',
      stats: { intelligence: 3, focus: 2, luck: 1 },
      element: 'light',
      pixels: [
        [0,0,0,0,0,0,0,0],
        [0,0,4,4,4,4,0,0],
        [0,4,7,4,4,7,4,0],
        [0,4,4,7,7,4,4,0],
        [0,4,7,4,4,7,4,0],
        [0,0,4,4,4,4,0,0],
        [0,0,0,4,4,0,0,0],
        [0,0,0,0,0,0,0,0],
      ],
    },
    { id: 'void_talisman', name: 'Void Talisman', slot: 'accessory', rarity: 'rare', stats: { focus: 2, intelligence: 1 }, element: 'dark', pixels: [
      [0,0,0,4,4,0,0,0],[0,0,4,8,8,4,0,0],[0,4,8,1,1,8,4,0],[0,4,8,8,8,8,4,0],
      [0,0,4,8,8,4,0,0],[0,0,0,4,1,0,0,0],[0,0,0,8,8,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
  ]},
  { level: 32, items: [
    { id: 'tideglass_trident', name: 'Tideglass Trident', slot: 'weapon', rarity: 'rare', stats: { dexterity: 3, intelligence: 1 }, element: 'water', pixels: [
      [0,0,7,0,7,0,7,0],[0,0,7,0,7,0,7,0],[0,0,7,7,7,7,7,0],[0,0,0,0,4,0,0,0],
      [0,0,0,0,5,0,0,0],[0,0,0,0,5,0,0,0],[0,0,0,0,5,0,0,0],[0,0,0,0,4,0,0,0],
    ]},
    { id: 'stormweave_hood', name: 'Stormweave Hood', slot: 'armor', rarity: 'rare', stats: { dexterity: 2, focus: 2 }, element: 'wind', pixels: [
      [0,0,0,8,8,0,0,0],[0,0,8,8,8,8,0,0],[0,8,8,7,7,8,8,0],[0,8,7,0,0,7,8,0],
      [0,8,8,0,0,8,8,0],[0,0,8,8,8,8,0,0],[0,0,8,7,7,8,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'ashen_blade', name: 'Ashen Blade', slot: 'weapon', rarity: 'epic', stats: { strength: 3, dexterity: 1 }, element: 'fire', pixels: [
      [0,0,0,0,5,0,0,0],[0,0,0,5,5,0,0,0],[0,0,5,5,4,0,0,0],[0,0,5,4,9,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,9,0,0,0,0],[0,0,0,4,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
  ]},
  { level: 33, items: [
    { id: 'obsidian_fang', name: 'Obsidian Fang', slot: 'weapon', rarity: 'epic', stats: { strength: 4, luck: 1 }, element: 'dark', pixels: [
      [0,0,0,0,8,0,0,0],[0,0,0,8,8,0,0,0],[0,0,0,8,8,0,0,0],[0,0,0,8,8,0,0,0],
      [0,0,2,5,2,2,0,0],[0,0,0,9,0,0,0,0],[0,0,0,9,0,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'verdant_heart', name: 'Verdant Heart', slot: 'accessory', rarity: 'epic', stats: { vitality: 3, hp: 8 }, element: 'earth', pixels: [
      [0,0,0,0,0,0,0,0],[0,6,6,0,0,6,6,0],[6,6,6,6,6,6,6,6],[6,6,4,6,6,4,6,6],
      [6,6,6,6,6,6,6,6],[0,6,6,6,6,6,6,0],[0,0,6,6,6,6,0,0],[0,0,0,6,6,0,0,0],
    ]},
    { id: 'solar_circlet', name: 'Solar Circlet', slot: 'accessory', rarity: 'legendary', stats: { strength: 2, intelligence: 2, focus: 1, luck: 1 }, element: 'light', pixels: [
      [0,0,4,0,4,0,0,0],[0,4,4,4,4,4,0,0],[0,4,7,7,7,4,0,0],[0,4,7,4,7,4,0,0],
      [0,0,4,4,4,0,0,0],[0,0,0,4,0,0,0,0],[0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'glacial_scepter', name: 'Glacial Scepter', slot: 'weapon', rarity: 'epic', stats: { intelligence: 4, focus: 2, dexterity: 2 }, element: 'water', pixels: [
      [0,0,0,0,7,7,0,0],[0,0,0,7,15,16,7,0],[0,0,0,7,16,13,7,0],[0,0,0,0,15,7,0,0],
      [0,0,0,0,4,0,0,0],[0,0,0,0,3,0,0,0],[0,0,0,0,3,0,0,0],[0,0,0,0,1,0,0,0],
    ]},
  ]},
  { level: 34, items: [
    { id: 'prism_scepter', name: 'Prism Scepter', slot: 'weapon', rarity: 'legendary', stats: { intelligence: 4, focus: 2, luck: 1 }, element: 'light', pixels: [
      [0,0,0,4,4,0,0,0],[0,0,4,7,8,4,0,0],[0,0,4,5,6,4,0,0],[0,0,0,4,4,0,0,0],
      [0,0,0,8,0,0,0,0],[0,0,0,8,0,0,0,0],[0,0,0,8,0,0,0,0],[0,0,0,4,0,0,0,0],
    ]},
  ]},
  { level: 35, items: [
    { id: 'trident_depths', name: 'Trident of the Depths', slot: 'weapon', rarity: 'rare', stats: { strength: 2 }, element: 'water', pixels: [
      [0,0,7,0,0,7,0,0],[0,0,7,0,0,7,0,0],[0,0,7,7,7,7,0,0],[0,0,0,2,2,0,0,0],
      [0,0,0,2,2,0,0,0],[0,0,0,2,2,0,0,0],[0,0,0,3,3,0,0,0],[0,0,0,1,1,0,0,0],
    ]},
    { id: 'embrace_terra', name: 'Embrace of Terra', slot: 'accessory', rarity: 'uncommon', stats: { vitality: 2 }, element: 'earth', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,3,3,3,3,0,0],[0,3,9,6,6,9,3,0],[0,3,6,3,3,6,3,0],
      [0,3,6,3,3,6,3,0],[0,0,3,6,6,3,0,0],[0,0,0,3,3,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'runic_shield', name: 'Runic Shield', slot: 'armor', rarity: 'uncommon', stats: { vitality: 2 }, element: 'light', pixels: [
      [0,0,2,2,2,2,0,0],[0,2,8,8,8,8,2,0],[2,8,8,4,4,8,8,2],[2,8,4,4,4,4,8,2],
      [2,8,8,4,4,8,8,2],[0,2,8,8,8,8,2,0],[0,0,2,8,8,2,0,0],[0,0,0,2,2,0,0,0],
    ]},
    { id: 'stoneheart_amulet', name: 'Stoneheart Amulet', slot: 'accessory', rarity: 'common', stats: { strength: 1 }, element: 'earth', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,3,3,0,0,0],[0,0,3,2,2,3,0,0],[0,3,2,2,2,2,3,0],
      [0,3,2,2,2,2,3,0],[0,0,3,2,2,3,0,0],[0,0,0,1,1,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'obsidian_dagger', name: 'Obsidian Dagger', slot: 'weapon', rarity: 'rare', stats: { dexterity: 2 }, element: 'dark', pixels: [
      [0,0,0,0,0,0,8,0],[0,0,0,0,0,8,8,0],[0,0,0,0,8,8,0,0],[0,0,0,8,1,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,9,0,0,0,0],[0,0,0,4,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
  ]},
  { level: 36, items: [
    { id: 'cinderbrand_edge', name: 'Cinderbrand Edge', slot: 'weapon', rarity: 'rare', stats: { strength: 4, dexterity: 2 }, element: 'fire', pixels: [
      [0,0,0,0,0,0,0,5],[0,0,0,0,0,0,5,5],[0,0,0,0,0,5,5,4],[0,0,0,0,5,5,4,0],
      [0,0,0,5,5,4,0,0],[0,0,3,1,4,0,0,0],[0,3,3,1,0,0,0,0],[0,0,1,0,0,0,0,0],
    ]},
    { id: 'emberplate_vest', name: 'Emberplate Vest', slot: 'armor', rarity: 'uncommon', stats: { vitality: 4, hp: 12 }, element: 'fire', pixels: [
      [0,0,0,0,0,0,0,0],[0,2,2,0,0,2,2,0],[2,2,5,2,2,5,2,2],[2,5,5,5,5,5,5,2],
      [2,5,3,5,5,3,5,2],[0,2,5,5,5,5,2,0],[0,0,2,2,2,2,0,0],[0,0,0,2,2,0,0,0],
    ]},
    { id: 'inferno_blade', name: 'Inferno Blade', slot: 'weapon', rarity: 'rare', stats: { strength: 8, dexterity: 4 }, element: 'fire', pixels: [
      [0,0,0,0,0,0,5,0],[0,0,0,0,0,5,4,0],[0,0,0,0,5,4,2,0],[0,0,0,5,4,2,0,0],
      [0,0,5,4,2,0,0,0],[0,1,3,1,3,0,0,0],[0,0,0,3,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'emberfall_talisman', name: 'Emberfall Talisman', slot: 'accessory', rarity: 'uncommon', stats: { strength: 2, intelligence: 2, luck: 1 }, element: 'fire', pixels: [
      [0,0,0,0,4,0,0,0],[0,0,0,11,12,11,0,0],[0,0,5,11,12,11,5,0],[0,4,12,11,4,11,12,4],
      [0,4,12,5,5,5,12,4],[0,0,5,11,12,11,5,0],[0,0,0,11,12,11,0,0],[0,0,0,0,4,0,0,0],
    ]},
  ]},
  { level: 37, items: [
    { id: 'duskwing_charm', name: 'Duskwing Charm', slot: 'accessory', rarity: 'rare', stats: { luck: 4, focus: 2 }, element: 'light', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,7,7,7,0,0,0],[0,7,7,8,8,7,0,0],[7,7,8,8,8,8,7,0],
      [0,7,8,8,8,8,4,0],[0,0,7,8,4,4,0,0],[0,0,0,7,4,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'flame_mantle', name: 'Flame Mantle', slot: 'armor', rarity: 'uncommon', stats: { vitality: 6, hp: 12 }, element: 'fire', pixels: [
      [0,0,1,1,1,1,0,0],[0,1,9,9,9,9,1,0],[1,5,9,9,9,9,5,1],[1,4,9,9,9,9,4,1],
      [1,5,9,9,9,9,5,1],[0,1,5,9,9,5,1,0],[0,1,4,1,1,4,1,0],[0,0,1,0,0,1,0,0],
    ]},
  ]},
  { level: 38, items: [
    { id: 'basalt_fists', name: 'Basalt Fists', slot: 'weapon', rarity: 'epic', stats: { strength: 5, vitality: 2 }, element: 'earth', pixels: [
      [0,0,0,0,0,0,0,0],[0,2,2,0,0,2,2,0],[2,3,2,0,0,2,3,2],[2,3,3,2,2,3,3,2],
      [2,3,5,3,3,5,3,2],[0,2,3,3,3,3,2,0],[0,0,2,3,3,2,0,0],[0,0,0,2,2,0,0,0],
    ]},
    { id: 'cinder_ring', name: 'Cinder Ring', slot: 'accessory', rarity: 'rare', stats: { focus: 5, intelligence: 4, luck: 2 }, element: 'fire', pixels: [
      [0,0,0,1,1,0,0,0],[0,0,1,4,2,1,0,0],[0,1,3,5,5,3,1,0],[1,3,1,5,4,1,3,1],
      [1,3,1,4,5,1,3,1],[0,1,3,5,5,3,1,0],[0,0,1,4,4,1,0,0],[0,0,0,1,1,0,0,0],
    ]},
    { id: 'volcanic_core', name: 'Volcanic Core', slot: 'accessory', rarity: 'rare', stats: { vitality: 4, hp: 12, strength: 2 }, element: 'fire', pixels: [
      [0,0,0,1,1,0,0,0],[0,0,1,10,10,1,0,0],[0,1,10,5,5,10,1,0],[1,10,5,11,12,11,5,10],
      [1,10,5,12,13,12,5,10],[0,1,10,5,11,5,10,1],[0,0,1,10,10,1,0,0],[0,0,0,1,1,0,0,0],
    ]},
  ]},
  { level: 39, items: [
    { id: 'veiled_crown', name: 'Veiled Crown', slot: 'armor', rarity: 'legendary', stats: { intelligence: 4, focus: 3, luck: 2 }, element: 'light', pixels: [
      [0,0,0,0,0,0,0,0],[0,4,0,4,4,0,4,0],[0,4,7,4,4,7,4,0],[0,4,7,7,7,7,4,0],
      [0,4,8,7,7,8,4,0],[0,4,8,8,8,8,4,0],[0,0,4,7,7,4,0,0],[0,0,0,4,4,0,0,0],
    ]},
    { id: 'lava_shield', name: 'Lava Shield', slot: 'armor', rarity: 'epic', stats: { vitality: 8, hp: 20, strength: 3 }, element: 'fire', pixels: [
      [0,0,1,1,1,1,0,0],[0,1,3,5,5,3,1,0],[1,3,5,4,4,5,3,1],[1,3,5,4,2,5,3,1],
      [1,3,5,5,4,5,3,1],[0,1,3,5,4,3,1,0],[0,0,1,3,3,1,0,0],[0,0,0,1,1,0,0,0],
    ]},
  ]},
  { level: 40, items: [
    { id: 'golden_talisman', name: 'Golden Talisman', slot: 'accessory', rarity: 'rare', stats: { luck: 6, focus: 4 }, element: 'light', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,4,4,0,0,0],[0,0,4,4,4,4,0,0],[0,4,4,4,4,4,4,0],
      [0,4,4,1,1,4,4,0],[0,0,4,4,4,4,0,0],[0,0,0,4,4,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'frost_reaver', name: 'Frost Reaver', slot: 'weapon', rarity: 'epic', stats: { dexterity: 7, strength: 4, intelligence: 3 }, element: 'water', pixels: [
      [0,0,0,0,7,0,0,0],[0,0,0,7,7,0,0,0],[0,0,7,7,4,0,0,0],[0,0,0,7,7,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,7,0,0,0,0],[0,0,0,7,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'rune_cuirass', name: 'Rune Cuirass', slot: 'armor', rarity: 'epic', stats: { vitality: 6, hp: 20, focus: 3 }, element: 'wind', pixels: [
      [0,0,0,0,0,0,0,0],[0,7,7,0,0,7,7,0],[7,7,7,7,7,7,7,7],[7,7,7,7,7,7,7,7],
      [7,7,4,7,7,4,7,7],[0,7,7,7,7,7,7,0],[0,0,7,7,7,7,0,0],[0,0,0,7,7,0,0,0],
    ]},
    { id: 'apocalypse_hammer', name: 'Apocalypse Hammer', slot: 'weapon', rarity: 'legendary', stats: { strength: 10, vitality: 5, hp: 15 }, element: 'earth', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,4,4,4,4,0,0],[0,4,4,4,4,4,4,0],[0,4,4,4,4,4,4,0],
      [0,0,4,4,4,4,0,0],[0,0,0,1,1,0,0,0],[0,0,0,4,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'fire_crystal_amulet', name: 'Fire Crystal Amulet', slot: 'accessory', rarity: 'epic', stats: { intelligence: 7, focus: 6, vitality: 5, hp: 15 }, element: 'fire', pixels: [
      [0,0,1,0,0,1,0,0],[0,1,3,1,1,3,1,0],[0,0,1,5,5,1,0,0],[0,0,1,5,4,1,0,0],
      [0,1,5,4,2,5,1,0],[0,0,1,5,5,1,0,0],[0,0,0,1,1,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'ashen_grimoire', name: 'Ashen Grimoire', slot: 'weapon', rarity: 'legendary', stats: { strength: 8, intelligence: 5, focus: 3, hp: 10 }, element: 'fire', pixels: [
      [0,0,0,5,11,0,0,0],[0,1,1,1,1,1,1,0],[0,1,10,10,10,10,1,0],[0,1,10,13,13,10,1,0],
      [0,1,10,13,4,10,1,0],[0,1,10,13,13,10,1,0],[0,1,10,10,10,10,1,0],[0,0,1,1,1,1,0,0],
    ]},
  ]},
  { level: 41, items: [
    { id: 'granite_edge', name: 'Granite Edge', slot: 'weapon', rarity: 'rare', stats: { strength: 4, vitality: 2 }, element: 'earth', pixels: [
      [0,0,0,2,2,2,0,0],[0,0,2,2,2,5,2,0],[0,0,2,2,5,2,2,0],[0,0,0,3,2,2,0,0],
      [0,0,0,3,0,0,0,0],[0,0,3,3,0,0,0,0],[0,0,3,0,0,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'mossguard_cloak', name: 'Mossguard Cloak', slot: 'armor', rarity: 'uncommon', stats: { vitality: 3, hp: 10, focus: 2 }, element: 'earth', pixels: [
      [0,0,0,0,0,0,0,0],[0,2,3,0,0,3,2,0],[2,6,6,6,6,6,6,2],[2,6,3,6,6,3,6,2],
      [0,6,6,6,6,6,6,0],[0,6,6,3,3,6,6,0],[0,0,6,6,6,6,0,0],[0,0,0,6,6,0,0,0],
    ]},
  ]},
  { level: 42, items: [
    { id: 'gale_javelin', name: 'Gale Javelin', slot: 'weapon', rarity: 'rare', stats: { dexterity: 3, strength: 1 }, element: 'wind', pixels: [
      [0,0,0,0,2,0,0,0],[0,0,0,2,7,0,0,0],[0,0,0,0,2,0,0,0],[0,0,0,0,3,0,0,0],
      [0,0,0,0,3,0,0,0],[0,0,0,0,3,0,0,0],[0,0,0,6,3,6,0,0],[0,0,0,0,1,0,0,0],
    ]},
    { id: 'emberfang_sabre', name: 'Emberfang Sabre', slot: 'weapon', rarity: 'rare', stats: { strength: 5, dexterity: 2 }, element: 'fire', pixels: [
      [0,0,0,0,0,0,5,0],[0,0,0,0,0,2,5,4],[0,0,0,0,2,2,4,4],[0,0,0,2,2,5,4,0],
      [0,0,2,2,5,4,0,0],[0,2,1,1,2,0,0,0],[0,0,0,4,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'ridge_band', name: 'Ridge Band', slot: 'accessory', rarity: 'common', stats: { vitality: 2, luck: 1 }, element: 'earth', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,2,2,2,2,0,0],[0,2,3,3,3,3,2,0],[2,3,4,3,3,4,3,2],
      [2,3,3,4,4,3,3,2],[0,2,3,3,3,3,2,0],[0,0,2,2,2,2,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'slate_charm', name: 'Slate Charm', slot: 'accessory', rarity: 'common', stats: { vitality: 2, luck: 3 }, element: 'earth', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,3,3,3,3,0,0],[0,3,2,2,2,2,3,0],[0,3,2,4,4,2,3,0],
      [0,3,2,4,4,2,3,0],[0,3,2,2,2,2,3,0],[0,0,3,3,3,3,0,0],[0,0,0,0,0,0,0,0],
    ]},
  ]},
  { level: 43, items: [
    { id: 'stormglass_orb', name: 'Stormglass Orb', slot: 'accessory', rarity: 'rare', stats: { intelligence: 4, focus: 2 }, element: 'wind', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,4,7,7,0,0],[0,0,7,4,7,7,0,0],[0,7,7,4,4,7,7,0],
      [0,7,7,7,4,7,7,0],[0,0,7,7,4,7,0,0],[0,0,0,7,7,0,0,0],[0,0,0,2,2,0,0,0],
    ]},
    { id: 'cairn_ring', name: 'Cairn Ring', slot: 'accessory', rarity: 'epic', stats: { vitality: 4, luck: 2 }, element: 'dark', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,8,8,8,0,0,0],[0,2,2,2,2,2,0,0],[2,3,3,3,3,3,2,0],
      [2,3,8,8,8,3,2,0],[0,2,3,3,3,2,0,0],[0,0,2,2,2,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
  ]},
  { level: 44, items: [
    { id: 'tideglass_ward', name: 'Tideglass Ward', slot: 'armor', rarity: 'rare', stats: { vitality: 5, hp: 12, focus: 2 }, element: 'water', pixels: [
      [0,0,0,0,0,0,0,0],[0,7,7,0,0,7,7,0],[0,2,7,7,7,7,2,0],[2,7,8,7,7,8,7,2],
      [2,7,7,1,1,7,7,2],[0,2,7,8,8,7,2,0],[0,0,7,7,7,7,0,0],[0,0,0,2,2,0,0,0],
    ]},
    { id: 'cloudsteel_bracer', name: 'Cloudsteel Bracer', slot: 'armor', rarity: 'uncommon', stats: { vitality: 4, hp: 11, dexterity: 2 }, element: 'wind', pixels: [
      [0,0,0,0,0,0,0,0],[0,2,7,7,7,7,2,0],[0,2,7,4,4,7,2,0],[0,2,7,7,7,7,2,0],
      [0,2,7,4,4,7,2,0],[0,2,7,7,7,7,2,0],[0,0,2,2,2,2,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'summit_guard', name: 'Summit Guard', slot: 'armor', rarity: 'uncommon', stats: { vitality: 4, hp: 12, focus: 2 }, element: 'wind', pixels: [
      [0,0,2,2,2,2,0,0],[0,2,7,7,7,7,2,0],[2,7,15,15,15,15,7,2],[2,7,15,2,2,15,7,2],
      [0,2,15,15,15,15,2,0],[0,2,15,7,7,15,2,0],[0,0,2,15,15,2,0,0],[0,0,0,2,2,0,0,0],
    ]},
  ]},
  { level: 45, items: [
    { id: 'harpy_talon_ring', name: 'Harpy Talon Ring', slot: 'accessory', rarity: 'rare', stats: { luck: 2, dexterity: 1 }, element: 'wind', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,2,2,2,2,0,0],[0,2,2,7,7,2,2,0],[0,2,7,1,1,7,2,0],
      [0,2,2,1,1,2,2,0],[0,0,2,2,2,2,0,0],[0,0,0,2,5,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'emberweave_vest', name: 'Emberweave Vest', slot: 'armor', rarity: 'uncommon', stats: { vitality: 4, hp: 12, focus: 2 }, element: 'fire', pixels: [
      [0,0,0,0,0,0,0,0],[0,5,5,0,0,5,5,0],[5,5,4,5,5,4,5,5],[5,4,5,5,5,5,4,5],
      [5,5,5,4,4,5,5,5],[0,5,5,5,5,5,5,0],[0,0,5,5,5,5,0,0],[0,0,0,5,5,0,0,0],
    ]},
  ]},
  { level: 46, items: [
    { id: 'cyclone_crest', name: 'Cyclone Crest', slot: 'accessory', rarity: 'epic', stats: { dexterity: 5, luck: 3 }, element: 'wind', pixels: [
      [0,0,6,0,6,0,6,0],[0,6,7,6,7,6,7,6],[0,6,6,6,6,6,6,0],[6,6,7,6,6,7,6,6],
      [6,6,6,1,1,6,6,6],[2,2,2,6,6,2,2,2],[0,2,2,2,2,2,2,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'glacier_lance', name: 'Glacier Lance', slot: 'weapon', rarity: 'rare', stats: { strength: 6, dexterity: 3 }, element: 'water', pixels: [
      [0,0,0,0,0,13,0,0],[0,0,0,0,15,13,0,0],[0,0,0,15,16,13,0,0],[0,0,15,16,14,13,0,0],
      [0,0,0,3,14,0,0,0],[0,0,0,3,0,0,0,0],[0,0,0,3,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'crag_reaver', name: 'Crag Reaver', slot: 'weapon', rarity: 'rare', stats: { strength: 5, dexterity: 3, vitality: 2 }, element: 'earth', pixels: [
      [0,0,2,2,0,0,0,0],[0,2,2,3,2,0,0,0],[0,2,3,3,2,2,0,0],[0,0,2,3,9,9,0,0],
      [0,0,0,3,9,0,0,0],[0,0,0,3,0,0,0,0],[0,0,0,4,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'coral_reaver', name: 'Coral Reaver', slot: 'weapon', rarity: 'rare', stats: { dexterity: 5, strength: 2 }, element: 'water', pixels: [
      [0,0,0,0,7,0,0,0],[0,0,0,7,4,0,0,0],[0,0,7,4,7,0,0,0],[0,0,0,7,7,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,7,0,0,0,0],[0,0,0,7,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
  ]},
  { level: 47, items: [
    { id: 'frostroot_staff', name: 'Frostroot Staff', slot: 'weapon', rarity: 'rare', stats: { intelligence: 4, focus: 3 }, element: 'water', pixels: [
      [0,0,0,2,0,0,0,0],[0,0,2,7,7,0,0,0],[0,0,7,7,7,7,0,0],[0,0,0,7,3,0,0,0],
      [0,0,0,3,0,0,0,0],[0,0,0,3,0,0,0,0],[0,3,0,3,0,3,0,0],[0,0,3,3,3,0,0,0],
    ]},
  ]},
  { level: 48, items: [
    { id: 'runic_bulwark', name: 'Runic Bulwark', slot: 'armor', rarity: 'epic', stats: { vitality: 3, hp: 8 }, element: 'earth', pixels: [
      [0,0,0,0,0,0,0,0],[0,2,2,0,0,2,2,0],[2,2,3,2,2,3,2,2],[2,3,3,6,6,3,3,2],
      [2,3,2,3,3,2,3,2],[0,2,3,6,6,3,2,0],[0,0,2,2,2,2,0,0],[0,0,0,2,2,0,0,0],
    ]},
    { id: 'duskshade_band', name: 'Duskshade Band', slot: 'accessory', rarity: 'epic', stats: { intelligence: 5, focus: 4, luck: 2 }, element: 'dark', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,8,8,8,8,0,0],[0,8,9,1,1,9,8,0],[8,9,1,7,7,1,9,8],
      [8,9,1,7,7,1,9,8],[0,8,9,1,1,9,8,0],[0,0,8,8,8,8,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'sunflare_diadem', name: 'Sunflare Diadem', slot: 'accessory', rarity: 'epic', stats: { intelligence: 6, focus: 5, luck: 3 }, element: 'light', pixels: [
      [0,0,0,0,4,0,0,0],[0,0,0,4,13,4,0,0],[0,0,4,4,12,4,4,0],[0,4,4,12,12,12,4,4],
      [0,4,4,4,4,4,4,4],[0,0,4,13,13,13,4,0],[0,0,0,4,4,4,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'thunderpeak_sigil', name: 'Thunderpeak Sigil', slot: 'accessory', rarity: 'epic', stats: { intelligence: 5, focus: 4, luck: 2, hp: 8 }, element: 'wind', pixels: [
      [0,0,0,4,4,0,0,0],[0,0,4,7,7,4,0,0],[0,4,7,15,15,7,4,0],[4,7,15,13,13,15,7,4],
      [0,4,7,15,15,7,4,0],[0,0,4,7,7,4,0,0],[0,0,0,4,4,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'quakeheart_charm', name: 'Quakeheart Charm', slot: 'accessory', rarity: 'epic', stats: { strength: 5, vitality: 4, hp: 12 }, element: 'earth', pixels: [
      [0,0,0,1,1,0,0,0],[0,0,1,3,3,1,0,0],[0,1,3,4,4,3,1,0],[1,3,4,5,5,4,3,1],
      [1,3,4,5,5,4,3,1],[0,1,3,4,4,3,1,0],[0,0,1,3,3,1,0,0],[0,0,0,1,1,0,0,0],
    ]},
  ]},
  { level: 49, items: [
    { id: 'terraheart_maul', name: 'Terraheart Maul', slot: 'weapon', rarity: 'legendary', stats: { strength: 8, vitality: 4, hp: 15 }, element: 'earth', pixels: [
      [0,1,1,1,1,1,1,0],[1,3,9,3,3,9,3,1],[1,9,3,4,4,3,9,1],[1,3,3,9,9,3,3,1],
      [0,1,3,4,4,3,1,0],[0,0,1,3,3,1,0,0],[0,0,0,9,9,0,0,0],[0,0,0,1,1,0,0,0],
    ]},
  ]},
  { level: 50, items: [
    { id: 'bone_mail', name: 'Bone Mail', slot: 'armor', rarity: 'rare', stats: { vitality: 6, hp: 20 }, element: 'dark', pixels: [
      [0,0,0,0,0,0,0,0],[0,2,2,0,0,2,2,0],[2,2,2,2,2,2,2,2],[2,2,2,2,2,2,2,2],
      [2,2,2,2,2,2,2,2],[0,2,2,2,2,2,2,0],[0,0,2,2,2,2,0,0],[0,0,0,2,2,0,0,0],
    ]},
    { id: 'thunderstrike', name: 'Thunderstrike', slot: 'weapon', rarity: 'epic', stats: { strength: 8, dexterity: 5 }, element: 'wind', pixels: [
      [0,0,0,0,7,0,0,0],[0,0,0,7,4,0,0,0],[0,0,7,4,7,0,0,0],[0,0,0,7,7,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,4,0,0,0,0],[0,0,0,4,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'soul_crystal', name: 'Soul Crystal', slot: 'accessory', rarity: 'epic', stats: { intelligence: 6, focus: 6, luck: 4 }, element: 'dark', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,8,0,0,0,0],[0,0,8,8,8,0,0,0],[0,8,8,4,8,8,0,0],
      [0,8,8,8,8,8,0,0],[0,0,8,8,8,0,0,0],[0,0,0,8,0,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'primordial_plate', name: 'Primordial Plate', slot: 'armor', rarity: 'legendary', stats: { vitality: 10, strength: 5, hp: 25 }, element: 'earth', pixels: [
      [0,0,0,0,0,0,0,0],[0,3,3,0,0,3,3,0],[3,3,4,3,3,4,3,3],[3,3,3,3,3,3,3,3],
      [3,3,3,3,3,3,3,3],[0,3,3,4,4,3,3,0],[0,0,3,3,3,3,0,0],[0,0,0,3,3,0,0,0],
    ]},
    { id: 'astral_plate', name: 'Astral Plate', slot: 'armor', rarity: 'legendary', stats: { vitality: 11, hp: 28, focus: 4 }, element: 'light', pixels: [
      [0,0,0,0,0,0,0,0],[0,4,4,0,0,4,4,0],[4,4,7,4,4,7,4,4],[4,4,4,7,7,4,4,4],
      [4,4,4,4,4,4,4,4],[0,4,4,7,7,4,4,0],[0,0,4,4,4,4,0,0],[0,0,0,4,4,0,0,0],
    ]},
    { id: 'solarflare_greatsword', name: 'Solarflare Greatsword', slot: 'weapon', rarity: 'legendary', stats: { strength: 9, dexterity: 5, hp: 18 }, element: 'fire', pixels: [
      [0,0,0,0,11,0,0,0],[0,0,0,11,12,11,0,0],[0,0,11,12,4,12,11,0],[0,11,12,4,13,4,12,11],
      [0,0,1,1,4,1,1,0],[0,0,0,0,3,0,0,0],[0,0,0,0,3,0,0,0],[0,0,0,0,1,0,0,0],
    ]},
    { id: 'mountainsplitter', name: 'Mountainsplitter', slot: 'weapon', rarity: 'legendary', stats: { strength: 9, vitality: 5, hp: 18 }, element: 'earth', pixels: [
      [0,0,2,2,2,4,0,0],[0,2,2,3,4,4,4,0],[0,0,2,3,2,4,0,0],[0,0,2,3,2,2,0,0],
      [0,0,0,2,3,0,0,0],[0,0,0,3,3,0,0,0],[0,0,0,4,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'tempest_plate', name: 'Tempest Plate', slot: 'armor', rarity: 'legendary', stats: { vitality: 10, dexterity: 5, hp: 28 }, element: 'wind', pixels: [
      [0,0,0,0,0,0,0,0],[0,7,7,0,0,7,7,0],[7,7,4,7,7,4,7,7],[7,4,7,7,7,7,4,7],
      [7,7,7,4,4,7,7,7],[0,7,7,7,7,7,7,0],[0,0,7,4,4,7,0,0],[0,0,0,7,7,0,0,0],
    ]},
  ]},
  { level: 51, items: [
    { id: 'cinderfang_blade', name: 'Cinderfang Blade', slot: 'weapon', rarity: 'epic', stats: { strength: 7, dexterity: 4, hp: 6 }, element: 'fire', pixels: [
      [0,0,0,5,0,0,0,0],[0,0,5,5,5,0,0,0],[0,0,0,5,5,0,0,0],[0,0,0,2,5,0,0,0],
      [0,0,4,4,4,4,0,0],[0,0,0,2,0,0,0,0],[0,0,0,9,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
  ]},
  { level: 52, items: [
    { id: 'quarry_maul', name: 'Quarry Maul', slot: 'weapon', rarity: 'uncommon', stats: { strength: 3, vitality: 1 }, element: 'earth', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,2,2,2,2,0,0],[0,2,2,3,3,2,2,0],[0,2,3,3,3,3,2,0],
      [0,0,2,2,2,2,0,0],[0,0,0,3,3,0,0,0],[0,0,0,3,3,0,0,0],[0,0,0,1,1,0,0,0],
    ]},
  ]},
  { level: 53, items: [
    { id: 'ashscale_vest', name: 'Ashscale Vest', slot: 'armor', rarity: 'rare', stats: { vitality: 5, hp: 16, focus: 2 }, element: 'fire', pixels: [
      [0,0,0,0,0,0,0,0],[0,5,5,0,0,5,5,0],[5,5,3,5,5,3,5,5],[5,3,5,5,5,5,3,5],
      [5,5,4,5,5,4,5,5],[0,5,5,3,3,5,5,0],[0,0,5,5,5,5,0,0],[0,0,0,1,1,0,0,0],
    ]},
  ]},
  { level: 54, items: [
    { id: 'dune_band', name: 'Dune Band', slot: 'accessory', rarity: 'common', stats: { luck: 3 }, pixels: [
      [0,0,0,0,0,0,0,0],[0,0,4,4,4,4,0,0],[0,9,4,3,3,4,9,0],[9,9,4,3,4,4,9,9],
      [9,9,4,4,4,4,9,9],[0,9,4,4,4,4,9,0],[0,0,4,4,4,4,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'carapace_shield', name: 'Carapace Shield', slot: 'armor', rarity: 'uncommon', stats: { vitality: 3, hp: 8 }, element: 'earth', pixels: [
      [0,0,0,0,0,0,0,0],[0,3,3,0,0,3,3,0],[3,3,2,3,3,2,3,3],[3,3,3,3,3,3,3,3],
      [3,2,3,3,3,3,2,3],[0,3,2,3,3,2,3,0],[0,0,3,3,3,3,0,0],[0,0,0,3,3,0,0,0],
    ]},
    { id: 'glassfang_dagger', name: 'Glassfang Dagger', slot: 'weapon', rarity: 'rare', stats: { dexterity: 4, strength: 2 }, element: 'water', pixels: [
      [0,0,0,0,7,0,0,0],[0,0,0,7,4,0,0,0],[0,0,0,7,7,0,0,0],[0,0,7,4,7,0,0,0],
      [0,0,2,2,2,0,0,0],[0,0,0,9,0,0,0,0],[0,0,0,9,0,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'wispfire_orb', name: 'Wispfire Orb', slot: 'accessory', rarity: 'epic', stats: { intelligence: 6, focus: 4 }, element: 'light', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,8,8,8,8,0,0],[0,8,7,7,7,7,8,0],[0,8,7,4,4,7,8,0],
      [0,8,7,4,4,7,8,0],[0,8,7,7,7,7,8,0],[0,0,8,8,8,8,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'sandstorm_glaive', name: 'Sandstorm Glaive', slot: 'weapon', rarity: 'legendary', stats: { strength: 8, dexterity: 4, hp: 10 }, element: 'earth', pixels: [
      [0,0,0,0,0,4,4,0],[0,0,0,0,4,4,2,0],[0,0,0,4,4,2,0,0],[0,0,4,4,2,0,0,0],
      [0,0,2,2,2,0,0,0],[0,0,0,3,0,0,0,0],[0,0,9,3,3,0,0,0],[0,0,0,3,0,0,0,0],
    ]},
  ]},
  { level: 55, items: [
    { id: 'pyreheart_charm', name: 'Pyreheart Charm', slot: 'accessory', rarity: 'epic', stats: { intelligence: 5, focus: 4, luck: 3 }, element: 'fire', pixels: [
      [0,0,2,0,0,2,0,0],[0,2,2,0,0,2,2,0],[0,0,2,2,2,2,0,0],[0,5,5,0,5,5,0,0],
      [5,5,4,5,5,4,5,0],[5,5,5,5,5,5,5,0],[0,5,5,5,5,5,0,0],[0,0,5,5,5,0,0,0],
    ]},
  ]},
  { level: 56, items: [
    { id: 'aeon_charm', name: 'Aeon Charm', slot: 'accessory', rarity: 'epic', stats: { focus: 2, intelligence: 2, hp: 4 }, element: 'light', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,4,4,4,4,0,0],[0,4,7,7,7,4,4,0],[0,4,4,7,4,4,4,0],
      [0,4,4,4,7,4,4,0],[0,4,7,7,7,7,4,0],[0,0,4,4,4,4,0,0],[0,0,0,1,1,0,0,0],
    ]},
  ]},
  { level: 57, items: [
    { id: 'molten_edge', name: 'Molten Edge', slot: 'weapon', rarity: 'legendary', stats: { strength: 8, dexterity: 5, hp: 8 }, element: 'fire', pixels: [
      [0,0,0,5,0,0,0,0],[0,0,5,5,5,0,0,0],[0,0,5,8,5,0,0,0],[0,0,5,5,5,0,0,0],
      [0,4,4,5,4,4,0,0],[0,0,8,4,8,0,0,0],[0,0,0,3,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
  ]},
  { level: 58, items: [
    { id: 'frostfang_spear', name: 'Frostfang Spear', slot: 'weapon', rarity: 'rare', stats: { dexterity: 5, strength: 3 }, element: 'water', pixels: [
      [0,0,0,0,7,0,0,0],[0,0,0,7,7,7,0,0],[0,0,0,0,7,0,0,0],[0,0,0,0,7,0,0,0],
      [0,0,0,1,1,1,0,0],[0,0,0,0,7,0,0,0],[0,0,0,0,7,0,0,0],[0,0,0,0,1,0,0,0],
    ]},
    { id: 'glacial_bulwark', name: 'Glacial Bulwark', slot: 'armor', rarity: 'epic', stats: { vitality: 7, hp: 20 }, element: 'water', pixels: [
      [0,0,0,0,0,0,0,0],[0,7,7,0,0,7,7,0],[7,7,2,7,7,2,7,7],[7,7,7,7,7,7,7,7],
      [7,7,2,7,7,2,7,7],[0,7,7,7,7,7,7,0],[0,0,7,7,7,7,0,0],[0,0,0,7,7,0,0,0],
    ]},
    { id: 'runehammer', name: 'Runehammer', slot: 'weapon', rarity: 'epic', stats: { strength: 8, vitality: 3 }, element: 'earth', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,3,3,3,3,0,0],[0,3,3,4,4,3,3,0],[0,3,3,3,3,3,3,0],
      [0,0,3,3,3,3,0,0],[0,0,0,9,9,0,0,0],[0,0,0,9,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'aurora_locket', name: 'Aurora Locket', slot: 'accessory', rarity: 'rare', stats: { luck: 4, focus: 4 }, element: 'wind', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,4,4,4,4,0,0],[0,4,6,7,7,6,4,0],[0,4,7,6,6,7,4,0],
      [0,4,6,7,7,6,4,0],[0,0,4,4,4,4,0,0],[0,0,0,4,0,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'permafrost_crown', name: 'Permafrost Crown', slot: 'accessory', rarity: 'legendary', stats: { intelligence: 7, focus: 5, hp: 12 }, element: 'water', pixels: [
      [0,7,0,7,0,7,0,0],[0,7,7,7,7,7,0,0],[7,7,2,7,2,7,7,0],[7,7,7,7,7,7,7,0],
      [0,7,2,7,7,2,7,0],[0,0,7,7,7,7,0,0],[0,0,0,7,7,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
  ]},
  { level: 59, items: [
    { id: 'inferno_aegis', name: 'Inferno Aegis', slot: 'armor', rarity: 'legendary', stats: { vitality: 9, hp: 26, intelligence: 4 }, element: 'fire', pixels: [
      [0,5,0,0,0,0,5,0],[5,5,2,0,0,2,5,5],[5,2,2,2,2,2,2,5],[2,2,4,2,2,4,2,2],
      [2,2,2,2,2,2,2,2],[0,2,2,4,4,2,2,0],[0,0,2,2,2,2,0,0],[0,0,0,1,1,0,0,0],
    ]},
  ]},
  { level: 60, items: [
    { id: 'shadow_orb', name: 'Shadow Orb', slot: 'accessory', rarity: 'rare', stats: { focus: 7, intelligence: 5 }, element: 'dark', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,8,8,0,0,0],[0,0,8,8,8,8,0,0],[0,8,8,8,8,8,8,0],
      [0,8,8,8,8,8,8,0],[0,0,8,8,8,8,0,0],[0,0,0,8,8,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'starforged_blade', name: 'Starforged Blade', slot: 'weapon', rarity: 'epic', stats: { strength: 9, dexterity: 6, intelligence: 3 }, element: 'light', pixels: [
      [0,0,0,0,7,0,0,0],[0,0,0,7,4,0,0,0],[0,0,0,7,7,0,0,0],[0,0,0,4,7,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,4,0,0,0,0],[0,0,0,4,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'arcane_bulwark', name: 'Arcane Bulwark', slot: 'armor', rarity: 'epic', stats: { vitality: 8, hp: 25, intelligence: 4 }, element: 'light', pixels: [
      [0,0,0,0,0,0,0,0],[0,7,7,0,0,7,7,0],[7,7,4,7,7,4,7,7],[7,7,7,7,7,7,7,7],
      [7,7,7,7,7,7,7,7],[0,7,7,7,7,7,7,0],[0,0,7,7,7,7,0,0],[0,0,0,7,7,0,0,0],
    ]},
    { id: 'cosmic_seal', name: 'Cosmic Seal', slot: 'accessory', rarity: 'legendary', stats: { strength: 5, vitality: 5, dexterity: 5, luck: 5, intelligence: 5, focus: 5 }, element: 'light', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,4,4,4,4,0,0],[0,4,7,5,6,7,4,0],[0,4,5,4,4,6,4,0],
      [0,4,7,6,5,7,4,0],[0,0,4,4,4,4,0,0],[0,0,0,4,0,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'emberglass_fang', name: 'Emberglass Fang', slot: 'weapon', rarity: 'epic', stats: { strength: 9, dexterity: 6, intelligence: 3 }, element: 'fire', pixels: [
      [0,0,0,0,4,0,0,0],[0,0,0,4,3,4,0,0],[0,0,0,3,3,4,0,0],[0,0,0,2,3,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,2,0,0,0,0],[0,0,0,1,0,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'tidebound_crest', name: 'Tidebound Crest', slot: 'armor', rarity: 'rare', stats: { vitality: 8, hp: 25, focus: 3 }, element: 'water', pixels: [
      [0,0,0,0,0,0,0,0],[0,1,1,0,0,1,1,0],[1,2,3,1,1,3,2,1],[1,2,3,3,3,3,2,1],
      [1,2,2,3,3,2,2,1],[0,1,2,4,4,2,1,0],[0,0,1,2,2,1,0,0],[0,0,0,1,1,0,0,0],
    ]},
    { id: 'galewoven_cloak', name: 'Galewoven Cloak', slot: 'armor', rarity: 'epic', stats: { dexterity: 7, focus: 5, hp: 12 }, element: 'wind', pixels: [
      [0,0,0,0,0,0,0,0],[0,1,1,0,0,1,1,0],[1,2,3,1,1,3,2,1],[1,2,3,3,3,3,2,1],
      [0,1,2,3,3,2,1,0],[0,0,1,3,3,1,0,0],[0,0,4,1,1,4,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'moonshard_sigil', name: 'Moonshard Sigil', slot: 'accessory', rarity: 'epic', stats: { intelligence: 7, focus: 6, luck: 3 }, element: 'light', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,1,1,1,1,0,0],[0,1,2,3,3,2,1,0],[0,1,3,4,4,3,1,0],
      [0,1,2,3,3,2,1,0],[0,0,1,1,1,1,0,0],[0,0,0,1,1,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'nightfall_crown', name: 'Nightfall Crown', slot: 'accessory', rarity: 'legendary', stats: { strength: 6, vitality: 6, dexterity: 6, luck: 6, intelligence: 6, focus: 6 }, element: 'dark', pixels: [
      [0,1,0,1,0,1,0,0],[0,2,1,2,1,2,0,0],[1,2,3,2,3,2,1,0],[1,2,3,4,3,2,1,0],
      [0,1,2,3,2,1,0,0],[0,0,1,2,1,0,0,0],[0,0,0,1,0,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
  ]},
  { level: 61, items: [
    { id: 'emberforged_ring', name: 'Emberforged Ring', slot: 'accessory', rarity: 'epic', stats: { strength: 6, luck: 3, hp: 8 }, element: 'fire', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,4,4,4,4,0,0],[0,4,4,5,5,4,4,0],[0,4,5,0,0,5,4,0],
      [0,4,5,0,0,5,4,0],[0,4,4,5,5,4,4,0],[0,0,4,4,4,4,0,0],[0,0,0,0,0,0,0,0],
    ]},
  ]},
  { level: 62, items: [
    { id: 'glacier_fang', name: 'Glacier Fang', slot: 'weapon', rarity: 'rare', stats: { dexterity: 5, strength: 2 }, element: 'water', pixels: [
      [0,0,0,0,0,0,7,0],[0,0,0,0,0,7,7,0],[0,0,0,0,7,7,0,0],[0,0,0,7,7,0,0,0],
      [0,0,2,2,2,0,0,0],[0,0,0,3,0,0,0,0],[0,0,0,3,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
  ]},
  { level: 63, items: [
    { id: 'emberfang_axe', name: 'Emberfang Axe', slot: 'weapon', rarity: 'rare', stats: { strength: 6, dexterity: 2 }, element: 'fire', pixels: [
      [0,0,0,5,5,0,0,0],[0,0,5,4,5,0,0,0],[0,0,5,4,4,5,0,0],[0,0,0,4,4,5,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,3,0,0,0,0],[0,0,0,3,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'basalt_carapace', name: 'Basalt Carapace', slot: 'armor', rarity: 'rare', stats: { vitality: 6, hp: 18 }, element: 'earth', pixels: [
      [0,0,0,0,0,0,0,0],[0,3,3,0,0,3,3,0],[3,3,2,3,3,2,3,3],[3,3,3,3,3,3,3,3],
      [3,2,3,3,3,3,2,3],[0,3,3,2,2,3,3,0],[0,0,3,3,3,3,0,0],[0,0,0,3,3,0,0,0],
    ]},
  ]},
  { level: 64, items: [
    { id: 'gale_signet', name: 'Gale Signet', slot: 'accessory', rarity: 'rare', stats: { dexterity: 4, luck: 3 }, element: 'wind', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,4,4,4,4,0,0],[0,4,4,4,4,4,4,0],[0,4,4,6,6,4,4,0],
      [0,4,4,6,6,4,4,0],[0,0,4,4,4,4,0,0],[0,0,0,4,4,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'tideglass_mantle', name: 'Tideglass Mantle', slot: 'armor', rarity: 'epic', stats: { intelligence: 6, focus: 4, hp: 12 }, element: 'water', pixels: [
      [0,0,0,0,0,0,0,0],[0,7,7,0,0,7,7,0],[7,7,2,7,7,2,7,7],[7,7,7,7,7,7,7,7],
      [7,2,7,7,7,7,2,7],[0,7,7,2,2,7,7,0],[0,0,7,7,7,7,0,0],[0,0,0,7,7,0,0,0],
    ]},
  ]},
  { level: 65, items: [
    { id: 'dawnprism_amulet', name: 'Dawnprism Amulet', slot: 'accessory', rarity: 'epic', stats: { luck: 4, focus: 4, intelligence: 2 }, element: 'light', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,4,6,6,4,0,0],[0,4,6,7,7,6,4,0],[4,6,7,4,4,7,6,4],
      [0,4,6,7,7,6,4,0],[0,0,4,6,6,4,0,0],[0,0,0,4,4,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
  ]},
  { level: 66, items: [
    { id: 'frostbound_plate', name: 'Frostbound Plate', slot: 'armor', rarity: 'epic', stats: { vitality: 6, hp: 22, focus: 2 }, element: 'water', pixels: [
      [0,0,0,0,0,0,0,0],[0,7,7,0,0,7,7,0],[7,7,2,7,7,2,7,7],[7,7,7,7,7,7,7,7],
      [7,7,7,2,2,7,7,7],[0,7,7,2,2,7,7,0],[0,0,7,7,7,7,0,0],[0,0,0,7,7,0,0,0],
    ]},
  ]},
  { level: 67, items: [
    { id: 'glacier_warden_plate', name: 'Glacier Warden Plate', slot: 'armor', rarity: 'epic', stats: { vitality: 7, hp: 24, focus: 3 }, element: 'water', pixels: [
      [0,0,0,0,0,0,0,0],[0,7,7,0,0,7,7,0],[7,7,2,7,7,2,7,7],[7,7,7,7,7,7,7,7],
      [7,7,7,2,2,7,7,7],[0,7,7,7,7,7,7,0],[0,0,7,7,7,7,0,0],[0,0,0,7,7,0,0,0],
    ]},
  ]},
  { level: 68, items: [
    { id: 'stormcaller_staff', name: 'Stormcaller Staff', slot: 'weapon', rarity: 'epic', stats: { intelligence: 7, focus: 5 }, element: 'wind', pixels: [
      [0,0,0,6,6,0,0,0],[0,0,6,6,6,6,0,0],[0,0,0,6,6,0,0,0],[0,0,0,3,3,0,0,0],
      [0,0,0,3,0,0,0,0],[0,0,0,3,0,0,0,0],[0,0,0,3,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
  ]},
  { level: 69, items: [
    { id: 'obsidian_greaves', name: 'Obsidian Greaves', slot: 'armor', rarity: 'rare', stats: { vitality: 6, strength: 4, hp: 18 }, element: 'dark', pixels: [
      [0,0,0,0,0,0,0,0],[0,8,8,0,0,8,8,0],[0,8,8,0,0,8,8,0],[0,8,8,0,0,8,8,0],
      [0,8,8,0,0,8,8,0],[0,8,8,8,8,8,8,0],[0,8,8,8,8,8,8,0],[0,1,1,0,0,1,1,0],
    ]},
  ]},
  { level: 72, items: [
    { id: 'ember_sigil', name: 'Ember Sigil', slot: 'accessory', rarity: 'epic', stats: { intelligence: 5, focus: 4, luck: 2 }, element: 'fire', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,4,4,4,4,0,0],[0,4,4,5,5,4,4,0],[0,4,5,5,5,5,4,0],
      [0,4,5,5,5,5,4,0],[0,4,4,5,5,4,4,0],[0,0,4,4,4,4,0,0],[0,0,0,0,0,0,0,0],
    ]},
  ]},
  { level: 73, items: [
    { id: 'quarry_heart_plate', name: 'Quarry Heart Plate', slot: 'armor', rarity: 'rare', stats: { vitality: 7, hp: 22 }, element: 'earth', pixels: [
      [0,0,0,0,0,0,0,0],[0,2,2,0,0,2,2,0],[2,2,3,2,2,3,2,2],[2,3,3,3,3,3,3,2],
      [2,3,3,6,6,3,3,2],[0,2,3,6,6,3,2,0],[0,0,2,3,3,2,0,0],[0,0,0,2,2,0,0,0],
    ]},
  ]},
  { level: 74, items: [
    { id: 'cinderfang_glaive', name: 'Cinderfang Glaive', slot: 'weapon', rarity: 'epic', stats: { strength: 9, dexterity: 4 }, element: 'fire', pixels: [
      [0,0,0,0,0,5,5,0],[0,0,0,0,5,4,5,0],[0,0,0,5,4,5,0,0],[0,0,5,4,5,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,3,0,0,0,0],[0,0,0,3,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
  ]},
  { level: 75, items: [
    { id: 'tideglass_band', name: 'Tideglass Band', slot: 'accessory', rarity: 'rare', stats: { intelligence: 5, focus: 4, hp: 8 }, element: 'water', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,7,7,7,7,0,0],[0,7,7,2,2,7,7,0],[0,7,2,2,2,2,7,0],
      [0,7,7,2,2,7,7,0],[0,0,7,7,7,7,0,0],[0,0,0,7,7,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
  ]},
  { level: 76, items: [
    { id: 'sunforge_aegis', name: 'Sunforge Aegis', slot: 'armor', rarity: 'epic', stats: { vitality: 8, focus: 5, hp: 24 }, element: 'light', pixels: [
      [0,0,0,4,4,0,0,0],[0,0,4,4,4,4,0,0],[0,4,4,2,2,4,4,0],[4,4,2,4,4,2,4,4],
      [4,4,4,4,4,4,4,4],[0,4,4,2,2,4,4,0],[0,0,4,4,4,4,0,0],[0,0,0,4,4,0,0,0],
    ]},
  ]},
  { level: 77, items: [
    { id: 'umbral_signet', name: 'Umbral Signet', slot: 'accessory', rarity: 'legendary', stats: { intelligence: 7, luck: 5, hp: 10 }, element: 'dark', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,8,8,8,8,0,0],[0,8,8,2,2,8,8,0],[0,8,2,8,8,2,8,0],
      [0,8,8,2,2,8,8,0],[0,0,8,8,8,8,0,0],[0,0,0,1,1,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
  ]},
  { level: 78, items: [
    { id: 'stormpiercer', name: 'Stormpiercer', slot: 'weapon', rarity: 'epic', stats: { dexterity: 7, strength: 3, luck: 2 }, element: 'wind', pixels: [
      [0,0,0,0,6,0,0,0],[0,0,0,6,6,6,0,0],[0,0,0,0,6,0,0,0],[0,0,0,0,6,0,0,0],
      [0,0,0,0,3,0,0,0],[0,0,1,1,1,0,0,0],[0,0,0,0,3,0,0,0],[0,0,0,0,1,0,0,0],
    ]},
  ]},
  { level: 79, items: [
    { id: 'hoarfrost_hammer', name: 'Hoarfrost Hammer', slot: 'weapon', rarity: 'rare', stats: { strength: 9, vitality: 4 }, element: 'water', pixels: [
      [0,0,7,7,7,7,0,0],[0,7,7,3,3,7,7,0],[0,7,3,3,3,3,7,0],[0,0,7,7,7,7,0,0],
      [0,0,0,3,3,0,0,0],[0,0,0,3,3,0,0,0],[0,0,0,3,3,0,0,0],[0,0,0,1,1,0,0,0],
    ]},
  ]},
  { level: 85, items: [
    { id: 'void_crown', name: 'Void Crown', slot: 'accessory', rarity: 'legendary', stats: { intelligence: 7, focus: 6, luck: 4, hp: 10 }, element: 'dark', pixels: [
      [0,8,0,8,0,8,0,0],[0,8,8,8,8,8,0,0],[8,8,5,8,5,8,8,0],[8,8,8,5,8,8,8,0],
      [0,8,8,8,8,8,0,0],[0,0,8,8,8,0,0,0],[0,0,0,8,0,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'chrono_hammer', name: 'Chrono Hammer', slot: 'weapon', rarity: 'legendary', stats: { strength: 12, vitality: 8, hp: 30 }, element: 'light', pixels: [
      [0,1,1,1,1,1,1,0],[1,4,4,7,7,4,4,1],[1,4,7,4,4,7,4,1],[1,7,4,4,4,4,7,1],
      [1,4,7,4,4,7,4,1],[1,4,4,7,7,4,4,1],[0,1,1,3,3,1,1,0],[0,0,0,3,3,0,0,0],
    ]},
  ]},
  { level: 70, items: [
    { id: 'hellfire_claymore', name: 'Hellfire Claymore', slot: 'weapon', rarity: 'rare', stats: { strength: 8, dexterity: 4 }, element: 'fire', pixels: [
      [0,0,0,5,0,0,0,0],[0,0,5,4,5,0,0,0],[0,0,0,5,5,0,0,0],[0,0,5,5,0,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,9,0,0,0,0],[0,0,0,9,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'tempest_robe', name: 'Tempest Robe', slot: 'armor', rarity: 'epic', stats: { intelligence: 8, focus: 6, hp: 15 }, element: 'wind', pixels: [
      [0,0,0,0,0,0,0,0],[0,7,7,0,0,7,7,0],[7,7,4,7,7,4,7,7],[7,7,7,7,7,7,7,7],
      [7,7,7,7,7,7,7,7],[0,7,7,4,4,7,7,0],[0,0,7,7,7,7,0,0],[0,0,0,7,7,0,0,0],
    ]},
    { id: 'iron_will_ring', name: 'Iron Will Ring', slot: 'accessory', rarity: 'epic', stats: { vitality: 7, strength: 5, hp: 20 }, element: 'earth', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,2,2,2,2,0,0],[0,2,2,2,2,2,2,0],[0,2,2,4,4,2,2,0],
      [0,2,2,2,2,2,2,0],[0,0,2,2,2,2,0,0],[0,0,0,2,2,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'genesis_scythe', name: 'Genesis Scythe', slot: 'weapon', rarity: 'legendary', stats: { strength: 12, dexterity: 7, hp: 15 }, element: 'dark', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,0,8,8,0,0],[0,0,0,8,8,4,0,0],[0,0,8,8,4,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,8,0,0,0,0],[0,0,0,8,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'frostplate_armor', name: 'Frostplate Armor', slot: 'armor', rarity: 'epic', stats: { vitality: 7, hp: 22, focus: 3 }, element: 'water', pixels: [
      [0,0,0,0,0,0,0,0],[0,7,7,0,0,7,7,0],[7,7,2,7,7,2,7,7],[7,7,7,7,7,7,7,7],
      [7,2,7,7,7,7,2,7],[0,7,7,2,2,7,7,0],[0,0,7,7,7,7,0,0],[0,0,0,7,7,0,0,0],
    ]},
    { id: 'ember_ring', name: 'Ember Ring', slot: 'accessory', rarity: 'rare', stats: { intelligence: 4, focus: 3, luck: 2 }, element: 'fire', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,5,5,0,0,0],[0,0,4,5,5,4,0,0],[0,4,4,5,5,4,4,0],
      [0,4,4,5,5,4,4,0],[0,0,4,4,4,4,0,0],[0,0,0,4,4,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'glacier_signet', name: 'Glacier Signet', slot: 'accessory', rarity: 'epic', stats: { vitality: 5, focus: 4, intelligence: 3 }, element: 'water', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,7,7,0,0,0],[0,0,7,2,2,7,0,0],[0,7,7,2,2,7,7,0],
      [0,0,7,7,7,7,0,0],[0,0,0,7,7,0,0,0],[0,0,0,2,2,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'volatile_wand', name: 'Volatile Wand', slot: 'weapon', rarity: 'rare', stats: { intelligence: 6, focus: 5 }, element: 'fire', pixels: [
      [0,0,0,5,4,0,0,0],[0,0,5,4,5,0,0,0],[0,0,4,5,4,0,0,0],[0,0,0,3,0,0,0,0],
      [0,0,0,3,0,0,0,0],[0,0,0,3,0,0,0,0],[0,0,0,3,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
  ]},
  { level: 71, items: [
    { id: 'phoenix_heart', name: 'Phoenix Heart', slot: 'accessory', rarity: 'legendary', stats: { vitality: 6, luck: 5, intelligence: 3, hp: 20 }, element: 'fire', pixels: [
      [0,0,0,0,0,0,0,0],[0,5,5,0,0,5,5,0],[5,5,4,5,5,4,5,5],[5,4,4,4,4,4,4,5],
      [5,5,4,4,4,4,5,5],[0,5,5,4,4,5,5,0],[0,0,5,5,5,5,0,0],[0,0,0,5,5,0,0,0],
    ]},
  ]},
  { level: 80, items: [
    { id: 'leviathan_scale', name: 'Leviathan Scale', slot: 'armor', rarity: 'rare', stats: { vitality: 8, hp: 25 }, element: 'water', pixels: [
      [0,0,0,0,0,0,0,0],[0,7,7,0,0,7,7,0],[7,7,7,7,7,7,7,7],[7,7,7,7,7,7,7,7],
      [7,7,7,7,7,7,7,7],[0,7,7,7,7,7,7,0],[0,0,7,7,7,7,0,0],[0,0,0,7,7,0,0,0],
    ]},
    { id: 'sundering_axe', name: 'Sundering Axe', slot: 'weapon', rarity: 'epic', stats: { strength: 11, vitality: 5 }, element: 'earth', pixels: [
      [0,0,0,4,4,0,0,0],[0,0,4,4,4,0,0,0],[0,0,4,4,4,0,0,0],[0,0,0,4,4,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,4,0,0,0,0],[0,0,0,4,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'timekeepers_orb', name: 'Timekeeper\'s Orb', slot: 'accessory', rarity: 'epic', stats: { intelligence: 8, focus: 8, dexterity: 5 }, element: 'light', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,4,4,0,0,0],[0,0,4,7,7,4,0,0],[0,4,7,4,7,7,4,0],
      [0,4,7,7,4,7,4,0],[0,0,4,7,7,4,0,0],[0,0,0,4,4,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'godsend_plate', name: 'Godsend Plate', slot: 'armor', rarity: 'legendary', stats: { vitality: 12, strength: 6, hp: 30 }, element: 'light', pixels: [
      [0,0,0,0,0,0,0,0],[0,4,4,0,0,4,4,0],[4,4,7,4,4,7,4,4],[4,4,4,4,4,4,4,4],
      [4,4,4,4,4,4,4,4],[0,4,4,7,7,4,4,0],[0,0,4,4,4,4,0,0],[0,0,0,4,4,0,0,0],
    ]},
    { id: 'voidforged_blade', name: 'Voidforged Blade', slot: 'weapon', rarity: 'epic', stats: { strength: 10, dexterity: 6, hp: 20 }, element: 'dark', pixels: [
      [0,0,0,0,0,8,0,0],[0,0,0,0,8,1,8,0],[0,0,0,8,1,1,8,0],[0,0,8,1,1,8,0,0],
      [0,1,8,8,8,0,0,0],[0,0,1,8,1,0,0,0],[0,0,0,8,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
  ]},
  { level: 81, items: [
    { id: 'tidewrought_blade', name: 'Tidewrought Blade', slot: 'weapon', rarity: 'rare', stats: { dexterity: 6, strength: 3 }, element: 'water', pixels: [
      [0,0,0,0,7,0,0,0],[0,0,0,7,7,7,0,0],[0,0,7,2,7,0,0,0],[0,0,0,7,7,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,3,0,0,0,0],[0,0,0,3,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
  ]},
  { level: 82, items: [
    { id: 'thunderheart_charm', name: 'Thunderheart Charm', slot: 'accessory', rarity: 'rare', stats: { dexterity: 6, luck: 5 }, element: 'wind', pixels: [
      [0,0,0,4,4,0,0,0],[0,0,4,4,0,0,0,0],[0,0,0,4,4,0,0,0],[0,0,0,0,4,4,0,0],
      [0,0,5,5,4,0,0,0],[0,5,5,5,5,0,0,0],[0,0,5,5,0,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'chrono_shard', name: 'Chrono Shard', slot: 'accessory', rarity: 'rare', stats: { dexterity: 8, luck: 6, focus: 5 }, element: 'light', pixels: [
      [0,0,0,7,7,0,0,0],[0,0,7,4,4,7,0,0],[0,7,4,7,7,4,7,0],[0,7,4,7,4,4,7,0],
      [0,7,4,7,7,4,7,0],[0,0,7,4,4,7,0,0],[0,0,0,7,7,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
  ]},
  { level: 83, items: [
    { id: 'galebound_mantle', name: 'Galebound Mantle', slot: 'armor', rarity: 'epic', stats: { dexterity: 7, intelligence: 5, hp: 14 }, element: 'wind', pixels: [
      [0,0,0,0,0,0,0,0],[0,7,7,0,0,7,7,0],[7,7,2,7,7,2,7,7],[7,7,7,7,7,7,7,7],
      [7,2,7,7,7,7,2,7],[0,7,7,2,2,7,7,0],[0,0,7,7,7,7,0,0],[0,0,0,7,7,0,0,0],
    ]},
    { id: 'abyssal_mail', name: 'Abyssal Mail', slot: 'armor', rarity: 'epic', stats: { vitality: 9, intelligence: 7, hp: 25 }, element: 'dark', pixels: [
      [0,0,0,0,0,0,0,0],[0,1,1,0,0,1,1,0],[1,8,2,1,1,2,8,1],[1,8,8,2,2,8,8,1],
      [1,8,2,8,8,2,8,1],[0,1,2,8,8,2,1,0],[0,0,1,2,2,1,0,0],[0,0,0,1,1,0,0,0],
    ]},
  ]},
  { level: 84, items: [
    { id: 'obsidian_gauntlets', name: 'Obsidian Gauntlets', slot: 'armor', rarity: 'epic', stats: { strength: 6, vitality: 6, hp: 18 }, element: 'dark', pixels: [
      [0,0,0,0,0,0,0,0],[0,1,1,0,0,1,1,0],[1,2,1,0,0,1,2,1],[1,8,2,1,1,2,8,1],
      [0,1,2,2,2,2,1,0],[0,1,8,2,2,8,1,0],[0,1,2,2,2,2,1,0],[0,0,1,1,1,1,0,0],
    ]},
    { id: 'temporal_cloak', name: 'Temporal Cloak', slot: 'armor', rarity: 'rare', stats: { dexterity: 7, luck: 8, focus: 6 }, element: 'light', pixels: [
      [0,0,0,0,0,0,0,0],[0,7,7,0,0,7,7,0],[7,4,7,7,7,7,4,7],[7,7,7,4,4,7,7,7],
      [7,7,4,7,7,4,7,7],[0,7,7,7,7,7,7,0],[0,0,7,4,4,7,0,0],[0,0,0,7,7,0,0,0],
    ]},
  ]},
  { level: 86, items: [
    { id: 'obsidian_locket', name: 'Obsidian Locket', slot: 'accessory', rarity: 'rare', stats: { luck: 6, focus: 5 }, element: 'dark', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,1,1,0,0,0],[0,0,1,1,1,1,0,0],[0,1,1,8,8,1,1,0],
      [0,0,1,8,8,1,0,0],[0,0,0,1,1,0,0,0],[0,0,0,1,0,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
  ]},
  { level: 87, items: [
    { id: 'sunfire_scepter', name: 'Sunfire Scepter', slot: 'weapon', rarity: 'epic', stats: { intelligence: 9, focus: 6, hp: 8 }, element: 'light', pixels: [
      [0,0,0,4,4,0,0,0],[0,0,4,5,5,4,0,0],[0,4,5,4,4,5,4,0],[0,0,4,5,5,4,0,0],
      [0,0,0,4,4,0,0,0],[0,0,0,3,0,0,0,0],[0,0,0,3,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
  ]},
  { level: 88, items: [
    { id: 'eclipse_fang', name: 'Eclipse Fang', slot: 'weapon', rarity: 'epic', stats: { strength: 12, dexterity: 6, hp: 10 }, element: 'dark', pixels: [
      [0,0,0,0,8,0,0,0],[0,0,0,8,1,0,0,0],[0,0,8,1,1,0,0,0],[0,0,8,1,1,0,0,0],
      [0,0,0,1,1,8,0,0],[0,0,0,1,1,0,0,0],[0,0,1,1,0,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
  ]},
  { level: 89, items: [
    { id: 'aegis_of_dawn', name: 'Aegis of Dawn', slot: 'armor', rarity: 'legendary', stats: { vitality: 13, focus: 7, hp: 32 }, element: 'light', pixels: [
      [0,0,0,0,0,0,0,0],[0,4,4,0,0,4,4,0],[4,4,2,4,4,2,4,4],[4,4,4,4,4,4,4,4],
      [4,4,4,7,7,4,4,4],[0,4,4,7,7,4,4,0],[0,0,4,4,4,4,0,0],[0,0,0,4,4,0,0,0],
    ]},
  ]},
  { level: 90, items: [
    { id: 'void_stone', name: 'Void Stone', slot: 'accessory', rarity: 'rare', stats: { luck: 8, focus: 7 }, element: 'dark', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,8,8,0,0,0],[0,0,8,8,8,8,0,0],[0,8,8,8,8,8,8,0],
      [0,8,8,8,8,8,8,0],[0,0,8,8,8,8,0,0],[0,0,0,8,8,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'worldeater', name: 'Worldeater', slot: 'weapon', rarity: 'epic', stats: { strength: 13, dexterity: 6, hp: 15 }, element: 'dark', pixels: [
      [0,0,0,0,8,0,0,0],[0,0,0,8,8,0,0,0],[0,0,8,8,5,0,0,0],[0,0,0,8,8,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,5,0,0,0,0],[0,0,0,5,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
    { id: 'ethereal_shroud', name: 'Ethereal Shroud', slot: 'armor', rarity: 'epic', stats: { intelligence: 9, focus: 7, dexterity: 5 }, element: 'wind', pixels: [
      [0,0,0,0,0,0,0,0],[0,7,7,0,0,7,7,0],[7,7,4,7,7,4,7,7],[7,7,7,7,7,7,7,7],
      [7,7,7,7,7,7,7,7],[0,7,7,4,4,7,7,0],[0,0,7,7,7,7,0,0],[0,0,0,7,7,0,0,0],
    ]},
    { id: 'ultima_blade', name: 'Ultima Blade', slot: 'weapon', rarity: 'legendary', stats: { strength: 15, dexterity: 10, intelligence: 5 }, element: 'light', pixels: [
      [0,0,0,0,4,7,0,0],[0,0,0,4,7,0,0,0],[0,0,4,7,4,0,0,0],[0,0,0,4,7,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,4,0,0,0,0],[0,0,0,4,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
  ]},
  { level: 91, items: [
    { id: 'astral_edge', name: 'Astral Edge', slot: 'weapon', rarity: 'rare', stats: { strength: 9, dexterity: 5 }, element: 'light', pixels: [
      [0,0,0,0,7,0,0,0],[0,0,0,7,4,0,0,0],[0,0,7,4,7,0,0,0],[0,0,7,4,0,0,0,0],
      [0,0,1,1,1,0,0,0],[0,0,0,4,0,0,0,0],[0,0,0,4,0,0,0,0],[0,0,0,1,0,0,0,0],
    ]},
  ]},
  { level: 92, items: [
    { id: 'starlit_aegis', name: 'Starlit Aegis', slot: 'armor', rarity: 'rare', stats: { vitality: 8, hp: 24 }, element: 'light', pixels: [
      [0,0,0,0,0,0,0,0],[0,4,4,0,0,4,4,0],[4,4,7,4,4,7,4,4],[4,4,4,4,4,4,4,4],
      [0,4,4,7,7,4,4,0],[0,0,4,4,4,4,0,0],[0,0,0,4,4,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
  ]},
  { level: 93, items: [
    { id: 'comet_signet', name: 'Comet Signet', slot: 'accessory', rarity: 'epic', stats: { dexterity: 7, luck: 5 }, element: 'wind', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,6,6,6,6,0,0],[0,6,6,4,4,6,6,0],[0,6,4,6,6,4,6,0],
      [0,6,6,4,4,6,6,0],[0,0,6,6,6,6,0,0],[0,0,0,4,4,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
  ]},
  { level: 94, items: [
    { id: 'nebula_veil', name: 'Nebula Veil', slot: 'armor', rarity: 'epic', stats: { intelligence: 8, focus: 6, hp: 16 }, element: 'dark', pixels: [
      [0,0,0,0,0,0,0,0],[0,8,8,0,0,8,8,0],[8,8,7,8,8,7,8,8],[8,8,8,8,8,8,8,8],
      [8,8,8,8,8,8,8,8],[0,8,8,7,7,8,8,0],[0,0,8,8,8,8,0,0],[0,0,0,8,8,0,0,0],
    ]},
  ]},
  { level: 95, items: [
    { id: 'singularity_core', name: 'Singularity Core', slot: 'accessory', rarity: 'epic', stats: { intelligence: 7, focus: 7, luck: 4 }, element: 'dark', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,8,8,0,0,0],[0,0,8,8,8,8,0,0],[0,8,8,5,5,8,8,0],
      [0,8,8,5,5,8,8,0],[0,0,8,8,8,8,0,0],[0,0,0,8,8,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
  ]},
  { level: 96, items: [
    { id: 'eclipse_diadem', name: 'Eclipse Diadem', slot: 'accessory', rarity: 'legendary', stats: { intelligence: 9, focus: 8, luck: 5 }, element: 'dark', pixels: [
      [0,8,0,8,0,8,0,0],[0,8,8,8,8,8,0,0],[8,8,4,8,4,8,8,0],[8,4,1,4,1,4,8,0],
      [0,8,4,8,4,8,0,0],[0,0,8,8,8,0,0,0],[0,0,0,8,0,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
  ]},
  { level: 99, items: [
    { id: 'maelstrom_spear', name: 'Maelstrom Spear', slot: 'weapon', rarity: 'rare', stats: { dexterity: 9, strength: 6 }, element: 'water', pixels: [
      [0,0,0,0,7,0,0,0],[0,0,0,7,7,7,0,0],[0,0,0,0,7,0,0,0],[0,0,0,0,7,0,0,0],
      [0,0,0,1,1,1,0,0],[0,0,0,0,7,0,0,0],[0,0,0,0,7,0,0,0],[0,0,0,0,1,0,0,0],
    ]},
    { id: 'immortal_vestments', name: 'Immortal Vestments', slot: 'armor', rarity: 'epic', stats: { vitality: 10, hp: 30, intelligence: 6, focus: 5 }, element: 'light', pixels: [
      [0,0,0,0,0,0,0,0],[0,4,4,0,0,4,4,0],[4,4,7,4,4,7,4,4],[4,4,4,4,4,4,4,4],
      [4,4,4,4,4,4,4,4],[0,4,4,7,7,4,4,0],[0,0,4,4,4,4,0,0],[0,0,0,4,4,0,0,0],
    ]},
    { id: 'nexus_crown', name: 'Nexus Crown', slot: 'accessory', rarity: 'epic', stats: { intelligence: 10, focus: 8, luck: 6 }, element: 'wind', pixels: [
      [0,4,0,4,0,4,0,0],[0,4,7,4,7,4,0,0],[4,4,4,7,4,4,4,0],[0,4,4,4,4,4,0,0],
      [0,0,4,4,4,4,0,0],[0,0,0,4,4,0,0,0],[0,0,0,4,4,0,0,0],[0,0,0,0,0,0,0,0],
    ]},
    { id: 'gods_tear', name: 'God\'s Tear', slot: 'accessory', rarity: 'legendary', stats: { strength: 8, vitality: 8, dexterity: 8, luck: 8, intelligence: 8, focus: 8, hp: 20 }, element: 'light', pixels: [
      [0,0,0,0,0,0,0,0],[0,0,0,4,4,0,0,0],[0,0,4,7,7,4,0,0],[0,4,7,7,7,7,4,0],
      [0,4,7,7,7,7,4,0],[0,0,4,7,7,4,0,0],[0,0,0,4,4,0,0,0],[0,0,0,0,4,0,0,0],
    ]},
    { id: 'voidheart_talisman', name: 'Voidheart Talisman', slot: 'accessory', rarity: 'legendary', stats: { intelligence: 12, focus: 10, luck: 8 }, element: 'dark', pixels: [
      [0,0,0,0,8,0,0,0],[0,0,0,8,8,8,0,0],[0,0,8,8,6,8,8,0],[0,8,8,6,8,6,8,8],
      [0,8,8,8,8,8,8,8],[0,0,8,8,8,8,8,0],[0,0,0,8,8,8,0,0],[0,0,0,0,8,0,0,0],
    ]},
  ]},
];

export const ITEM_ASSETS: PixelItemAsset[] = ITEM_TIERS.flatMap((tier) =>
  tier.items.map((item) => ({
    ...item,
    requiredLevel: tier.level
  }))
);
