import { describe, expect, it } from 'vitest'
import { COMPANION_DEFS, COMPANION_MAX_LEVEL, getCompanionDef } from '../../data/companions'
import { MONSTER_ASSETS } from '../../data/monsterAssets'
import { BOSS_IDS } from '../../data/bossAssets'

describe('companions data', () => {
  it('defines unique companions with existing palettes', () => {
    const ids = COMPANION_DEFS.map((def) => def.id)
    expect(new Set(ids).size).toBe(ids.length)
    const monsterIds = new Set(MONSTER_ASSETS.map((m) => m.id))
    const bossIds = new Set(BOSS_IDS)
    for (const def of COMPANION_DEFS) {
      expect(monsterIds.has(def.id as never) || bossIds.has(def.id as never)).toBe(true)
      expect(getCompanionDef(def.id)).toEqual(def)
    }
  })

  it('keeps passive bonuses in the 5-15% band and bounded level', () => {
    for (const def of COMPANION_DEFS) {
      expect(def.maxLevel).toBe(COMPANION_MAX_LEVEL)
      expect(def.passives.length).toBe(1)
      for (const passive of def.passives) {
        if (passive.type === 'xpPercent' || passive.type === 'dodgeFirstHit' || passive.type === 'postCombatHeal') {
          expect(passive.value).toBeGreaterThanOrEqual(5)
          expect(passive.value).toBeLessThanOrEqual(15)
        }
      }
    }
  })
})
