import type { SpriteGrid, SpritePalette } from './spriteTypes';

export function parseHex(hex: string): [number, number, number] | null {
  if (!hex || hex === 'transparent') return null;
  const clean = hex.replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean;
  if (full.length !== 6) return null;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

// Réglages de la finition (cf. docs/MOBILE_UI.md § Sprites). Garder doux :
// les sprites déjà ombrés à la main ne doivent pas « cramer ».
const RIM_LIGHT = 0.16;      // éclaircit un pixel dont le voisin du HAUT est vide
const BOTTOM_SHADE = 0.2;    // assombrit un pixel dont le voisin du BAS est vide
const OUTLINE_MIX = 0.22;    // contour = couleur du voisin × 0.22 (sombre teinté)
const DARK_LUMA = 70;        // voisin déjà sombre = déjà un contour → pas de double trait

type Rgb = [number, number, number];
const luma = (c: Rgb) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
const mix = (c: Rgb, target: number, t: number): Rgb =>
  [c[0] + (target - c[0]) * t, c[1] + (target - c[1]) * t, c[2] + (target - c[2]) * t];

/**
 * Grille + palette → RGBA, avec la finition pixel-art (contour + volume).
 * Fonction pure (pas de DOM) : testée dans src/test/unit/sprite-polish.test.ts.
 * Le contour ne déborde jamais de la grille : il remplit seulement des cases
 * transparentes voisines (4-connexité) d'un pixel clair.
 */
export function polishSprite(grid: SpriteGrid, palette: SpritePalette, width: number, height: number): Uint8ClampedArray {
  const base: (Rgb | null)[] = new Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) base[y * width + x] = parseHex(palette[grid[y]?.[x]] ?? '');
  }
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= width || y >= height ? null : base[y * width + x]);
  const out = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const c = base[y * width + x];
      let rgb: Rgb | null = null;
      if (c) {
        rgb = !at(x, y - 1) ? mix(c, 255, RIM_LIGHT) : !at(x, y + 1) ? mix(c, 0, BOTTOM_SHADE) : c;
      } else {
        const n = [at(x, y - 1), at(x + 1, y), at(x, y + 1), at(x - 1, y)]
          .filter((v): v is Rgb => v !== null && luma(v) > DARK_LUMA);
        if (n.length > 0) rgb = mix(n[0], 0, 1 - OUTLINE_MIX);
      }
      if (!rgb) continue;
      out[i] = rgb[0];
      out[i + 1] = rgb[1];
      out[i + 2] = rgb[2];
      out[i + 3] = 255;
    }
  }
  return out;
}
