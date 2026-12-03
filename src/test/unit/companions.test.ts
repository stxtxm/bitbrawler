import { describe, expect, it } from 'vitest';
import { BOSS_ASSETS } from '../../data/bossAssets';
import { MONSTER_ASSETS, MONSTER_PALETTES } from '../../data/monsterAssets';
import { IDLE_CONFIG } from '../../config/idleConfig';
import {
  COMPANION_DEFS,
  COMPANION_MAX_LEVEL,
  COMPANION_MAX_XP_BONUS,
  COMPANION_XP_CURVE,
  getCompanionDef,
} from '../../data/companions';

describe('companions data', () => {
  it('has unique ids and existing palettes', () => {
    const ids = COMPANION_DEFS.map((companion) => companion.id);
    expect(new Set(ids).size).toBe(ids.length);

    for (const companion of COMPANION_DEFS) {
      const monsterPalette = MONSTER_PALETTES[companion.id as keyof typeof MONSTER_PALETTES];
      const bossPalette = BOSS_ASSETS.find((boss) => boss.id === companion.id)?.palette;
      expect(monsterPalette || bossPalette).toBeDefined();
      expect(companion.palette).toEqual(monsterPalette || bossPalette);
    }
  });

  it('declares 6 companions and exposes lookup', () => {
    expect(COMPANION_DEFS).toHaveLength(6);
    for (const companion of COMPANION_DEFS) {
      expect(getCompanionDef(companion.id)).toBe(companion);
    }
  });

  it('uses increasing tiers up to level 50 with a single passive type', () => {
    for (const companion of COMPANION_DEFS) {
      expect(companion.maxLevel).toBe(COMPANION_MAX_LEVEL);
      expect(companion.tiers[0]?.level).toBe(1);
      expect(companion.tiers[companion.tiers.length - 1]?.level).toBe(50);
      for (let index = 1; index < companion.tiers.length; index += 1) {
        expect(companion.tiers[index].level).toBeGreaterThan(companion.tiers[index - 1].level);
      }
      const passiveTiers = companion.tiers.filter((tier) => tier.passive);
      expect(passiveTiers.length).toBeGreaterThan(0);
      for (const tier of passiveTiers) {
        expect(tier.passive?.type).toBe(companion.passive.type);
      }
    }
  });

  it('keeps xpPercent bonuses within the 5-15% band', () => {
    for (const companion of COMPANION_DEFS) {
      if (companion.passive.type === 'xpPercent') {
        expect(companion.passive.value).toBeGreaterThanOrEqual(0.05);
        expect(companion.passive.value).toBeLessThanOrEqual(COMPANION_MAX_XP_BONUS);
      }
    }
  });

  it('defines an XP curve coherent with idle XP sharing and bounded to 50', () => {
    expect(COMPANION_XP_CURVE).toHaveLength(COMPANION_MAX_LEVEL);
    expect(COMPANION_XP_CURVE[0]).toBe(0);
    for (let index = 1; index < COMPANION_XP_CURVE.length; index += 1) {
      expect(COMPANION_XP_CURVE[index]).toBeGreaterThan(COMPANION_XP_CURVE[index - 1]);
    }
    expect(IDLE_CONFIG.XP_MODIFIER).toBeGreaterThan(0);
    expect(MONSTER_ASSETS.length).toBeGreaterThan(0);
  });
});
