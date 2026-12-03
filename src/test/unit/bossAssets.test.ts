import { describe, it, expect } from 'vitest';
import { BOSS_ASSETS, ECLIPSE_WARDEN_ID, getBossDef } from '../../data/bossAssets';

describe('bossAssets', () => {
  it('contains 4 boss entries', () => {
    expect(BOSS_ASSETS).toHaveLength(4);
  });

  it('returns the eclipse warden definition', () => {
    const boss = getBossDef(ECLIPSE_WARDEN_ID);
    expect(boss).toBeDefined();
    expect(boss?.id).toBe('eclipse_warden');
  });

  it('defines a 16x16 pixel grid for eclipse warden', () => {
    const boss = getBossDef(ECLIPSE_WARDEN_ID);
    expect(boss?.pixels).toHaveLength(16);
    boss?.pixels.forEach((row) => {
      expect(row).toHaveLength(16);
    });
  });
});
