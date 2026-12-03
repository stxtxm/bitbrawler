import type { BossId } from './bossAssets'
import type { MonsterId } from './monsterAssets'

export type CompanionId = MonsterId | BossId

export type CompanionPassiveType = 'xpPercent' | 'dodgeFirstHit' | 'postCombatHeal'

export interface CompanionPassive {
  type: CompanionPassiveType
  value: number
}

export interface CompanionDef {
  id: CompanionId
  name: string
  paletteId: string
  maxLevel: number
  xpPerLevel: number
  passives: CompanionPassive[]
}

export const COMPANION_MAX_LEVEL = 50
export const COMPANION_XP_PER_LEVEL = 120

export const COMPANION_DEFS: CompanionDef[] = [
  {
    id: 'goblin',
    name: 'Goblin Scout',
    paletteId: 'goblin',
    maxLevel: COMPANION_MAX_LEVEL,
    xpPerLevel: COMPANION_XP_PER_LEVEL,
    passives: [{ type: 'xpPercent', value: 5 }],
  },
  {
    id: 'slime',
    name: 'Slime Buddy',
    paletteId: 'slime',
    maxLevel: COMPANION_MAX_LEVEL,
    xpPerLevel: COMPANION_XP_PER_LEVEL,
    passives: [{ type: 'postCombatHeal', value: 5 }],
  },
  {
    id: 'skeleton',
    name: 'Skeleton Squire',
    paletteId: 'skeleton',
    maxLevel: COMPANION_MAX_LEVEL,
    xpPerLevel: COMPANION_XP_PER_LEVEL,
    passives: [{ type: 'dodgeFirstHit', value: 5 }],
  },
  {
    id: 'wraith',
    name: 'Wraith Whisper',
    paletteId: 'wraith',
    maxLevel: COMPANION_MAX_LEVEL,
    xpPerLevel: COMPANION_XP_PER_LEVEL,
    passives: [{ type: 'xpPercent', value: 10 }],
  },
  {
    id: 'ogre',
    name: 'Ogre Brute',
    paletteId: 'ogre',
    maxLevel: COMPANION_MAX_LEVEL,
    xpPerLevel: COMPANION_XP_PER_LEVEL,
    passives: [{ type: 'postCombatHeal', value: 10 }],
  },
  {
    id: 'void_titan',
    name: 'Void Echo',
    paletteId: 'void_titan',
    maxLevel: COMPANION_MAX_LEVEL,
    xpPerLevel: COMPANION_XP_PER_LEVEL,
    passives: [{ type: 'xpPercent', value: 15 }],
  },
]

export const COMPANION_BY_ID: Record<string, CompanionDef> = Object.fromEntries(
  COMPANION_DEFS.map((def) => [def.id, def]),
)

export function getCompanionDef(id: string): CompanionDef | undefined {
  return COMPANION_BY_ID[id]
}
