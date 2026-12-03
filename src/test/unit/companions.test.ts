import { describe, it, expect } from 'vitest';
import { COMPANION_DEFS, COMPANION_BY_ID, COMPANION_MAX_LEVEL, getCompanionDef } from '../../data/companions';
import { MONSTER_PALETTES } from '../../data/monsterAssets';

describe('companions data', () => {
  it('defines 6 unique companions', () => {
    expect(COMPANION_DEFS).toHaveLength(6);
    const ids = COMPANION_DEFS.map((d) => d.id);
    expect(new Set(ids).size).toBe(6);
  });

  it('has a BY_ID map for every def', () => {
    for (const def of COMPANION_DEFS) {
      expect(COMPANION_BY_ID[def.id]).toBe(def);
      expect(getCompanionDef(def.id)).toBe(def);
    }
  });

  it('uses existing monster palettes', () => {
    for (const def of COMPANION_DEFS) {
      expect(MONSTER_PALETTES[def.id]).toBeDefined();
      expect(def.palette).toBe(MONSTER_PALETTES[def.id]);
    }
  });

  it('has 50 tiers per companion with increasing levels', () => {
    for (const def of COMPANION_DEFS) {
      expect(def.tiers).toHaveLength(COMPANION_MAX_LEVEL);
      for (let i = 0; i < def.tiers.length; i++) {
        expect(def.tiers[i].level).toBe(i + 1);
      }
    }
  });

  it('has one passive type per companion and xpPercent within 5-15%', () => {
    for (const def of COMPANION_DEFS) {
      const types = new Set(def.tiers.map((t) => t.passive.type));
      expect(types.size).toBe(1);
      for (const tier of def.tiers) {
        if (tier.passive.type === 'xpPercent') {
          expect(tier.passive.value).toBeGreaterThanOrEqual(0.05);
          expect(tier.passive.value).toBeLessThanOrEqual(0.15);
        }
      }
    }
  });

  it('has positive xp curve', () => {
    for (const def of COMPANION_DEFS) {
      expect(def.baseXpPerLevel).toBeGreaterThan(0);
      expect(def.xpGrowth).toBeGreaterThan(1);
    }
  });
});
