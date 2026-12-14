import { describe, expect, it } from 'vitest';
import {
  SYNERGY_CONFIG,
  calculateComboBonus,
  calculateDualXpSynergy,
  calculateElementalHarmony,
  calculateStreakMultiplier,
  getMasteryBonus,
  getMasteryTier,
} from '../../dualXP/synergies';

describe('calculateComboBonus', () => {
  it('vaut 0 sans combat actif', () => {
    expect(calculateComboBonus(0)).toBe(0);
  });

  it('ajoute un palier par combat actif', () => {
    expect(calculateComboBonus(1)).toBeCloseTo(0.02);
    expect(calculateComboBonus(5)).toBeCloseTo(0.1);
  });

  it('plafonne le combo', () => {
    expect(calculateComboBonus(10)).toBeCloseTo(SYNERGY_CONFIG.COMBO.MAX_BONUS);
    expect(calculateComboBonus(999)).toBeCloseTo(SYNERGY_CONFIG.COMBO.MAX_BONUS);
  });

  it('ignore les valeurs invalides', () => {
    expect(calculateComboBonus(-4)).toBe(0);
    expect(calculateComboBonus(Number.NaN)).toBe(0);
    expect(calculateComboBonus(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe('calculateStreakMultiplier', () => {
  it('vaut 1 sans série', () => {
    expect(calculateStreakMultiplier(0)).toBe(1);
  });

  it('augmente de 10% par victoire consécutive', () => {
    expect(calculateStreakMultiplier(1)).toBeCloseTo(1.1);
    expect(calculateStreakMultiplier(3)).toBeCloseTo(1.3);
  });

  it('plafonne la série', () => {
    expect(calculateStreakMultiplier(10)).toBeCloseTo(1 + SYNERGY_CONFIG.STREAK.MAX_BONUS);
    expect(calculateStreakMultiplier(50)).toBeCloseTo(1 + SYNERGY_CONFIG.STREAK.MAX_BONUS);
  });

  it('ignore les valeurs invalides', () => {
    expect(calculateStreakMultiplier(-2)).toBe(1);
    expect(calculateStreakMultiplier(Number.NaN)).toBe(1);
  });
});

describe('calculateElementalHarmony', () => {
  it('vaut 0 sans élément', () => {
    expect(calculateElementalHarmony([])).toBe(0);
    expect(calculateElementalHarmony([null, undefined])).toBe(0);
  });

  it('vaut 0 avec un seul élément', () => {
    expect(calculateElementalHarmony(['fire'])).toBe(0);
    expect(calculateElementalHarmony(['fire', null, undefined])).toBe(0);
  });

  it('récompense la diversité élémentaire', () => {
    expect(calculateElementalHarmony(['fire', 'water'])).toBeCloseTo(0.05);
    expect(calculateElementalHarmony(['fire', 'water', 'wind'])).toBeCloseTo(0.1);
  });

  it('plafonne la diversité', () => {
    expect(
      calculateElementalHarmony(['fire', 'water', 'wind', 'earth', 'light', 'dark']),
    ).toBeCloseTo(SYNERGY_CONFIG.ELEMENTAL.MAX_DIVERSITY_BONUS);
  });

  it('récompense un set complet mono-élément', () => {
    expect(calculateElementalHarmony(['fire', 'fire', 'fire'])).toBeCloseTo(
      SYNERGY_CONFIG.ELEMENTAL.SAME_ELEMENT_TRIAD_BONUS,
    );
  });

  it('ne déclenche pas le bonus de set avec deux pièces seulement', () => {
    expect(calculateElementalHarmony(['fire', 'fire'])).toBe(0);
  });

  it('cumule diversité et set mono-élément', () => {
    expect(calculateElementalHarmony(['fire', 'fire', 'fire', 'water'])).toBeCloseTo(
      SYNERGY_CONFIG.ELEMENTAL.SAME_ELEMENT_TRIAD_BONUS +
        SYNERGY_CONFIG.ELEMENTAL.BONUS_PER_EXTRA_ELEMENT,
    );
  });
});

describe('getMasteryTier / getMasteryBonus', () => {
  it('démarre en novice', () => {
    expect(getMasteryTier(0)).toBe('novice');
    expect(getMasteryBonus(0)).toBe(0);
  });

  it('progresse par paliers de victoires actives', () => {
    expect(getMasteryTier(10)).toBe('apprentice');
    expect(getMasteryTier(30)).toBe('veteran');
    expect(getMasteryTier(60)).toBe('master');
    expect(getMasteryTier(100)).toBe('legend');
  });

  it('plafonne le bonus de maîtrise', () => {
    expect(getMasteryBonus(100)).toBeCloseTo(SYNERGY_CONFIG.MASTERY.MAX_BONUS);
    expect(getMasteryBonus(10_000)).toBeCloseTo(SYNERGY_CONFIG.MASTERY.MAX_BONUS);
  });

  it('ignore les valeurs invalides', () => {
    expect(getMasteryTier(Number.NaN)).toBe('novice');
    expect(getMasteryBonus(-5)).toBe(0);
  });
});

describe('calculateDualXpSynergy', () => {
  const baseInput = {
    activeXp: 120,
    passiveXp: 100,
    winStreak: 0,
    activeFights: 0,
    activeWins: 0,
    equippedElements: [] as const,
  };

  it('laisse l\'XP passive inchangée sans synergie', () => {
    const result = calculateDualXpSynergy(baseInput);
    expect(result.activeXp).toBe(120);
    expect(result.basePassiveXp).toBe(100);
    expect(result.passiveXp).toBe(100);
    expect(result.passiveMultiplier).toBe(1);
  });

  it('combine combo, série, éléments et maîtrise', () => {
    const result = calculateDualXpSynergy({
      activeXp: 120,
      passiveXp: 100,
      winStreak: 3,
      activeFights: 5,
      activeWins: 30,
      equippedElements: ['fire', 'water'],
    });
    const expectedMultiplier = (1 + 0.1) * 1.3 * (1 + 0.05) * (1 + 0.06);
    expect(result.passiveMultiplier).toBeCloseTo(expectedMultiplier);
    expect(result.passiveXp).toBe(Math.floor(100 * expectedMultiplier));
    expect(result.breakdown).toEqual({
      comboBonus: expect.closeTo(0.1),
      streakMultiplier: expect.closeTo(1.3),
      elementalBonus: expect.closeTo(0.05),
      masteryBonus: expect.closeTo(0.06),
    });
  });

  it('plafonne le multiplicateur total', () => {
    const result = calculateDualXpSynergy({
      activeXp: 10,
      passiveXp: 100,
      winStreak: 100,
      activeFights: 100,
      activeWins: 1000,
      equippedElements: ['fire', 'fire', 'fire'],
    });
    expect(result.passiveMultiplier).toBe(SYNERGY_CONFIG.MAX_PASSIVE_MULTIPLIER);
    expect(result.passiveXp).toBe(300);
  });

  it('arrondit l\'XP passive à l\'entier inférieur', () => {
    const result = calculateDualXpSynergy({ ...baseInput, passiveXp: 7, winStreak: 1 });
    expect(result.passiveXp).toBe(Math.floor(7 * 1.1));
  });

  it('neutralise les entrées invalides', () => {
    const result = calculateDualXpSynergy({
      activeXp: Number.NaN,
      passiveXp: -50,
      winStreak: Number.NaN,
      activeFights: -3,
      activeWins: Number.NaN,
      equippedElements: [undefined],
    });
    expect(result.activeXp).toBe(0);
    expect(result.basePassiveXp).toBe(0);
    expect(result.passiveXp).toBe(0);
    expect(result.passiveMultiplier).toBe(1);
  });
});
