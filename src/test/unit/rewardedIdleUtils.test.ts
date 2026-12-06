import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Character } from '../../types/Character';
import { getTotalXpForLevel } from '../../utils/xpUtils';
import { consumeAd, getAdsRemaining } from '../../utils/rewardedAdUtils';
import {
  canDoubleOfflineGains,
  claimOfflineDouble,
  getOfflineDoubleClaimKey,
  getOfflineDoubleStorageKey,
  isOfflineDoubleClaimed,
  OFFLINE_DOUBLE_MESSAGES,
  type OfflineGainsSnapshot,
} from '../../utils/rewardedIdleUtils';

const NOW = new Date('2026-01-15T11:00:00Z').getTime();

const makeCharacter = (overrides: Partial<Character> = {}): Character => ({
  id: 'hero',
  seed: 'hero-seed',
  name: 'Hero',
  gender: 'male',
  level: 5,
  experience: getTotalXpForLevel(5),
  strength: 10,
  vitality: 10,
  dexterity: 10,
  luck: 10,
  intelligence: 10,
  focus: 10,
  hp: 100,
  maxHp: 100,
  wins: 0,
  losses: 0,
  fightsLeft: 5,
  lastFightReset: 0,
  essence: 12,
  statPoints: 0,
  ...overrides,
});

const makeGains = (overrides: Partial<OfflineGainsSnapshot> = {}): OfflineGainsSnapshot => ({
  fights: 12,
  xp: 500,
  levels: 1,
  essence: 3.5,
  timeAway: 1_800_000,
  ...overrides,
});

describe('rewardedIdleUtils', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
      clear: () => store.clear(),
    });
  });

  it('double les gains du claim (×2) et consomme une pub', () => {
    const character = makeCharacter({ experience: 1000, essence: 12 });
    const gains = makeGains({ xp: 500, essence: 3.5 });

    const result = claimOfflineDouble({ character, gains, characterId: 'hero', now: NOW });

    expect(result.status).toBe('claimed');
    if (result.status !== 'claimed') return;
    expect(result.bonusXp).toBe(500);
    expect(result.bonusEssence).toBe(3.5);
    expect(result.character.experience).toBe(1500);
    expect(result.character.essence).toBe(15.5);
    expect(getAdsRemaining('hero', NOW)).toBe(2);
  });

  it('recalcule les niveaux et crédite les points de stats du niveau gagné', () => {
    const character = makeCharacter({ level: 5, experience: getTotalXpForLevel(5), statPoints: 1 });
    const gains = makeGains({ xp: 3000, levels: 2 });

    const result = claimOfflineDouble({ character, gains, characterId: 'hero', now: NOW });

    expect(result.status).toBe('claimed');
    if (result.status !== 'claimed') return;
    expect(result.bonusLevels).toBeGreaterThanOrEqual(1);
    expect(result.character.level).toBe(5 + result.bonusLevels);
    expect(result.character.statPoints).toBe(1 + result.bonusLevels);
    expect(result.character.maxHp).toBeGreaterThan(character.maxHp);
  });

  it('n’altère pas les bonus de médailles ni les soul embers du personnage', () => {
    const character = makeCharacter({ medalXpBonus: 40, soulEmbers: 7 });
    const result = claimOfflineDouble({
      character,
      gains: makeGains(),
      characterId: 'hero',
      now: NOW,
    });

    expect(result.status).toBe('claimed');
    if (result.status !== 'claimed') return;
    expect(result.character.medalXpBonus).toBe(40);
    expect(result.character.soulEmbers).toBe(7);
  });

  it('refuse le doublement quand le cap de pubs est atteint sans créditer', () => {
    for (let index = 0; index < 3; index += 1) {
      consumeAd('fight_bonus', 'hero', NOW);
    }
    const character = makeCharacter();
    const result = claimOfflineDouble({
      character,
      gains: makeGains(),
      characterId: 'hero',
      now: NOW,
    });

    expect(result).toEqual({
      status: 'error',
      error: 'ads_exhausted',
      message: OFFLINE_DOUBLE_MESSAGES.adsExhausted,
    });
    expect(canDoubleOfflineGains('hero', NOW)).toBe(false);
  });

  it('ne crédite jamais deux fois les mêmes gains (retry après échec)', () => {
    const gains = makeGains();
    const first = claimOfflineDouble({
      character: makeCharacter(),
      gains,
      characterId: 'hero',
      now: NOW,
    });
    const second = claimOfflineDouble({
      character: makeCharacter(),
      gains,
      characterId: 'hero',
      now: NOW,
    });

    expect(first.status).toBe('claimed');
    expect(second).toEqual({
      status: 'error',
      error: 'already_claimed',
      message: OFFLINE_DOUBLE_MESSAGES.alreadyClaimed,
    });
    expect(getAdsRemaining('hero', NOW)).toBe(2);
  });

  it('refuse un popup sans gain et ne consomme pas de pub', () => {
    const result = claimOfflineDouble({
      character: makeCharacter(),
      gains: makeGains({ xp: 0, essence: 0, levels: 0, fights: 0 }),
      characterId: 'hero',
      now: NOW,
    });

    expect(result).toEqual({
      status: 'error',
      error: 'no_gains',
      message: OFFLINE_DOUBLE_MESSAGES.noGains,
    });
    expect(getAdsRemaining('hero', NOW)).toBe(3);
  });

  it('expose la clé de claim et l’état déjà réclamé', () => {
    const gains = makeGains();
    expect(getOfflineDoubleClaimKey(gains)).toContain(String(gains.timeAway));
    expect(isOfflineDoubleClaimed('hero', gains)).toBe(false);

    claimOfflineDouble({ character: makeCharacter(), gains, characterId: 'hero', now: NOW });

    expect(isOfflineDoubleClaimed('hero', gains)).toBe(true);
    expect(isOfflineDoubleClaimed('villain', gains)).toBe(false);
  });

  it('reste robuste face à un stockage de claims corrompu', () => {
    localStorage.setItem(getOfflineDoubleStorageKey('hero'), '{"not":"an array"}');
    expect(isOfflineDoubleClaimed('hero', makeGains())).toBe(false);

    const result = claimOfflineDouble({
      character: makeCharacter(),
      gains: makeGains(),
      characterId: 'hero',
      now: NOW,
    });
    expect(result.status).toBe('claimed');
  });
});
