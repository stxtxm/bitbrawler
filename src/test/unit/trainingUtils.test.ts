import { describe, expect, it } from 'vitest';
import { GAME_RULES } from '../../config/gameRules';
import { simulateCombat } from '../../utils/combatUtils';
import { buildTrainingOpponent, TRAINING_OPPONENT_NAME } from '../../utils/trainingUtils';
import type { Character } from '../../types/Character';

const makePlayer = (overrides: Partial<Character> = {}): Character => ({
  id: 'training-hero',
  seed: 'training-seed',
  name: 'Hero',
  gender: 'male',
  level: 2,
  experience: 0,
  strength: 20,
  vitality: 20,
  dexterity: 20,
  luck: 20,
  intelligence: 20,
  focus: 20,
  hp: 100,
  maxHp: 100,
  wins: 0,
  losses: 0,
  fightsLeft: 5,
  lastFightReset: 0,
  equippedItems: { weapon: null, armor: null, accessory: null },
  ...overrides,
});

describe('buildTrainingOpponent', () => {
  it('scales the player power down to the training ratio', () => {
    const player = makePlayer();
    const training = buildTrainingOpponent(player);

    expect(training.name).toBe(TRAINING_OPPONENT_NAME);
    expect(training.isBot).toBe(true);
    expect(training.strength).toBe(Math.round(player.strength * GAME_RULES.FIRST_SESSION_GUARANTEE.TRAINING_POWER_RATIO));
    expect(training.maxHp).toBeLessThan(player.maxHp);
    expect(training.hp).toBe(training.maxHp);
    expect(training.equippedItems).toEqual({ weapon: null, armor: null, accessory: null });
  });

  it('keeps an HP floor for a fragile player', () => {
    const training = buildTrainingOpponent(makePlayer({ hp: 10, maxHp: 10 }));

    expect(training.maxHp).toBe(GAME_RULES.FIRST_SESSION_GUARANTEE.TRAINING_HP_FLOOR);
  });
});

describe('simulateCombat guaranteed attacker win', () => {
  it('forces the attacker win when the RNG is adversarial', () => {
    const player = makePlayer();
    const training = buildTrainingOpponent(player);

    const result = simulateCombat(player, training, {
      guaranteedAttackerWin: true,
      rng: () => 0.999,
    });

    expect(result.winner).toBe('attacker');
    expect(result.timeline[result.timeline.length - 1].defenderHp).toBe(0);
  });

  it('leaves the normal simulation untouched without the option', () => {
    const player = makePlayer();
    const training = buildTrainingOpponent(player);

    const result = simulateCombat(player, training, { rng: () => 0.999 });

    expect(result.winner).not.toBe('attacker');
  });
});
