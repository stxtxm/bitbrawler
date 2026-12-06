export type CosmeticFamily = 'avatar' | 'trail' | 'frame' | 'seasonal';

export type CosmeticSlot = Exclude<CosmeticFamily, 'seasonal'>;

export type CosmeticTier = 'common' | 'rare' | 'epic' | 'legendary';

export interface CosmeticPalette {
  skinColor?: string;
  hairColor?: string;
  shirtColor?: string;
  pantsColor?: string;
  eyeColor?: string;
}

export interface CosmeticItem {
  id: string;
  label: string;
  family: CosmeticFamily;
  price: number;
  tier: CosmeticTier;
  palette?: CosmeticPalette;
}

export const COSMETIC_FAMILIES: CosmeticFamily[] = ['avatar', 'trail', 'frame', 'seasonal'];

export const COSMETIC_SLOTS: CosmeticSlot[] = ['avatar', 'trail', 'frame'];

export function isCosmeticSlot(family: CosmeticFamily): family is CosmeticSlot {
  return family !== 'seasonal';
}

export const COSMETIC_CATALOG: CosmeticItem[] = [
  {
    id: 'avatar_ember',
    label: 'Braise',
    family: 'avatar',
    price: 120,
    tier: 'common',
    palette: { hairColor: '#c0392b', shirtColor: '#b03a3a', pantsColor: '#2f3b4a' },
  },
  {
    id: 'avatar_frost',
    label: 'Givre',
    family: 'avatar',
    price: 260,
    tier: 'rare',
    palette: { hairColor: '#a8d8ea', shirtColor: '#3f6f9f', pantsColor: '#2b2f3a' },
  },
  {
    id: 'avatar_midnight',
    label: 'Minuit',
    family: 'avatar',
    price: 480,
    tier: 'epic',
    palette: { hairColor: '#2c2c54', shirtColor: '#4a4a7a', pantsColor: '#1f1f30' },
  },
  {
    id: 'avatar_solar',
    label: 'Solaire',
    family: 'avatar',
    price: 720,
    tier: 'legendary',
    palette: { hairColor: '#ffd60a', shirtColor: '#e67e22', pantsColor: '#3a3028' },
  },
  { id: 'trail_sparks', label: 'Étincelles', family: 'trail', price: 100, tier: 'common' },
  { id: 'trail_ash', label: 'Cendres', family: 'trail', price: 240, tier: 'rare' },
  { id: 'trail_neon', label: 'Néon', family: 'trail', price: 420, tier: 'epic' },
  { id: 'frame_bronze', label: 'Cadre Bronze', family: 'frame', price: 90, tier: 'common' },
  { id: 'frame_silver', label: 'Cadre Argent', family: 'frame', price: 210, tier: 'rare' },
  { id: 'frame_gold', label: 'Cadre Or', family: 'frame', price: 400, tier: 'epic' },
  { id: 'frame_prismatic', label: 'Cadre Prismatique', family: 'frame', price: 640, tier: 'legendary' },
  { id: 'pack_haunted', label: 'Pack Hanté', family: 'seasonal', price: 520, tier: 'rare' },
  { id: 'pack_frost', label: 'Pack Givré', family: 'seasonal', price: 680, tier: 'epic' },
];

export function getCosmeticById(id: string): CosmeticItem | undefined {
  return COSMETIC_CATALOG.find((item) => item.id === id);
}

export function getCosmeticsByFamily(family: CosmeticFamily): CosmeticItem[] {
  return COSMETIC_CATALOG.filter((item) => item.family === family);
}
