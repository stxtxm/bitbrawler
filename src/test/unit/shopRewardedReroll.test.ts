import { beforeEach, describe, expect, it, vi } from 'vitest';
import { REWARDED_AD_DAILY_CAP } from '../../config/rewardedAdConfig';
import { consumeAd, getAdsRemaining } from '../../utils/rewardedAdUtils';
import {
  clearShopPurchases,
  getFreeRerolls,
  grantFreeReroll,
  grantRewardedReroll,
} from '../../utils/shopStorage';

const NOW = new Date('2026-12-06T12:00:00Z').getTime();
const TODAY = '2026-12-06';

describe('shop rewarded reroll', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
      clear: () => store.clear(),
      key: (index: number) => [...store.keys()][index] ?? null,
      get length() {
        return store.size;
      },
    });
    clearShopPurchases();
  });

  it('consomme une seule pub par reroll accordé', () => {
    expect(grantRewardedReroll('hero', NOW)).toBe(true);
    expect(getAdsRemaining('hero', NOW)).toBe(REWARDED_AD_DAILY_CAP - 1);
  });

  it('refuse le reroll quand le cap rewarded est atteint', () => {
    for (let index = 0; index < REWARDED_AD_DAILY_CAP; index += 1) {
      expect(grantRewardedReroll('hero', NOW)).toBe(true);
    }
    expect(grantRewardedReroll('hero', NOW)).toBe(false);
    expect(getAdsRemaining('hero', NOW)).toBe(0);
  });

  it('ne touche pas au compteur de reroll gratuit', () => {
    grantFreeReroll('hero', TODAY);
    expect(grantRewardedReroll('hero', NOW)).toBe(true);
    expect(getFreeRerolls('hero', TODAY)).toBe(1);
  });

  it('partage le cap quotidien avec les autres placements rewarded', () => {
    expect(consumeAd('offline_double', 'hero', NOW)).toBe(true);
    expect(grantRewardedReroll('hero', NOW)).toBe(true);
    expect(grantRewardedReroll('hero', NOW)).toBe(true);
    expect(grantRewardedReroll('hero', NOW)).toBe(false);
  });

  it('isole le cap par personnage', () => {
    for (let index = 0; index < REWARDED_AD_DAILY_CAP; index += 1) {
      grantRewardedReroll('hero', NOW);
    }
    expect(grantRewardedReroll('villain', NOW)).toBe(true);
  });
});
