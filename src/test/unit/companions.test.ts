import { describe, expect, it } from 'vitest';
import { BOSS_ASSETS } from '../../data/bossAssets';
import {
  COMPANION_BY_ID,
  COMPANION_DEFS,
  COMPANION_IDS,
  COMPANION_MAX_LEVEL,
  getCompanionDef,
  getCompanionXpForLevel,
} from '../../data/companions';
import { MONSTER_ASSETS, MONSTER_PALETTES } from '../../data/monsterAssets';

describe('companions data', () => {
  it('exports 6 companion definitions', () => {
    expect(COMPANION_DEFS).toHaveLength(6);
    expect(COMPANION_IDS).toHaveLength(6);
    expect(Object.keys(COMPANION_BY_ID)).toHaveLength(6);
  });

  it('has unique ids', () => {
    expect(new Set(COMPANION_IDS).size).toBe(COMPANION_IDS.length);
    expect(new Set(COMPANION_DEFS.map((def) => def.id)).size).toBe(COMPANION_DEFS.length);
  });

  it('derives ids from existing monsters or bosses', () => {
    const monsterIds = new Set<string>(MONSTER_ASSETS.map((monster) => monster.id));
    const bossIds = new Set<string>(BOSS_ASSETS.map((boss) => boss.id));
    for (const def of COMPANION_DEFS) {
      expect(monsterIds.has(def.id) || bossIds.has(def.id)).toBe(true);
    }
  });

  it('exposes lookup helpers consistent with definitions', () => {
    expect(COMPANION_IDS).toEqual(COMPANION_DEFS.map((def) => def.id));
    for (const def of COMPANION_DEFS) {
      expect(COMPANION_BY_ID[def.id]).toEqual(def);
      expect(getCompanionDef(def.id)).toEqual(def);
    }
    expect(getCompanionDef('unknown_companion')).toBeUndefined();
  });

  it('references an existing palette for each companion', () => {
    for (const def of COMPANION_DEFS) {
      const monsterPalette = MONSTER_PALETTES[def.id as keyof typeof MONSTER_PALETTES];
      const bossPalette = BOSS_ASSETS.find((boss) => boss.id === def.id)?.palette;
      const palette = monsterPalette ?? bossPalette;
      expect(palette).toBeDefined();
      expect(def.palette).toBe(palette);
      expect(Object.keys(def.palette).length).toBeGreaterThan(0);
    }
  });

  it('defines level tiers from 1 to 50 with increasing xp thresholds', () => {
    expect(COMPANION_MAX_LEVEL).toBe(50);
    for (let level = 1; level < COMPANION_MAX_LEVEL; level += 1) {
      const current = getCompanionXpForLevel(level);
      const next = getCompanionXpForLevel(level + 1);
      expect(current).toBeGreaterThan(0);
      expect(Number.isFinite(current)).toBe(true);
      expect(next).toBeGreaterThan(current);
    }
    expect(getCompanionXpForLevel(COMPANION_MAX_LEVEL)).toBe(Infinity);
  });

  it('has exactly one passive effect per companion with bonus in [5, 15]%', () => {
    const allowedTypes = new Set(['xpPercent', 'dodgeFirstHit', 'postCombatHeal']);
    for (const def of COMPANION_DEFS) {
      expect(allowedTypes.has(def.passive.type)).toBe(true);
      expect(def.passive.value).toBeGreaterThanOrEqual(5);
      expect(def.passive.value).toBeLessThanOrEqual(15);
    }
  });

  it('declares passive unlock tiers within 1-50', () => {
    for (const def of COMPANION_DEFS) {
      expect(def.unlockLevel).toBeGreaterThanOrEqual(1);
      expect(def.unlockLevel).toBeLessThanOrEqual(COMPANION_MAX_LEVEL);
      for (const tier of def.tiers) {
        expect(tier.level).toBeGreaterThanOrEqual(1);
        expect(tier.level).toBeLessThanOrEqual(COMPANION_MAX_LEVEL);
        expect(Number.isInteger(tier.level)).toBe(true);
      }
      const levels = def.tiers.map((tier) => tier.level);
      expect(levels).toEqual([...levels].sort((a, b) => a - b));
      expect(new Set(levels).size).toBe(levels.length);
      expect(levels[levels.length - 1]).toBe(COMPANION_MAX_LEVEL);
    }
  });
});
