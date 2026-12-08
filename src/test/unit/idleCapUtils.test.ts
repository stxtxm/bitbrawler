import { describe, it, expect } from 'vitest';
import { IDLE_CONFIG } from '../../config/idleConfig';
import { getNextDailyResetAt } from '../../utils/dailyReset';
import {
  IDLE_CAP_HOURS,
  IDLE_CAP_MS,
  getIdleCapReachedAt,
  getIdleCapState,
  getMsUntilIdleCap,
  getNextIdleSession,
} from '../../utils/idleCapUtils';

const NOW = Date.UTC(2026, 0, 2, 12, 0, 0);
const HOUR = 3_600_000;

describe('idleCapUtils', () => {
  it('expose le plafond configuré en millisecondes et en heures', () => {
    expect(IDLE_CAP_MS).toBe(IDLE_CONFIG.MAX_OFFLINE_HOURS * HOUR);
    expect(IDLE_CAP_HOURS).toBe(`${IDLE_CONFIG.MAX_OFFLINE_HOURS} h`);
  });

  describe('getIdleCapReachedAt', () => {
    it('ajoute le plafond à la dernière activité', () => {
      expect(getIdleCapReachedAt(NOW - 2 * HOUR, NOW)).toBe(NOW + 6 * HOUR);
    });

    it('retombe sur maintenant sans horodatage valide', () => {
      expect(getIdleCapReachedAt(undefined, NOW)).toBe(NOW);
      expect(getIdleCapReachedAt('invalide', NOW)).toBe(NOW);
      expect(getIdleCapReachedAt(0, NOW)).toBe(NOW);
    });

    it('accepte un horodatage ISO', () => {
      const iso = new Date(NOW - HOUR).toISOString();
      expect(getIdleCapReachedAt(iso, NOW)).toBe(NOW + 7 * HOUR);
    });
  });

  describe('getIdleCapState', () => {
    it('calcule le temps restant avant le plafond', () => {
      expect(getIdleCapState(NOW - 2 * HOUR, NOW)).toEqual({
        reached: false,
        capAt: NOW + 6 * HOUR,
        remainingMs: 6 * HOUR,
      });
    });

    it('marque le plafond atteint quand le temps est écoulé', () => {
      expect(getIdleCapState(NOW - 10 * HOUR, NOW)).toEqual({
        reached: true,
        capAt: NOW - 2 * HOUR,
        remainingMs: 0,
      });
    });

    it('ne renvoie jamais un temps restant négatif', () => {
      expect(getIdleCapState(NOW - 100 * HOUR, NOW).remainingMs).toBe(0);
    });

    it('considère le plafond atteint sans horodatage valide', () => {
      expect(getIdleCapState(undefined, NOW)).toEqual({
        reached: true,
        capAt: NOW,
        remainingMs: 0,
      });
    });
  });

  describe('getMsUntilIdleCap', () => {
    it('renvoie le temps restant avant le plafond', () => {
      expect(getMsUntilIdleCap(NOW - HOUR, NOW)).toBe(7 * HOUR);
    });

    it('renvoie zéro une fois le plafond atteint', () => {
      expect(getMsUntilIdleCap(NOW - 9 * HOUR, NOW)).toBe(0);
    });
  });

  describe('getNextIdleSession', () => {
    it('priorise le plafond idle quand il est atteint', () => {
      expect(getNextIdleSession(NOW - 10 * HOUR, NOW, NOW)).toEqual({
        at: NOW,
        reason: 'idle_cap',
      });
    });

    it('signale la lootbox disponible immédiatement', () => {
      expect(getNextIdleSession(NOW - 60_000, undefined, NOW)).toEqual({
        at: NOW,
        reason: 'lootbox',
      });
    });

    it('programme la lootbox au prochain reset quand elle est déjà ouverte', () => {
      expect(getNextIdleSession(NOW - 60_000, NOW, NOW)).toEqual({
        at: getNextDailyResetAt(NOW),
        reason: 'lootbox',
      });
    });
  });
});
