import { describe, it, expect } from 'vitest';
import { computeAppHeight, KEYBOARD_MIN_HEIGHT_DELTA } from '../../hooks/useAppHeight';

describe('useAppHeight — hauteur app mesurée', () => {
  it('retombe sur innerHeight quand visualViewport est absent', () => {
    expect(computeAppHeight({ innerHeight: 915 })).toEqual({ height: 915, keyboardOpen: false });
  });

  it('ignore une hauteur visuelle nulle (webview qui rapporte 0)', () => {
    expect(computeAppHeight({ innerHeight: 760, visualHeight: 0 })).toEqual({ height: 760, keyboardOpen: false });
  });

  it('suit la barre d’URL (petit écart) sans conclure au clavier', () => {
    expect(computeAppHeight({ innerHeight: 915, visualHeight: 860 })).toEqual({ height: 860, keyboardOpen: false });
  });

  it('détecte le clavier virtuel au-delà du seuil', () => {
    const result = computeAppHeight({ innerHeight: 915, visualHeight: 915 - KEYBOARD_MIN_HEIGHT_DELTA - 1 });
    expect(result.keyboardOpen).toBe(true);
    expect(result.height).toBe(915 - KEYBOARD_MIN_HEIGHT_DELTA - 1);
  });

  it('ne considère pas le clavier ouvert exactement au seuil', () => {
    expect(computeAppHeight({ innerHeight: 915, visualHeight: 915 - KEYBOARD_MIN_HEIGHT_DELTA }).keyboardOpen).toBe(false);
  });

  it('arrondit la hauteur au pixel', () => {
    expect(computeAppHeight({ innerHeight: 915.6, visualHeight: 812.4 }).height).toBe(812);
  });
});
