import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DAILY_CONTRACTS } from '../../data/dailyContracts';
import { getDailyResetKey } from '../../utils/dailyReset';
import {
  DAILY_CONTRACTS_EVENT,
  areAllDailyChallengesCompleted,
  consumeAllChallengesBonus,
  getContractEssenceReward,
  isAllChallengesBonusAvailable,
  loadDailyChallenges,
  recordArtisanChallenge,
  recordChasseurChallenge,
  recordCombatChallenge,
} from '../../utils/dailyChallengeUtils';
import type { DailyChallengeState } from '../../utils/dailyChallengeUtils';

const characterId = 'char-test';
const storageKey = `bitbrawler_daily_challenges_${characterId}`;
const now = Date.UTC(2026, 0, 15, 12, 0, 0);

describe('dailyChallengeUtils', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useRealTimers();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('derives the three challenges from the daily contracts table', () => {
    const state = loadDailyChallenges(characterId, now);
    const contracts = Object.values(DAILY_CONTRACTS);
    expect(Object.keys(state.challenges).sort()).toEqual(contracts.map((c) => c.id).sort());
    for (const contract of contracts) {
      const challenge = state.challenges[contract.id];
      expect(challenge.label).toBe(contract.label);
      expect(challenge.description).toBe(contract.description);
      expect(challenge.target).toBe(contract.target);
      expect(challenge.progress).toBe(0);
      expect(challenge.completed).toBe(false);
    }
    expect(state.challenges.chasseur.monsters).toEqual([]);
  });

  it('exposes the essence reward of each contract', () => {
    for (const contract of Object.values(DAILY_CONTRACTS)) {
      expect(getContractEssenceReward(contract.id)).toBe(contract.essenceReward);
    }
  });

  it('records combattant progress and reports completion exactly once', () => {
    expect(recordCombatChallenge(characterId, now).completedContracts).toEqual([]);
    expect(recordCombatChallenge(characterId, now).completedContracts).toEqual([]);
    const third = recordCombatChallenge(characterId, now);
    expect(third.completedContracts).toEqual(['combattant']);
    expect(third.state.challenges.combattant.completed).toBe(true);
    expect(third.state.challenges.combattant.progress).toBe(3);
    expect(recordCombatChallenge(characterId, now).completedContracts).toEqual([]);
  });

  it('records artisan and chasseur with distinct monsters', () => {
    const a = recordArtisanChallenge(characterId, now);
    expect(a.completedContracts).toEqual(['artisan']);
    expect(a.state.challenges.artisan.completed).toBe(true);

    const first = recordChasseurChallenge(characterId, 'GOBLIN', now);
    expect(first.completedContracts).toEqual(['chasseur']);
    expect(first.state.challenges.chasseur.progress).toBe(1);
    expect(first.state.challenges.chasseur.completed).toBe(true);

    const duplicate = recordChasseurChallenge(characterId, 'GOBLIN', now);
    expect(duplicate.completedContracts).toEqual([]);
    expect(duplicate.state.challenges.chasseur.progress).toBe(1);

    const other = recordChasseurChallenge(characterId, 'OGRE', now);
    expect(other.completedContracts).toEqual([]);
    expect(other.state.challenges.chasseur.progress).toBe(1);
    expect(other.state.challenges.chasseur.monsters).toEqual(['GOBLIN', 'OGRE']);
  });

  it('grants all-completed bonus once', () => {
    recordCombatChallenge(characterId, now);
    recordCombatChallenge(characterId, now);
    recordCombatChallenge(characterId, now);
    recordArtisanChallenge(characterId, now);
    recordChasseurChallenge(characterId, 'SLIME', now);
    const state = loadDailyChallenges(characterId, now);
    expect(areAllDailyChallengesCompleted(state)).toBe(true);
    expect(isAllChallengesBonusAvailable(characterId, now)).toBe(true);
    expect(consumeAllChallengesBonus(characterId, now)).toBe(true);
    expect(consumeAllChallengesBonus(characterId, now)).toBe(false);
  });

  it('resets right after Paris midnight', () => {
    const beforeMidnight = Date.UTC(2026, 0, 15, 22, 59, 0);
    const afterMidnight = Date.UTC(2026, 0, 15, 23, 1, 0);
    recordCombatChallenge(characterId, beforeMidnight);
    expect(loadDailyChallenges(characterId, beforeMidnight).challenges.combattant.progress).toBe(1);
    expect(loadDailyChallenges(characterId, afterMidnight).challenges.combattant.progress).toBe(0);
  });

  it('dispatches a window event on every save', () => {
    const listener = vi.fn();
    window.addEventListener(DAILY_CONTRACTS_EVENT, listener);
    recordCombatChallenge(characterId, now);
    recordArtisanChallenge(characterId, now);
    window.removeEventListener(DAILY_CONTRACTS_EVENT, listener);

    expect(listener).toHaveBeenCalledTimes(2);
    const event = listener.mock.calls[0][0] as CustomEvent<DailyChallengeState>;
    expect(event.detail.challenges.combattant.progress).toBe(1);
  });

  it('tolerates corrupted stored state', () => {
    localStorage.setItem(storageKey, '{not json');
    expect(loadDailyChallenges(characterId, now).challenges.combattant.progress).toBe(0);

    localStorage.setItem(storageKey, JSON.stringify({ dayKey: '1999-01-01', challenges: {} }));
    expect(loadDailyChallenges(characterId, now).challenges.artisan.progress).toBe(0);

    localStorage.setItem(
      storageKey,
      JSON.stringify({
        dayKey: getDailyResetKey(now),
        challenges: {
          combattant: { label: 'Vieux label', progress: 999 },
          artisan: { progress: -5 },
          chasseur: { monsters: 'not-an-array' },
        },
      })
    );
    const state = loadDailyChallenges(characterId, now);
    expect(state.challenges.combattant.label).toBe(DAILY_CONTRACTS.COMBAT.label);
    expect(state.challenges.combattant.progress).toBe(DAILY_CONTRACTS.COMBAT.target);
    expect(state.challenges.combattant.completed).toBe(true);
    expect(state.challenges.artisan.progress).toBe(0);
    expect(state.challenges.chasseur.monsters).toEqual([]);
    expect(state.challenges.chasseur.progress).toBe(0);
  });
});
