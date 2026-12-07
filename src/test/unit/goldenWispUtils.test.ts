import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GAME_RULES } from '../../config/gameRules';
import { getDailyResetKey } from '../../utils/dailyReset';
import {
  claimWispReward,
  loadWispState,
  recordWispFight,
  shouldSpawnWisp,
} from '../../utils/goldenWispUtils';

const CHARACTER_ID = 'wisp-test-char';
const NOW = Date.UTC(2026, 0, 15, 12, 0, 0);
const NEXT_DAY = Date.UTC(2026, 0, 16, 12, 0, 0);
const STORAGE_KEY = `bitbrawler_golden_wisp_${CHARACTER_ID}`;

const { PITY_THRESHOLD, DAILY_CAP, SPAWN_CHANCE } = GAME_RULES.GOLDEN_WISP;

describe('goldenWispUtils', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it('expose les constantes de game design Golden Wisp', () => {
    expect(GAME_RULES.GOLDEN_WISP).toEqual({
      SPAWN_CHANCE: 0.12,
      PITY_THRESHOLD: 20,
      DAILY_CAP: 5,
      ESSENCE_REWARD: 2,
      VISIBLE_MS: 1500,
    });
  });

  it('initialise un état par défaut pour un personnage sans sauvegarde', () => {
    expect(loadWispState(CHARACTER_ID, NOW)).toEqual({
      fightsSinceWisp: 0,
      dayKey: getDailyResetKey(NOW),
      claimedToday: 0,
    });
  });

  it('stocke l’état par personnage sous bitbrawler_golden_wisp_<id>', () => {
    recordWispFight(CHARACTER_ID, NOW, false);
    const raw = localStorage.getItem(STORAGE_KEY);
    expect(raw).not.toBeNull();
    expect(JSON.parse(raw as string)).toMatchObject({ fightsSinceWisp: 1 });
  });

  it('incrémente le pity quand le wisp est raté et le remet à zéro quand il apparaît', () => {
    recordWispFight(CHARACTER_ID, NOW, false);
    recordWispFight(CHARACTER_ID, NOW, false);
    expect(loadWispState(CHARACTER_ID, NOW).fightsSinceWisp).toBe(2);

    recordWispFight(CHARACTER_ID, NOW, true);
    expect(loadWispState(CHARACTER_ID, NOW).fightsSinceWisp).toBe(0);
  });

  it('garantit l’apparition au seuil de pity, quel que soit le tirage', () => {
    for (let i = 0; i < PITY_THRESHOLD; i += 1) {
      recordWispFight(CHARACTER_ID, NOW, false);
    }

    expect(loadWispState(CHARACTER_ID, NOW).fightsSinceWisp).toBe(PITY_THRESHOLD);
    expect(shouldSpawnWisp(CHARACTER_ID, NOW, () => 0.999)).toBe(true);
  });

  it('fait apparaître le wisp selon la chance de spawn avant le seuil', () => {
    expect(shouldSpawnWisp(CHARACTER_ID, NOW, () => SPAWN_CHANCE - 0.01)).toBe(true);
    expect(shouldSpawnWisp(CHARACTER_ID, NOW, () => SPAWN_CHANCE + 0.01)).toBe(false);
  });

  it('plafonne les récompenses du wisp à DAILY_CAP par jour', () => {
    for (let i = 0; i < DAILY_CAP; i += 1) {
      expect(claimWispReward(CHARACTER_ID, NOW)).toBe(true);
    }

    expect(claimWispReward(CHARACTER_ID, NOW)).toBe(false);
    expect(loadWispState(CHARACTER_ID, NOW).claimedToday).toBe(DAILY_CAP);
  });

  it('reset le cap journalier au changement de jour Paris sans perdre le pity', () => {
    recordWispFight(CHARACTER_ID, NOW, false);
    recordWispFight(CHARACTER_ID, NOW, false);
    for (let i = 0; i < DAILY_CAP; i += 1) {
      claimWispReward(CHARACTER_ID, NOW);
    }

    const nextDayState = loadWispState(CHARACTER_ID, NEXT_DAY);
    expect(nextDayState.dayKey).toBe(getDailyResetKey(NEXT_DAY));
    expect(nextDayState.claimedToday).toBe(0);
    expect(nextDayState.fightsSinceWisp).toBe(2);
    expect(claimWispReward(CHARACTER_ID, NEXT_DAY)).toBe(true);
  });

  it('retombe sur des valeurs par défaut quand l’état est corrompu', () => {
    localStorage.setItem(STORAGE_KEY, '{not-json');
    expect(loadWispState(CHARACTER_ID, NOW)).toEqual({
      fightsSinceWisp: 0,
      dayKey: getDailyResetKey(NOW),
      claimedToday: 0,
    });

    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ fightsSinceWisp: -3, dayKey: '1999-01-01', claimedToday: 42 }),
    );
    expect(loadWispState(CHARACTER_ID, NOW)).toEqual({
      fightsSinceWisp: 0,
      dayKey: getDailyResetKey(NOW),
      claimedToday: 0,
    });
  });

  it('borne les valeurs aberrantes d’un état valide', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        fightsSinceWisp: 999,
        dayKey: getDailyResetKey(NOW),
        claimedToday: 999,
      }),
    );

    const state = loadWispState(CHARACTER_ID, NOW);
    expect(state.fightsSinceWisp).toBe(PITY_THRESHOLD);
    expect(state.claimedToday).toBe(DAILY_CAP);
    expect(claimWispReward(CHARACTER_ID, NOW)).toBe(false);
  });

  it('ne crash pas quand localStorage est indisponible (fallback mémoire)', () => {
    vi.stubGlobal('localStorage', undefined);
    const id = 'wisp-no-storage';

    expect(() => loadWispState(id, NOW)).not.toThrow();
    expect(loadWispState(id, NOW).fightsSinceWisp).toBe(0);

    recordWispFight(id, NOW, false);
    expect(loadWispState(id, NOW).fightsSinceWisp).toBe(1);
    expect(claimWispReward(id, NOW)).toBe(true);
  });
});
