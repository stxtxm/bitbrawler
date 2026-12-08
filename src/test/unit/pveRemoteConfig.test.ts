import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { supabase } from '../../config/supabase';
import { clearCacheForTesting, refreshRemoteConfig, setCacheForTesting } from '../../config/remoteConfig';
import { GAME_RULES } from '../../config/gameRules';
import { BIOMES } from '../../data/biomes';
import { setWeekendSurgeEnabled } from '../../data/events';
import { getSurgeBiome } from '../../data/liveOps';
import type { MonsterId } from '../../data/monsterAssets';
import { generateMonster, getMonsterDef } from '../../utils/monsterUtils';
import {
  SURGE_XP_MODIFIER,
  getPveXpModifier,
  getWeekendSurgeXpMultiplier,
} from '../../utils/biomeSurge';

vi.mock('../../config/supabase');

const mockSupabase = vi.mocked(supabase);

const OFF_SURGE_DATE = new Date('2026-09-11T17:00:00Z');
const ON_SURGE_DATE = new Date('2026-09-18T17:00:00Z');

const goblin = getMonsterDef('goblin')!;
const monsterLevel = (playerLevel: number): number =>
  Math.max(1, playerLevel + GAME_RULES.PVE.LEVEL_BOOST);

const expectedStat = (base: number, growth: number, playerLevel: number, multiplier: number): number =>
  Math.round((base + (monsterLevel(playerLevel) - 1) * growth) * multiplier);

function pickMonsters(date: Date): { surge: MonsterId; nonSurge: MonsterId } {
  const surgeBiome = getSurgeBiome(date);
  const surge = surgeBiome.monsterPool[0];
  const nonSurge = BIOMES.flatMap((biome) => biome.monsterPool).find(
    (monster) => !surgeBiome.monsterPool.includes(monster),
  )!;
  return { surge, nonSurge };
}

describe('PVE.STAT_MULTIPLIER / PVE.XP_MODIFIER remote config', () => {
  beforeEach(() => {
    localStorage.clear();
    clearCacheForTesting();
    vi.clearAllMocks();
    setWeekendSurgeEnabled(true);
  });

  afterEach(() => {
    clearCacheForTesting();
    vi.restoreAllMocks();
  });

  it('keeps the local monster stats when no remote config is loaded', () => {
    const monster = generateMonster('goblin', 5);
    const multiplier = GAME_RULES.PVE.STAT_MULTIPLIER;

    expect(monster.strength).toBe(
      expectedStat(goblin.baseStats.strength, goblin.growthRates.strength, 5, multiplier),
    );
    expect(monster.vitality).toBe(
      expectedStat(goblin.baseStats.vitality, goblin.growthRates.vitality, 5, multiplier),
    );
  });

  it('applies the remote STAT_MULTIPLIER override to monster stats', () => {
    const local = generateMonster('goblin', 5);
    setCacheForTesting({ 'PVE.STAT_MULTIPLIER': 5 });

    const monster = generateMonster('goblin', 5);

    expect(monster.strength).toBe(
      expectedStat(goblin.baseStats.strength, goblin.growthRates.strength, 5, 5),
    );
    expect(monster.vitality).toBe(
      expectedStat(goblin.baseStats.vitality, goblin.growthRates.vitality, 5, 5),
    );
    expect(monster.strength).not.toBe(local.strength);
  });

  it('leaves monster HP on the local HP_MULTIPLIER', () => {
    const local = generateMonster('goblin', 5);
    setCacheForTesting({ 'PVE.STAT_MULTIPLIER': 5 });

    expect(generateMonster('goblin', 5).maxHp).toBe(local.maxHp);
  });

  it('ignores an invalid remote STAT_MULTIPLIER', () => {
    const local = generateMonster('goblin', 5);
    setCacheForTesting({ 'PVE.STAT_MULTIPLIER': NaN });

    expect(generateMonster('goblin', 5).strength).toBe(local.strength);
  });

  it('keeps the local PvE XP modifier when no remote config is loaded', () => {
    const { nonSurge } = pickMonsters(OFF_SURGE_DATE);

    expect(getPveXpModifier(nonSurge, OFF_SURGE_DATE)).toBe(
      GAME_RULES.PVE.XP_MODIFIER * getWeekendSurgeXpMultiplier(OFF_SURGE_DATE),
    );
  });

  it('applies the remote XP_MODIFIER override to PvE XP', () => {
    const { nonSurge } = pickMonsters(OFF_SURGE_DATE);
    setCacheForTesting({ 'PVE.XP_MODIFIER': 4 });

    expect(getPveXpModifier(nonSurge, OFF_SURGE_DATE)).toBe(
      4 * getWeekendSurgeXpMultiplier(OFF_SURGE_DATE),
    );
  });

  it('composes the remote base XP with the weekend surge multiplier', () => {
    const { nonSurge } = pickMonsters(ON_SURGE_DATE);
    setCacheForTesting({ 'PVE.XP_MODIFIER': 4 });

    expect(getWeekendSurgeXpMultiplier(ON_SURGE_DATE)).toBe(2);
    expect(getPveXpModifier(nonSurge, ON_SURGE_DATE)).toBe(8);
  });

  it('keeps the biome surge XP modifier deterministic whatever the remote value', () => {
    const { surge } = pickMonsters(OFF_SURGE_DATE);
    const expected = SURGE_XP_MODIFIER * getWeekendSurgeXpMultiplier(OFF_SURGE_DATE);

    setCacheForTesting({ 'PVE.XP_MODIFIER': 1 });
    const first = getPveXpModifier(surge, OFF_SURGE_DATE);
    setCacheForTesting({ 'PVE.XP_MODIFIER': 9 });
    const second = getPveXpModifier(surge, OFF_SURGE_DATE);

    expect(first).toBe(expected);
    expect(second).toBe(expected);
  });

  it('falls back to local values when the remote load hits a network error', async () => {
    mockSupabase.from.mockImplementation(() => {
      throw new Error('network down');
    });

    await refreshRemoteConfig();

    const { surge, nonSurge } = pickMonsters(OFF_SURGE_DATE);
    const monster = generateMonster('goblin', 5);
    expect(monster.strength).toBe(
      expectedStat(
        goblin.baseStats.strength,
        goblin.growthRates.strength,
        5,
        GAME_RULES.PVE.STAT_MULTIPLIER,
      ),
    );
    expect(getPveXpModifier(nonSurge, OFF_SURGE_DATE)).toBe(GAME_RULES.PVE.XP_MODIFIER);
    expect(getPveXpModifier(surge, OFF_SURGE_DATE)).toBe(SURGE_XP_MODIFIER);
  });
});
