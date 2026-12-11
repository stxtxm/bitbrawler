import { describe, it, expect } from 'vitest';
import { getRushBiomeId, getRushSpawnContext } from '../../utils/biomeRushUtils';
import type { BiomeId } from '../../data/biomes';

const WEEKDAY = new Date('2026-12-09T12:00:00Z');
const SATURDAY = new Date('2026-12-12T12:00:00Z');
const SUNDAY = new Date('2026-12-13T12:00:00Z');

describe('getRushSpawnContext', () => {
  const unlocked: BiomeId[] = ['plains', 'volcanic'];

  it('returns no context outside the rush window', () => {
    expect(getRushSpawnContext(unlocked, WEEKDAY)).toBeUndefined();
  });

  it('returns the scheduled rush biome with the unlocked biomes on Saturday', () => {
    expect(getRushSpawnContext(unlocked, SATURDAY)).toEqual({
      biomeId: getRushBiomeId(SATURDAY),
      unlockedBiomeIds: unlocked,
    });
  });

  it('keeps the rush active through Sunday', () => {
    expect(getRushSpawnContext(unlocked, SUNDAY)).toEqual({
      biomeId: getRushBiomeId(SUNDAY),
      unlockedBiomeIds: unlocked,
    });
  });
});
