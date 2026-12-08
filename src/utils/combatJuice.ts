export type JuicePreset = 'light' | 'heavy' | 'critical';
export type JuiceIntensity = 'off' | 'default' | 'strong';

export interface JuiceHaptics {
  hit: number;
  ko: number[];
  levelUp: number[];
}

export interface JuicePresetConfig {
  hitStopMs: number;
  shakeTrauma: number;
  shakeDurationMs: number;
  pitchSteps: number;
  haptics: JuiceHaptics;
}

export interface JuiceConfig extends JuicePresetConfig {
  soundEnabled: boolean;
  hapticsEnabled: boolean;
}

export const JUICE_STORAGE_KEY = 'bitbrawler_juice_intensity';
export const MAX_HIT_STOP_MS = 50;
export const MAX_SHAKE_DURATION_MS = 149;

const HAPTICS: JuiceHaptics = { hit: 10, ko: [20], levelUp: [10, 30, 10] };

export const JUICE_PRESETS: Record<JuicePreset, JuicePresetConfig> = {
  light: {
    hitStopMs: 30,
    shakeTrauma: 0,
    shakeDurationMs: 0,
    pitchSteps: 2,
    haptics: HAPTICS,
  },
  heavy: {
    hitStopMs: 30,
    shakeTrauma: 0.35,
    shakeDurationMs: 120,
    pitchSteps: 2,
    haptics: HAPTICS,
  },
  critical: {
    hitStopMs: 50,
    shakeTrauma: 0.8,
    shakeDurationMs: 140,
    pitchSteps: 3,
    haptics: HAPTICS,
  },
};

const JUICE_INTENSITIES: JuiceIntensity[] = ['off', 'default', 'strong'];

function isJuiceIntensity(value: string | null): value is JuiceIntensity {
  return value !== null && (JUICE_INTENSITIES as string[]).includes(value);
}

export function getJuiceConfig(
  preset: JuicePreset,
  intensity: JuiceIntensity,
  motionDisabled = false,
): JuiceConfig {
  const base = JUICE_PRESETS[preset];

  if (intensity === 'off') {
    return {
      ...base,
      hitStopMs: 0,
      shakeTrauma: 0,
      shakeDurationMs: 0,
      soundEnabled: false,
      hapticsEnabled: false,
    };
  }

  if (motionDisabled) {
    return {
      ...base,
      hitStopMs: 0,
      shakeTrauma: 0,
      shakeDurationMs: 0,
      soundEnabled: true,
      hapticsEnabled: true,
    };
  }

  const factor = intensity === 'strong' ? 1.25 : 1;
  return {
    ...base,
    hitStopMs: Math.min(MAX_HIT_STOP_MS, Math.round(base.hitStopMs * factor)),
    shakeTrauma: Math.round(base.shakeTrauma * factor * 100) / 100,
    shakeDurationMs: Math.min(MAX_SHAKE_DURATION_MS, Math.round(base.shakeDurationMs * factor)),
    soundEnabled: true,
    hapticsEnabled: true,
  };
}

export function readJuiceIntensity(): JuiceIntensity {
  try {
    if (typeof localStorage === 'undefined') return 'default';
    const raw = localStorage.getItem(JUICE_STORAGE_KEY);
    return isJuiceIntensity(raw) ? raw : 'default';
  } catch {
    return 'default';
  }
}

export function setJuiceIntensity(intensity: JuiceIntensity): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(JUICE_STORAGE_KEY, intensity);
  } catch {
    // storage unavailable (private mode, quota) — keep the in-memory default
  }
}
