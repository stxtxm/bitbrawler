import { describe, expect, it } from 'vitest';
import {
  RETURN_RITUAL,
  buildReturnRitualSummary,
  shouldShowReturnRitual,
} from '../../utils/returnRitualUtils';
import type { ReturnRitualGains } from '../../utils/returnRitualUtils';

describe('RETURN_RITUAL', () => {
  it('expose un seuil d une heure et une fenêtre maximale de huit heures', () => {
    expect(RETURN_RITUAL.MIN_ABSENCE_MS).toBe(3_600_000);
    expect(RETURN_RITUAL.MAX_WINDOW_MS).toBe(8 * 3_600_000);
  });
});

describe('shouldShowReturnRitual', () => {
  it('ne montre pas le rituel sous une heure d absence', () => {
    expect(shouldShowReturnRitual(0)).toBe(false);
    expect(shouldShowReturnRitual(59 * 60_000)).toBe(false);
  });

  it('montre le rituel a partir d une heure', () => {
    expect(shouldShowReturnRitual(60 * 60_000)).toBe(true);
    expect(shouldShowReturnRitual(RETURN_RITUAL.MIN_ABSENCE_MS)).toBe(true);
    expect(shouldShowReturnRitual(9 * 60 * 60_000)).toBe(true);
  });

  it('ne montre pas le rituel pour un timestamp invalide', () => {
    expect(shouldShowReturnRitual(Number.NaN)).toBe(false);
    expect(shouldShowReturnRitual(Number.POSITIVE_INFINITY)).toBe(false);
    expect(shouldShowReturnRitual(Number.NEGATIVE_INFINITY)).toBe(false);
    expect(shouldShowReturnRitual(-RETURN_RITUAL.MIN_ABSENCE_MS)).toBe(false);
  });
});

const gains = (overrides: Partial<ReturnRitualGains> = {}): ReturnRitualGains => ({
  fights: 12,
  xp: 500,
  levels: 2,
  essence: 3.5,
  timeAway: RETURN_RITUAL.MIN_ABSENCE_MS,
  ...overrides,
});

describe('buildReturnRitualSummary', () => {
  it('construit un résumé complet avec les gains crédités', () => {
    expect(buildReturnRitualSummary(gains())).toEqual({
      fights: 12,
      xp: 500,
      levels: 2,
      essence: 3.5,
      timeAway: RETURN_RITUAL.MIN_ABSENCE_MS,
      cappedHours: 1,
      wasCapped: false,
    });
  });

  it('plafonne la fenêtre racontée a huit heures sans toucher aux gains', () => {
    const summary = buildReturnRitualSummary(gains({ timeAway: 9 * 60 * 60_000 }));

    expect(summary.timeAway).toBe(9 * 60 * 60_000);
    expect(summary.cappedHours).toBe(8);
    expect(summary.wasCapped).toBe(true);
    expect(summary.fights).toBe(12);
    expect(summary.xp).toBe(500);
    expect(summary.essence).toBe(3.5);
    expect(summary.levels).toBe(2);
  });

  it('ne marque pas le cap a exactement huit heures', () => {
    const summary = buildReturnRitualSummary(gains({ timeAway: RETURN_RITUAL.MAX_WINDOW_MS }));

    expect(summary.cappedHours).toBe(8);
    expect(summary.wasCapped).toBe(false);
  });

  it('conserve les fractions d heure sous le cap', () => {
    const summary = buildReturnRitualSummary(gains({ timeAway: 90 * 60_000 }));

    expect(summary.cappedHours).toBe(1.5);
    expect(summary.wasCapped).toBe(false);
  });

  it('renvoie un résumé nul sans gains', () => {
    const summary = buildReturnRitualSummary({
      fights: 0,
      xp: 0,
      levels: 0,
      essence: 0,
      timeAway: 0,
    });

    expect(summary).toEqual({
      fights: 0,
      xp: 0,
      levels: 0,
      essence: 0,
      timeAway: 0,
      cappedHours: 0,
      wasCapped: false,
    });
  });

  it('absorbe les gains absents et les valeurs invalides', () => {
    const summary = buildReturnRitualSummary({
      fights: Number.NaN,
      xp: Number.POSITIVE_INFINITY,
      levels: -2,
      essence: Number.NaN,
      timeAway: Number.NaN,
    });

    expect(summary).toEqual({
      fights: 0,
      xp: 0,
      levels: 0,
      essence: 0,
      timeAway: 0,
      cappedHours: 0,
      wasCapped: false,
    });
    expect(buildReturnRitualSummary(null).cappedHours).toBe(0);
  });
});
