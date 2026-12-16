import { GAME_RULES } from '../config/gameRules';
import { Character } from '../types/Character';

export const TRAINING_OPPONENT_NAME = 'TRAINING BOT';

const scaleStat = (value: number): number => {
  const safe = Number.isFinite(value) ? Math.max(0, value) : 0;
  return Math.max(1, Math.round(safe * GAME_RULES.FIRST_SESSION_GUARANTEE.TRAINING_POWER_RATIO));
};

export function buildTrainingOpponent(player: Character): Character {
  const playerHp = Math.max(1, player.maxHp || player.hp || 1);
  const maxHp = Math.max(
    GAME_RULES.FIRST_SESSION_GUARANTEE.TRAINING_HP_FLOOR,
    Math.round(playerHp * GAME_RULES.FIRST_SESSION_GUARANTEE.TRAINING_POWER_RATIO),
  );

  return {
    seed: `training_${player.seed}`,
    name: TRAINING_OPPONENT_NAME,
    gender: 'male',
    level: Math.max(1, player.level),
    experience: 0,
    strength: scaleStat(player.strength),
    vitality: scaleStat(player.vitality),
    dexterity: scaleStat(player.dexterity),
    luck: scaleStat(player.luck),
    intelligence: scaleStat(player.intelligence),
    focus: scaleStat(player.focus),
    hp: maxHp,
    maxHp,
    wins: 0,
    losses: 0,
    fightsLeft: 0,
    lastFightReset: Date.now(),
    isBot: true,
    equippedItems: { weapon: null, armor: null, accessory: null },
  };
}
