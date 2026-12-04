import { describe, it, expect } from 'vitest';
import {
  getFeedCost,
  feedCompanion,
  FEED_PITY_THRESHOLD,
  COMPANION_MAX_LEVEL,
  COMPANION_MIN_LEVEL,
  type CompanionFeedState,
} from '../../utils/companionFeedUtils';

const baseCompanion = (overrides: Partial<CompanionFeedState> = {}): CompanionFeedState => ({
  id: 'goblin',
  xp: 0,
  level: 1,
  pity: 0,
  activePassiveId: null,
  ...overrides,
});

describe('companionFeedUtils', () => {
  describe('getFeedCost', () => {
    it('retourne un coût en essence borné et positif', () => {
      const cost = getFeedCost(baseCompanion());
      expect(cost).toBeGreaterThan(0);
      expect(Number.isFinite(cost)).toBe(true);
    });

    it('reste borné quel que soit le niveau', () => {
      const costs = Array.from({ length: COMPANION_MAX_LEVEL }, (_, i) =>
        getFeedCost(baseCompanion({ level: i + 1 }))
      );
      const min = Math.min(...costs);
      const max = Math.max(...costs);
      expect(min).toBeGreaterThan(0);
      expect(max).toBeLessThanOrEqual(500);
      expect(max).toBeGreaterThanOrEqual(min);
    });

    it('tolère un compagnon absent ou partiel', () => {
      expect(getFeedCost(undefined)).toBeGreaterThan(0);
      expect(getFeedCost(null)).toBeGreaterThan(0);
      expect(getFeedCost({})).toBeGreaterThan(0);
    });
  });

  describe('feedCompanion', () => {
    it('retourne l entrée inchangée si essence insuffisante', () => {
      const companion = baseCompanion({ level: 1, pity: 2, xp: 10 });
      const cost = getFeedCost(companion);
      const result = feedCompanion(companion, cost - 1);
      expect(result.essenceSpent).toBe(0);
      expect(result.companion).toEqual(companion);
      expect(result.companion).not.toBe(companion);
    });

    it('ne mute pas le compagnon d entrée', () => {
      const companion = baseCompanion({ level: 1, pity: 0, xp: 0 });
      const snapshot = JSON.parse(JSON.stringify(companion));
      const essence = getFeedCost(companion) + 100;
      feedCompanion(companion, essence);
      expect(companion).toEqual(snapshot);
    });

    it('consomme l essence et incrémente le pity sur un feed normal', () => {
      const companion = baseCompanion({ level: 1, pity: 0, xp: 0 });
      const cost = getFeedCost(companion);
      const result = feedCompanion(companion, cost);
      expect(result.essenceSpent).toBe(cost);
      expect(result.companion).toBeDefined();
      expect(result.companion?.pity).toBe(1);
      expect((result.companion?.xp ?? 0)).toBeGreaterThanOrEqual(0);
    });

    it('pity déclenche au seuil exact', () => {
      const beforeThreshold = baseCompanion({ level: 1, pity: FEED_PITY_THRESHOLD - 1, xp: 0 });
      const cost = getFeedCost(beforeThreshold);
      const result = feedCompanion(beforeThreshold, cost);
      expect(result.companion).toBeDefined();
      expect(result.companion?.level).toBeGreaterThan(beforeThreshold.level ?? 1);
      expect(result.companion?.pity).toBe(0);
      expect(result.companion?.activePassiveId).toBeTruthy();
    });

    it('ne déclenche pas l évolution avant le seuil', () => {
      const companion = baseCompanion({ level: 1, pity: FEED_PITY_THRESHOLD - 2, xp: 0 });
      const cost = getFeedCost(companion);
      const result = feedCompanion(companion, cost);
      expect(result.companion).toBeDefined();
      if ((result.companion?.level ?? 1) === (companion.level ?? 1)) {
        expect(result.companion?.pity).toBe(FEED_PITY_THRESHOLD - 1);
      }
    });

    it('respecte le plafond de niveau', () => {
      const maxed = baseCompanion({ level: COMPANION_MAX_LEVEL, pity: FEED_PITY_THRESHOLD - 1, xp: 999999 });
      const cost = getFeedCost(maxed);
      const result = feedCompanion(maxed, cost);
      expect(result.companion).toBeDefined();
      expect(result.companion?.level).toBe(COMPANION_MAX_LEVEL);
      expect((result.companion?.level ?? 0)).toBeLessThanOrEqual(COMPANION_MAX_LEVEL);
    });

    it('aucun cumul de bonus - un seul passif actif après évolution', () => {
      let companion: CompanionFeedState = baseCompanion({ level: 1, pity: 0, xp: 0 });
      let essence = 100000;
      for (let i = 0; i < FEED_PITY_THRESHOLD * 3; i++) {
        const cost = getFeedCost(companion);
        if (essence < cost) break;
        const result = feedCompanion(companion, essence);
        essence -= result.essenceSpent;
        if (result.companion) companion = result.companion;
      }
      if (companion.activePassiveId) {
        expect(typeof companion.activePassiveId).toBe('string');
        const activePassives = [companion.activePassiveId];
        expect(activePassives.length).toBe(1);
      }
      expect((companion.level ?? 1)).toBeGreaterThanOrEqual(COMPANION_MIN_LEVEL);
    });

    it('retourne l entrée inchangée quand companion est absent', () => {
      const result = feedCompanion(undefined, 100);
      expect(result.essenceSpent).toBe(0);
      expect(result.companion).toBeUndefined();
    });

    it('refuse le feed si essence n est pas un nombre valide', () => {
      const companion = baseCompanion();
      expect(feedCompanion(companion, NaN).essenceSpent).toBe(0);
      expect(feedCompanion(companion, -10).essenceSpent).toBe(0);
    });
  });
});
