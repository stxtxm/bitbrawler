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
    let frame = 0;
    // Dernier état appliqué : les événements resize/scroll de visualViewport
    // arrivent en rafale pendant le repli de la barre d'URL. On coalesce en une
    // écriture DOM par frame et on ignore les valeurs inchangées (layout).
    let applied = '';

    const apply = () => {
      frame = 0;
      const viewport = window.visualViewport;
      const { height, keyboardOpen } = computeAppHeight({
        innerHeight: window.innerHeight,
        visualHeight: viewport?.height,
      });
      const next = `${height}:${keyboardOpen ? 1 : 0}`;
      if (next === applied) return;
      applied = next;
      root.style.setProperty('--app-h', `${height}px`);
      root.classList.toggle('keyboard-open', keyboardOpen);
    };

    const schedule = () => {
      if (frame !== 0) return;
      frame = window.requestAnimationFrame(apply);
    };

    apply();
    const viewport = window.visualViewport;
    window.addEventListener('resize', schedule);
    window.addEventListener('orientationchange', schedule);
    viewport?.addEventListener('resize', schedule);
    viewport?.addEventListener('scroll', schedule);
    return () => {
      if (frame !== 0) window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('orientationchange', schedule);
      viewport?.removeEventListener('resize', schedule);
      viewport?.removeEventListener('scroll', schedule);
    };
  }, []);
}
