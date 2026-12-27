import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { generateMonster, getRandomMonsterId, getMonsterDef, generateMonsterForPlayer, getReferenceMonster, type RushSpawnContext } from '../../utils/monsterUtils';
import { MONSTER_ASSETS, type MonsterId } from '../../data/monsterAssets';
import { getBiomeMonsterPool, type BiomeId } from '../../data/biomes';
import { GAME_RULES } from '../../config/gameRules';

function eligiblePool(level: number, biomeId: BiomeId): MonsterId[] {
  const biomePool = getBiomeMonsterPool(biomeId);
  return MONSTER_ASSETS
    .filter(m => biomePool.includes(m.id))
    .filter(m => m.minLevel === undefined || level >= m.minLevel)
    .filter(m => m.maxLevel === undefined || level <= m.maxLevel)
    .map(m => m.id);
}

function sweepMonsterIdsWithRush(
  level: number,
  biomeId: BiomeId,
  rush?: RushSpawnContext,
  draws = 240
): MonsterId[] {
  const randomSpy = vi.spyOn(Math, 'random');
  const ids = Array.from({ length: draws }, (_, i) => {
    randomSpy.mockReturnValue((i + 0.5) / draws);
    return getRandomMonsterId(level, biomeId, undefined, rush);
  });
  randomSpy.mockRestore();
  return ids;
}

function countInPool(ids: MonsterId[], pool: MonsterId[]): number {
  return ids.filter(id => pool.includes(id)).length;
}

function sweepMonsterIds(playerLevel: number, draws = 50): MonsterId[] {
  const randomSpy = vi.spyOn(Math, 'random');
  return Array.from({ length: draws }, (_, i) => {
    randomSpy.mockReturnValue(i / draws);
    return getRandomMonsterId(playerLevel);
  });
}

describe('monsterUtils', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('getMonsterDef returns definition for valid ID', () => {
    const def = getMonsterDef('goblin');
    expect(def).toBeDefined();
    expect(def!.name).toBe('Goblin');
  });

  it('getMonsterDef returns definition for new monster', () => {
    const def = getMonsterDef('slime');
    expect(def).toBeDefined();
    expect(def!.name).toBe('Slime');
  });

  it('getMonsterDef returns undefined for invalid ID', () => {
    const def = getMonsterDef('unknown' as any);
    expect(def).toBeUndefined();
  });

  it('getRandomMonsterId returns a valid monster ID', () => {
    const id = getRandomMonsterId(10);
    expect(MONSTER_ASSETS.some(m => m.id === id)).toBe(true);
  });

  it('getRandomMonsterId excludes given ID', () => {
    const ids = Array.from({ length: 40 }, () => getRandomMonsterId(10, undefined, 'ogre'));
    ids.forEach(id => {
      expect(id).not.toBe('ogre');
    });
  });

  it('getRandomMonsterId filters by level — low level gets tier-appropriate monsters', () => {
    const ids = sweepMonsterIds(3);
    // Level 3 should never get high-tier monsters
    ids.forEach(id => {
      const def = getMonsterDef(id)!;
      if (def.minLevel !== undefined) {
        expect(3).toBeGreaterThanOrEqual(def.minLevel);
      }
      if (def.maxLevel !== undefined) {
        expect(3).toBeLessThanOrEqual(def.maxLevel);
      }
    });
    // Level 3 should sometimes get slime (minLevel 1)
    expect(ids.some(id => id === 'slime')).toBe(true);
  });

  it('getRandomMonsterId filters by level — high level gets tier-appropriate monsters', () => {
    const ids = sweepMonsterIds(35);
    ids.forEach(id => {
      const def = getMonsterDef(id)!;
      if (def.minLevel !== undefined) {
        expect(35).toBeGreaterThanOrEqual(def.minLevel);
      }
      if (def.maxLevel !== undefined) {
        expect(35).toBeLessThanOrEqual(def.maxLevel);
      }
    });
    // Level 35 should sometimes get dragon_spawn (minLevel 30)
    expect(ids.some(id => id === 'dragon_spawn')).toBe(true);
    // Level 35 should never get slime (maxLevel 8)
    expect(ids.every(id => id !== 'slime')).toBe(true);
  });

  it('getRandomMonsterId at mid level gets mid-tier monsters', () => {
    const ids = sweepMonsterIds(15);
    // Level 15 should sometimes get wolf but never slime or dragon_spawn
    expect(ids.some(id => id === 'wolf')).toBe(true);
    expect(ids.every(id => id !== 'slime')).toBe(true);
    expect(ids.every(id => id !== 'dragon_spawn')).toBe(true);
    // Legacy monsters (goblin, ogre, wraith) should always be available
    expect(ids.some(id => id === 'goblin')).toBe(true);
    expect(ids.some(id => id === 'ogre')).toBe(true);
    expect(ids.some(id => id === 'wraith')).toBe(true);
  });

  it('generateMonster creates a character at the given level', () => {
    const monster = generateMonster('goblin', 5);
    expect(monster.name).toBe('Goblin');
    expect(monster.level).toBe(5);
    expect(monster.isBot).toBe(true);
    expect(monster.equippedItems).toEqual({ weapon: null, armor: null, accessory: null });
  });

  it('stats scale with level', () => {
    const lvl1 = generateMonster('ogre', 1);
    const lvl10 = generateMonster('ogre', 10);
    expect(lvl10.strength).toBeGreaterThan(lvl1.strength);
    expect(lvl10.vitality).toBeGreaterThan(lvl1.vitality);
    expect(lvl10.maxHp).toBeGreaterThan(lvl1.maxHp);
  });

  it('generated monster has minimum level 1', () => {
    const monster = generateMonster('wraith', 0);
    expect(monster.level).toBe(1);
  });

  it('all 8 monster types can be generated', () => {
    const allIds = MONSTER_ASSETS.map(m => m.id);
    allIds.forEach(id => {
      const monster = generateMonster(id, 10);
      expect(monster.name).toBe(getMonsterDef(id)!.name);
      expect(monster.hp).toBeGreaterThan(0);
      expect(monster.maxHp).toBeGreaterThan(0);
    });
  });

  it('different monster IDs produce different stats at same level', () => {
    const goblin = generateMonster('goblin', 5);
    const ogre = generateMonster('ogre', 5);
    expect(ogre.strength).toBeGreaterThan(goblin.strength);
    expect(ogre.vitality).toBeGreaterThan(goblin.vitality);
    expect(goblin.dexterity).toBeGreaterThan(ogre.dexterity);
  });

  it('endgame monsters have higher stats than early monsters at same level', () => {
    const slime = generateMonster('slime', 10);
    const dragon = generateMonster('dragon_spawn', 10);
    expect(dragon.strength).toBeGreaterThan(slime.strength);
    expect(dragon.maxHp).toBeGreaterThan(slime.maxHp);
  });

  it('generateMonsterForPlayer respects level tiers', () => {
    // At level 3, only low-tier monsters should appear
    const results = Array.from({ length: 30 }, () => generateMonsterForPlayer(3));
    results.forEach(({ def }) => {
      expect(def.minLevel === undefined || 3 >= def.minLevel).toBe(true);
      expect(def.maxLevel === undefined || 3 <= def.maxLevel).toBe(true);
    });
  });

  it('generated character is compatible with simulateCombat (no crash)', () => {
    const goblin = generateMonster('goblin', 3);
    expect(goblin.hp).toBeGreaterThan(0);
    expect(goblin.maxHp).toBeGreaterThan(0);
    expect(typeof goblin.strength).toBe('number');
    expect(typeof goblin.vitality).toBe('number');
    expect(typeof goblin.dexterity).toBe('number');
    expect(typeof goblin.luck).toBe('number');
    expect(typeof goblin.intelligence).toBe('number');
    expect(typeof goblin.focus).toBe('number');
  });

  it('throws for unknown monster ID', () => {
    expect(() => generateMonster('unknown' as any, 1)).toThrow();
  });

  describe('ascension PvE scaling', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('scales monster stats and HP with the ascension level', () => {
      const base = generateMonster('goblin', 10, 0);
      const ascended = generateMonster('goblin', 10, 5);
      expect(ascended.strength).toBeGreaterThan(base.strength);
      expect(ascended.vitality).toBeGreaterThan(base.vitality);
      expect(ascended.maxHp).toBeGreaterThan(base.maxHp);
      expect(ascended.hp).toBe(ascended.maxHp);
    });

    it('keeps the default generation unscaled so PvP bots are unchanged', () => {
      expect(generateMonster('goblin', 10)).toEqual(generateMonster('goblin', 10, 0));
    });

    it('caps the scaling at the max ascension level', () => {
      expect(generateMonster('goblin', 10, GAME_RULES.ASCENSION.MAX_LEVEL)).toEqual(
        generateMonster('goblin', 10, GAME_RULES.ASCENSION.MAX_LEVEL + 4),
      );
    });

    it('scales the efficiency reference monster with ascension', () => {
      expect(getReferenceMonster(10, 4).maxHp).toBeGreaterThan(getReferenceMonster(10, 0).maxHp);
      expect(getReferenceMonster(10)).toEqual(getReferenceMonster(10, 0));
    });

    it('generateMonsterForPlayer forwards the ascension level', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0);
      const base = generateMonsterForPlayer(10, 'plains', 0);
      const ascended = generateMonsterForPlayer(10, 'plains', 2);
      expect(ascended.character.strength).toBeGreaterThan(base.character.strength);
      expect(ascended.def.id).toBe(base.def.id);
    });
  });

  describe('idle power scaling', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('scales stats and HP with the power multiplier', () => {
      const base = generateMonster('goblin', 10);
      const idle = generateMonster('goblin', 10, 0, 1.10);
      expect(idle.strength).toBeGreaterThan(base.strength);
      expect(idle.vitality).toBeGreaterThan(base.vitality);
      expect(idle.maxHp).toBeGreaterThan(base.maxHp);
      expect(idle.hp).toBe(idle.maxHp);
    });

    it('keeps the default generation unscaled', () => {
      expect(generateMonster('goblin', 10)).toEqual(generateMonster('goblin', 10, 0, 1));
    });

    it('generateMonsterForPlayer forwards the power multiplier', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0);
      const base = generateMonsterForPlayer(10, 'plains', 0);
      const idle = generateMonsterForPlayer(10, 'plains', 0, 1.10);
      expect(idle.character.strength).toBeGreaterThan(base.character.strength);
      expect(idle.def.id).toBe(base.def.id);
    });
  });

  describe('biome-filtered monster selection', () => {
    it('getRandomMonsterId with volcanic biome only returns volcanic pool monsters', () => {
      const volcanicPool = getBiomeMonsterPool('volcanic');
      const ids = Array.from({ length: 60 }, () => getRandomMonsterId(30, 'volcanic'));
      ids.forEach(id => {
        expect(volcanicPool).toContain(id);
      });
    });

    it('getRandomMonsterId with volcanic biome respects level tiers', () => {
      // At level 8, cinder_imp (min 5) and lava_hound (min 12) are excluded,
      // so only cinder_imp remains in the volcanic pool
      const ids = Array.from({ length: 40 }, () => getRandomMonsterId(8, 'volcanic'));
      ids.forEach(id => {
        expect(id).toBe('cinder_imp');
      });
      // At level 25, all three volcanic monsters are eligible
      const highIds = Array.from({ length: 60 }, () => getRandomMonsterId(25, 'volcanic'));
      const seen = new Set(highIds);
      expect(seen.has('cinder_imp')).toBe(true);
      expect(seen.has('lava_hound')).toBe(true);
      expect(seen.has('magma_golem')).toBe(true);
    });

    it('getRandomMonsterId with biomeId never returns plains-only monsters', () => {
      const volcanicPool = getBiomeMonsterPool('volcanic');
      const ids = Array.from({ length: 40 }, () => getRandomMonsterId(30, 'volcanic'));
      ids.forEach(id => {
        expect(volcanicPool).toContain(id);
        expect(['goblin', 'ogre', 'wraith', 'slime', 'wolf', 'skeleton', 'chimera', 'dragon_spawn']).not.toContain(id);
      });
    });

    it('getRandomMonsterId without biomeId keeps legacy behavior', () => {
      const ids = Array.from({ length: 40 }, () => getRandomMonsterId(30));
      ids.forEach(id => {
        const def = getMonsterDef(id)!;
        expect(def.minLevel === undefined || 30 >= def.minLevel).toBe(true);
        expect(def.maxLevel === undefined || 30 <= def.maxLevel).toBe(true);
      });
      vi.spyOn(Math, 'random').mockReturnValue(0);
      expect(getRandomMonsterId(30)).toBe('goblin');
      vi.spyOn(Math, 'random').mockReturnValue(0.15);
      expect(getRandomMonsterId(30)).toBe('chimera');
    });

    it('getRandomMonsterId with biomeId respects exclude', () => {
      const ids = Array.from({ length: 40 }, () => getRandomMonsterId(25, 'volcanic', 'magma_golem'));
      ids.forEach(id => {
        expect(id).not.toBe('magma_golem');
        expect(getBiomeMonsterPool('volcanic')).toContain(id);
      });
    });

    it('generateMonsterForPlayer propagates biomeId', () => {
      const volcanicPool = getBiomeMonsterPool('volcanic');
      const results = Array.from({ length: 40 }, () => generateMonsterForPlayer(25, 'volcanic'));
      results.forEach(({ def }) => {
        expect(volcanicPool).toContain(def.id);
      });
    });

    it('getRandomMonsterId never throws even when biome pool is empty at low level', () => {
      // Level 1: no volcanic monster qualifies (min 5+) — fallback keeps old behavior
      const ids = Array.from({ length: 20 }, () => getRandomMonsterId(1, 'volcanic'));
      ids.forEach(id => {
        expect(MONSTER_ASSETS.some(m => m.id === id)).toBe(true);
      });
    });
  });

  describe('rush spawn weighting', () => {
    it('keeps the historical distribution when no rush is active', () => {
      const level = 30;
      const pool = eligiblePool(level, 'plains');
      const ids = sweepMonsterIdsWithRush(level, 'plains');
      ids.forEach((id, i) => {
        const roll = (i + 0.5) / ids.length;
        expect(id).toBe(pool[Math.floor(roll * pool.length)]);
      });
    });

    it('gives the rush biome pool one extra spawn weight during the rush window', () => {
      const mountainPool = getBiomeMonsterPool('mountain');
      const withoutRush = sweepMonsterIdsWithRush(30, 'plains');
      const withRush = sweepMonsterIdsWithRush(30, 'plains', { biomeId: 'mountain' });
      expect(countInPool(withRush, mountainPool)).toBeGreaterThan(countInPool(withoutRush, mountainPool));
    });

    it('only duplicates monsters that belong to the rush biome pool', () => {
      const level = 25;
      const rushPool = getBiomeMonsterPool('volcanic');
      const weighted = eligiblePool(level, 'eclipse').flatMap(id => (rushPool.includes(id) ? [id, id] : [id]));
      const ids = sweepMonsterIdsWithRush(level, 'eclipse', { biomeId: 'volcanic' });
      ids.forEach((id, i) => {
        const roll = (i + 0.5) / ids.length;
        expect(id).toBe(weighted[Math.floor(roll * weighted.length)]);
      });
    });

    it('applies the rush weight to plains when the planned biome is locked', () => {
      const locked = sweepMonsterIdsWithRush(30, 'plains', { biomeId: 'mountain', unlockedBiomeIds: ['plains'] });
      const plainsFallback = sweepMonsterIdsWithRush(30, 'plains', { biomeId: 'plains', unlockedBiomeIds: ['plains'] });
      const unlocked = sweepMonsterIdsWithRush(30, 'plains', { biomeId: 'mountain', unlockedBiomeIds: ['plains', 'mountain'] });
      expect(locked).toEqual(plainsFallback);
      expect(unlocked).not.toEqual(locked);
    });

    it('keeps every spawn inside the selected biome pool even during rush', () => {
      const volcanicPool = getBiomeMonsterPool('volcanic');
      const ids = sweepMonsterIdsWithRush(30, 'volcanic', { biomeId: 'plains' });
      ids.forEach(id => {
        expect(volcanicPool).toContain(id);
      });
    });

    it('still honours exclude during rush', () => {
      const ids = Array.from({ length: 80 }, () => getRandomMonsterId(30, 'plains', 'goblin', { biomeId: 'mountain' }));
      ids.forEach(id => {
        expect(id).not.toBe('goblin');
      });
    });

    it('forwards the rush context from generateMonsterForPlayer', () => {
      const sweepGenerated = (rush?: RushSpawnContext): MonsterId[] => {
        const randomSpy = vi.spyOn(Math, 'random');
        const ids = Array.from({ length: 120 }, (_, i) => {
          randomSpy.mockReturnValue((i + 0.5) / 120);
          return generateMonsterForPlayer(30, 'plains', 0, 1, rush).def.id;
        });
        randomSpy.mockRestore();
        return ids;
      };
      expect(sweepGenerated({ biomeId: 'mountain' })).not.toEqual(sweepGenerated());
    });
  });
});
