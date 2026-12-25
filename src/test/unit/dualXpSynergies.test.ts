import { describe, it, expect } from 'vitest';
import {
  SYNERGY_CONFIG,
  createSynergyState,
  recordActiveFight,
  getComboMultiplier,
  getStreakMultiplier,
  getElementalHarmonyBonus,
  getElementalHarmonyMultiplier,
  getMasteryMultiplier,
  calculateFightMastery,
  calculateSynergyMultiplier,
  applySynergyToPassiveXp,
  getSynergyBreakdown,
  ELEMENT_COUNTERS,
} from '../../dualXP/synergies';

const NOW = 1_000_000;

describe('Combo Bonus', () => {
  it('démarre sans combo', () => {
    expect(getComboMultiplier(createSynergyState(), NOW)).toBe(1);
  });

  it('chaque victoire active ajoute un stack de combo', () => {
    const first = recordActiveFight(createSynergyState(), { won: true }, NOW);
    expect(first.comboStacks).toBe(1);
    expect(getComboMultiplier(first, NOW)).toBeCloseTo(1 + SYNERGY_CONFIG.COMBO.BONUS_PER_WIN);

    const second = recordActiveFight(first, { won: true }, NOW + 1000);
    expect(second.comboStacks).toBe(2);
    expect(getComboMultiplier(second, NOW + 1000)).toBeCloseTo(1 + 2 * SYNERGY_CONFIG.COMBO.BONUS_PER_WIN);
  });

  it('plafonne le nombre de stacks', () => {
    let state = createSynergyState();
    for (let i = 0; i < SYNERGY_CONFIG.COMBO.MAX_STACKS + 4; i++) {
      state = recordActiveFight(state, { won: true }, NOW + i * 1000);
    }
    expect(state.comboStacks).toBe(SYNERGY_CONFIG.COMBO.MAX_STACKS);
    expect(getComboMultiplier(state, NOW)).toBeCloseTo(
      1 + SYNERGY_CONFIG.COMBO.MAX_STACKS * SYNERGY_CONFIG.COMBO.BONUS_PER_WIN,
    );
  });

  it('expire après la fenêtre de temps', () => {
    const state = recordActiveFight(createSynergyState(), { won: true }, NOW);
    expect(getComboMultiplier(state, NOW + SYNERGY_CONFIG.COMBO.DURATION_MS)).toBeCloseTo(
      1 + SYNERGY_CONFIG.COMBO.BONUS_PER_WIN,
    );
    expect(getComboMultiplier(state, NOW + SYNERGY_CONFIG.COMBO.DURATION_MS + 1)).toBe(1);
  });

  it('une défaite casse le combo', () => {
    const boosted = recordActiveFight(createSynergyState(), { won: true }, NOW);
    const broken = recordActiveFight(boosted, { won: false }, NOW + 1000);
    expect(broken.comboStacks).toBe(0);
    expect(getComboMultiplier(broken, NOW + 1000)).toBe(1);
  });

  it('une victoire dans la fenêtre prolonge le combo', () => {
    const first = recordActiveFight(createSynergyState(), { won: true }, NOW);
    const second = recordActiveFight(first, { won: true }, NOW + SYNERGY_CONFIG.COMBO.DURATION_MS);
    expect(second.comboStacks).toBe(2);
  });

  it('un combo expiré repart du premier stack à la victoire suivante', () => {
    let state = createSynergyState();
    for (let i = 0; i < SYNERGY_CONFIG.COMBO.MAX_STACKS; i++) {
      state = recordActiveFight(state, { won: true }, NOW + i * 1000);
    }
    expect(state.comboStacks).toBe(SYNERGY_CONFIG.COMBO.MAX_STACKS);
    const lastWinAt = NOW + (SYNERGY_CONFIG.COMBO.MAX_STACKS - 1) * 1000;
    const afterExpiry = lastWinAt + SYNERGY_CONFIG.COMBO.DURATION_MS + 1;
    const restarted = recordActiveFight(state, { won: true }, afterExpiry);
    expect(restarted.comboStacks).toBe(1);
    expect(getComboMultiplier(restarted, afterExpiry)).toBeCloseTo(
      1 + SYNERGY_CONFIG.COMBO.BONUS_PER_WIN,
    );
  });

  it('la ventilation ignore les stacks de combo expirés', () => {
    const state = recordActiveFight(createSynergyState(), { won: true }, NOW);
    expect(getSynergyBreakdown(state, NOW).comboStacks).toBe(1);
    expect(
      getSynergyBreakdown(state, NOW + SYNERGY_CONFIG.COMBO.DURATION_MS + 1).comboStacks,
    ).toBe(0);
  });

  it('ne modifie pas l’état d’entrée', () => {
    const initial = createSynergyState();
    recordActiveFight(initial, { won: true }, NOW);
    expect(initial).toEqual(createSynergyState());
  });
});

describe('Streak Multiplier', () => {
  it('aucune série ne donne le multiplicateur neutre', () => {
    expect(getStreakMultiplier(createSynergyState())).toBe(1);
  });

  it('ajoute 10% par victoire consécutive', () => {
    let state = createSynergyState();
    state = recordActiveFight(state, { won: true }, NOW);
    expect(state.winStreak).toBe(1);
    expect(getStreakMultiplier(state)).toBeCloseTo(1.1);

    state = recordActiveFight(state, { won: true }, NOW + 1000);
    expect(state.winStreak).toBe(2);
    expect(getStreakMultiplier(state)).toBeCloseTo(1.2);
  });

  it('plafonne le multiplicateur de série', () => {
    let state = createSynergyState();
    for (let i = 0; i < 40; i++) {
      state = recordActiveFight(state, { won: true }, NOW + i * 1000);
    }
    expect(getStreakMultiplier(state)).toBe(SYNERGY_CONFIG.STREAK.MAX_MULTIPLIER);
  });

  it('une défaite remet la série à zéro', () => {
    let state = createSynergyState();
    state = recordActiveFight(state, { won: true }, NOW);
    state = recordActiveFight(state, { won: true }, NOW + 1000);
    state = recordActiveFight(state, { won: false }, NOW + 2000);
    expect(state.winStreak).toBe(0);
    expect(getStreakMultiplier(state)).toBe(1);
  });
});

describe('Elemental Harmony', () => {
  it('le cycle de contre couvre les six éléments', () => {
    expect(Object.keys(ELEMENT_COUNTERS)).toHaveLength(6);
    expect(ELEMENT_COUNTERS.fire).toBe('wind');
    expect(ELEMENT_COUNTERS.wind).toBe('earth');
    expect(ELEMENT_COUNTERS.earth).toBe('water');
    expect(ELEMENT_COUNTERS.water).toBe('fire');
    expect(ELEMENT_COUNTERS.light).toBe('dark');
    expect(ELEMENT_COUNTERS.dark).toBe('light');
  });

  it('la résonance entre éléments identiques donne le bonus de résonance', () => {
    expect(getElementalHarmonyBonus('fire', 'fire')).toBe(SYNERGY_CONFIG.HARMONY.RESONANCE_BONUS);
    expect(getElementalHarmonyBonus('dark', 'dark')).toBe(SYNERGY_CONFIG.HARMONY.RESONANCE_BONUS);
  });

  it('un élément qui contre l’adversaire donne le bonus de contre', () => {
    expect(getElementalHarmonyBonus('fire', 'wind')).toBe(SYNERGY_CONFIG.HARMONY.COUNTER_BONUS);
    expect(getElementalHarmonyBonus('light', 'dark')).toBe(SYNERGY_CONFIG.HARMONY.COUNTER_BONUS);
  });

  it('une opposition neutre ou un élément manquant ne donne rien', () => {
    expect(getElementalHarmonyBonus('fire', 'water')).toBe(0);
    expect(getElementalHarmonyBonus('fire', null)).toBe(0);
    expect(getElementalHarmonyBonus(null, 'fire')).toBe(0);
    expect(getElementalHarmonyBonus(undefined, undefined)).toBe(0);
  });

  it('une victoire harmonieuse est mémorisée et booste les gains passifs', () => {
    const state = recordActiveFight(
      createSynergyState(),
      { won: true, playerElement: 'fire', opponentElement: 'wind' },
      NOW,
    );
    expect(state.harmonyElement).toBe('fire');
    expect(state.harmonyBonus).toBe(SYNERGY_CONFIG.HARMONY.COUNTER_BONUS);
    expect(getElementalHarmonyMultiplier(state)).toBeCloseTo(
      1 + SYNERGY_CONFIG.HARMONY.COUNTER_BONUS,
    );
  });

  it('la défaite dissipe l’harmonie', () => {
    const boosted = recordActiveFight(
      createSynergyState(),
      { won: true, playerElement: 'fire', opponentElement: 'fire' },
      NOW,
    );
    const broken = recordActiveFight(boosted, { won: false }, NOW + 1000);
    expect(broken.harmonyElement).toBeNull();
    expect(getElementalHarmonyMultiplier(broken)).toBe(1);
  });
});

describe('Maîtrise du combat actif', () => {
  it('une défaite n’apporte aucune maîtrise', () => {
    expect(calculateFightMastery({ won: false, durationMs: 1000, hpRemainingRatio: 1 })).toBe(0);
  });

  it('une victoire rapide et sans dégâts donne une maîtrise parfaite', () => {
    expect(
      calculateFightMastery({ won: true, durationMs: 4000, hpRemainingRatio: 1 }),
    ).toBe(1);
  });

  it('une victoire lente et coûteuse donne une maîtrise réduite', () => {
    expect(
      calculateFightMastery({ won: true, durationMs: 16000, hpRemainingRatio: 0 }),
    ).toBeCloseTo(0.25);
  });

  it('une victoire sans détails donne une maîtrise neutre', () => {
    expect(calculateFightMastery({ won: true })).toBeCloseTo(0.5);
  });

  it('la maîtrise reste bornée entre 0 et 1', () => {
    expect(calculateFightMastery({ won: true, durationMs: -10, hpRemainingRatio: 5 })).toBeLessThanOrEqual(1);
    expect(calculateFightMastery({ won: true, durationMs: 1_000_000, hpRemainingRatio: -1 })).toBeGreaterThanOrEqual(0);
  });

  it('la maîtrise s’accumule comme une moyenne glissante', () => {
    let state = createSynergyState();
    state = recordActiveFight(
      state,
      { won: true, durationMs: 4000, hpRemainingRatio: 1 },
      NOW,
    );
    expect(state.masteryFights).toBe(1);
    expect(state.masteryScore).toBe(1);
    expect(getMasteryMultiplier(state)).toBeCloseTo(1 + SYNERGY_CONFIG.MASTERY.MAX_BONUS);

    state = recordActiveFight(state, { won: false }, NOW + 1000);
    expect(state.masteryFights).toBe(2);
    expect(state.masteryScore).toBeCloseTo(0.5);
  });

  it('une série de combats maîtrisés plafonne le bonus de maîtrise', () => {
    let state = createSynergyState();
    for (let i = 0; i < 50; i++) {
      state = recordActiveFight(
        state,
        { won: true, durationMs: 1000, hpRemainingRatio: 1 },
        NOW + i * 1000,
      );
    }
    expect(state.masteryScore).toBeLessThanOrEqual(1);
    expect(getMasteryMultiplier(state)).toBeLessThanOrEqual(1 + SYNERGY_CONFIG.MASTERY.MAX_BONUS);
  });
});

describe('Synergie globale', () => {
  it('un état vierge ne modifie pas le gain passif', () => {
    const state = createSynergyState();
    expect(calculateSynergyMultiplier(state, NOW)).toBe(1);
    expect(applySynergyToPassiveXp(100, state, NOW)).toBe(100);
  });

  it('combine combo, série, harmonie et maîtrise en un seul multiplicateur', () => {
    const state = recordActiveFight(
      createSynergyState(),
      {
        won: true,
        playerElement: 'fire',
        opponentElement: 'wind',
        durationMs: 4000,
        hpRemainingRatio: 1,
      },
      NOW,
    );
    const expected =
      getComboMultiplier(state, NOW) *
      getStreakMultiplier(state) *
      getElementalHarmonyMultiplier(state) *
      getMasteryMultiplier(state);
    expect(calculateSynergyMultiplier(state, NOW)).toBeCloseTo(expected);
    expect(applySynergyToPassiveXp(100, state, NOW)).toBe(Math.floor(100 * expected));
  });

  it('plafonne le multiplicateur global', () => {
    let state = createSynergyState();
    for (let i = 0; i < 50; i++) {
      state = recordActiveFight(
        state,
        {
          won: true,
          playerElement: 'fire',
          opponentElement: 'fire',
          durationMs: 1000,
          hpRemainingRatio: 1,
        },
        NOW + i * 1000,
      );
    }
    expect(calculateSynergyMultiplier(state, NOW)).toBeLessThanOrEqual(
      SYNERGY_CONFIG.MAX_TOTAL_MULTIPLIER,
    );
  });

  it('le combo expiré ne contribue plus au multiplicateur global', () => {
    const boosted = recordActiveFight(createSynergyState(), { won: true }, NOW);
    const before = calculateSynergyMultiplier(boosted, NOW);
    const after = calculateSynergyMultiplier(boosted, NOW + SYNERGY_CONFIG.COMBO.DURATION_MS + 1);
    expect(after).toBeLessThan(before);
  });

  it('un gain passif négatif ou nul reste à zéro', () => {
    const state = recordActiveFight(createSynergyState(), { won: true }, NOW);
    expect(applySynergyToPassiveXp(0, state, NOW)).toBe(0);
    expect(applySynergyToPassiveXp(-100, state, NOW)).toBe(0);
  });

  it('fournit un détail lisible pour l’interface', () => {
    const state = recordActiveFight(
      createSynergyState(),
      { won: true, playerElement: 'water', opponentElement: 'water' },
      NOW,
    );
    const breakdown = getSynergyBreakdown(state, NOW);
    expect(breakdown.combo).toBeCloseTo(getComboMultiplier(state, NOW));
    expect(breakdown.streak).toBeCloseTo(getStreakMultiplier(state));
    expect(breakdown.harmony).toBeCloseTo(getElementalHarmonyMultiplier(state));
    expect(breakdown.mastery).toBeCloseTo(getMasteryMultiplier(state));
    expect(breakdown.total).toBeCloseTo(calculateSynergyMultiplier(state, NOW));
    expect(breakdown.comboStacks).toBe(1);
    expect(breakdown.winStreak).toBe(1);
    expect(breakdown.harmonyElement).toBe('water');
  });
});
