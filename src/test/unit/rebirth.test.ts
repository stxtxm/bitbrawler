import { describe, expect, it } from 'vitest';
import {
  REBIRTH_CONFIG,
  calcSoulEmbers,
  canRebirth,
  getRebirthXpMultiplier,
} from '../../data/rebirth';

describe('REBIRTH_CONFIG', () => {
  it('fixe le déclencheur volontaire au niveau 40', () => {
    expect(REBIRTH_CONFIG.MIN_LEVEL).toBe(40);
  });

  it('accorde +10% XP permanent par Ember', () => {
    expect(REBIRTH_CONFIG.XP_PER_EMBER).toBe(0.1);
  });

  it('plafonne le bonus XP v1 à +200%', () => {
    expect(REBIRTH_CONFIG.MAX_XP_BONUS).toBe(2);
  });

  it('conserves explicites la progression long-terme', () => {
    expect(REBIRTH_CONFIG.KEEP_ON_REBIRTH).toEqual(
      expect.arrayContaining([
        'codex',
        'medalProgress',
        'medalXpBonus',
        'achievementProgress',
        'fightHistory',
        'appearance',
        'passProgress',
        'bossKills',
        'legendaryLooted',
      ])
    );
  });
});

describe('calcSoulEmbers', () => {
  it('renvoie 0 quand tous les champs sont absents', () => {
    expect(calcSoulEmbers({})).toBe(0);
  });

  it('garantit un gain strictement positif au niveau 40, même sans XP', () => {
    expect(calcSoulEmbers({ level: REBIRTH_CONFIG.MIN_LEVEL })).toBeGreaterThan(0);
  });

  it('exige ~4x la progression pour doubler les Embers', () => {
    const base = calcSoulEmbers({ lifetimeXp: 100_000 });
    const quadrupled = calcSoulEmbers({ lifetimeXp: 400_000 });
    const sixteenFold = calcSoulEmbers({ lifetimeXp: 1_600_000 });

    expect(base).toBe(3);
    expect(quadrupled).toBe(base * 2);
    expect(sixteenFold).toBe(base * 4);
  });

  it('donne des rendements décroissants à progression égale', () => {
    const premierGain = calcSoulEmbers({ lifetimeXp: 1_100_000 }) - calcSoulEmbers({ lifetimeXp: 100_000 });
    const secondGain = calcSoulEmbers({ lifetimeXp: 2_100_000 }) - calcSoulEmbers({ lifetimeXp: 1_100_000 });

    expect(secondGain).toBeLessThan(premierGain);
  });

  it('ajoute un bonus pour les kills de boss et les loots légendaires', () => {
    const base = calcSoulEmbers({ level: 40 });
    expect(calcSoulEmbers({ level: 40, bossKills: 20 })).toBeGreaterThan(base);
    expect(calcSoulEmbers({ level: 40, legendaryLooted: 45 })).toBeGreaterThan(base);
  });

  it('ignore les valeurs négatives', () => {
    expect(calcSoulEmbers({ level: -40, bossKills: -100, legendaryLooted: -100, lifetimeXp: -1_000_000 })).toBe(0);
  });
});

describe('getRebirthXpMultiplier', () => {
  it('vaut 1 sans Embers', () => {
    expect(getRebirthXpMultiplier(0)).toBe(1);
  });

  it('ajoute 10% par Ember', () => {
    expect(getRebirthXpMultiplier(1)).toBe(1.1);
    expect(getRebirthXpMultiplier(10)).toBe(2);
  });

  it('plafonne le bonus à +200%', () => {
    expect(getRebirthXpMultiplier(20)).toBe(3);
    expect(getRebirthXpMultiplier(10_000)).toBe(3);
  });

  it('revient à 1 pour une valeur absente, négative ou NaN', () => {
    expect(getRebirthXpMultiplier()).toBe(1);
    expect(getRebirthXpMultiplier(-5)).toBe(1);
    expect(getRebirthXpMultiplier(Number.NaN)).toBe(1);
  });
});

describe('canRebirth', () => {
  it('refuse le niveau 39', () => {
    expect(canRebirth({ level: 39 })).toBe(false);
  });

  it('accepte le niveau 40 et au-delà', () => {
    expect(canRebirth({ level: 40 })).toBe(true);
    expect(canRebirth({ level: 75 })).toBe(true);
  });

  it('refuse un niveau absent ou non fini', () => {
    expect(canRebirth({})).toBe(false);
    expect(canRebirth({ level: Number.NaN })).toBe(false);
    expect(canRebirth({ level: Number.POSITIVE_INFINITY })).toBe(false);
  });
});

describe('tolérance aux valeurs non finies', () => {
  it('renvoie 0 pour NaN et Infinity', () => {
    expect(calcSoulEmbers({ level: Number.NaN, lifetimeXp: Number.NaN })).toBe(0);
    expect(calcSoulEmbers({ level: Number.POSITIVE_INFINITY, lifetimeXp: Number.POSITIVE_INFINITY })).toBe(0);
  });

  it('ignore un signal non fini sans annuler les autres', () => {
    expect(calcSoulEmbers({ level: 40, bossKills: Number.POSITIVE_INFINITY })).toBe(
      calcSoulEmbers({ level: 40 })
    );
  });
});
