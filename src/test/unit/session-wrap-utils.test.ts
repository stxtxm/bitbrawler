import { describe, it, expect } from 'vitest';
import {
  buildSessionWrapSummary,
  pickNextObjective,
  XP_OBJECTIVE_MIN_PERCENTAGE,
} from '../../utils/sessionWrapUtils';
import { BossProgress } from '../../utils/bossUtils';
import { getMaxLevel, getXpProgress } from '../../utils/xpUtils';
import { Character } from '../../types/Character';

const NOW = Date.UTC(2026, 11, 5, 12, 0, 0);
const DAY_MS = 24 * 60 * 60 * 1000;

const makeCharacter = (overrides: Partial<Character> = {}): Character => ({
  seed: 'session-wrap-seed',
  name: 'Wrap',
  gender: 'male',
  level: 1,
  experience: 0,
  strength: 10,
  vitality: 10,
  dexterity: 10,
  luck: 10,
  intelligence: 10,
  focus: 10,
  hp: 100,
  maxHp: 100,
  wins: 0,
  losses: 0,
  fightsLeft: 5,
  lastFightReset: NOW,
  ...overrides,
});

const makeBossProgress = (overrides: Partial<BossProgress> = {}): BossProgress => ({
  bossId: 'void_titan',
  attacksLeft: 5,
  lastAttackReset: NOW,
  bossHp: 1000,
  bossMaxHp: 1000,
  bossLevel: 30,
  totalKills: 0,
  firstEncounterAt: NOW,
  pityStacks: 0,
  ...overrides,
});

describe('buildSessionWrapSummary', () => {
  it('compte uniquement les combats de la journée de reset', () => {
    const character = makeCharacter({ level: 2, experience: 140 });
    const summary = buildSessionWrapSummary({
      character,
      now: NOW,
      fightHistory: [
        { date: NOW - 1000, opponentName: 'A', won: true, xpGained: 50, essenceGained: 7 },
        { date: NOW - 2000, opponentName: 'B', won: false, xpGained: 30, essenceGained: 3 },
        { date: NOW - DAY_MS, opponentName: 'C', won: true, xpGained: 999, essenceGained: 999 },
      ],
    });

    expect(summary.fightsPlayed).toBe(2);
    expect(summary.xpGained).toBe(80);
    expect(summary.levelsGained).toBe(1);
    expect(summary.essenceDelta).toBe(10);
  });

  it('lit l’historique porté par le personnage quand il n’est pas fourni', () => {
    const character = makeCharacter({
      fightHistory: [{ date: NOW - 500, opponentName: 'A', won: true, xpGained: 12 }],
    });

    expect(buildSessionWrapSummary({ character, now: NOW }).fightsPlayed).toBe(1);
  });

  it('préfère le delta d’essence mesuré depuis le début de session', () => {
    const summary = buildSessionWrapSummary({
      character: makeCharacter({ essence: 130 }),
      now: NOW,
      essenceAtSessionStart: 100,
      fightHistory: [
        { date: NOW - 1000, opponentName: 'A', won: true, xpGained: 10, essenceGained: 7 },
      ],
    });

    expect(summary.essenceDelta).toBe(30);
  });

  it('compte la lootbox quotidienne déjà ouverte', () => {
    expect(buildSessionWrapSummary({ character: makeCharacter({ lastLootRoll: NOW - 1000 }), now: NOW }).lootCount).toBe(1);
    expect(buildSessionWrapSummary({ character: makeCharacter(), now: NOW }).lootCount).toBe(0);
  });

  it('utilise lastXpGain quand l’historique de session est vide', () => {
    const summary = buildSessionWrapSummary({ character: makeCharacter(), now: NOW, lastXpGain: 42 });

    expect(summary.xpGained).toBe(42);
    expect(summary.fightsPlayed).toBe(0);
  });

  it('ne crédite aucun niveau au niveau maximum', () => {
    const summary = buildSessionWrapSummary({
      character: makeCharacter({ level: getMaxLevel(), experience: 9_999_999 }),
      now: NOW,
      fightHistory: [
        { date: NOW - 1000, opponentName: 'A', won: true, xpGained: 5000 },
      ],
    });

    expect(summary.levelsGained).toBe(0);
  });
});

describe('pickNextObjective', () => {
  it('priorise le pourcentage XP quand il est significatif', () => {
    const character = makeCharacter({ experience: 60 });
    expect(getXpProgress(character).percentage).toBeGreaterThanOrEqual(XP_OBJECTIVE_MIN_PERCENTAGE);

    const objective = pickNextObjective({ character, now: NOW });

    expect(objective.kind).toBe('xp');
    expect(objective.label).toBe('Prochain niveau');
    expect(objective.value).toBe('50% · niveau 2');
  });

  it('ignore l’XP sous le seuil et au niveau maximum', () => {
    const lowXp = makeCharacter({ experience: 30 });
    expect(pickNextObjective({ character: lowXp, now: NOW }).kind).not.toBe('xp');

    const maxLevel = makeCharacter({ level: getMaxLevel(), experience: 9_999_999 });
    expect(pickNextObjective({ character: maxLevel, now: NOW }).kind).not.toBe('xp');
  });

  it('priorise l’XP sur le boss quand le palier est proche', () => {
    const character = makeCharacter({
      experience: 60,
      bossProgress: makeBossProgress({ bossHp: 500, pityStacks: 1 }),
    });

    expect(pickNextObjective({ character, now: NOW }).kind).toBe('xp');
  });

  it('priorise le boss combattu quand l’XP est épuisée', () => {
    const character = makeCharacter({
      level: getMaxLevel(),
      experience: 9_999_999,
      bossProgress: makeBossProgress({ bossHp: 900, pityStacks: 2 }),
      lastLootRoll: NOW - 1000,
    });

    const objective = pickNextObjective({ character, now: NOW });

    expect(objective.kind).toBe('boss');
    expect(objective.label).toBe('Boss');
    expect(objective.value).toBe('90% PV boss · pitié 2');
  });

  it('passe à la lootbox de demain quand celle du jour est déjà ouverte', () => {
    const character = makeCharacter({
      level: getMaxLevel(),
      experience: 9_999_999,
      bossProgress: makeBossProgress(),
      lastLootRoll: NOW - 1000,
    });

    const objective = pickNextObjective({ character, now: NOW });

    expect(objective.kind).toBe('lootbox');
    expect(objective.label).toBe('Lootbox de demain');
  });

  it('propose l’offre boutique la plus proche en essence', () => {
    const objective = pickNextObjective({ character: makeCharacter({ essence: 10 }), now: NOW });

    expect(objective.kind).toBe('shop');
    expect(objective.label).toBe('Boutique');
    expect(objective.value).toBe('5 💎 · Offre de bienvenue');
  });

  it('propose l’offre abordable la plus chère quand l’essence suffit', () => {
    expect(pickNextObjective({ character: makeCharacter({ essence: 40 }), now: NOW }).value).toBe('Marchandise · 30 💎');
    expect(pickNextObjective({ character: makeCharacter({ essence: 100 }), now: NOW }).value).toBe('Objet épique · 88 💎');
  });

  it('retourne toujours un objectif défini sans données de session', () => {
    const objective = pickNextObjective({ character: makeCharacter({ fightsLeft: 0 }), now: NOW });

    expect(objective).toBeDefined();
    expect(objective.kind).toBe('rest');
    expect(objective.label).toBe('Repos');
    expect(objective.value).toBe('Énergie rechargée au prochain reset');
  });

  it('rappel les combats restants quand l’énergie n’est pas épuisée', () => {
    const objective = pickNextObjective({ character: makeCharacter({ fightsLeft: 3 }), now: NOW });

    expect(objective.value).toBe('3 combats restants');
  });
});
