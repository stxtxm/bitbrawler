import { useCallback, useMemo } from 'react';
import { getJuiceConfig, type JuiceHaptics, type JuiceIntensity, type JuicePreset } from '../utils/combatJuice';

export interface HapticsControls {
  vibrateHit: () => void;
  vibrateKO: () => void;
  vibrateLevelUp: () => void;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  const query = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  return query?.matches ?? false;
}

function canVibrate(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

export function useHaptics(intensity: JuiceIntensity): HapticsControls {
  const reducedMotion = useMemo(prefersReducedMotion, []);

  const fire = useCallback((preset: JuicePreset, select: (haptics: JuiceHaptics) => number | number[]) => {
    if (reducedMotion || !canVibrate()) return;
    const config = getJuiceConfig(preset, intensity);
    if (!config.hapticsEnabled) return;
    try {
      navigator.vibrate(select(config.haptics));
    } catch {
      return;
    }
  }, [intensity, reducedMotion]);

  return {
    vibrateHit: useCallback(() => fire('light', (haptics) => haptics.hit), [fire]),
    vibrateKO: useCallback(() => fire('critical', (haptics) => haptics.ko), [fire]),
    vibrateLevelUp: useCallback(() => fire('heavy', (haptics) => haptics.levelUp), [fire]),
  };
}
