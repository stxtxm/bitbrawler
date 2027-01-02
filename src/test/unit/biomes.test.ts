import { describe, it, expect } from 'vitest';
import { Character } from '../../types/Character';
import { MONSTER_ASSETS } from '../../data/monsterAssets';
import {
  BIOMES,
  BIOME_RUSH_BONUS,
  BiomeId,
  getBiomeForCharacter,
  getBiomeMonsterPool,
  getBiomeRewardMultiplier,
  getBiomeRushRewardMultiplier,
  getSelectedBiomeId,
  getUnlockedBiomes,
  setSelectedBiomeId,
} from '../../data/biomes';
import { getRushBiomeId } from '../../utils/biomeRushUtils';

const makeCharacter = (overrides: Partial<Character> = {}): Character => ({
  seed: 'player-test',
  name: 'Test Player',
  gender: 'male' as const,
  level: overrides.level ?? 10,
  experience: 0,
  strength: 10,
  vitality: 10,
  dexterity: 10,
  luck: 10,
  intelligence: 10,
  focus: 10,
  hp: 100,
  maxHp: 100,
  wins: 5,
  losses: 1,
  fightsLeft: 5,
  lastFightReset: 0,
  equippedItems: { weapon: null, armor: null, accessory: null },
  ...overrides,
});

const makeBossProgress = (totalKills: number) => ({
  bossId: 'void_titan',
  attacksLeft: 5,
  lastAttackReset: 0,
  bossHp: 1000,
  bossMaxHp: 1000,
  bossLevel: 10,
  totalKills,
  firstEncounterAt: 0,
});

describe('biome registry', () => {
  it('registers the expected biomes in progression order slots', () => {
    expect(BIOMES.length).toBe(5);
    const ids = BIOMES.map((b) => b.id);
    expect(ids).toEqual(['plains', 'volcanic', 'mountain', 'abyssal', 'eclipse']);
  });

  it('keeps plains first as the default biome', () => {
    expect(BIOMES[0].id).toBe('plains');
  });

  it('gives every biome a non-empty label and monster pool', () => {
    BIOMES.forEach((b) => {
      expect(b.label.length).toBeGreaterThan(0);
      expect(b.monsterPool.length).toBeGreaterThan(0);
    });
  });

  it('only references monsters registered in MONSTER_ASSETS', () => {
    const registered = new Set(MONSTER_ASSETS.map((m) => m.id));
    BIOMES.forEach((b) => {
      b.monsterPool.forEach((id) => {
        expect(registered.has(id)).toBe(true);
      });
    });
  });

  it('unlocks plains unconditionally (no unlockAt gate)', () => {
    const plains = BIOMES.find((b) => b.id === 'plains')!;
    expect(plains.unlockAt).toBeUndefined();
  });
});

describe('getBiomeForCharacter', () => {
  it('returns plains for a character with no boss progress', () => {
    expect(getBiomeForCharacter(makeCharacter()).id).toBe('plains');
  });

  it('returns plains before the first boss kill (totalKills 0)', () => {
    const character = makeCharacter({ bossProgress: makeBossProgress(0) });
    expect(getBiomeForCharacter(character).id).toBe('plains');
  });

  it('unlocks the volcanic biome after the first boss kill', () => {
    const character = makeCharacter({ bossProgress: makeBossProgress(1) });
    expect(getBiomeForCharacter(character).id).toBe('volcanic');
  });

  it('keeps the volcanic biome unlocked after multiple kills', () => {
    const character = makeCharacter({ bossProgress: makeBossProgress(4) });
    expect(getBiomeForCharacter(character).id).toBe('volcanic');
  });
});

describe('getBiomeMonsterPool', () => {
  it('returns a non-empty pool for the plains biome', () => {
    expect(getBiomeMonsterPool('plains').length).toBeGreaterThan(0);
  });

  it('returns a non-empty volcanic pool with the exclusive volcanic monsters', () => {
    const pool = getBiomeMonsterPool('volcanic');
    expect(pool.length).toBeGreaterThan(0);
    expect(pool).not.toEqual(getBiomeMonsterPool('plains'));
    expect(pool).toEqual(['magma_golem', 'lava_hound', 'cinder_imp', 'cinderviper', 'magma_colossus', 'lava_colossus', 'basalt_warden', 'emberwing', 'cinder_wyrm', 'cinder_knight', 'magma_drake', 'lava_colossus_alternate', 'blazehound', 'magma_drake_adolescent', 'magma_salamander', 'fire_lion']);
  });

  it('assigns fire_lion to volcanic and ice_wolf to plains', () => {
    expect(getBiomeMonsterPool('volcanic')).toContain('fire_lion');
    expect(getBiomeMonsterPool('plains')).not.toContain('fire_lion');
    expect(getBiomeMonsterPool('plains')).toContain('ice_wolf');
    expect(getBiomeMonsterPool('volcanic')).not.toContain('ice_wolf');
  });

  it('includes the 81-89 glacier hydra and emberwing in their pools', () => {
    expect(getBiomeMonsterPool('abyssal')).toContain('glacier_hydra');
    expect(getBiomeMonsterPool('mountain')).toContain('glacier_hydra');
    expect(getBiomeMonsterPool('volcanic')).toContain('emberwing');
    expect(getBiomeMonsterPool('eclipse')).toContain('emberwing');
  });

  it('registers basalt warden in volcanic and mountain and duskmoth in abyssal and eclipse', () => {
    expect(getBiomeMonsterPool('volcanic')).toContain('basalt_warden');
    expect(getBiomeMonsterPool('mountain')).toContain('basalt_warden');
    expect(getBiomeMonsterPool('abyssal')).toContain('duskmoth');
    expect(getBiomeMonsterPool('eclipse')).toContain('duskmoth');
  });

  it('registers the cinder knight in volcanic and the tempest shade in mountain', () => {
    const registered = new Set(MONSTER_ASSETS.map((m) => m.id));
    expect(getBiomeMonsterPool('volcanic')).toContain('cinder_knight');
    expect(getBiomeMonsterPool('mountain')).toContain('tempest_shade');
    expect(registered.has('cinder_knight')).toBe(true);
    expect(registered.has('tempest_shade')).toBe(true);
    BIOMES.forEach((biome) => {
      expect(new Set(biome.monsterPool).size).toBe(biome.monsterPool.length);
    });
  });

  it('keeps every monster pool free of duplicates', () => {
    BIOMES.forEach((biome) => {
      expect(new Set(biome.monsterPool).size).toBe(biome.monsterPool.length);
    });
  });

  it('registers both tier 41-50 monsters in the biome matching their element', () => {
    const expectedTier41To50 = [
      { id: 'cinder_knight', element: 'fire' },
      { id: 'tempest_shade', element: 'wind' }
    ];
    expect(expectedTier41To50.length).toBe(2);
    const expectedBiomeByElement: Record<string, BiomeId> = {
      fire: 'volcanic',
      earth: 'mountain',
      wind: 'mountain',
      water: 'abyssal',
    };
    expectedTier41To50.forEach((monster) => {
      const biomeId = expectedBiomeByElement[monster.element];
      expect(biomeId).toBeDefined();
      expect(getBiomeMonsterPool(biomeId)).toContain(monster.id);
      // Note: Monsters can be in multiple pools including plains, like frost_sentinel
      // We only verify they're in their primary biome, not that they're excluded from plains
    });
    BIOMES.forEach((biome) => {
      expect(new Set(biome.monsterPool).size).toBe(biome.monsterPool.length);
    });
  });

  it('registers magma drake in volcanic and frost sentinel in abyssal and mountain', () => {
    expect(getBiomeMonsterPool('volcanic')).toContain('magma_drake');
    expect(getBiomeMonsterPool('plains')).not.toContain('magma_drake');
    expect(getBiomeMonsterPool('volcanic')).not.toContain('frost_sentinel');
    expect(getBiomeMonsterPool('abyssal')).toContain('frost_sentinel');
    expect(getBiomeMonsterPool('mountain')).toContain('frost_sentinel');
    expect(getBiomeMonsterPool('plains')).toContain('frost_sentinel');
  });

  it('includes the adolescent frost wyrm in the abyssal pool', () => {
    expect(getBiomeMonsterPool('abyssal')).toContain('frost_wyrm_adolescent');
  });

  it('includes the frost bite wolf in the abyssal pool', () => {
    expect(getBiomeMonsterPool('abyssal')).toContain('frost_bite_wolf');
  });

  it('includes starforge seraph in eclipse and frostmaw in abyssal', () => {
    expect(getBiomeMonsterPool('eclipse')).toContain('starforge_seraph');
    expect(getBiomeMonsterPool('abyssal')).toContain('frostmaw');
    expect(getBiomeMonsterPool('abyssal')).not.toContain('starforge_seraph');
    expect(getBiomeMonsterPool('eclipse')).not.toContain('frostmaw');
  });

  it('includes aurora moth in eclipse and rimefang in abyssal', () => {
    expect(getBiomeMonsterPool('eclipse')).toContain('aurora_moth');
    expect(getBiomeMonsterPool('abyssal')).toContain('rimefang');
    expect(getBiomeMonsterPool('abyssal')).not.toContain('aurora_moth');
    expect(getBiomeMonsterPool('eclipse')).not.toContain('rimefang');
  });

  it('includes sand wyrm and glacier wisp in plains and mountain pools', () => {
    expect(getBiomeMonsterPool('mountain')).toContain('sand_wyrm');
    expect(getBiomeMonsterPool('mountain')).toContain('glacier_wisp');
    expect(getBiomeMonsterPool('plains')).toContain('sand_wyrm');
    expect(getBiomeMonsterPool('plains')).toContain('glacier_wisp');
  });

  it('includes the 76-80 permafrost golem and umbral gryphon in their pools', () => {
    expect(getBiomeMonsterPool('abyssal')).toContain('permafrost_golem');
    expect(getBiomeMonsterPool('mountain')).toContain('permafrost_golem');
    expect(getBiomeMonsterPool('eclipse')).toContain('umbral_gryphon');
    expect(getBiomeMonsterPool('abyssal')).toContain('umbral_gryphon');
    BIOMES.forEach((biome) => {
      expect(new Set(biome.monsterPool).size).toBe(biome.monsterPool.length);
    });
  });

  it('registers void reaver in abyssal and chrono drake in eclipse pools', () => {
    expect(getBiomeMonsterPool('abyssal')).toContain('void_reaver');
    expect(getBiomeMonsterPool('eclipse')).toContain('chrono_drake');
    expect(getBiomeMonsterPool('volcanic')).not.toContain('void_reaver');
    expect(getBiomeMonsterPool('volcanic')).not.toContain('chrono_drake');
    BIOMES.forEach((biome) => {
      expect(new Set(biome.monsterPool).size).toBe(biome.monsterPool.length);
    });
  });

  it('keeps volcanic monsters out of the plains pool', () => {
    const plainsPool = getBiomeMonsterPool('plains');
    expect(plainsPool).not.toContain('magma_golem');
    expect(plainsPool).not.toContain('lava_hound');
    expect(plainsPool).not.toContain('cinder_imp');
  });

  it('falls back to the plains pool for an unknown biome id', () => {
    expect(getBiomeMonsterPool('tundra' as BiomeId)).toEqual(
      getBiomeMonsterPool('plains'),
    );
  });
});

describe('biome unlock and selection', () => {
  it('unlocks volcanic when void titan kill is stored in bossProgresses', () => {
    const character = makeCharacter({
      level: 12,
      bossProgress: undefined,
      bossProgresses: { void_titan: makeBossProgress(1) } as any,
    } as any);
    expect(getBiomeForCharacter(character).id).toBe('volcanic');
  });

  it('unlocks mountain only after Stone Colossus (lvl 40 boss) is defeated', () => {
    const before = makeCharacter({ level: 40, bossProgress: makeBossProgress(1) } as any);
    expect(getUnlockedBiomes(before).map((b) => b.id)).not.toContain('mountain');
    const after = makeCharacter({
      level: 40,
      bossProgress: makeBossProgress(1),
      bossProgresses: { stone_colossus: { ...makeBossProgress(1), bossId: 'stone_colossus' } } as any,
    } as any);
    expect(getUnlockedBiomes(after).map((b) => b.id)).toContain('mountain');
  });

  it('includes abyssal tier 60-99 monsters in abyssal and eclipse pools', () => {
    expect(getBiomeMonsterPool('abyssal')).toEqual(expect.arrayContaining(['eclipse_herald', 'abyss_leviathan']));
    expect(getBiomeMonsterPool('eclipse')).toEqual(expect.arrayContaining(['eclipse_herald', 'abyss_leviathan']));
  });

  it('keeps frostpeak biome locked until Frostpeak Monarch (lvl 60 boss) is defeated', () => {
    const character = makeCharacter({
      level: 60,
      bossProgress: makeBossProgress(1),
      bossProgresses: { stone_colossus: { ...makeBossProgress(1), bossId: 'stone_colossus' } } as any,
    } as any);
    expect(getUnlockedBiomes(character).map((b) => b.id)).not.toContain('abyssal');
    const withKill = makeCharacter({
      level: 60,
      bossProgress: makeBossProgress(1),
      bossProgresses: {
        stone_colossus: { ...makeBossProgress(1), bossId: 'stone_colossus' },
        abyssal_monarch: { ...makeBossProgress(1), bossId: 'abyssal_monarch' },
      } as any,
    } as any);
    expect(getUnlockedBiomes(withKill).map((b) => b.id)).toContain('abyssal');
  });

  it('unlocks eclipse after eclipse_warden is defeated', () => {
    const character = makeCharacter({
      level: 99,
      bossProgress: makeBossProgress(5),
      bossProgresses: {
        stone_colossus: { ...makeBossProgress(1), bossId: 'stone_colossus' },
        abyssal_monarch: { ...makeBossProgress(3), bossId: 'abyssal_monarch' },
        eclipse_warden: { ...makeBossProgress(1), bossId: 'eclipse_warden' },
      } as any,
    } as any);
    expect(getUnlockedBiomes(character).map((b) => b.id)).toContain('eclipse');
    expect(getBiomeForCharacter(character).id).toBe('eclipse');
  });

  it('keeps eclipse locked without eclipse_warden kill even at max progression', () => {
    const character = makeCharacter({
      id: 'char-eclipse-locked',
      level: 99,
      bossProgress: makeBossProgress(5),
      bossProgresses: {
        stone_colossus: { ...makeBossProgress(1), bossId: 'stone_colossus' },
        abyssal_monarch: { ...makeBossProgress(3), bossId: 'abyssal_monarch' },
      } as any,
    } as any);
    expect(getUnlockedBiomes(character).map((b) => b.id)).not.toContain('eclipse');
    expect(getBiomeForCharacter(character).id).toBe('abyssal');
    setSelectedBiomeId(character, 'eclipse');
    expect(getBiomeForCharacter(character).id).toBe('abyssal');
  });

  it('defaults to highest unlocked biome but allows selecting an unlocked one', () => {
    const character = makeCharacter({
      id: 'char-b1',
      level: 40,
      bossProgress: makeBossProgress(1),
      bossProgresses: { stone_colossus: { ...makeBossProgress(1), bossId: 'stone_colossus' } } as any,
    } as any);
    setSelectedBiomeId(character, 'volcanic');
    expect(getSelectedBiomeId(character)).toBe('volcanic');
    expect(getBiomeForCharacter(character).id).toBe('volcanic');
  });

  it('ignores a selected biome that is locked', () => {
    const character = makeCharacter({ id: 'char-b2', level: 10, bossProgress: makeBossProgress(1) } as any);
    setSelectedBiomeId(character, 'abyssal');
    expect(getBiomeForCharacter(character).id).toBe('volcanic');
  });

  it('exposes increasing reward multipliers by biome progression', () => {
    expect(getBiomeRewardMultiplier('plains')).toBe(1);
    expect(getBiomeRewardMultiplier('volcanic')).toBeGreaterThan(1);
    expect(getBiomeRewardMultiplier('mountain')).toBeGreaterThan(getBiomeRewardMultiplier('volcanic'));
    expect(getBiomeRewardMultiplier('abyssal')).toBeGreaterThan(getBiomeRewardMultiplier('mountain'));
    expect(getBiomeRewardMultiplier('eclipse')).toBeGreaterThan(getBiomeRewardMultiplier('abyssal'));
  });
});

describe('getBiomeRushRewardMultiplier', () => {
  const saturdayRush = new Date('2026-12-12T12:00:00Z');
  const mondayOutsideRush = new Date('2026-12-14T12:00:00Z');

  it('exposes the rush bonus constant', () => {
    expect(BIOME_RUSH_BONUS).toBe(0.5);
  });

  it('adds the bonus once to the permanent multiplier during the rush window', () => {
    const rushBiomeId = getRushBiomeId(saturdayRush);
    expect(getBiomeRushRewardMultiplier(rushBiomeId, saturdayRush)).toBe(
      getBiomeRewardMultiplier(rushBiomeId) + BIOME_RUSH_BONUS,
    );
  });

  it('keeps the permanent multiplier for a biome that is not in rush', () => {
    const rushBiomeId = getRushBiomeId(saturdayRush);
    const otherBiomeId = BIOMES.map((biome) => biome.id).find((id) => id !== rushBiomeId)!;
    expect(getBiomeRushRewardMultiplier(otherBiomeId, saturdayRush)).toBe(
      getBiomeRewardMultiplier(otherBiomeId),
    );
  });

  it('keeps the permanent multiplier outside the rush window', () => {
    const rushBiomeId = getRushBiomeId(saturdayRush);
    expect(getBiomeRushRewardMultiplier(rushBiomeId, mondayOutsideRush)).toBe(
      getBiomeRewardMultiplier(rushBiomeId),
    );
  });

  it('keeps the five permanent multipliers unchanged', () => {
    const expected: Record<BiomeId, number> = {
      plains: 1,
      volcanic: 1.2,
      mountain: 1.35,
      abyssal: 1.5,
      eclipse: 1.7,
    };
    BIOMES.forEach((biome) => {
      expect(biome.rewardMultiplier).toBe(expected[biome.id]);
      expect(getBiomeRewardMultiplier(biome.id)).toBe(expected[biome.id]);
    });
  });

  it('keeps every monster pool unchanged between permanent and rush lookups', () => {
    BIOMES.forEach((biome) => {
      expect(getBiomeMonsterPool(biome.id)).toEqual(biome.monsterPool);
    });
  });
});
