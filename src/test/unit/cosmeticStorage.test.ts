import { describe, it, expect, beforeEach } from 'vitest';
import {
  clearCosmetics,
  equipCosmetic,
  getCosmeticsStorageKey,
  getEquippedCosmetic,
  getOwnedCosmetics,
  grantCosmetic,
  isOwned,
} from '../../utils/cosmeticStorage';
import { getCosmeticsByFamily } from '../../data/cosmeticCatalog';

const CHAR = 'char-1593';
const AVATAR = getCosmeticsByFamily('avatar')[0];
const AVATAR_ALT = getCosmeticsByFamily('avatar')[1];
const TRAIL = getCosmeticsByFamily('trail')[0];
const FRAME = getCosmeticsByFamily('frame')[0];
const PACK = getCosmeticsByFamily('seasonal')[0];

describe('cosmeticStorage', () => {
  beforeEach(() => {
    clearCosmetics();
    localStorage.clear();
  });

  it('uses a per-character storage key', () => {
    expect(getCosmeticsStorageKey(CHAR)).toBe(`bitbrawler_cosmetics_${CHAR}`);
  });

  it('returns an empty catalogue when nothing is stored', () => {
    expect(getOwnedCosmetics(CHAR)).toEqual([]);
    expect(getEquippedCosmetic(CHAR, 'avatar')).toBeNull();
    expect(isOwned(CHAR, AVATAR.id)).toBe(false);
  });

  it('grants a cosmetic and persists it', () => {
    expect(grantCosmetic(CHAR, AVATAR.id)).toBe(true);
    expect(isOwned(CHAR, AVATAR.id)).toBe(true);
    expect(getOwnedCosmetics(CHAR).map((item) => item.id)).toEqual([AVATAR.id]);
    const raw = localStorage.getItem(getCosmeticsStorageKey(CHAR));
    expect(raw).toBeTruthy();
    expect(JSON.parse(raw as string).owned).toContain(AVATAR.id);
  });

  it('does not duplicate an already granted cosmetic', () => {
    expect(grantCosmetic(CHAR, AVATAR.id)).toBe(true);
    expect(grantCosmetic(CHAR, AVATAR.id)).toBe(false);
    expect(getOwnedCosmetics(CHAR)).toHaveLength(1);
  });

  it('rejects unknown cosmetic ids', () => {
    expect(grantCosmetic(CHAR, 'does_not_exist')).toBe(false);
    expect(isOwned(CHAR, 'does_not_exist')).toBe(false);
  });

  it('equips one cosmetic per slot', () => {
    grantCosmetic(CHAR, AVATAR.id);
    grantCosmetic(CHAR, TRAIL.id);
    grantCosmetic(CHAR, FRAME.id);
    expect(equipCosmetic(CHAR, AVATAR.id)).toBe(true);
    expect(equipCosmetic(CHAR, TRAIL.id)).toBe(true);
    expect(equipCosmetic(CHAR, FRAME.id)).toBe(true);
    expect(getEquippedCosmetic(CHAR, 'avatar')?.id).toBe(AVATAR.id);
    expect(getEquippedCosmetic(CHAR, 'trail')?.id).toBe(TRAIL.id);
    expect(getEquippedCosmetic(CHAR, 'frame')?.id).toBe(FRAME.id);
  });

  it('replaces the equipped cosmetic of the same slot', () => {
    grantCosmetic(CHAR, AVATAR.id);
    grantCosmetic(CHAR, AVATAR_ALT.id);
    equipCosmetic(CHAR, AVATAR.id);
    equipCosmetic(CHAR, AVATAR_ALT.id);
    expect(getEquippedCosmetic(CHAR, 'avatar')?.id).toBe(AVATAR_ALT.id);
  });

  it('refuses to equip a cosmetic that is not owned', () => {
    expect(equipCosmetic(CHAR, AVATAR.id)).toBe(false);
    expect(getEquippedCosmetic(CHAR, 'avatar')).toBeNull();
  });

  it('does not equip seasonal packs', () => {
    grantCosmetic(CHAR, PACK.id);
    expect(equipCosmetic(CHAR, PACK.id)).toBe(false);
  });

  it('keeps state isolated per character', () => {
    grantCosmetic(CHAR, AVATAR.id);
    expect(isOwned('other-char', AVATAR.id)).toBe(false);
    expect(getOwnedCosmetics('other-char')).toEqual([]);
  });

  it('falls back to an empty catalogue on invalid JSON', () => {
    localStorage.setItem(getCosmeticsStorageKey(CHAR), '{not json');
    expect(getOwnedCosmetics(CHAR)).toEqual([]);
    expect(getEquippedCosmetic(CHAR, 'avatar')).toBeNull();
  });

  it('ignores malformed payloads', () => {
    localStorage.setItem(getCosmeticsStorageKey(CHAR), JSON.stringify({ owned: 'nope', equipped: 42 }));
    expect(getOwnedCosmetics(CHAR)).toEqual([]);
    expect(getEquippedCosmetic(CHAR, 'avatar')).toBeNull();
  });

  it('drops equipped entries that are not owned', () => {
    localStorage.setItem(
      getCosmeticsStorageKey(CHAR),
      JSON.stringify({ owned: [], equipped: { avatar: AVATAR.id } }),
    );
    expect(getEquippedCosmetic(CHAR, 'avatar')).toBeNull();
  });

  it('never overwrites other localStorage keys', () => {
    localStorage.setItem('unrelated_key', 'keep-me');
    grantCosmetic(CHAR, AVATAR.id);
    equipCosmetic(CHAR, AVATAR.id);
    expect(localStorage.getItem('unrelated_key')).toBe('keep-me');
  });

  it('clearCosmetics removes only cosmetic keys', () => {
    localStorage.setItem('unrelated_key', 'keep-me');
    grantCosmetic(CHAR, AVATAR.id);
    clearCosmetics();
    expect(getOwnedCosmetics(CHAR)).toEqual([]);
    expect(localStorage.getItem('unrelated_key')).toBe('keep-me');
  });
});
