import { MonsterId } from '../data/monsterAssets'

export const MONSTER_VISUAL_SCALE: Record<MonsterId, number> = {
  crystal_stag: 1.15,
  void_mantis: 1.1,
  mire_lurker: 1.15,
  stormrook: 0.95,
  cinderviper: 0.9,
  barkshell: 1.3,
  sunfang: 1,
  mossling: 1,
  slime: 0.7,
  cinder_imp: 0.7,
  wolf: 0.85,
  lava_hound: 0.9,
  goblin: 0.9,
  skeleton: 0.95,
  wraith: 1.0,
  gale_harpy: 1.05,
  sand_wyrm: 1.3,
  glacier_wisp: 0.85,
  ogre: 1.2,
  chimera: 1.3,
  runic_golem: 1.35,
  magma_golem: 1.4,
  siren: 1.15,
  earth_elemental: 1.35,
  eclipse_herald: 1.45,
  dragon_spawn: 1.5,
  abyss_leviathan: 1.55,
  frost_wyrm: 1.5,
  void_reaper: 1.45,
  magma_colossus: 1.5,
  frost_wyrm_adolescent: 1.15,
  lava_colossus: 1.5,
  frost_bite_wolf: 0.9,
  glacier_sentinel: 1.15,
  rune_titan: 1.5,
  basalt_warden: 1.4,
  duskmoth: 0.9,
  aurora_moth: 0.9,
  rimefang: 1.2,
  starforge_seraph: 1.2,
  frostmaw: 1.35,
  glacier_hydra: 1.45,
  emberwing: 1.0,
  permafrost_golem: 1.4,
  umbral_gryphon: 1.25,
  cinder_wyrm: 1.35,
  frost_lich: 1.15,
  cinder_knight: 1.35,
  tempest_shade: 1.1,
  lava_colossus_alternate: 1.45,
  frost_crystal_entity: 1.15,
}

export function monsterScaleFor(monsterId: MonsterId, charScale: number): number {
  return Math.round((charScale + 2) * MONSTER_VISUAL_SCALE[monsterId])
}

export function getMonsterVisualScale(monsterId: MonsterId, charScale: number): number {
  return monsterScaleFor(monsterId, charScale)
}
