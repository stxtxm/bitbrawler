import { Element } from '../types/Item';
import { BackgroundDef, VOLCANIC_BACKGROUND, MOUNTAIN_STRONGHOLD_BACKGROUND, ABYSSAL_RIFT_BACKGROUND } from './backgrounds';

// ─── Unique Raid Boss ─────────────────────────────────────────────────────────
// A single, fully-designed boss ("VOID TITAN"). Its level & stats are scaled off
// the attacking player at spawn time (see bossUtils), so no baseStats/growthRates
// are needed — only the cosmetic data (id, name, element, specialty, pixels).

export type BossId = 'void_titan' | 'stone_colossus' | 'abyssal_monarch' | 'eclipse_warden';

// ============================================================================
// Boss Combat Background Engine
// ----------------------------------------------------------------------------
// Every boss declares a `background` (BackgroundDef from data/backgrounds.ts)
// in its asset entry. The generic engine (SceneBackground component +
// _scene-background.scss) renders it for the whole combat window: base gradient,
// decorative pixel elements, window chrome accent and a corner tag. To add a NEW
// boss you only fill this data + a sprite — no CombatView/CSS changes required.
// ============================================================================

export type BossDef = {
  id: BossId;
  name: string;
  element: Element;
  specialty: string;
  description: string;
  palette: Record<number, string>;
  pixels: number[][];
  background: BackgroundDef;
};

export const BOSS_ID: BossId = 'void_titan';
export const STONE_BOSS_ID: BossId = 'stone_colossus';
export const ABYSSAL_BOSS_ID: BossId = 'abyssal_monarch';
export const ECLIPSE_BOSS_ID: BossId = 'eclipse_warden';

/** [1387] Design du boss lvl 20 — à développer plus tard.
 *  - Boss lvl 20 : void_titan après la correction de l'unlock 30 → 20
 *    ([1387]) — milestone "biome de feu débloqué au lvl 20".
 *  - Être capable de vaincre le boss lvl 40 = être lvl 40 + void_titan —
 *    phase 1 du void titan (BOSS_ACCESSIBILITY.void_titan.PHASE_1, MAX_LEVEL 40).
 */

export const BOSS_IDS: BossId[] = [BOSS_ID, STONE_BOSS_ID, ABYSSAL_BOSS_ID];

export const BOSS_ASSETS: BossDef[] = [
  {
    id: BOSS_ID,
    name: 'VOID TITAN',
    element: 'dark',
    specialty: 'Worldbreaker',
    description:
      'An ancient colossus forged in the void. Each assault is a fresh duel — bring your best build, learn its rhythm, and land the killing blow before it crushes you.',
    background: VOLCANIC_BACKGROUND,
    palette: {
      0: 'transparent',
      1: '#120a24',
      2: '#2b1646',
      3: '#592a80',
      4: '#8a4bd8',
      5: '#31d8ff',
      6: '#ff3b4e',
      7: '#f2e9ff',
    },
    pixels: [
      [0,0,0,0,0,0,1,1,1,1,0,0,0,0,0,0],
      [0,0,0,0,0,1,2,3,3,2,1,0,0,0,0,0],
      [0,0,0,0,1,2,4,3,3,4,2,1,0,0,0,0],
      [0,0,0,1,2,4,5,5,5,5,4,2,1,0,0,0],
      [0,0,1,2,4,5,7,7,7,7,5,4,2,1,0,0],
      [0,0,1,2,4,7,6,6,6,6,7,4,2,1,0,0],
      [0,1,2,4,4,7,6,6,6,6,7,4,4,2,1,0],
      [1,2,4,4,4,4,4,4,4,4,4,4,4,4,2,1],
      [1,2,4,4,4,4,4,4,4,4,4,4,4,4,2,1],
      [1,2,2,4,4,4,4,4,4,4,4,4,4,2,2,1],
      [0,1,2,4,4,4,4,4,4,4,4,4,4,2,1,0],
      [0,1,2,2,4,4,4,4,4,4,4,4,2,2,1,0],
      [0,0,1,2,2,2,4,4,4,4,2,2,2,1,0,0],
      [0,0,1,2,4,2,2,2,2,2,2,4,2,1,0,0],
      [0,0,0,1,2,2,1,0,0,1,2,2,1,0,0,0],
      [0,0,0,0,1,1,0,0,0,0,1,1,0,0,0,0],
    ],
  },
  {
    id: STONE_BOSS_ID,
    name: 'STONE COLOSSUS',
    element: 'earth',
    specialty: 'Mountain Guardian',
    description:
      'A colossal guardian carved from the mountain itself. Every attack is a full-power showdown — shatter its stone core to claim the mountain biome.',
    background: MOUNTAIN_STRONGHOLD_BACKGROUND,
    palette: {
      0: 'transparent',
      1: '#1b2028',
      2: '#3a4452',
      3: '#667789',
      4: '#9fb0c2',
      5: '#dce8f3',
      6: '#7bc67b',
      7: '#f0c36a',
    },
    pixels: [
      [0,0,0,0,1,1,1,1,1,1,0,0,0,0,0,0],
      [0,0,0,1,2,3,3,3,3,2,1,0,0,0,0,0],
      [0,0,1,2,3,4,4,4,4,3,2,1,0,0,0,0],
      [0,1,2,3,4,5,5,5,5,4,3,2,1,0,0,0],
      [0,1,2,3,4,5,6,5,5,6,4,3,2,1,0,0],
      [1,2,3,3,4,4,4,4,4,4,4,3,3,2,1,0],
      [1,2,3,4,4,4,7,7,7,4,4,4,3,2,1,0],
      [1,2,3,4,4,4,7,7,7,4,4,4,3,2,1,0],
      [1,2,3,3,4,4,4,4,4,4,4,3,3,2,1,0],
      [0,1,2,3,3,4,4,4,4,4,3,3,2,1,0,0],
      [0,1,2,2,3,3,4,4,4,3,3,2,2,1,0,0],
      [0,0,1,2,2,3,3,3,3,3,2,2,1,0,0,0],
      [0,0,1,2,3,2,1,0,0,1,2,3,2,1,0,0],
      [0,0,1,3,3,1,0,0,0,0,1,3,3,1,0,0],
      [0,0,0,1,1,0,0,0,0,0,0,1,1,0,0,0],
      [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
    ],
  },
  {
    id: ABYSSAL_BOSS_ID,
    name: 'FROSTPEAK MONARCH',
    element: 'water',
    specialty: 'Glacier Sovereign',
    description:
      'Sovereign of the frozen summit. Every attempt is a full-power duel against its glacier core. Break it, claim ever-richer spoils, and prove you own the summit.',
    background: ABYSSAL_RIFT_BACKGROUND,
    palette: {
      0: 'transparent',
      1: '#0a1624',
      2: '#1c3552',
      3: '#2f5f86',
      4: '#7fdcff',
      5: '#dff4ff',
      6: '#ffffff',
      7: '#8be3c4',
      8: '#ffd166',
    },
    pixels: [
      [0,0,0,0,1,1,0,0,0,0,1,1,0,0,0,0],
      [0,0,0,1,4,2,1,0,0,1,2,4,1,0,0,0],
      [0,0,1,2,5,4,2,1,1,2,4,5,2,1,0,0],
      [0,0,1,3,5,6,4,3,3,4,6,5,3,1,0,0],
      [0,1,2,3,4,5,5,4,4,5,5,4,3,2,1,0],
      [0,1,3,4,4,7,5,5,5,5,7,4,4,3,1,0],
      [1,2,3,4,5,5,6,8,8,6,5,5,4,3,2,1],
      [1,2,3,4,4,5,5,5,5,5,5,4,4,3,2,1],
      [1,2,3,3,4,4,4,4,4,4,4,4,3,3,2,1],
      [0,1,2,3,3,4,4,4,4,4,4,3,3,2,1,0],
      [0,1,2,2,3,3,4,4,4,4,3,3,2,2,1,0],
      [0,0,1,2,3,2,3,3,3,3,2,3,2,1,0,0],
      [0,0,1,2,4,2,1,0,0,1,2,4,2,1,0,0],
      [0,0,1,4,4,1,0,0,0,0,1,4,4,1,0,0],
      [0,0,0,1,1,0,0,0,0,0,0,1,1,0,0,0],
      [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
    ],
  },
  {
    id: ECLIPSE_BOSS_ID,
    name: 'ECLIPSE WARDEN',
    element: 'dark',
    specialty: 'Eclipse Sentinel',
    description:
      'Sentinel of the eclipse gate. It stands between raiders and the sunless frontier, striking with crushing void pressure until its ward finally breaks.',
    background: ABYSSAL_RIFT_BACKGROUND,
    palette: {
      0: 'transparent',
      1: '#0d0818',
      2: '#24113f',
      3: '#4d2480',
      4: '#8d4bff',
      5: '#f4c84b',
      6: '#ffefad',
      7: '#2de2ff',
      8: '#f2ecff',
    },
    pixels: [
      [0,0,0,0,0,1,1,1,1,1,1,0,0,0,0,0],
      [0,0,0,0,1,2,3,4,4,3,2,1,0,0,0,0],
      [0,0,0,1,2,3,4,5,5,4,3,2,1,0,0,0],
      [0,0,1,2,3,4,5,6,6,5,4,3,2,1,0,0],
      [0,1,2,3,4,4,5,6,6,5,4,4,3,2,1,0],
      [0,1,2,3,4,7,4,5,5,4,7,4,3,2,1,0],
      [1,2,3,4,4,4,4,4,4,4,4,4,4,3,2,1],
      [1,2,3,4,4,8,4,4,4,4,8,4,4,3,2,1],
      [1,2,3,3,4,4,4,4,4,4,4,4,3,3,2,1],
      [0,1,2,3,3,4,4,4,4,4,4,3,3,2,1,0],
      [0,1,2,2,3,3,4,4,4,4,3,3,2,2,1,0],
      [0,0,1,2,2,3,3,3,3,3,3,2,2,1,0,0],
      [0,0,1,2,3,2,1,0,0,1,2,3,2,1,0,0],
      [0,0,1,3,3,1,0,0,0,0,1,3,3,1,0,0],
      [0,0,0,1,1,0,0,0,0,0,0,1,1,0,0,0],
      [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
    ],
  },
];

export function getBossDef(id: BossId = BOSS_ID): BossDef | undefined {
  return BOSS_ASSETS.find((boss) => boss.id === id);
}