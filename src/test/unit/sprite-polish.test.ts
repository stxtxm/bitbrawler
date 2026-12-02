import { describe, it, expect } from 'vitest';
import { polishSprite } from '../../components/sprite/spritePolish';
import { SPRITE_RENDER_REV } from '../../components/sprite/PixelGridCanvas';

/**
 * Finition automatique des sprites (contour + volume) — docs/MOBILE_UI.md.
 * Grille 3×3 : pixel clair au centre, tout le reste transparent.
 */
const BRIGHT = '#c08040';
const DARK = '#101010';
const pixel = (data: Uint8ClampedArray, w: number, x: number, y: number) =>
  Array.from(data.slice((y * w + x) * 4, (y * w + x) * 4 + 4));

describe('polishSprite', () => {
  it('ajoute un contour sombre teinté autour d’un pixel clair (4-connexité)', () => {
    const out = polishSprite([[0, 0, 0], [0, 1, 0], [0, 0, 0]], { 1: BRIGHT }, 3, 3);
    for (const [x, y] of [[1, 0], [0, 1], [2, 1], [1, 2]]) {
      const [r, g, b, a] = pixel(out, 3, x, y);
      expect(a).toBe(255);
      expect(r).toBeLessThan(0xc0 * 0.3);
      expect(r).toBeGreaterThan(b); // teinté (garde la dominante du voisin)
      expect(g).toBeLessThan(r);
    }
  });

  it('ne remplit pas les diagonales (silhouette nette)', () => {
    const out = polishSprite([[0, 0, 0], [0, 1, 0], [0, 0, 0]], { 1: BRIGHT }, 3, 3);
    expect(pixel(out, 3, 0, 0)[3]).toBe(0);
    expect(pixel(out, 3, 2, 2)[3]).toBe(0);
  });

  it('pas de double contour quand le sprite est déjà détouré en sombre', () => {
    const out = polishSprite([[0, 0, 0], [0, 1, 0], [0, 0, 0]], { 1: DARK }, 3, 3);
    expect(pixel(out, 3, 1, 0)[3]).toBe(0);
  });

  it('éclaire le bord haut et ombre le bord bas d’une colonne', () => {
    const out = polishSprite([[1], [1], [1]], { 1: BRIGHT }, 1, 3);
    const top = pixel(out, 1, 0, 0)[0];
    const mid = pixel(out, 1, 0, 1)[0];
    const bottom = pixel(out, 1, 0, 2)[0];
    expect(mid).toBe(0xc0);
    expect(top).toBeGreaterThan(mid);
    expect(bottom).toBeLessThan(mid);
  });

  it('les index transparents / inconnus de la palette restent transparents', () => {
    const out = polishSprite([[0, 2]], { 0: 'transparent', 2: 'transparent' }, 2, 1);
    expect(Array.from(out).every((v) => v === 0)).toBe(true);
  });

  it('la révision de rendu a été bumpée (sonde de fraîcheur du déploiement)', () => {
    expect(SPRITE_RENDER_REV).toBe('r1200-sprite-polish');
  });
});
