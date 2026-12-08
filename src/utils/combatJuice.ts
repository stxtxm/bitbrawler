export type JuicePreset = 'light' | 'heavy' | 'critical';
export type JuiceIntensity = 'off' | 'default' | 'strong';

export interface JuiceHaptics {
  hit: number;
  ko: number[];
  levelUp: number[];
}

export interface JuiceConfig {
  hitStopMs: number;
  shakeTrauma: number;
  shakeDurationMs: number;
  pitchSteps: number;
  haptics: JuiceHaptics;
}

export const JUICE_PRESETS: Record<JuicePreset, JuiceConfig> = {
  light: {
    hitStopMs: 30,
    shakeTrauma: 0,
    shakeDurationMs: 90,
    pitchSteps: 2,
    haptics: { hit: 10, ko: [20], levelUp: [10, 20, 30] },
  },
  heavy: {
    hitStopMs: 30,
    shakeTrauma: 0.35,
    shakeDurationMs: 120,
    pitchSteps: 2,
    haptics: { hit: 10, ko: [20], levelUp: [10, 20, 30] },
  },
  critical: {
    hitStopMs: 50,
    shakeTrauma: 0.8,
    shakeDurationMs: 150,
    pitchSteps: 3,
    haptics: { hit: 10, ko: [20], levelUp: [10, 20, 30] },
  },
};

const STRONG_FACTOR = 1.25;
const MAX_HIT_STOP_MS = 50;
const MAX_SHAKE_TRAUMA = 1;
const MAX_SHAKE_DURATION_MS = 149;
const MAX_PITCH_STEPS = 3;

function amplify(config: JuiceConfig): JuiceConfig {
  const scale = (value: number): number => Math.round(value * STRONG_FACTOR);
  return {
    hitStopMs: Math.min(scale(config.hitStopMs), MAX_HIT_STOP_MS),
    shakeTrauma: Math.min(config.shakeTrauma * STRONG_FACTOR, MAX_SHAKE_TRAUMA),
    shakeDurationMs: Math.min(scale(config.shakeDurationMs), MAX_SHAKE_DURATION_MS),
    pitchSteps: Math.min(scale(config.pitchSteps), MAX_PITCH_STEPS),
    haptics: {
      hit: scale(config.haptics.hit),
      ko: config.haptics.ko.map(scale),
      levelUp: config.haptics.levelUp.map(scale),
    },
  };
}

export function getJuiceConfig(
  preset: JuicePreset,
  intensity: JuiceIntensity = 'default',
  reducedMotion = false,
): JuiceConfig {
  if (intensity === 'off') {
    return {
      hitStopMs: 0,
      shakeTrauma: 0,
      shakeDurationMs: 0,
      pitchSteps: 0,
      haptics: { hit: 0, ko: [], levelUp: [] },
    };
  }

  const base = JUICE_PRESETS[preset];
  const resolved = intensity === 'strong' ? amplify(base) : base;
  return {
    ...resolved,
    hitStopMs: reducedMotion ? 0 : resolved.hitStopMs,
    shakeTrauma: reducedMotion ? 0 : resolved.shakeTrauma,
    shakeDurationMs: reducedMotion ? 0 : resolved.shakeDurationMs,
    haptics: {
      ...resolved.haptics,
      ko: [...resolved.haptics.ko],
      levelUp: [...resolved.haptics.levelUp],
    },
  };
}

export const JUICE_INTENSITY_STORAGE_KEY = 'bitbrawler_juice_intensity';

let memoryIntensity: JuiceIntensity = 'default';

function isJuiceIntensity(value: unknown): value is JuiceIntensity {
  return value === 'off' || value === 'default' || value === 'strong';
}

export function readJuiceIntensity(): JuiceIntensity {
  let raw: unknown;
  try {
    raw = window.localStorage.getItem(JUICE_INTENSITY_STORAGE_KEY);
  } catch {
    raw = memoryIntensity;
  }
  return isJuiceIntensity(raw) ? raw : 'default';
}

export function setJuiceIntensity(intensity: JuiceIntensity): void {
  memoryIntensity = intensity;
  try {
    window.localStorage.setItem(JUICE_INTENSITY_STORAGE_KEY, intensity);
  } catch {
    return;
  }
}
