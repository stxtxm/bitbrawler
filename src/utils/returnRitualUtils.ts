const MS_PER_HOUR = 3_600_000;

export const RETURN_RITUAL = {
  MIN_ABSENCE_MS: MS_PER_HOUR,
  MAX_WINDOW_MS: 8 * MS_PER_HOUR,
} as const;

export interface ReturnRitualGains {
  fights: number;
  xp: number;
  levels: number;
  essence: number;
  timeAway: number;
}

export interface ReturnRitualSummary {
  fights: number;
  xp: number;
  levels: number;
  essence: number;
  timeAway: number;
  cappedHours: number;
  wasCapped: boolean;
}

function safeGain(value: number | null | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

export function shouldShowReturnRitual(timeAway: number): boolean {
  return Number.isFinite(timeAway) && timeAway >= RETURN_RITUAL.MIN_ABSENCE_MS;
}

export function buildReturnRitualSummary(
  gains: ReturnRitualGains | null | undefined,
): ReturnRitualSummary {
  const timeAway = safeGain(gains?.timeAway);
  return {
    fights: safeGain(gains?.fights),
    xp: safeGain(gains?.xp),
    levels: safeGain(gains?.levels),
    essence: safeGain(gains?.essence),
    timeAway,
    cappedHours: Math.min(timeAway, RETURN_RITUAL.MAX_WINDOW_MS) / MS_PER_HOUR,
    wasCapped: timeAway > RETURN_RITUAL.MAX_WINDOW_MS,
  };
}
