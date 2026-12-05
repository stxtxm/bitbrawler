import { useEffect } from 'react';

/**
 * Mesure de la hauteur réellement visible de l'app.
 *
 * Pourquoi : `100vh` inclut la zone cachée par la barre d'URL Chrome ; `100dvh`
 * la suit mais pas le clavier virtuel, et n'existe pas partout. On publie donc
 * `--app-h` (en px) depuis `visualViewport`, source unique de vérité pour la
 * coque (voir docs/MOBILE_UI.md). `keyboard-open` permet à la coque de masquer
 * la barre d'onglets basse quand le clavier est ouvert.
 */
export interface AppHeightEnv {
  innerHeight: number;
  visualHeight?: number;
}

export interface AppHeightResult {
  height: number;
  keyboardOpen: boolean;
}

/** Seuil de différence entre layout et visual viewport pour détecter un clavier. */
export const KEYBOARD_MIN_HEIGHT_DELTA = 150;

export function computeAppHeight({ innerHeight, visualHeight }: AppHeightEnv): AppHeightResult {
  const visual = typeof visualHeight === 'number' && visualHeight > 0 ? visualHeight : innerHeight;
  return {
    height: Math.round(visual),
    keyboardOpen: innerHeight - visual > KEYBOARD_MIN_HEIGHT_DELTA,
  };
}

export function useAppHeight(): void {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const root = document.documentElement;

    const update = () => {
      const viewport = window.visualViewport;
      const { height, keyboardOpen } = computeAppHeight({
        innerHeight: window.innerHeight,
        visualHeight: viewport?.height,
      });
      root.style.setProperty('--app-h', `${height}px`);
      root.classList.toggle('keyboard-open', keyboardOpen);
    };

    update();
    const viewport = window.visualViewport;
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    viewport?.addEventListener('resize', update);
    viewport?.addEventListener('scroll', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      viewport?.removeEventListener('resize', update);
      viewport?.removeEventListener('scroll', update);
    };
  }, []);
}
