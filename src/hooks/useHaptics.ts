import { useCallback } from 'react';

export type JuiceIntensity = 'off' | 'default' | 'strong';

const HAPTIC_PATTERNS = {
  hit: 10,
  ko: [20],
  levelUp: [10, 30, 10],
} as const;

type HapticPattern = number | number[];

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches === true;
}

export function useHaptics(intensity: JuiceIntensity) {
  const vibrate = useCallback((pattern: HapticPattern) => {
    if (intensity === 'off') return;
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    if (prefersReducedMotion()) return;
    try {
      navigator.vibrate(pattern);
    } catch {
      return;
    }
  }, [intensity]);

  return {
    vibrateHit: useCallback(() => vibrate(HAPTIC_PATTERNS.hit), [vibrate]),
    vibrateKO: useCallback(() => vibrate([...HAPTIC_PATTERNS.ko]), [vibrate]),
    vibrateLevelUp: useCallback(() => vibrate([...HAPTIC_PATTERNS.levelUp]), [vibrate]),
  };
}
