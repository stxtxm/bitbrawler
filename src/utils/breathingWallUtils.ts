export const DEFAULT_PUSH_LEVELS = 3;
export const DEFAULT_BREATHE_AMPLITUDE = 0.12;
export const DEFAULT_START_LEVEL = 1;
export const MAX_BREATHE_AMPLITUDE = 0.25;
export const MIN_DIFFICULTY_FACTOR = 0.75;

export type BreathingPhase = 'push' | 'breathe';

export interface BreathingPhaseOptions {
  pushLevels?: number;
  amplitude?: number;
  startLevel?: number;
}

export interface BreathingPhaseResult {
  phase: BreathingPhase;
  difficultyFactor: number;
  breatheStrength: number;
}

function toFiniteNumber(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function normalizePushLevels(value: number | undefined): number {
  const normalized = Math.floor(toFiniteNumber(value, DEFAULT_PUSH_LEVELS));
  return Math.max(1, normalized);
}

function normalizeAmplitude(value: number | undefined): number {
  const normalized = toFiniteNumber(value, DEFAULT_BREATHE_AMPLITUDE);
  if (normalized <= 0) return 0;
  return Math.min(MAX_BREATHE_AMPLITUDE, normalized);
}

function normalizeStartLevel(value: number | undefined): number {
  const normalized = Math.floor(toFiniteNumber(value, DEFAULT_START_LEVEL));
  return Math.max(1, normalized);
}

function normalizeLevel(level: number): number {
  if (!Number.isFinite(level)) return DEFAULT_START_LEVEL;
  return Math.floor(level);
}

export function getBreathingPhase(
  level: number,
  options: BreathingPhaseOptions = {},
): BreathingPhaseResult {
  const pushLevels = normalizePushLevels(options.pushLevels);
  const amplitude = normalizeAmplitude(options.amplitude);
  const startLevel = normalizeStartLevel(options.startLevel);
  const normalizedLevel = normalizeLevel(level);

  if (normalizedLevel < startLevel) {
    return { phase: 'push', difficultyFactor: 1, breatheStrength: 0 };
  }

  const cycleLength = pushLevels + 1;
  const indexInCycle = (normalizedLevel - startLevel) % cycleLength;
  const isBreathe = indexInCycle === pushLevels;

  if (!isBreathe) {
    return { phase: 'push', difficultyFactor: 1, breatheStrength: 0 };
  }

  const breatheStrength = amplitude;
  const difficultyFactor = Math.max(MIN_DIFFICULTY_FACTOR, 1 - breatheStrength);

  return {
    phase: 'breathe',
    difficultyFactor,
    breatheStrength: 1 - difficultyFactor,
  };
}
