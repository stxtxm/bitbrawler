export type JuicePreset = 'light' | 'heavy' | 'critical';
export type JuiceIntensity = 'off' | 'default' | 'strong';

export const JUICE_INTENSITIES: readonly JuiceIntensity[] = ['off', 'default', 'strong'];
export const DEFAULT_JUICE_INTENSITY: JuiceIntensity = 'default';

export const JUICE_STORAGE_KEY = 'bitbrawler_juice_intensity';
export const JUICE_INTENSITY_STORAGE_KEY = JUICE_STORAGE_KEY;

export const MAX_HIT_STOP_MS = 50;
export const MAX_SHAKE_DURATION_MS = 149;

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

export const isJuiceIntensity = (value: unknown): value is JuiceIntensity =>
  value === 'off' || value === 'default' || value === 'strong';

export function getJuiceConfig(
  preset: JuicePreset,
  intensity: JuiceIntensity = 'default',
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

// Stored as JSON today, but older builds wrote the bare string: accept both so a
// returning player keeps their chosen intensity.
const parseStoredIntensity = (raw: string): JuiceIntensity | null => {
  try {
    const parsed: unknown = JSON.parse(raw);
    return isJuiceIntensity(parsed) ? parsed : null;
  } catch {
    return isJuiceIntensity(raw) ? raw : null;
  }
};

export const readJuiceIntensity = (): JuiceIntensity => {
  try {
    const raw = localStorage.getItem(JUICE_STORAGE_KEY);
    if (!raw) return DEFAULT_JUICE_INTENSITY;
    return parseStoredIntensity(raw) ?? DEFAULT_JUICE_INTENSITY;
  } catch {
    return DEFAULT_JUICE_INTENSITY;
  }
};

export const setJuiceIntensity = (intensity: JuiceIntensity): JuiceIntensity => {
  if (!isJuiceIntensity(intensity)) return readJuiceIntensity();
  try {
    localStorage.setItem(JUICE_STORAGE_KEY, JSON.stringify(intensity));
  } catch {
    return readJuiceIntensity();
  }
  return intensity;
};
