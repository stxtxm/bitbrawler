import { describe, it, expect } from 'vitest';
import { getAttunementMultiplier, getAttunementTier } from '../../utils/combatBalance';

describe('combatBalance — attunement', () => {
  describe('getAttunementTier', () => {
    it('renvoie le palier 0 sans dégâts cumulés valides', () => {
      expect(getAttunementTier()).toBe(0);
      expect(getAttunementTier(0)).toBe(0);
      expect(getAttunementTier(4_999)).toBe(0);
      expect(getAttunementTier(-1)).toBe(0);
      expect(getAttunementTier(NaN)).toBe(0);
    });

    it('progresse à chaque seuil et plafonne au palier 4', () => {
      expect(getAttunementTier(5_000)).toBe(1);
      expect(getAttunementTier(15_000)).toBe(2);
      expect(getAttunementTier(30_000)).toBe(3);
      expect(getAttunementTier(60_000)).toBe(4);
      expect(getAttunementTier(1_000_000)).toBe(4);
    });
  });

  describe('getAttunementMultiplier', () => {
    it('reste à 1.0 sous le premier seuil de dégâts conséquents', () => {
      expect(getAttunementMultiplier()).toBe(1);
      expect(getAttunementMultiplier(4_999)).toBe(1);
    });

    it('passe à 1.3 dès que les dégâts cumulés sont conséquents', () => {
      expect(getAttunementMultiplier(5_000)).toBe(1.3);
      expect(getAttunementMultiplier(14_999)).toBe(1.3);
    });

    it('progresse de deux points par palier jusqu à 1.36', () => {
      expect(getAttunementMultiplier(15_000)).toBe(1.32);
      expect(getAttunementMultiplier(30_000)).toBe(1.34);
      expect(getAttunementMultiplier(60_000)).toBe(1.36);
      expect(getAttunementMultiplier(500_000)).toBe(1.36);
    });

    it('ajoute 10% au niveau 20 et au-delà', () => {
      expect(getAttunementMultiplier(5_000, 19)).toBe(1.3);
      expect(getAttunementMultiplier(5_000, 20)).toBe(1.43);
      expect(getAttunementMultiplier(60_000, 65)).toBe(1.5);
    });

    it('n applique aucun bonus sans dégâts cumulés conséquents', () => {
      expect(getAttunementMultiplier(0, 20)).toBe(1);
      expect(getAttunementMultiplier(4_999, 65)).toBe(1);
    });

    it('ne descend jamais sous le plancher de 0.8', () => {
      const samples = [undefined, -1, 0, NaN, 4_999, 5_000, 60_000];
      const levels = [undefined, -5, 1, 19, 20, 65];
      for (const damage of samples) {
        for (const level of levels) {
          expect(getAttunementMultiplier(damage, level)).toBeGreaterThanOrEqual(0.8);
        }
      }
    });

    it('est monotone avec les dégâts cumulés', () => {
      const samples = [undefined, -1, 0, 4_999, 5_000, 14_999, 15_000, 29_999, 30_000, 59_999, 60_000, 999_999];
      for (let i = 1; i < samples.length; i += 1) {
        expect(getAttunementMultiplier(samples[i])).toBeGreaterThanOrEqual(getAttunementMultiplier(samples[i - 1]));
      }
    });
  });
});
