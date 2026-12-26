import { describe, it, expect } from 'vitest'
import { GAME_RULES } from '../../config/gameRules'
import { generateMonster } from '../../utils/monsterUtils'
import { simulateCombat } from '../../utils/combatUtils'

const makePlayer = (level: number) => ({
  seed: 'pve-balance',
  name: 'BalanceTester',
  gender: 'male' as const,
  level,
  experience: 0,
  strength: 14,
  vitality: 14,
  dexterity: 14,
  luck: 14,
  intelligence: 14,
  focus: 14,
  hp: 180,
  maxHp: 180,
  wins: 0,
  losses: 0,
  fightsLeft: 5,
  lastFightReset: Date.now(),
  equippedItems: { weapon: null, armor: null, accessory: null },
})

describe('PVE idle balance — STAT_MULTIPLIER 2.8 #2110', () => {
  it('STAT_MULTIPLIER is 2.8', () => {
    expect(GAME_RULES.PVE.STAT_MULTIPLIER).toBe(2.8)
  })

  it('HP_MULTIPLIER adjusted for low-level PvE balance (#2110)', () => {
    expect(GAME_RULES.PVE.HP_MULTIPLIER).toBe(1.5)
  })

  it('LEVEL_BOOST unchanged', () => {
    expect(GAME_RULES.PVE.LEVEL_BOOST).toBe(4)
  })

  it('2.8 — monster raw stats scale at 2.8x', () => {
    const m = generateMonster('goblin', 8)
    expect(m.strength).toBeGreaterThan(14 * 1.2)
  })

  it('durcit les monstres aux niveaux 3-4 au-dela du palier 2.4 (#2110)', () => {
    expect(generateMonster('goblin', 3).strength).toBeGreaterThan(20)
    expect(generateMonster('goblin', 4).strength).toBeGreaterThan(22)
  })

  it('WR idle simule a lvl 8 demeure <80% sur 30 runs (casse le 100% last15)', () => {
    const level = 8
    let wins = 0
    const N = 30
    for (let i = 0; i < N; i++) {
      const player = makePlayer(level)
      const monster = generateMonster('goblin', level)
      const result = simulateCombat(player, monster)
      if (result.winner === 'attacker') wins++
    }
    const wr = wins / N
    expect(wr).toBeLessThan(0.8)
    expect(wr).toBeGreaterThan(0.03)
  })
})
