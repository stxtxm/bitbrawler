import { describe, it, expect } from 'vitest';
import { MONSTER_ASSETS, MONSTER_PALETTES } from '../../data/monsterAssets';
import { getBiomeMonsterPool } from '../../data/biomes';
import { MONSTER_VISUAL_SCALE } from '../../utils/monsterVisualScale';
import { ELEMENTS } from '../../types/Item';

describe('Monster assets', () => {
  it('defines exactly 67 monsters', () => {
    expect(MONSTER_ASSETS.length).toBe(67);
  });

  it('includes the endgame frost wyrm and void reaper', () => {
    const frostWyrm = MONSTER_ASSETS.find((m) => m.id === 'frost_wyrm');
    const voidReaper = MONSTER_ASSETS.find((m) => m.id === 'void_reaper');
    expect(frostWyrm).toBeDefined();
    expect(voidReaper).toBeDefined();
    expect(frostWyrm).toMatchObject({
      name: 'Frost Wyrm',
      element: 'water',
      specialty: 'Glacial Breath',
      minLevel: 61,
      maxLevel: 80,
    });
    expect(voidReaper).toMatchObject({
      name: 'Void Reaper',
      element: 'dark',
      specialty: 'Soul Harvest',
      minLevel: 76,
      maxLevel: 99,
    });
    expect(frostWyrm!.minLevel!).toBeLessThanOrEqual(frostWyrm!.maxLevel!);
    expect(voidReaper!.minLevel!).toBeLessThanOrEqual(voidReaper!.maxLevel!);
    expect(getBiomeMonsterPool('abyssal')).toContain('frost_wyrm');
    expect(getBiomeMonsterPool('eclipse')).toContain('void_reaper');
  });

  it('has unique IDs', () => {
    const ids = MONSTER_ASSETS.map(m => m.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('has unique names', () => {
    const names = MONSTER_ASSETS.map(m => m.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('all monsters have valid elements', () => {
    MONSTER_ASSETS.forEach(m => {
      expect(ELEMENTS).toContain(m.element);
    });
  });

  it('elements are spread across the monster roster', () => {
    const elements = MONSTER_ASSETS.map(m => m.element);
    expect(elements).toContain('wind');
    expect(elements).toContain('earth');
    expect(elements).toContain('dark');
    expect(elements).toContain('water');
    expect(elements).toContain('fire');
  });

  it('each monster has a non-empty specialty', () => {
    MONSTER_ASSETS.forEach(m => {
      expect(m.specialty.length).toBeGreaterThan(0);
    });
  });

  it('each monster has a 16x16 pixel grid', () => {
    MONSTER_ASSETS.forEach(m => {
      expect(m.pixels.length).toBe(16);
      m.pixels.forEach(row => {
        expect(row.length).toBe(16);
      });
    });
  });

  it('each monster has a palette matching its ID', () => {
    MONSTER_ASSETS.forEach(m => {
      expect(MONSTER_PALETTES[m.id]).toBe(m.palette);
    });
  });

  it('each monster has positive base stats', () => {
    const keys = ['strength', 'vitality', 'dexterity', 'luck', 'intelligence', 'focus', 'hp'] as const;
    MONSTER_ASSETS.forEach(m => {
      keys.forEach(key => {
        expect(m.baseStats[key]).toBeGreaterThan(0);
      });
    });
  });

  it('each monster has growth rates for all stats', () => {
    const keys = ['strength', 'vitality', 'dexterity', 'luck', 'intelligence', 'focus'] as const;
    MONSTER_ASSETS.forEach(m => {
      keys.forEach(key => {
        expect(typeof m.growthRates[key]).toBe('number');
      });
    });
  });

  it('legacy monsters have no level restrictions', () => {
    const unrestricted = MONSTER_ASSETS.filter(m =>
      ['goblin', 'ogre', 'wraith'].includes(m.id)
    );
    unrestricted.forEach(m => {
      expect(m.minLevel).toBeUndefined();
      expect(m.maxLevel).toBeUndefined();
    });
  });

  it('new monsters have valid level restrictions', () => {
    const restricted = MONSTER_ASSETS.filter(m =>
      ['slime', 'wolf', 'skeleton', 'chimera', 'dragon_spawn', 'cinder_imp', 'lava_hound', 'magma_golem', 'crystal_stag', 'void_mantis', 'stormrook', 'mire_lurker', 'cinderviper', 'barkshell', 'siren', 'earth_elemental'].includes(m.id)
    );
    restricted.forEach(m => {
      expect(m.minLevel).toBeDefined();
      expect(m.maxLevel).toBeDefined();
      expect(m.minLevel!).toBeLessThanOrEqual(m.maxLevel!);
      expect(m.minLevel!).toBeGreaterThanOrEqual(1);
      expect(m.maxLevel!).toBeLessThanOrEqual(50);
    });
  });

  it('mid-late plains monsters have valid level restrictions', () => {
    const midLate = MONSTER_ASSETS.filter(m => ['gale_harpy', 'runic_golem'].includes(m.id));
    expect(midLate.length).toBe(2);
    const gale = midLate.find(m => m.id === 'gale_harpy')!;
    const golem = midLate.find(m => m.id === 'runic_golem')!;
    expect(gale.minLevel).toBe(44);
    expect(gale.maxLevel).toBe(56);
    expect(golem.minLevel).toBe(48);
    expect(golem.maxLevel).toBe(60);
  });

  it('abyssal tier 60-99 monsters have valid level restrictions', () => {
    const abyssal = MONSTER_ASSETS.filter(m => ['eclipse_herald', 'abyss_leviathan'].includes(m.id));
    expect(abyssal.length).toBe(2);
    abyssal.forEach(m => {
      expect(m.minLevel).toBeDefined();
      expect(m.maxLevel).toBeDefined();
      expect(m.minLevel!).toBeGreaterThanOrEqual(55);
      expect(m.maxLevel!).toBe(99);
    });
  });

  it('monster level tiers have predictable progression', () => {
    const slime = MONSTER_ASSETS.find(m => m.id === 'slime')!;
    const wolf = MONSTER_ASSETS.find(m => m.id === 'wolf')!;
    const skeleton = MONSTER_ASSETS.find(m => m.id === 'skeleton')!;
    const chimera = MONSTER_ASSETS.find(m => m.id === 'chimera')!;
    const dragon = MONSTER_ASSETS.find(m => m.id === 'dragon_spawn')!;

    // Each tier starts at a higher level than the previous
    expect(wolf.minLevel!).toBeGreaterThanOrEqual(slime.minLevel!);
    expect(skeleton.minLevel!).toBeGreaterThan(wolf.minLevel!);
    expect(chimera.minLevel!).toBeGreaterThan(skeleton.minLevel!);
    expect(dragon.minLevel!).toBeGreaterThan(chimera.minLevel!);

    // No monster has a maxLevel above 50
    expect(slime.maxLevel!).toBeLessThanOrEqual(50);
    expect(wolf.maxLevel!).toBeLessThanOrEqual(50);
    expect(skeleton.maxLevel!).toBeLessThanOrEqual(50);
    expect(chimera.maxLevel!).toBeLessThanOrEqual(50);
    expect(dragon.maxLevel!).toBeLessThanOrEqual(50);
  });

  it('specialty stat distributions make each monster unique', () => {
    const goblin = MONSTER_ASSETS.find(m => m.id === 'goblin')!;
    const ogre = MONSTER_ASSETS.find(m => m.id === 'ogre')!;
    const wraith = MONSTER_ASSETS.find(m => m.id === 'wraith')!;
    const slime = MONSTER_ASSETS.find(m => m.id === 'slime')!;
    const wolf = MONSTER_ASSETS.find(m => m.id === 'wolf')!;
    const skeleton = MONSTER_ASSETS.find(m => m.id === 'skeleton')!;

    // Goblin: high DEX/LUK growth
    expect(goblin.growthRates.dexterity).toBeGreaterThan(goblin.growthRates.strength);
    expect(goblin.growthRates.luck).toBeGreaterThan(goblin.growthRates.vitality);

    // Ogre: high STR/VIT growth
    expect(ogre.growthRates.strength).toBeGreaterThan(ogre.growthRates.dexterity);
    expect(ogre.growthRates.vitality).toBeGreaterThan(ogre.growthRates.dexterity);

    // Wraith: high INT/FOC growth
    expect(wraith.growthRates.intelligence).toBeGreaterThan(wraith.growthRates.strength);
    expect(wraith.growthRates.focus).toBeGreaterThan(wraith.growthRates.vitality);

    // Slime: lowest base HP of all monsters
    expect(slime.baseStats.hp).toBeLessThan(skeleton.baseStats.hp);

    // Wolf: high DEX, low VIT (glass cannon)
    expect(wolf.growthRates.dexterity).toBeGreaterThan(wolf.growthRates.vitality);
    expect(wolf.baseStats.vitality).toBeLessThan(wolf.baseStats.strength);

    // Skeleton: balanced INT/DEX
    expect(skeleton.growthRates.intelligence).toBe(skeleton.growthRates.dexterity);
  });

  it('registers the 3 volcanic monsters with fire/lava palettes', () => {
    const cinderImp = MONSTER_ASSETS.find(m => m.id === 'cinder_imp');
    const lavaHound = MONSTER_ASSETS.find(m => m.id === 'lava_hound');
    const magmaGolem = MONSTER_ASSETS.find(m => m.id === 'magma_golem');
    expect(cinderImp).toBeDefined();
    expect(lavaHound).toBeDefined();
    expect(magmaGolem).toBeDefined();
    expect(MONSTER_PALETTES.cinder_imp).toBe(cinderImp!.palette);
    expect(MONSTER_PALETTES.lava_hound).toBe(lavaHound!.palette);
    expect(MONSTER_PALETTES.magma_golem).toBe(magmaGolem!.palette);
  });

  it('volcanic monsters follow their archetype stat profiles', () => {
    const cinderImp = MONSTER_ASSETS.find(m => m.id === 'cinder_imp')!;
    const lavaHound = MONSTER_ASSETS.find(m => m.id === 'lava_hound')!;
    const magmaGolem = MONSTER_ASSETS.find(m => m.id === 'magma_golem')!;

    // cinder_imp = fire mage (high INT/FOC growth)
    expect(cinderImp.element).toBe('fire');
    expect(cinderImp.growthRates.intelligence).toBeGreaterThan(cinderImp.growthRates.strength);
    expect(cinderImp.growthRates.focus).toBeGreaterThan(cinderImp.growthRates.dexterity);

    // lava_hound = fast glass cannon (high DEX growth, low VIT/HP)
    expect(lavaHound.element).toBe('fire');
    expect(lavaHound.growthRates.dexterity).toBeGreaterThan(lavaHound.growthRates.vitality);
    expect(lavaHound.baseStats.vitality).toBeLessThan(lavaHound.baseStats.strength);

    // magma_golem = tank (high STR/VIT/HP, low DEX)
    expect(magmaGolem.element).toBe('earth');
    expect(magmaGolem.baseStats.hp).toBeGreaterThan(lavaHound.baseStats.hp);
    expect(magmaGolem.growthRates.vitality).toBeGreaterThan(magmaGolem.growthRates.dexterity);
    expect(magmaGolem.baseStats.dexterity).toBeLessThan(magmaGolem.baseStats.strength);
  });

  it('volcanic monster level tiers are coherent and non-overlapping with legacy tiers', () => {
    const cinderImp = MONSTER_ASSETS.find(m => m.id === 'cinder_imp')!;
    const lavaHound = MONSTER_ASSETS.find(m => m.id === 'lava_hound')!;
    const magmaGolem = MONSTER_ASSETS.find(m => m.id === 'magma_golem')!;

    expect(cinderImp.minLevel!).toBeLessThanOrEqual(cinderImp.maxLevel!);
    expect(lavaHound.minLevel!).toBeLessThanOrEqual(lavaHound.maxLevel!);
    expect(magmaGolem.minLevel!).toBeLessThanOrEqual(magmaGolem.maxLevel!);

    // Tier order: cinder_imp < lava_hound < magma_golem
    expect(lavaHound.minLevel!).toBeGreaterThan(cinderImp.minLevel!);
    expect(magmaGolem.minLevel!).toBeGreaterThan(lavaHound.minLevel!);
  });

  it('adds crystal and void variants to their corresponding biome pools', () => {
    expect(getBiomeMonsterPool('mountain')).toContain('crystal_stag');
    expect(getBiomeMonsterPool('abyssal')).toContain('void_mantis');
  });

  it('adds eclipse herald and abyss leviathan to abyssal and eclipse pools', () => {
    const abyssal = getBiomeMonsterPool('abyssal');
    const eclipse = getBiomeMonsterPool('eclipse');
    expect(abyssal).toContain('eclipse_herald');
    expect(abyssal).toContain('abyss_leviathan');
    expect(eclipse).toContain('eclipse_herald');
    expect(eclipse).toContain('abyss_leviathan');
  });

  it('adds gale harpy and runic golem to plains default pool only', () => {
    const plains = getBiomeMonsterPool('plains');
    expect(plains).toContain('gale_harpy');
    expect(plains).toContain('runic_golem');
    expect(getBiomeMonsterPool('volcanic')).not.toContain('gale_harpy');
    expect(getBiomeMonsterPool('volcanic')).not.toContain('runic_golem');
    expect(getBiomeMonsterPool('mountain')).not.toContain('gale_harpy');
    expect(getBiomeMonsterPool('mountain')).not.toContain('runic_golem');
    expect(getBiomeMonsterPool('abyssal')).not.toContain('gale_harpy');
    expect(getBiomeMonsterPool('abyssal')).not.toContain('runic_golem');
    expect(getBiomeMonsterPool('eclipse')).not.toContain('gale_harpy');
    expect(getBiomeMonsterPool('eclipse')).not.toContain('runic_golem');
  });

  it('comble le creux 51-59 avec deux monstres earth et water', () => {
    const sandWyrm = MONSTER_ASSETS.find((m) => m.id === 'sand_wyrm');
    const glacierWisp = MONSTER_ASSETS.find((m) => m.id === 'glacier_wisp');
    expect(sandWyrm).toBeDefined();
    expect(glacierWisp).toBeDefined();
    expect(sandWyrm).toMatchObject({
      name: 'Sand Wyrm',
      element: 'earth',
      specialty: 'Burrow Strike',
      minLevel: 51,
      maxLevel: 62,
    });
    expect(glacierWisp).toMatchObject({
      name: 'Glacier Wisp',
      element: 'water',
      specialty: 'Frozen Halo',
      minLevel: 52,
      maxLevel: 64,
    });
    expect(sandWyrm!.minLevel!).toBeLessThanOrEqual(52);
    expect(glacierWisp!.minLevel!).toBeLessThanOrEqual(52);
    expect(sandWyrm!.maxLevel!).toBeGreaterThanOrEqual(62);
    expect(glacierWisp!.maxLevel!).toBeGreaterThanOrEqual(62);
    expect(sandWyrm!.baseStats).toEqual({
      strength: 13, vitality: 14, dexterity: 6, luck: 5, intelligence: 5, focus: 7, hp: 130,
    });
    expect(sandWyrm!.growthRates).toEqual({
      strength: 1.7, vitality: 1.9, dexterity: 0.5, luck: 0.5, intelligence: 0.5, focus: 0.8,
    });
    expect(glacierWisp!.baseStats).toEqual({
      strength: 4, vitality: 7, dexterity: 9, luck: 8, intelligence: 15, focus: 12, hp: 75,
    });
    expect(glacierWisp!.growthRates).toEqual({
      strength: 0.3, vitality: 0.7, dexterity: 1.0, luck: 0.9, intelligence: 2.2, focus: 1.6,
    });
    expect(MONSTER_PALETTES.sand_wyrm).toBe(sandWyrm!.palette);
    expect(MONSTER_PALETTES.glacier_wisp).toBe(glacierWisp!.palette);
  });

  it('includes the tier 25-30 magma colossus and adolescent frost wyrm', () => {
    const magmaColossus = MONSTER_ASSETS.find((m) => m.id === 'magma_colossus');
    const frostWyrmAdolescent = MONSTER_ASSETS.find((m) => m.id === 'frost_wyrm_adolescent');
    expect(magmaColossus).toBeDefined();
    expect(frostWyrmAdolescent).toBeDefined();
    expect(magmaColossus).toMatchObject({
      name: 'Magma Colossus',
      element: 'earth',
      specialty: 'Magma Burst',
      minLevel: 26,
      maxLevel: 40,
    });
    expect(frostWyrmAdolescent).toMatchObject({
      name: 'Frost Wyrm Adolescent',
      element: 'water',
      specialty: 'Glacial Trap',
      minLevel: 30,
      maxLevel: 45,
    });
    expect(magmaColossus!.baseStats).toEqual({
      strength: 14, vitality: 16, dexterity: 5, luck: 4, intelligence: 3, focus: 6, hp: 180,
    });
    expect(magmaColossus!.growthRates).toEqual({
      strength: 2.0, vitality: 2.8, dexterity: 0.5, luck: 0.4, intelligence: 0.3, focus: 0.7,
    });
    expect(frostWyrmAdolescent!.baseStats).toEqual({
      strength: 10, vitality: 14, dexterity: 8, luck: 5, intelligence: 12, focus: 10, hp: 150,
    });
    expect(frostWyrmAdolescent!.growthRates).toEqual({
      strength: 1.2, vitality: 2.2, dexterity: 0.9, luck: 0.6, intelligence: 1.5, focus: 1.3,
    });
    expect(MONSTER_PALETTES.magma_colossus).toBe(MONSTER_PALETTES.earth_elemental);
    expect(MONSTER_PALETTES.frost_wyrm_adolescent).toBe(MONSTER_PALETTES.glacier_wisp);
    expect(getBiomeMonsterPool('volcanic')).toContain('magma_colossus');
    expect(getBiomeMonsterPool('abyssal')).toContain('frost_wyrm_adolescent');
  });

  it('includes the tier 31-40 lava colossus and frost bite wolf', () => {
    const lavaColossus = MONSTER_ASSETS.find((m) => m.id === 'lava_colossus');
    const frostBiteWolf = MONSTER_ASSETS.find((m) => m.id === 'frost_bite_wolf');
    expect(lavaColossus).toBeDefined();
    expect(frostBiteWolf).toBeDefined();
    expect(lavaColossus).toMatchObject({
      name: 'Lava Colossus',
      element: 'earth',
      specialty: 'Molten Surge',
      minLevel: 30,
      maxLevel: 50,
    });
    expect(frostBiteWolf).toMatchObject({
      name: 'Frost Bite Wolf',
      element: 'water',
      specialty: 'Glacial Bite',
      minLevel: 30,
      maxLevel: 45,
    });
    expect(lavaColossus!.baseStats).toEqual({
      strength: 14, vitality: 16, dexterity: 5, luck: 4, intelligence: 3, focus: 6, hp: 180,
    });
    expect(lavaColossus!.growthRates).toEqual({
      strength: 2.0, vitality: 2.8, dexterity: 0.5, luck: 0.4, intelligence: 0.3, focus: 0.7,
    });
    expect(frostBiteWolf!.baseStats).toEqual({
      strength: 7, vitality: 3, dexterity: 13, luck: 6, intelligence: 2, focus: 5, hp: 45,
    });
    expect(frostBiteWolf!.growthRates).toEqual({
      strength: 1.5, vitality: 0.3, dexterity: 1.8, luck: 0.8, intelligence: 0.2, focus: 0.5,
    });
    expect(lavaColossus!.growthRates.vitality).toBeGreaterThan(lavaColossus!.growthRates.dexterity);
    expect(frostBiteWolf!.growthRates.dexterity).toBeGreaterThan(frostBiteWolf!.growthRates.vitality);
    expect(getBiomeMonsterPool('volcanic')).toContain('lava_colossus');
    expect(getBiomeMonsterPool('abyssal')).toContain('frost_bite_wolf');
  });

  it('includes the tier 51-70 Frostpeak sentinel and rune titan', () => {
    const sentinel = MONSTER_ASSETS.find((m) => m.id === 'glacier_sentinel');
    const titan = MONSTER_ASSETS.find((m) => m.id === 'rune_titan');
    expect(sentinel).toBeDefined();
    expect(titan).toBeDefined();
    expect(sentinel).toMatchObject({
      name: 'Glacier Sentinel',
      element: 'water',
      specialty: 'Frozen Aegis',
      minLevel: 52,
      maxLevel: 68,
    });
    expect(titan).toMatchObject({
      name: 'Rune Titan',
      element: 'earth',
      specialty: 'Runic Quake',
      minLevel: 56,
      maxLevel: 70,
    });
    expect(sentinel!.baseStats).toEqual({
      strength: 8, vitality: 13, dexterity: 7, luck: 5, intelligence: 10, focus: 9, hp: 105,
    });
    expect(sentinel!.growthRates).toEqual({
      strength: 0.7, vitality: 1.6, dexterity: 0.7, luck: 0.5, intelligence: 1.3, focus: 1.1,
    });
    expect(titan!.baseStats).toEqual({
      strength: 15, vitality: 16, dexterity: 4, luck: 3, intelligence: 6, focus: 7, hp: 165,
    });
    expect(titan!.growthRates).toEqual({
      strength: 2.1, vitality: 2.6, dexterity: 0.4, luck: 0.3, intelligence: 0.7, focus: 0.8,
    });
    expect(MONSTER_PALETTES.glacier_sentinel).toBe(sentinel!.palette);
    expect(MONSTER_PALETTES.rune_titan).toBe(titan!.palette);
    expect(getBiomeMonsterPool('mountain')).toContain('glacier_sentinel');
    expect(getBiomeMonsterPool('mountain')).toContain('rune_titan');
    expect(getBiomeMonsterPool('abyssal')).toContain('glacier_sentinel');
    expect(getBiomeMonsterPool('abyssal')).toContain('rune_titan');
  });

  it('includes the tier 36-52 basalt warden and duskmoth', () => {
    const warden = MONSTER_ASSETS.find((m) => m.id === 'basalt_warden');
    const moth = MONSTER_ASSETS.find((m) => m.id === 'duskmoth');
    expect(warden).toBeDefined();
    expect(moth).toBeDefined();
    expect(warden).toMatchObject({
      name: 'Basalt Warden',
      element: 'earth',
      specialty: 'Molten Bulwark',
      minLevel: 36,
      maxLevel: 50,
    });
    expect(moth).toMatchObject({
      name: 'Duskmoth',
      element: 'light',
      specialty: 'Glimmer Veil',
      minLevel: 37,
      maxLevel: 52,
    });
    expect(warden!.baseStats).toEqual({
      strength: 13, vitality: 16, dexterity: 3, luck: 4, intelligence: 3, focus: 5, hp: 165,
    });
    expect(warden!.growthRates).toEqual({
      strength: 2.1, vitality: 2.7, dexterity: 0.3, luck: 0.4, intelligence: 0.3, focus: 0.6,
    });
    expect(moth!.baseStats).toEqual({
      strength: 4, vitality: 7, dexterity: 9, luck: 8, intelligence: 14, focus: 11, hp: 80,
    });
    expect(moth!.growthRates).toEqual({
      strength: 0.3, vitality: 0.7, dexterity: 1.1, luck: 0.9, intelligence: 2.0, focus: 1.7,
    });
    expect(MONSTER_PALETTES.basalt_warden).toBe(warden!.palette);
    expect(MONSTER_PALETTES.duskmoth).toBe(moth!.palette);
    expect(getBiomeMonsterPool('volcanic')).toContain('basalt_warden');
    expect(getBiomeMonsterPool('mountain')).toContain('basalt_warden');
    expect(getBiomeMonsterPool('abyssal')).toContain('duskmoth');
    expect(getBiomeMonsterPool('eclipse')).toContain('duskmoth');
  });

  it('includes the tier 63-75 aurora moth and rimefang', () => {
    const moth = MONSTER_ASSETS.find((m) => m.id === 'aurora_moth');
    const rimefang = MONSTER_ASSETS.find((m) => m.id === 'rimefang');
    expect(moth).toBeDefined();
    expect(rimefang).toBeDefined();
    expect(moth).toMatchObject({
      name: 'Aurora Moth',
      element: 'light',
      specialty: 'Prism Dust',
      minLevel: 63,
      maxLevel: 74,
    });
    expect(rimefang).toMatchObject({
      name: 'Rimefang',
      element: 'water',
      specialty: 'Permafrost Bite',
      minLevel: 64,
      maxLevel: 75,
    });
    expect(moth!.minLevel!).toBeLessThanOrEqual(moth!.maxLevel!);
    expect(rimefang!.minLevel!).toBeLessThanOrEqual(rimefang!.maxLevel!);
    expect(moth!.baseStats).toEqual({
      strength: 7, vitality: 8, dexterity: 13, luck: 10, intelligence: 15, focus: 14, hp: 115,
    });
    expect(moth!.growthRates).toEqual({
      strength: 0.6, vitality: 0.9, dexterity: 1.6, luck: 1.2, intelligence: 1.9, focus: 1.7,
    });
    expect(rimefang!.baseStats).toEqual({
      strength: 13, vitality: 13, dexterity: 10, luck: 5, intelligence: 7, focus: 9, hp: 145,
    });
    expect(rimefang!.growthRates).toEqual({
      strength: 1.5, vitality: 2.0, dexterity: 1.2, luck: 0.5, intelligence: 0.7, focus: 1.0,
    });
    expect(MONSTER_PALETTES.aurora_moth).toBe(moth!.palette);
    expect(MONSTER_PALETTES.rimefang).toBe(rimefang!.palette);
    expect(getBiomeMonsterPool('eclipse')).toContain('aurora_moth');
    expect(getBiomeMonsterPool('abyssal')).toContain('rimefang');
  });

  it('includes the tier 91-95 starforge seraph and frostmaw', () => {
    const seraph = MONSTER_ASSETS.find((m) => m.id === 'starforge_seraph');
    const frostmaw = MONSTER_ASSETS.find((m) => m.id === 'frostmaw');
    expect(seraph).toBeDefined();
    expect(frostmaw).toBeDefined();
    expect(seraph).toMatchObject({
      name: 'Starforge Seraph',
      element: 'light',
      specialty: 'Solar Verdict',
      minLevel: 90,
      maxLevel: 99,
    });
    expect(frostmaw).toMatchObject({
      name: 'Frostmaw',
      element: 'water',
      specialty: 'Glacial Jaws',
      minLevel: 91,
      maxLevel: 99,
    });
    expect(seraph!.minLevel!).toBeLessThanOrEqual(seraph!.maxLevel!);
    expect(frostmaw!.minLevel!).toBeLessThanOrEqual(frostmaw!.maxLevel!);
    expect(seraph!.baseStats).toEqual({
      strength: 9, vitality: 10, dexterity: 13, luck: 10, intelligence: 16, focus: 15, hp: 120,
    });
    expect(seraph!.growthRates).toEqual({
      strength: 0.8, vitality: 1.2, dexterity: 1.7, luck: 1.1, intelligence: 2.0, focus: 1.8,
    });
    expect(frostmaw!.baseStats).toEqual({
      strength: 16, vitality: 15, dexterity: 9, luck: 5, intelligence: 8, focus: 10, hp: 155,
    });
    expect(frostmaw!.growthRates).toEqual({
      strength: 2.0, vitality: 2.1, dexterity: 1.0, luck: 0.6, intelligence: 0.9, focus: 1.1,
    });
    expect(MONSTER_PALETTES.starforge_seraph).toBe(seraph!.palette);
    expect(MONSTER_PALETTES.frostmaw).toBe(frostmaw!.palette);
    expect(getBiomeMonsterPool('eclipse')).toContain('starforge_seraph');
    expect(getBiomeMonsterPool('abyssal')).toContain('frostmaw');
  });

  it('includes the 76-80 permafrost golem and umbral gryphon', () => {
    const golem = MONSTER_ASSETS.find((m) => m.id === 'permafrost_golem');
    const gryphon = MONSTER_ASSETS.find((m) => m.id === 'umbral_gryphon');
    expect(golem).toBeDefined();
    expect(gryphon).toBeDefined();
    expect(golem).toMatchObject({
      name: 'Permafrost Golem',
      element: 'water',
      specialty: 'Glacial Crush',
      minLevel: 76,
      maxLevel: 80,
    });
    expect(gryphon).toMatchObject({
      name: 'Umbral Gryphon',
      element: 'dark',
      specialty: 'Nightfall Talons',
      minLevel: 76,
      maxLevel: 80,
    });
    expect(golem!.minLevel!).toBeLessThanOrEqual(golem!.maxLevel!);
    expect(gryphon!.minLevel!).toBeLessThanOrEqual(gryphon!.maxLevel!);
    expect(golem!.baseStats).toEqual({
      strength: 12, vitality: 16, dexterity: 6, luck: 4, intelligence: 8, focus: 10, hp: 160,
    });
    expect(golem!.growthRates).toEqual({
      strength: 1.2, vitality: 2.4, dexterity: 0.6, luck: 0.4, intelligence: 0.8, focus: 1.1,
    });
    expect(gryphon!.baseStats).toEqual({
      strength: 13, vitality: 9, dexterity: 15, luck: 8, intelligence: 9, focus: 10, hp: 105,
    });
    expect(gryphon!.growthRates).toEqual({
      strength: 1.4, vitality: 0.9, dexterity: 2.2, luck: 1.0, intelligence: 0.9, focus: 1.2,
    });
    expect(MONSTER_PALETTES.permafrost_golem).toBe(golem!.palette);
    expect(MONSTER_PALETTES.umbral_gryphon).toBe(gryphon!.palette);
    expect(getBiomeMonsterPool('abyssal')).toContain('permafrost_golem');
    expect(getBiomeMonsterPool('mountain')).toContain('permafrost_golem');
    expect(getBiomeMonsterPool('eclipse')).toContain('umbral_gryphon');
    expect(getBiomeMonsterPool('abyssal')).toContain('umbral_gryphon');
  });

  it('includes the 81-89 glacier hydra and emberwing', () => {
    const hydra = MONSTER_ASSETS.find((m) => m.id === 'glacier_hydra');
    const emberwing = MONSTER_ASSETS.find((m) => m.id === 'emberwing');
    expect(hydra).toBeDefined();
    expect(emberwing).toBeDefined();
    expect(hydra).toMatchObject({
      name: 'Glacier Hydra',
      element: 'water',
      specialty: 'Frost Nova',
      minLevel: 81,
      maxLevel: 89,
    });
    expect(emberwing).toMatchObject({
      name: 'Emberwing',
      element: 'fire',
      specialty: 'Cinder Dive',
      minLevel: 82,
      maxLevel: 89,
    });
    expect(hydra!.minLevel!).toBeLessThanOrEqual(hydra!.maxLevel!);
    expect(emberwing!.minLevel!).toBeLessThanOrEqual(emberwing!.maxLevel!);
    expect(hydra!.baseStats).toEqual({
      strength: 12, vitality: 16, dexterity: 8, luck: 5, intelligence: 10, focus: 12, hp: 160,
    });
    expect(hydra!.growthRates).toEqual({
      strength: 1.4, vitality: 2.2, dexterity: 0.8, luck: 0.5, intelligence: 1.1, focus: 1.4,
    });
    expect(emberwing!.baseStats).toEqual({
      strength: 13, vitality: 7, dexterity: 15, luck: 9, intelligence: 10, focus: 7, hp: 85,
    });
    expect(emberwing!.growthRates).toEqual({
      strength: 1.5, vitality: 0.6, dexterity: 2.2, luck: 1.1, intelligence: 1.0, focus: 0.7,
    });
    expect(MONSTER_PALETTES.glacier_hydra).toBe(hydra!.palette);
    expect(MONSTER_PALETTES.emberwing).toBe(emberwing!.palette);
    expect(getBiomeMonsterPool('abyssal')).toContain('glacier_hydra');
    expect(getBiomeMonsterPool('mountain')).toContain('glacier_hydra');
    expect(getBiomeMonsterPool('volcanic')).toContain('emberwing');
    expect(getBiomeMonsterPool('eclipse')).toContain('emberwing');
  });

  it('includes the 62-78 cinder wyrm and frost lich', () => {
    const wyrm = MONSTER_ASSETS.find((m) => m.id === 'cinder_wyrm');
    const lich = MONSTER_ASSETS.find((m) => m.id === 'frost_lich');
    expect(wyrm).toBeDefined();
    expect(lich).toBeDefined();
    expect(wyrm).toMatchObject({
      name: 'Cinder Wyrm',
      element: 'fire',
      specialty: 'Molten Breath',
      minLevel: 62,
      maxLevel: 74,
    });
    expect(lich).toMatchObject({
      name: 'Frost Lich',
      element: 'water',
      specialty: 'Grave Chill',
      minLevel: 66,
      maxLevel: 78,
    });
    expect(wyrm!.minLevel!).toBeLessThanOrEqual(wyrm!.maxLevel!);
    expect(lich!.minLevel!).toBeLessThanOrEqual(lich!.maxLevel!);
    expect(wyrm!.baseStats).toEqual({
      strength: 11, vitality: 10, dexterity: 7, luck: 5, intelligence: 12, focus: 9, hp: 135,
    });
    expect(wyrm!.growthRates).toEqual({
      strength: 1.1, vitality: 1.0, dexterity: 0.7, luck: 0.5, intelligence: 1.4, focus: 1.0,
    });
    expect(lich!.baseStats).toEqual({
      strength: 8, vitality: 9, dexterity: 6, luck: 4, intelligence: 14, focus: 12, hp: 120,
    });
    expect(lich!.growthRates).toEqual({
      strength: 0.8, vitality: 0.9, dexterity: 0.6, luck: 0.4, intelligence: 1.6, focus: 1.3,
    });
    expect(MONSTER_PALETTES.cinder_wyrm).toBe(wyrm!.palette);
    expect(MONSTER_PALETTES.frost_lich).toBe(lich!.palette);
    expect(getBiomeMonsterPool('volcanic')).toContain('cinder_wyrm');
    expect(getBiomeMonsterPool('abyssal')).toContain('frost_lich');
  });

  it('gale harpy and runic golem match their archetypes', () => {
    const gale = MONSTER_ASSETS.find(m => m.id === 'gale_harpy')!;
    const golem = MONSTER_ASSETS.find(m => m.id === 'runic_golem')!;
    expect(gale).toBeDefined();
    expect(golem).toBeDefined();
    expect(gale.element).toBe('wind');
    expect(gale.specialty).toBe('Razor Gust');
    expect(gale.baseStats.dexterity).toBeGreaterThan(gale.baseStats.vitality);
    expect(gale.growthRates.dexterity).toBeGreaterThan(gale.growthRates.vitality);
    expect(golem.element).toBe('earth');
    expect(golem.specialty).toBe('Rune Slam');
    expect(golem.baseStats.vitality).toBeGreaterThan(golem.baseStats.dexterity);
    expect(golem.baseStats.hp).toBeGreaterThan(gale.baseStats.hp);
    expect(golem.growthRates.vitality).toBeGreaterThan(golem.growthRates.dexterity);
  });

  it('includes the level 42/47 cinder knight and tempest shade', () => {
    const knight = MONSTER_ASSETS.find((m) => m.id === 'cinder_knight');
    const shade = MONSTER_ASSETS.find((m) => m.id === 'tempest_shade');
    expect(knight).toBeDefined();
    expect(shade).toBeDefined();
    expect(knight).toMatchObject({
      name: 'Cinder Knight',
      element: 'fire',
      specialty: 'Ember Parry',
      minLevel: 42,
      maxLevel: 54,
    });
    expect(shade).toMatchObject({
      name: 'Tempest Shade',
      element: 'wind',
      specialty: 'Whirl Veil',
      minLevel: 47,
      maxLevel: 59,
    });
    expect(knight!.baseStats).toEqual({
      strength: 10, vitality: 11, dexterity: 5, luck: 4, intelligence: 4, focus: 7, hp: 95,
    });
    expect(knight!.growthRates).toEqual({
      strength: 1.4, vitality: 1.6, dexterity: 0.5, luck: 0.4, intelligence: 0.4, focus: 0.9,
    });
    expect(shade!.baseStats).toEqual({
      strength: 5, vitality: 6, dexterity: 13, luck: 9, intelligence: 10, focus: 11, hp: 70,
    });
    expect(shade!.growthRates).toEqual({
      strength: 0.5, vitality: 0.6, dexterity: 2.0, luck: 1.2, intelligence: 1.4, focus: 1.5,
    });
    expect(MONSTER_PALETTES.cinder_knight).toBe(knight!.palette);
    expect(MONSTER_PALETTES.tempest_shade).toBe(shade!.palette);
    expect(getBiomeMonsterPool('volcanic')).toContain('cinder_knight');
    expect(getBiomeMonsterPool('mountain')).toContain('tempest_shade');
    expect(MONSTER_VISUAL_SCALE.cinder_knight).toBe(1.35);
    expect(MONSTER_VISUAL_SCALE.tempest_shade).toBe(1.1);
  });

  it('includes the tier 70 magma drake and frost sentinel', () => {
    const drake = MONSTER_ASSETS.find((m) => m.id === 'magma_drake');
    const sentinel = MONSTER_ASSETS.find((m) => m.id === 'frost_sentinel');
    expect(drake).toBeDefined();
    expect(sentinel).toBeDefined();
    expect(drake).toMatchObject({
      name: 'Magma Drake',
      element: 'fire',
      specialty: 'Lava Breath',
      minLevel: 68,
      maxLevel: 72,
    });
    expect(sentinel).toMatchObject({
      name: 'Frost Sentinel',
      element: 'water',
      specialty: 'Ice Shard',
      minLevel: 70,
      maxLevel: 74,
    });
    expect(drake!.baseStats).toEqual({
      strength: 14, vitality: 12, dexterity: 6, luck: 4, intelligence: 8, focus: 7, hp: 145,
    });
    expect(drake!.growthRates).toEqual({
      strength: 1.8, vitality: 1.6, dexterity: 0.7, luck: 0.5, intelligence: 0.9, focus: 0.8,
    });
    expect(sentinel!.baseStats).toEqual({
      strength: 9, vitality: 15, dexterity: 5, luck: 3, intelligence: 10, focus: 11, hp: 155,
    });
    expect(sentinel!.growthRates).toEqual({
      strength: 1.1, vitality: 2.2, dexterity: 0.5, luck: 0.3, intelligence: 1.3, focus: 1.5,
    });
    expect(MONSTER_PALETTES.magma_drake).toBe(drake!.palette);
    expect(MONSTER_PALETTES.frost_sentinel).toBe(sentinel!.palette);
    expect(getBiomeMonsterPool('volcanic')).toContain('magma_drake');
    expect(getBiomeMonsterPool('abyssal')).toContain('frost_sentinel');
    expect(getBiomeMonsterPool('mountain')).toContain('frost_sentinel');
    expect(MONSTER_VISUAL_SCALE.magma_drake).toBe(1.4);
    expect(MONSTER_VISUAL_SCALE.frost_sentinel).toBe(1.35);
  });

  it('includes the tier 80-87 void reaver and chrono drake', () => {
    const reaver = MONSTER_ASSETS.find((m) => m.id === 'void_reaver');
    const drake = MONSTER_ASSETS.find((m) => m.id === 'chrono_drake');
    expect(reaver).toBeDefined();
    expect(drake).toBeDefined();
    expect(reaver).toMatchObject({
      name: 'Void Reaver',
      element: 'dark',
      specialty: 'Soul Steal',
      minLevel: 80,
      maxLevel: 85,
    });
    expect(drake).toMatchObject({
      name: 'Chrono Drake',
      element: 'light',
      specialty: 'Temporal Rift',
      minLevel: 82,
      maxLevel: 87,
    });
    expect(reaver!.baseStats).toEqual({
      strength: 12, vitality: 11, dexterity: 8, luck: 6, intelligence: 10, focus: 9, hp: 180,
    });
    expect(reaver!.growthRates).toEqual({
      strength: 1.2, vitality: 1.1, dexterity: 0.8, luck: 0.6, intelligence: 1.0, focus: 0.9,
    });
    expect(drake!.baseStats).toEqual({
      strength: 11, vitality: 12, dexterity: 10, luck: 7, intelligence: 9, focus: 8, hp: 175,
    });
    expect(drake!.growthRates).toEqual({
      strength: 1.0, vitality: 1.3, dexterity: 1.2, luck: 0.7, intelligence: 0.9, focus: 1.0,
    });
    expect(MONSTER_PALETTES.void_reaver).toBe(reaver!.palette);
    expect(MONSTER_PALETTES.chrono_drake).toBe(drake!.palette);
    expect(Object.values(MONSTER_PALETTES.void_reaver)).toEqual(
      expect.arrayContaining(['#000000', '#4a0e4e', '#8b2f8b', '#c472d6', '#ffffff']),
    );
    expect(Object.values(MONSTER_PALETTES.chrono_drake)).toEqual(
      expect.arrayContaining(['#1e3a8a', '#3b82f6', '#fbbf24', '#f59e0b', '#ffffff']),
    );
    expect(MONSTER_VISUAL_SCALE.void_reaver).toBe(1.4);
    expect(MONSTER_VISUAL_SCALE.chrono_drake).toBe(1.5);
    expect(getBiomeMonsterPool('abyssal')).toContain('void_reaver');
    expect(getBiomeMonsterPool('eclipse')).toContain('chrono_drake');
  });

  it('includes the tier 30-45 cinder wisp and shade stalker', () => {
    const wisp = MONSTER_ASSETS.find((m) => m.id === 'cinder_wisp');
    const stalker = MONSTER_ASSETS.find((m) => m.id === 'shade_stalker');
    expect(wisp).toBeDefined();
    expect(stalker).toBeDefined();
    expect(wisp).toMatchObject({
      id: 'cinder_wisp',
      name: 'Cinder Wisp',
      element: 'fire',
      specialty: 'Ember Dash',
      minLevel: 30,
      maxLevel: 45,
    });
    expect(stalker).toMatchObject({
      id: 'shade_stalker',
      name: 'Shade Stalker',
      element: 'dark',
      specialty: 'Phantom Strike',
      minLevel: 32,
      maxLevel: 48,
    });
    expect(wisp!.baseStats).toEqual({
      strength: 6, vitality: 5, dexterity: 10, luck: 4, intelligence: 3, focus: 7, hp: 85,
    });
    expect(wisp!.growthRates).toEqual({
      strength: 0.8, vitality: 0.6, dexterity: 1.5, luck: 0.8, intelligence: 0.5, focus: 1.2,
    });
    expect(stalker!.baseStats).toEqual({
      strength: 5, vitality: 6, dexterity: 9, luck: 5, intelligence: 7, focus: 8, hp: 80,
    });
    expect(stalker!.growthRates).toEqual({
      strength: 0.6, vitality: 0.7, dexterity: 1.2, luck: 0.9, intelligence: 1.0, focus: 1.5,
    });
    expect(MONSTER_PALETTES.cinder_wisp).toBe(wisp!.palette);
    expect(MONSTER_PALETTES.shade_stalker).toBe(stalker!.palette);
  });

  it('includes the tier 36-40 volcanic blazehound and magma drake adolescent', () => {
    const hound = MONSTER_ASSETS.find((m) => m.id === 'blazehound');
    const drake = MONSTER_ASSETS.find((m) => m.id === 'magma_drake_adolescent');
    expect(hound).toBeDefined();
    expect(drake).toBeDefined();
    expect(hound).toMatchObject({
      id: 'blazehound',
      name: 'Blazehound',
      element: 'fire',
      specialty: 'Fire Breath',
      minLevel: 36,
      maxLevel: 38,
    });
    expect(drake).toMatchObject({
      id: 'magma_drake_adolescent',
      name: 'Magma Drake Adolescent',
      element: 'fire',
      specialty: 'Lava Spit',
      minLevel: 39,
      maxLevel: 40,
    });
    expect(hound!.baseStats).toEqual({
      strength: 12, vitality: 10, dexterity: 8, luck: 4, intelligence: 6, focus: 7, hp: 140,
    });
    expect(hound!.growthRates).toEqual({
      strength: 1.3, vitality: 1.8, dexterity: 0.9, luck: 0.4, intelligence: 0.7, focus: 0.8,
    });
    expect(drake!.baseStats).toEqual({
      strength: 14, vitality: 12, dexterity: 7, luck: 5, intelligence: 8, focus: 9, hp: 180,
    });
    expect(drake!.growthRates).toEqual({
      strength: 1.4, vitality: 2.0, dexterity: 0.8, luck: 0.5, intelligence: 0.9, focus: 1.0,
    });
    expect(Object.values(MONSTER_PALETTES.blazehound)).toEqual(
      expect.arrayContaining(['#1a0a0a', '#8b0000', '#ff4500', '#ff6b35', '#ffaa00', '#ffffff']),
    );
    expect(Object.values(MONSTER_PALETTES.magma_drake_adolescent)).toEqual(
      expect.arrayContaining(['#2d1810', '#8b0000', '#ff4500', '#ff6347', '#ffd700', '#ffffff']),
    );
    expect(MONSTER_PALETTES.blazehound).toBe(hound!.palette);
    expect(MONSTER_PALETTES.magma_drake_adolescent).toBe(drake!.palette);
    expect(MONSTER_VISUAL_SCALE.blazehound).toBe(0.95);
    expect(MONSTER_VISUAL_SCALE.magma_drake_adolescent).toBe(1.2);
    expect(getBiomeMonsterPool('volcanic')).toContain('blazehound');
    expect(getBiomeMonsterPool('volcanic')).toContain('magma_drake_adolescent');
  });

  it('includes the tier 26-29 rock golem', () => {
    const golem = MONSTER_ASSETS.find((m) => m.id === 'rock_golem');
    expect(golem).toBeDefined();
    expect(golem).toMatchObject({
      id: 'rock_golem',
      name: 'Rock Golem',
      element: 'earth',
      specialty: 'Earth Shield',
      minLevel: 27,
      maxLevel: 31,
    });
    expect(golem!.baseStats).toEqual({
      strength: 12, vitality: 14, dexterity: 3, luck: 3, intelligence: 2, focus: 5, hp: 110,
    });
    expect(golem!.growthRates).toEqual({
      strength: 1.5, vitality: 2.0, dexterity: 0.4, luck: 0.3, intelligence: 0.3, focus: 0.6,
    });
    expect(Object.values(MONSTER_PALETTES.rock_golem)).toEqual(
      expect.arrayContaining(['#8b6914', '#a0522d', '#cd853f', '#f5deb3']),
    );
    expect(MONSTER_PALETTES.rock_golem).toBe(golem!.palette);
    expect(MONSTER_VISUAL_SCALE.rock_golem).toBeGreaterThan(0);
    const keys = new Set(Object.keys(golem!.palette).map(Number));
    golem!.pixels.flat().forEach((cell) => {
      expect(keys.has(cell)).toBe(true);
    });
    expect(getBiomeMonsterPool('mountain')).toContain('rock_golem');
    expect(getBiomeMonsterPool('plains')).toContain('rock_golem');
  });

  it('includes the 2 tier 10 magma salamander and frost crystal entity', () => {
    const salamander = MONSTER_ASSETS.filter((m) => m.id === 'magma_salamander');
    const crystal = MONSTER_ASSETS.filter((m) => m.id === 'frost_crystal_entity');
    expect(salamander).toHaveLength(1);
    expect(crystal).toHaveLength(1);
    const magma = salamander[0];
    const frost = crystal[0];
    expect(magma).toMatchObject({
      id: 'magma_salamander',
      name: 'Magma Salamander',
      element: 'fire',
      specialty: 'Cinder Breath',
      minLevel: 25,
      maxLevel: 40,
    });
    expect(frost).toMatchObject({
      id: 'frost_crystal_entity',
      name: 'Frost Crystal Entity',
      element: 'water',
      specialty: 'Glacial Pulse',
      minLevel: 25,
      maxLevel: 40,
    });
    expect(magma.baseStats).toEqual({
      strength: 8, vitality: 10, dexterity: 6, luck: 4, intelligence: 3, focus: 5, hp: 95,
    });
    expect(magma.growthRates).toEqual({
      strength: 1.2, vitality: 1.5, dexterity: 1.0, luck: 0.5, intelligence: 0.4, focus: 0.8,
    });
    expect(frost.baseStats).toEqual({
      strength: 6, vitality: 8, dexterity: 9, luck: 7, intelligence: 11, focus: 12, hp: 85,
    });
    expect(frost.growthRates).toEqual({
      strength: 0.8, vitality: 1.2, dexterity: 1.5, luck: 1.0, intelligence: 2.0, focus: 1.8,
    });
    expect(Object.values(MONSTER_PALETTES.magma_salamander)).toEqual(
      expect.arrayContaining(['#ff6b6b', '#ff8c42', '#ffa726', '#ffd93d']),
    );
    expect(Object.values(MONSTER_PALETTES.frost_crystal_entity)).toEqual(
      expect.arrayContaining(['#4fc3f7', '#b3e5fc', '#ffffff', '#eafcff']),
    );
    expect(MONSTER_PALETTES.magma_salamander).toBe(magma.palette);
    expect(MONSTER_PALETTES.frost_crystal_entity).toBe(frost.palette);
    expect(MONSTER_VISUAL_SCALE.magma_salamander).toBeGreaterThan(0);
    expect(MONSTER_VISUAL_SCALE.frost_crystal_entity).toBeGreaterThan(0);
    [magma, frost].forEach((monster) => {
      expect(monster.pixels.length).toBe(16);
      monster.pixels.forEach((row) => expect(row.length).toBe(16));
      const keys = new Set(Object.keys(monster.palette).map(Number));
      monster.pixels.flat().forEach((cell) => {
        expect(keys.has(cell)).toBe(true);
      });
    });
    expect(getBiomeMonsterPool('volcanic')).toContain('magma_salamander');
    expect(getBiomeMonsterPool('abyssal')).toContain('frost_crystal_entity');
    expect(getBiomeMonsterPool('plains')).not.toContain('magma_salamander');
  });

  it('includes the tier 20-25 ember lion and frost wolf', () => {
    const fireLion = MONSTER_ASSETS.find((m) => m.id === 'fire_lion');
    const iceWolf = MONSTER_ASSETS.find((m) => m.id === 'ice_wolf');
    expect(fireLion).toBeDefined();
    expect(iceWolf).toBeDefined();
    expect(fireLion).toMatchObject({
      name: 'Ember Lion',
      element: 'fire',
      minLevel: 20,
      maxLevel: 25,
    });
    expect(iceWolf).toMatchObject({
      name: 'Frost Wolf',
      element: 'water',
      minLevel: 20,
      maxLevel: 25,
    });
    expect(fireLion!.specialty.length).toBeGreaterThan(0);
    expect(iceWolf!.specialty.length).toBeGreaterThan(0);

    expect(fireLion!.growthRates.strength).toBeGreaterThan(fireLion!.growthRates.vitality);
    expect(fireLion!.growthRates.vitality).toBeGreaterThan(fireLion!.growthRates.dexterity);
    expect(iceWolf!.growthRates.dexterity).toBeGreaterThan(iceWolf!.growthRates.vitality);
    expect(iceWolf!.growthRates.luck).toBeGreaterThan(iceWolf!.growthRates.vitality);

    expect(Object.values(MONSTER_PALETTES.fire_lion)).toEqual(
      expect.arrayContaining(['#ff4500', '#ff6b35', '#8b0000', '#ffa500']),
    );
    expect(Object.values(MONSTER_PALETTES.ice_wolf)).toEqual(
      expect.arrayContaining(['#4682b4', '#87ceeb', '#b0e0e6', '#191970']),
    );
    expect(MONSTER_PALETTES.fire_lion).toBe(fireLion!.palette);
    expect(MONSTER_PALETTES.ice_wolf).toBe(iceWolf!.palette);
    expect(MONSTER_VISUAL_SCALE.fire_lion).toBeGreaterThan(0);
    expect(MONSTER_VISUAL_SCALE.ice_wolf).toBeGreaterThan(0);

    [fireLion!, iceWolf!].forEach((monster) => {
      const keys = new Set(Object.keys(monster.palette).map(Number));
      monster.pixels.flat().forEach((cell) => {
        expect(keys.has(cell)).toBe(true);
      });
    });

    expect(getBiomeMonsterPool('volcanic')).toContain('fire_lion');
    expect(getBiomeMonsterPool('plains')).toContain('ice_wolf');
    expect(getBiomeMonsterPool('volcanic')).not.toContain('ice_wolf');
    expect(getBiomeMonsterPool('plains')).not.toContain('fire_lion');
  });

  it('covers every monster in the visual scale table', () => {
    MONSTER_ASSETS.forEach((monster) => {
      expect(MONSTER_VISUAL_SCALE[monster.id]).toBeGreaterThan(0);
    });
  });

  it('includes the tier 41-50 tide revenant and granite warden', () => {
    const revenant = MONSTER_ASSETS.find((m) => m.id === 'tide_revenant');
    const warden = MONSTER_ASSETS.find((m) => m.id === 'granite_warden');
    expect(revenant).toBeDefined();
    expect(warden).toBeDefined();
    expect(revenant).toMatchObject({
      id: 'tide_revenant',
      name: 'Tide Revenant',
      element: 'water',
      specialty: 'Tidal Ruin',
      minLevel: 41,
      maxLevel: 50,
    });
    expect(warden).toMatchObject({
      id: 'granite_warden',
      name: 'Granite Warden',
      element: 'earth',
      specialty: 'Granite Crush',
      minLevel: 41,
      maxLevel: 50,
    });
    expect(revenant!.baseStats).toEqual({
      strength: 11, vitality: 13, dexterity: 8, luck: 5, intelligence: 11, focus: 10, hp: 120,
    });
    expect(revenant!.growthRates).toEqual({
      strength: 1.3, vitality: 1.6, dexterity: 0.8, luck: 0.5, intelligence: 1.3, focus: 1.1,
    });
    expect(warden!.baseStats).toEqual({
      strength: 14, vitality: 15, dexterity: 4, luck: 3, intelligence: 5, focus: 8, hp: 150,
    });
    expect(warden!.growthRates).toEqual({
      strength: 1.9, vitality: 2.3, dexterity: 0.4, luck: 0.3, intelligence: 0.5, focus: 0.9,
    });
    expect(MONSTER_PALETTES.tide_revenant).toBe(revenant!.palette);
    expect(MONSTER_PALETTES.granite_warden).toBe(warden!.palette);
    [revenant!, warden!].forEach((monster) => {
      expect(monster.pixels.length).toBe(16);
      monster.pixels.forEach((row) => expect(row.length).toBe(16));
      const keys = new Set(Object.keys(monster.palette).map(Number));
      monster.pixels.flat().forEach((cell) => {
        expect(keys.has(cell)).toBe(true);
      });
    });
    expect(MONSTER_VISUAL_SCALE.tide_revenant).toBe(1.25);
    expect(MONSTER_VISUAL_SCALE.granite_warden).toBe(1.4);
    expect(getBiomeMonsterPool('abyssal')).toContain('tide_revenant');
    expect(getBiomeMonsterPool('mountain')).toContain('granite_warden');
  });

  it('includes the tier 41-50 tidefang serpent and quake behemoth', () => {
    const serpent = MONSTER_ASSETS.find((m) => m.id === 'tidefang_serpent');
    const behemoth = MONSTER_ASSETS.find((m) => m.id === 'quake_behemoth');
    expect(serpent).toBeDefined();
    expect(behemoth).toBeDefined();
    expect(serpent).toMatchObject({
      id: 'tidefang_serpent',
      name: 'Tidefang Serpent',
      element: 'water',
      specialty: 'Tidal Crush',
      minLevel: 41,
      maxLevel: 50,
    });
    expect(behemoth).toMatchObject({
      id: 'quake_behemoth',
      name: 'Quake Behemoth',
      element: 'earth',
      specialty: 'Seismic Stomp',
      minLevel: 41,
      maxLevel: 50,
    });
    expect(serpent!.baseStats).toEqual({
      strength: 11, vitality: 12, dexterity: 10, luck: 6, intelligence: 8, focus: 9, hp: 118,
    });
    expect(serpent!.growthRates).toEqual({
      strength: 1.4, vitality: 1.7, dexterity: 1.3, luck: 0.7, intelligence: 0.8, focus: 1.0,
    });
    expect(behemoth!.baseStats).toEqual({
      strength: 15, vitality: 18, dexterity: 4, luck: 4, intelligence: 5, focus: 8, hp: 170,
    });
    expect(behemoth!.growthRates).toEqual({
      strength: 2.0, vitality: 2.8, dexterity: 0.4, luck: 0.4, intelligence: 0.5, focus: 0.9,
    });
    expect(MONSTER_PALETTES.tidefang_serpent).toBe(serpent!.palette);
    expect(MONSTER_PALETTES.quake_behemoth).toBe(behemoth!.palette);
    expect(MONSTER_VISUAL_SCALE.tidefang_serpent).toBeGreaterThan(0);
    expect(MONSTER_VISUAL_SCALE.quake_behemoth).toBeGreaterThan(0);
    [serpent!, behemoth!].forEach((monster) => {
      expect(monster.pixels).toHaveLength(16);
      monster.pixels.forEach((row) => expect(row).toHaveLength(16));
      const keys = new Set(Object.keys(monster.palette).map(Number));
      monster.pixels.flat().forEach((cell) => {
        expect(keys.has(cell)).toBe(true);
      });
    });
    expect(getBiomeMonsterPool('mountain')).toContain('tidefang_serpent');
    expect(getBiomeMonsterPool('mountain')).toContain('quake_behemoth');
    expect(getBiomeMonsterPool('plains')).toContain('tidefang_serpent');
    expect(getBiomeMonsterPool('plains')).toContain('quake_behemoth');
  });
});
