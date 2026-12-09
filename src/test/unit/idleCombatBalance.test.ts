import { describe, it, expect } from 'vitest'
import { IDLE_CONFIG } from '../../config/idleConfig'
import { generateMonster } from '../../utils/monsterUtils'
import { simulateCombat } from '../../utils/combatUtils'
import { getHpForVitality } from '../../utils/statUtils'
import type { Character } from '../../types/Character'
import type { MonsterId } from '../../data/monsterAssets'

const REFERENCE_MONSTERS: MonsterId[] = ['goblin', 'ogre', 'wraith', 'slime', 'wolf', 'skeleton']
const REFERENCE_LEVELS = [3, 8, 13, 21]
const RUNS_PER_MATCHUP = 30

function makeReferencePlayer(level: number): Character {
  const stat = 12 + Math.floor(level * 0.8)
  const hp = Math.round(getHpForVitality(stat) * 1.5)
  return {
    seed: 'idle-balance',
    name: 'IdleRef',
    gender: 'male',
    level,
    experience: 0,
    strength: stat,
    vitality: stat,
    dexterity: stat,
    luck: stat,
    intelligence: stat,
    focus: stat,
    hp,
    maxHp: hp,
    wins: 0,
    losses: 0,
    fightsLeft: 5,
    lastFightReset: Date.now(),
    equippedItems: { weapon: null, armor: null, accessory: null },
  } as Character
}

function idleWinRate(powerMult: number, hitPenalty: number): number {
  let wins = 0
  let total = 0
  for (const level of REFERENCE_LEVELS) {
    for (const id of REFERENCE_MONSTERS) {
      for (let i = 0; i < RUNS_PER_MATCHUP; i++) {
        const result = simulateCombat(
          makeReferencePlayer(level),
          generateMonster(id, level, 0, powerMult),
          { seed: `idle-${level}-${id}-${i}`, attackerHitPenalty: hitPenalty },
        )
        if (result.winner === 'attacker') wins++
        total++
      }
    }
  }
  return wins / total
}

describe('idle combat difficulty #1847', () => {
  it('abaisse le win rate de référence vers la cible ~65%', () => {
    const baseline = idleWinRate(1, 0)
    const tuned = idleWinRate(IDLE_CONFIG.COMBAT.MONSTER_POWER_MULT, IDLE_CONFIG.COMBAT.PLAYER_HIT_PENALTY)
    expect(baseline).toBeGreaterThan(IDLE_CONFIG.COMBAT.TARGET_WIN_RATE)
    expect(tuned).toBeLessThan(baseline)
    expect(baseline - tuned).toBeGreaterThan(0.04)
    expect(Math.abs(tuned - IDLE_CONFIG.COMBAT.TARGET_WIN_RATE)).toBeLessThan(0.1)
  })

  it('le malus de touche ne frappe que les attaques du joueur', () => {
    const player = makeReferencePlayer(10)
    const monster = generateMonster('goblin', 10)
    const control = simulateCombat(player, monster, { seed: 'penalty-control' })
    const penalized = simulateCombat(player, monster, { seed: 'penalty-control', attackerHitPenalty: 100 })
    expect(penalized.winner).toBe('defender')
    expect(control.winner).not.toBe('defender')
  })

  it('une pénalité nulle rejoue le combat identique', () => {
    const player = makeReferencePlayer(10)
    const monster = generateMonster('ogre', 10)
    const control = simulateCombat(player, monster, { seed: 'penalty-zero' })
    const zero = simulateCombat(player, monster, { seed: 'penalty-zero', attackerHitPenalty: 0 })
    expect(zero).toEqual(control)
  })
})
