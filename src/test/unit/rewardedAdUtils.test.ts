import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  REWARDED_AD_DAILY_CAP,
  REWARDED_AD_MESSAGES,
  REWARDED_AD_PLACEMENTS,
  type RewardedAdPlacement,
} from '../../config/rewardedAdConfig';
import { getDailyResetKey } from '../../utils/dailyReset';
import {
  canWatchAd,
  canWatchRewardedAd,
  clearExpiredAdState,
  consumeAd,
  getAdsRemaining,
  getRewardedAdStorageKey,
  isRewardedAdPlacement,
  startAd,
} from '../../utils/rewardedAdUtils';

const DAY_BEFORE = new Date('2026-01-15T11:00:00Z').getTime();
const NEXT_DAY = new Date('2026-01-15T23:30:00Z').getTime();
const UNKNOWN_PLACEMENT = 'unknown_placement' as RewardedAdPlacement;

describe('rewardedAdConfig', () => {
  it('expose un cap de 3 pubs par jour', () => {
    expect(REWARDED_AD_DAILY_CAP).toBe(3);
  });

  it('énumère uniquement les trois placements autorisés avec leurs libellés', () => {
    expect(REWARDED_AD_PLACEMENTS.map((placement) => placement.id)).toEqual([
      'offline_double',
      'fight_bonus',
      'shop_reroll',
    ]);
    REWARDED_AD_PLACEMENTS.forEach((placement) => {
      expect(placement.label.length).toBeGreaterThan(0);
      expect(placement.description.length).toBeGreaterThan(0);
    });
    expect(REWARDED_AD_MESSAGES.dailyCapReached).toContain('3');
    expect(REWARDED_AD_MESSAGES.consentRequired.length).toBeGreaterThan(0);
    expect(REWARDED_AD_MESSAGES.invalidPlacement.length).toBeGreaterThan(0);
  });
});

describe('rewardedAdUtils', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
      clear: () => store.clear(),
    });
  });

  it('donne trois pubs disponibles par personnage et isole les personnages', () => {
    expect(getAdsRemaining('hero', DAY_BEFORE)).toBe(3);
    consumeAd('offline_double', 'hero', DAY_BEFORE);
    expect(getAdsRemaining('hero', DAY_BEFORE)).toBe(2);
    expect(getAdsRemaining('villain', DAY_BEFORE)).toBe(3);
  });

  it('autorise un appel sans identifiant de personnage', () => {
    expect(getAdsRemaining(undefined, DAY_BEFORE)).toBe(3);
    expect(consumeAd('shop_reroll', undefined, DAY_BEFORE)).toBe(true);
    expect(getAdsRemaining(undefined, DAY_BEFORE)).toBe(2);
  });

  it('refuse un placement inconnu', () => {
    expect(isRewardedAdPlacement(UNKNOWN_PLACEMENT)).toBe(false);
    expect(isRewardedAdPlacement('offline_double')).toBe(true);
    expect(canWatchAd('hero', UNKNOWN_PLACEMENT, DAY_BEFORE)).toBe(false);
    expect(startAd('hero', UNKNOWN_PLACEMENT, DAY_BEFORE)).toBeNull();
    expect(consumeAd(UNKNOWN_PLACEMENT, 'hero', DAY_BEFORE)).toBe(false);
  });

  it('refuse toute consommation sans consentement explicite', () => {
    expect(canWatchAd('hero', 'offline_double', DAY_BEFORE, false)).toBe(false);
    expect(startAd('hero', 'offline_double', DAY_BEFORE, false)).toBeNull();
    expect(consumeAd('offline_double', 'hero', DAY_BEFORE, false)).toBe(false);
    expect(getAdsRemaining('hero', DAY_BEFORE)).toBe(3);
  });

  it('expose un alias canWatchRewardedAd pour les placements dépendants', () => {
    expect(canWatchRewardedAd('hero', 'offline_double', DAY_BEFORE)).toBe(true);
    expect(canWatchRewardedAd('hero', UNKNOWN_PLACEMENT, DAY_BEFORE)).toBe(false);
  });

  it('retrouve le propriétaire d’une réservation quand l’appelant n’a pas de personnage', () => {
    const reservationId = startAd('hero', 'shop_reroll', DAY_BEFORE);
    expect(consumeAd(reservationId as string, undefined, DAY_BEFORE)).toBe(true);
    expect(getAdsRemaining('hero', DAY_BEFORE)).toBe(2);
  });

  it('consomme une réservation exactement une fois', () => {
    const reservationId = startAd('hero', 'offline_double', DAY_BEFORE);
    expect(reservationId).not.toBeNull();
    expect(getAdsRemaining('hero', DAY_BEFORE)).toBe(2);
    expect(consumeAd(reservationId as string, 'hero', DAY_BEFORE)).toBe(true);
    expect(consumeAd(reservationId as string, 'hero', DAY_BEFORE)).toBe(false);
    expect(getAdsRemaining('hero', DAY_BEFORE)).toBe(2);
  });

  it('consomme la réservation existante quand la consommation utilise le placement', () => {
    const reservationId = startAd('hero', 'shop_reroll', DAY_BEFORE);
    expect(consumeAd('shop_reroll', 'hero', DAY_BEFORE)).toBe(true);
    expect(consumeAd(reservationId as string, 'hero', DAY_BEFORE)).toBe(false);
    expect(getAdsRemaining('hero', DAY_BEFORE)).toBe(2);
  });

  it('refuse une réservation inexistante ou d’un autre personnage', () => {
    const reservationId = startAd('hero', 'fight_bonus', DAY_BEFORE);
    expect(consumeAd('ad_inconnue', 'hero', DAY_BEFORE)).toBe(false);
    expect(consumeAd(reservationId as string, 'villain', DAY_BEFORE)).toBe(false);
    expect(consumeAd(reservationId as string, 'hero', DAY_BEFORE)).toBe(true);
  });

  it('empêche deux réservations simultanées pour un même personnage', () => {
    expect(startAd('hero', 'offline_double', DAY_BEFORE)).not.toBeNull();
    expect(canWatchAd('hero', 'fight_bonus', DAY_BEFORE)).toBe(false);
    expect(startAd('hero', 'fight_bonus', DAY_BEFORE)).toBeNull();
  });

  it('applique un cap de trois pubs par jour et par personnage', () => {
    for (let index = 0; index < REWARDED_AD_DAILY_CAP; index += 1) {
      expect(canWatchAd('hero', 'fight_bonus', DAY_BEFORE)).toBe(true);
      expect(consumeAd('fight_bonus', 'hero', DAY_BEFORE)).toBe(true);
    }
    expect(getAdsRemaining('hero', DAY_BEFORE)).toBe(0);
    expect(canWatchAd('hero', 'offline_double', DAY_BEFORE)).toBe(false);
    expect(startAd('hero', 'offline_double', DAY_BEFORE)).toBeNull();
    expect(consumeAd('offline_double', 'hero', DAY_BEFORE)).toBe(false);
    expect(getAdsRemaining('villain', DAY_BEFORE)).toBe(3);
  });

  it('remet le compteur à zéro après minuit à Paris', () => {
    for (let index = 0; index < REWARDED_AD_DAILY_CAP; index += 1) {
      consumeAd('offline_double', 'hero', DAY_BEFORE);
    }
    expect(getAdsRemaining('hero', DAY_BEFORE)).toBe(0);
    expect(getAdsRemaining('hero', NEXT_DAY)).toBe(3);
    expect(canWatchAd('hero', 'offline_double', NEXT_DAY)).toBe(true);
  });

  it('nettoie un état périmé sans toucher à l’état du jour courant', () => {
    consumeAd('shop_reroll', 'hero', DAY_BEFORE);
    expect(localStorage.getItem(getRewardedAdStorageKey('hero'))).not.toBeNull();

    clearExpiredAdState('hero', NEXT_DAY);
    expect(localStorage.getItem(getRewardedAdStorageKey('hero'))).toBeNull();
    expect(getAdsRemaining('hero', NEXT_DAY)).toBe(3);

    consumeAd('shop_reroll', 'villain', DAY_BEFORE);
    clearExpiredAdState(undefined, DAY_BEFORE);
    expect(localStorage.getItem(getRewardedAdStorageKey('villain'))).not.toBeNull();
    clearExpiredAdState(undefined, NEXT_DAY);
    expect(localStorage.getItem(getRewardedAdStorageKey('villain'))).toBeNull();
  });

  it('accepte un horodatage comme unique argument de nettoyage', () => {
    consumeAd('shop_reroll', 'hero', DAY_BEFORE);
    clearExpiredAdState(NEXT_DAY);
    expect(localStorage.getItem(getRewardedAdStorageKey('hero'))).toBeNull();
  });

  it('ignore une réservation datant d’un jour précédent', () => {
    const reservationId = startAd('hero', 'offline_double', DAY_BEFORE);
    expect(consumeAd(reservationId as string, 'hero', NEXT_DAY)).toBe(false);
    expect(getAdsRemaining('hero', NEXT_DAY)).toBe(3);
  });

  it('stocke l’état sous une clé par personnage avec le jour de Paris', () => {
    consumeAd('offline_double', 'hero', DAY_BEFORE);
    const raw = localStorage.getItem(getRewardedAdStorageKey('hero'));
    expect(raw).not.toBeNull();
    expect(JSON.parse(raw as string).dayKey).toBe(getDailyResetKey(DAY_BEFORE));
  });

  it('reste robuste face à un état localStorage corrompu', () => {
    localStorage.setItem(getRewardedAdStorageKey('hero'), '{"characterId":"hero"');
    expect(getAdsRemaining('hero', DAY_BEFORE)).toBe(3);
    expect(consumeAd('offline_double', 'hero', DAY_BEFORE)).toBe(true);
    expect(getAdsRemaining('hero', DAY_BEFORE)).toBe(2);
  });
});
