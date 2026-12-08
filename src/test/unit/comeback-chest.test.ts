import { describe, it, expect, beforeEach } from 'vitest';
import type { PixelItemAsset, ItemRarity } from '../../types/Item';
import { mulberry32 } from '../../utils/randomUtils';
import {
  COMEBACK_BONUS_TIERS,
  COMEBACK_MIN_HOURS,
  RARITY_RANK,
  canClaimComebackChest,
  formatComebackAbsence,
  getComebackBonus,
  getComebackChestState,
  loadClaimedComebackAbsence,
  rollComebackLootbox,
  saveClaimedComebackAbsence,
} from '../../utils/lootboxUtils';

const NOW = Date.UTC(2026, 0, 2, 12, 0, 0);
const HOUR = 3_600_000;
const CHARACTER_ID = 'hero-1';

const items: PixelItemAsset[] = (['common', 'uncommon', 'rare', 'epic', 'legendary'] as ItemRarity[])
  .map((rarity) => ({
    id: rarity,
    name: `${rarity} item`,
    slot: 'weapon',
    rarity,
    stats: { strength: 1 },
    pixels: [[1]],
    requiredLevel: 1,
  }));

describe('comeback chest bonus', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  describe('getComebackBonus', () => {
    it('propose un palier minimal et des bonus croissants avec l’absence', () => {
      expect(COMEBACK_MIN_HOURS).toBe(2);
      expect(getComebackBonus(0)).toEqual(getComebackBonus(1));
      expect(getComebackBonus(1).minRarity).toBeNull();
      expect(getComebackBonus(8).minRarity).toBe('uncommon');
      expect(getComebackBonus(24).minRarity).toBe('rare');
      expect(getComebackBonus(72).minRarity).toBe('epic');
      expect(getComebackBonus(72).doubleRoll).toBe(true);
      expect(getComebackBonus(8).weightBonus).toBeGreaterThan(0);
      expect(getComebackBonus(24).weightBonus).toBeGreaterThan(getComebackBonus(8).weightBonus);
    });

    it('plafonne le bonus quelle que soit la durée d’absence', () => {
      const highest = COMEBACK_BONUS_TIERS[COMEBACK_BONUS_TIERS.length - 1];
      expect(getComebackBonus(72)).toBe(highest);
      expect(getComebackBonus(5000)).toBe(highest);
      expect(getComebackBonus(Number.NaN)).toBe(COMEBACK_BONUS_TIERS[0]);
      expect(getComebackBonus(-5)).toBe(COMEBACK_BONUS_TIERS[0]);
    });
  });

  describe('getComebackChestState', () => {
    it('calcule la durée d’absence depuis lastActive', () => {
      expect(getComebackChestState(NOW - 26 * HOUR, NOW)).toEqual({
        eligible: true,
        absenceMs: 26 * HOUR,
        absenceHours: 26,
        bonus: getComebackBonus(26),
      });
    });

    it('accepte un horodatage ISO', () => {
      const iso = new Date(NOW - 10 * HOUR).toISOString();
      expect(getComebackChestState(iso, NOW).absenceHours).toBe(10);
    });

    it('refuse une absence trop courte, future ou invalide', () => {
      expect(getComebackChestState(NOW - HOUR, NOW).eligible).toBe(false);
      expect(getComebackChestState(NOW + HOUR, NOW).eligible).toBe(false);
      expect(getComebackChestState(undefined, NOW).eligible).toBe(false);
      expect(getComebackChestState('nope', NOW).absenceMs).toBe(0);
    });
  });

  describe('formatComebackAbsence', () => {
    it('formate minutes, heures et jours', () => {
      expect(formatComebackAbsence(0.5)).toBe('30 min');
      expect(formatComebackAbsence(3)).toBe('3 h');
      expect(formatComebackAbsence(26)).toBe('1 j 2 h');
    });
  });

  describe('claim local', () => {
    it('mémorise l’absence déjà réclamée', () => {
      expect(loadClaimedComebackAbsence(CHARACTER_ID)).toBeNull();
      saveClaimedComebackAbsence(CHARACTER_ID, NOW - 26 * HOUR);
      expect(loadClaimedComebackAbsence(CHARACTER_ID)).toBe(NOW - 26 * HOUR);
    });

    it('ignore une valeur de stockage invalide', () => {
      window.localStorage.setItem(`bitbrawler_comeback_claim_${CHARACTER_ID}`, 'oops');
      expect(loadClaimedComebackAbsence(CHARACTER_ID)).toBeNull();
    });

    it('autorise un seul coffret par période d’absence', () => {
      const lastActive = NOW - 26 * HOUR;
      expect(canClaimComebackChest(CHARACTER_ID, lastActive, NOW)).toBe(true);
      saveClaimedComebackAbsence(CHARACTER_ID, lastActive);
      expect(canClaimComebackChest(CHARACTER_ID, lastActive, NOW)).toBe(false);
      expect(canClaimComebackChest(CHARACTER_ID, NOW - 5 * HOUR, NOW)).toBe(true);
      expect(canClaimComebackChest(CHARACTER_ID, NOW - 20 * HOUR, NOW + 10 * HOUR)).toBe(true);
    });

    it('refuse le coffret sans absence mesurable', () => {
      expect(canClaimComebackChest(CHARACTER_ID, undefined, NOW)).toBe(false);
      expect(canClaimComebackChest(CHARACTER_ID, NOW, NOW)).toBe(false);
    });
  });

  describe('rollComebackLootbox', () => {
    it('garantit la rareté minimale du palier de retour', () => {
      const rng = mulberry32(42);
      for (let i = 0; i < 30; i += 1) {
        const result = rollComebackLootbox(items, {
          rng,
          level: 1,
          lastActive: NOW - 26 * HOUR,
          now: NOW,
        });
        expect(result.item).not.toBeNull();
        expect(RARITY_RANK[result.item!.rarity]).toBeGreaterThanOrEqual(RARITY_RANK.rare);
      }
    });

    it('applique le double tirage du palier le plus élevé', () => {
      const rng = mulberry32(7);
      for (let i = 0; i < 30; i += 1) {
        const result = rollComebackLootbox(items, {
          rng,
          level: 1,
          lastActive: NOW - 80 * HOUR,
          now: NOW,
        });
        expect(result.item).not.toBeNull();
        expect(RARITY_RANK[result.item!.rarity]).toBeGreaterThanOrEqual(RARITY_RANK.epic);
      }
    });

    it('ne booste pas un tirage sans absence éligible', () => {
      const result = rollComebackLootbox(items, {
        rng: () => 0.01,
        level: 1,
        lastActive: NOW - HOUR,
        now: NOW,
      });
      expect(result.item?.rarity).toBe('common');
    });
  });
});
