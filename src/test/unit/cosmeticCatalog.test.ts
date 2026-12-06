import { describe, it, expect } from 'vitest';
import {
  COSMETIC_CATALOG,
  COSMETIC_FAMILIES,
  COSMETIC_SLOTS,
  getCosmeticById,
  getCosmeticsByFamily,
  isCosmeticSlot,
} from '../../data/cosmeticCatalog';

const ALLOWED_ITEM_KEYS = ['id', 'label', 'family', 'price', 'tier', 'palette'];
const ALLOWED_PALETTE_KEYS = ['skinColor', 'hairColor', 'shirtColor', 'pantsColor', 'eyeColor'];
const ALLOWED_TIERS = ['common', 'rare', 'epic', 'legendary'];
const FORBIDDEN_KEY = /stat|bonus|damage|attack|defen[cs]e|health|hp|xp|crit|speed|power|combat|multiplier|boost|lifesteal|armor/i;

describe('cosmeticCatalog', () => {
  it('covers every family with at least one entry', () => {
    expect(COSMETIC_FAMILIES).toEqual(['avatar', 'trail', 'frame', 'seasonal']);
    for (const family of COSMETIC_FAMILIES) {
      expect(getCosmeticsByFamily(family).length).toBeGreaterThan(0);
    }
  });

  it('uses unique ids', () => {
    const ids = COSMETIC_CATALOG.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('only carries cosmetic fields (zero pay-to-win)', () => {
    for (const item of COSMETIC_CATALOG) {
      for (const key of Object.keys(item)) {
        expect(ALLOWED_ITEM_KEYS).toContain(key);
        expect(key).not.toMatch(FORBIDDEN_KEY);
      }
    }
  });

  it('never exposes a gameplay payload', () => {
    for (const item of COSMETIC_CATALOG) {
      const record = item as unknown as Record<string, unknown>;
      expect(record.stats).toBeUndefined();
      expect(record.bonus).toBeUndefined();
      expect(record.damage).toBeUndefined();
      expect(record.multiplier).toBeUndefined();
    }
  });

  it('has fixed positive integer prices and known tiers', () => {
    for (const item of COSMETIC_CATALOG) {
      expect(Number.isInteger(item.price)).toBe(true);
      expect(item.price).toBeGreaterThan(0);
      expect(ALLOWED_TIERS).toContain(item.tier);
      expect(item.label.length).toBeGreaterThan(0);
    }
  });

  it('restricts palettes to appearance colours on avatar items', () => {
    for (const item of COSMETIC_CATALOG) {
      if (!item.palette) continue;
      expect(item.family).toBe('avatar');
      for (const [key, value] of Object.entries(item.palette)) {
        expect(ALLOWED_PALETTE_KEYS).toContain(key);
        expect(value).toMatch(/^#[0-9a-f]{6}$/i);
      }
    }
  });

  it('separates equippable slots from seasonal packs', () => {
    expect(COSMETIC_SLOTS).toEqual(['avatar', 'trail', 'frame']);
    expect(isCosmeticSlot('avatar')).toBe(true);
    expect(isCosmeticSlot('trail')).toBe(true);
    expect(isCosmeticSlot('frame')).toBe(true);
    expect(isCosmeticSlot('seasonal')).toBe(false);
  });

  it('resolves known ids and rejects unknown ones', () => {
    const first = COSMETIC_CATALOG[0];
    expect(getCosmeticById(first.id)).toEqual(first);
    expect(getCosmeticById('does_not_exist')).toBeUndefined();
  });
});
