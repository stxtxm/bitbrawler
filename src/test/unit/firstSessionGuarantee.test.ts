import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GAME_RULES } from '../../config/gameRules';
import {
  clearFirstSessionState,
  getFirstSessionState,
  getTomorrowObjective,
  isFirstLootEligible,
  isFirstSessionGuaranteeEnabled,
  isTomorrowObjectivePending,
  isTrainingEligible,
  markFirstLootGranted,
  markTomorrowCardSeen,
  markTrainingCompleted,
  recordFirstSessionFight,
} from '../../utils/firstSessionGuarantee';

const CHAR_A = 'char-a';
const CHAR_B = 'char-b';

const setEnabled = (enabled: boolean): void => {
  (GAME_RULES.FIRST_SESSION_GUARANTEE as { ENABLED: boolean }).ENABLED = enabled;
};

const defaultState = () => ({
  trainingCompleted: false,
  firstLootGranted: false,
  tomorrowCardSeen: false,
  sessionFightCount: 0,
  tomorrowObjectiveProgress: 0,
});

describe('firstSessionGuarantee', () => {
  beforeEach(() => {
    clearFirstSessionState();
    try {
      localStorage.clear();
    } catch {
      // ignore
    }
    setEnabled(true);
  });

  it('retourne l état par défaut pour un personnage inconnu', () => {
    expect(getFirstSessionState(CHAR_A)).toEqual(defaultState());
  });

  it('isole l état par personnage', () => {
    markTrainingCompleted(CHAR_A);
    recordFirstSessionFight(CHAR_A);

    expect(getFirstSessionState(CHAR_A).trainingCompleted).toBe(true);
    expect(getFirstSessionState(CHAR_A).sessionFightCount).toBe(1);
    expect(getFirstSessionState(CHAR_B)).toEqual(defaultState());
  });

  it('progresse les beats et reste idempotent', () => {
    markTrainingCompleted(CHAR_A);
    markTrainingCompleted(CHAR_A);
    markFirstLootGranted(CHAR_A);
    markFirstLootGranted(CHAR_A);
    markTomorrowCardSeen(CHAR_A);
    markTomorrowCardSeen(CHAR_A);

    const state = getFirstSessionState(CHAR_A);
    expect(state.trainingCompleted).toBe(true);
    expect(state.firstLootGranted).toBe(true);
    expect(state.tomorrowCardSeen).toBe(true);
  });

  it('incrémente le compteur de combats et la progression objectif', () => {
    recordFirstSessionFight(CHAR_A);
    recordFirstSessionFight(CHAR_A);
    recordFirstSessionFight(CHAR_A);

    const state = getFirstSessionState(CHAR_A);
    expect(state.sessionFightCount).toBe(3);
    expect(state.tomorrowObjectiveProgress).toBe(3);
  });

  it('considère le training éligible une seule fois quand activé', () => {
    expect(isTrainingEligible(CHAR_A)).toBe(true);
    markTrainingCompleted(CHAR_A);
    expect(isTrainingEligible(CHAR_A)).toBe(false);
  });

  it('considère le premier loot éligible après training et avant attribution', () => {
    expect(isFirstLootEligible(CHAR_A)).toBe(false);
    markTrainingCompleted(CHAR_A);
    expect(isFirstLootEligible(CHAR_A)).toBe(true);
    markFirstLootGranted(CHAR_A);
    expect(isFirstLootEligible(CHAR_A)).toBe(false);
  });

  it('désactive toutes les aides quand le flag est OFF', () => {
    setEnabled(false);

    expect(isFirstSessionGuaranteeEnabled()).toBe(false);
    expect(isTrainingEligible(CHAR_A)).toBe(false);
    markTrainingCompleted(CHAR_A);
    expect(isFirstLootEligible(CHAR_A)).toBe(false);

    const state = getFirstSessionState(CHAR_A);
    expect(state).toEqual(defaultState());
  });

  it('ne persiste pas de progression quand le flag est OFF', () => {
    setEnabled(false);
    markTrainingCompleted(CHAR_A);
    markFirstLootGranted(CHAR_A);
    markTomorrowCardSeen(CHAR_A);
    recordFirstSessionFight(CHAR_A);

    setEnabled(true);
    expect(getFirstSessionState(CHAR_A)).toEqual(defaultState());
  });

  it('expose l objectif DEMAIN borné à sa cible', () => {
    markTrainingCompleted(CHAR_A);
    recordFirstSessionFight(CHAR_A);

    const objective = getTomorrowObjective(CHAR_A);
    expect(objective.target).toBe(GAME_RULES.FIRST_SESSION_GUARANTEE.TOMORROW_OBJECTIVE_TARGET);
    expect(objective.progress).toBe(1);
    expect(objective.complete).toBe(false);

    for (let i = 0; i < 10; i++) recordFirstSessionFight(CHAR_A);
    const capped = getTomorrowObjective(CHAR_A);
    expect(capped.progress).toBe(capped.target);
    expect(capped.complete).toBe(true);
  });

  it('garde l objectif DEMAIN en attente jusqu à la cible ou à la carte vue', () => {
    expect(isTomorrowObjectivePending(CHAR_A)).toBe(false);

    markTrainingCompleted(CHAR_A);
    expect(isTomorrowObjectivePending(CHAR_A)).toBe(true);

    const target = GAME_RULES.FIRST_SESSION_GUARANTEE.TOMORROW_OBJECTIVE_TARGET;
    for (let i = 0; i < target; i++) recordFirstSessionFight(CHAR_A);
    expect(isTomorrowObjectivePending(CHAR_A)).toBe(false);

    markTomorrowCardSeen(CHAR_A);
    expect(isTomorrowObjectivePending(CHAR_A)).toBe(false);
  });

  it('tolère un localStorage corrompu', () => {
    localStorage.setItem('bitbrawler_fsg_char-a', '{broken json');
    expect(getFirstSessionState(CHAR_A)).toEqual(defaultState());
  });

  it('tolère un localStorage absent', () => {
    const original = globalThis.localStorage;
    vi.stubGlobal('localStorage', undefined);
    try {
      expect(getFirstSessionState(CHAR_A)).toEqual(defaultState());
      expect(() => markTrainingCompleted(CHAR_A)).not.toThrow();
      expect(() => recordFirstSessionFight(CHAR_A)).not.toThrow();
    } finally {
      vi.stubGlobal('localStorage', original);
    }
  });
});
