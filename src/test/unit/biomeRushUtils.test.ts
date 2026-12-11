import { describe, it, expect } from 'vitest';
import { getBiomeRewardMultiplier } from '../../data/biomes';
import {
  BIOME_RUSH_ROTATION,
  BIOME_RUSH_TIMEZONE,
  RUSH_REWARD_BONUS,
  getEffectiveRushBiome,
  getRushBiomeId,
  getRushRewardMultiplier,
  isRushActive,
} from '../../utils/biomeRushUtils';

const MS_PER_WEEK = 7 * 24 * 60 * 60 * 1000;
const EPOCH_MONDAY_UTC = Date.UTC(2026, 0, 5, 12);
const weekMonday = (week: number) => new Date(EPOCH_MONDAY_UTC + week * MS_PER_WEEK);

const SATURDAY_PLAINS_RUSH = new Date('2026-01-10T11:00:00Z');
const WEDNESDAY_VOLCANIC_WEEK = new Date('2026-01-14T11:00:00Z');
const SATURDAY_VOLCANIC_RUSH = new Date('2026-01-17T11:00:00Z');
const SATURDAY_ECLIPSE_RUSH = new Date('2026-02-07T11:00:00Z');

describe('biomeRushUtils', () => {
  describe('rotation par semaine ISO', () => {
    it('suit l’ordre des biomes semaine après semaine', () => {
      expect([0, 1, 2, 3, 4].map((week) => getRushBiomeId(weekMonday(week)))).toEqual([
        'plains',
        'volcanic',
        'mountain',
        'abyssal',
        'eclipse',
      ]);
    });

    it('boucle après cinq semaines', () => {
      expect(getRushBiomeId(weekMonday(5))).toBe('plains');
      expect(getRushBiomeId(weekMonday(7))).toBe('mountain');
    });

    it('reste stable du lundi au dimanche de la même semaine', () => {
      const monday = weekMonday(2);
      const sunday = new Date(monday.getTime() + 6 * 24 * 60 * 60 * 1000);
      expect(getRushBiomeId(monday)).toBe('mountain');
      expect(getRushBiomeId(sunday)).toBe('mountain');
    });

    it('est continue au passage d’année ISO', () => {
      expect(getRushBiomeId(new Date('2025-12-29T12:00:00Z'))).toBe('eclipse');
      expect(getRushBiomeId(new Date('2026-01-04T12:00:00Z'))).toBe('eclipse');
      expect(getRushBiomeId(new Date('2026-01-05T12:00:00Z'))).toBe('plains');
    });

    it('est déterministe pour un même instant', () => {
      const now = new Date('2026-03-04T08:30:00Z');
      expect(getRushBiomeId(now)).toBe(getRushBiomeId(now));
    });

    it('expose la rotation des cinq biomes et le fuseau de Paris', () => {
      expect(BIOME_RUSH_ROTATION).toEqual(['plains', 'volcanic', 'mountain', 'abyssal', 'eclipse']);
      expect(BIOME_RUSH_TIMEZONE).toBe('Europe/Paris');
    });
  });

  describe('fenêtre week-end Europe/Paris', () => {
    it('ouvre samedi à 00:00 heure de Paris', () => {
      expect(isRushActive(new Date('2026-01-09T22:59:59.999Z'))).toBe(false);
      expect(isRushActive(new Date('2026-01-09T23:00:00.000Z'))).toBe(true);
    });

    it('ferme dimanche à 23:59:59.999 heure de Paris', () => {
      expect(isRushActive(new Date('2026-01-11T22:59:59.999Z'))).toBe(true);
      expect(isRushActive(new Date('2026-01-11T23:00:00.000Z'))).toBe(false);
    });

    it('reste inactif en semaine', () => {
      expect(isRushActive(WEDNESDAY_VOLCANIC_WEEK)).toBe(false);
    });

    it('suit le fuseau de Paris en été (UTC+2)', () => {
      expect(isRushActive(new Date('2026-07-03T21:59:59.999Z'))).toBe(false);
      expect(isRushActive(new Date('2026-07-03T22:00:00.000Z'))).toBe(true);
      expect(isRushActive(new Date('2026-07-05T21:59:59.999Z'))).toBe(true);
      expect(isRushActive(new Date('2026-07-05T22:00:00.000Z'))).toBe(false);
    });

    it('ne se fie pas au jour UTC', () => {
      expect(isRushActive(new Date('2026-07-03T22:30:00Z'))).toBe(true);
      expect(isRushActive(new Date('2026-07-05T22:30:00Z'))).toBe(false);
    });
  });

  describe('multiplicateur de récompense', () => {
    it('garde le multiplicateur permanent hors fenêtre', () => {
      expect(getRushRewardMultiplier('plains', WEDNESDAY_VOLCANIC_WEEK)).toBe(
        getBiomeRewardMultiplier('plains'),
      );
      expect(getRushRewardMultiplier('volcanic', WEDNESDAY_VOLCANIC_WEEK)).toBe(
        getBiomeRewardMultiplier('volcanic'),
      );
    });

    it('ajoute le bonus au biome en Rush pendant la fenêtre', () => {
      expect(getRushRewardMultiplier('plains', SATURDAY_PLAINS_RUSH)).toBeCloseTo(
        getBiomeRewardMultiplier('plains') + RUSH_REWARD_BONUS,
      );
      expect(getRushRewardMultiplier('volcanic', SATURDAY_VOLCANIC_RUSH)).toBeCloseTo(
        getBiomeRewardMultiplier('volcanic') + RUSH_REWARD_BONUS,
      );
      expect(getRushRewardMultiplier('eclipse', SATURDAY_ECLIPSE_RUSH)).toBeCloseTo(
        getBiomeRewardMultiplier('eclipse') + RUSH_REWARD_BONUS,
      );
    });

    it('laisse les autres biomes au multiplicateur permanent', () => {
      expect(getRushRewardMultiplier('volcanic', SATURDAY_PLAINS_RUSH)).toBe(
        getBiomeRewardMultiplier('volcanic'),
      );
      expect(getRushRewardMultiplier('plains', SATURDAY_VOLCANIC_RUSH)).toBe(
        getBiomeRewardMultiplier('plains'),
      );
    });

    it('ne cumule jamais deux fois le bonus', () => {
      const once = getRushRewardMultiplier('plains', SATURDAY_PLAINS_RUSH);
      const twice = getRushRewardMultiplier('plains', SATURDAY_PLAINS_RUSH);
      expect(once).toBeCloseTo(1.5);
      expect(twice).toBeCloseTo(once);
      expect(twice).toBeLessThan(getBiomeRewardMultiplier('plains') + 2 * RUSH_REWARD_BONUS);
    });
  });

  describe('biome effectif selon les déblocages', () => {
    it('renvoie le biome planifié quand il est débloqué', () => {
      expect(
        getEffectiveRushBiome(['plains', 'volcanic', 'mountain'], SATURDAY_VOLCANIC_RUSH),
      ).toBe('volcanic');
      expect(
        getEffectiveRushBiome(
          ['plains', 'volcanic', 'mountain', 'abyssal', 'eclipse'],
          SATURDAY_ECLIPSE_RUSH,
        ),
      ).toBe('eclipse');
    });

    it('retombe sur plains quand le biome planifié est verrouillé', () => {
      expect(getEffectiveRushBiome(['plains'], SATURDAY_VOLCANIC_RUSH)).toBe('plains');
      expect(getEffectiveRushBiome([], SATURDAY_ECLIPSE_RUSH)).toBe('plains');
    });

    it('garde plains quand plains est le biome planifié', () => {
      expect(getEffectiveRushBiome([], SATURDAY_PLAINS_RUSH)).toBe('plains');
    });

    it('suit la rotation même hors fenêtre', () => {
      expect(getEffectiveRushBiome(['plains', 'volcanic'], WEDNESDAY_VOLCANIC_WEEK)).toBe(
        'volcanic',
      );
    });
  });
});
