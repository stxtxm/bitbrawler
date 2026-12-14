import { describe, it, expect } from 'vitest'
import { Character } from '../../types/Character'
import { DUAL_XP_CONFIG } from '../../config/dualXpConfig'
import {
  applyActiveXpMultiplier,
  applyPassiveXpMultiplier,
  countActiveWinStreak,
  formatDualXpSplit,
  getDualXpForCharacter,
  getDualXpMultipliers,
  getDualXpSnapshot,
  getPassiveXpMultiplierFromLedger,
} from '../../utils/dualXpUtils'

const makeCharacter = (overrides?: Partial<Character>): Character => ({
  seed: 'seed',
  name: 'Hero',
  gender: 'male',
  level: 10,
  experience: 0,
  strength: 10,
  vitality: 10,
  dexterity: 10,
  luck: 10,
  intelligence: 10,
  focus: 10,
  hp: 100,
  maxHp: 100,
  wins: 0,
  losses: 0,
  fightsLeft: 5,
  lastFightReset: 0,
  fightHistory: [],
  ...overrides,
})

const win = (offset = 0) => ({ date: 1000 - offset, opponentName: 'Foe', won: true })
const loss = (offset = 0) => ({ date: 1000 - offset, opponentName: 'Foe', won: false })

describe('dual XP snapshot', () => {
  it('splits lifetime XP into active and passive ledgers', () => {
    const snapshot = getDualXpSnapshot(makeCharacter({ experience: 1000, idleTotalXp: 400 }))
    expect(snapshot.activeXp).toBe(600)
    expect(snapshot.passiveXp).toBe(400)
    expect(snapshot.passiveRatio).toBeCloseTo(400 / 600)
  })

  it('never reports a negative active ledger when idle XP exceeds experience', () => {
    const snapshot = getDualXpSnapshot(makeCharacter({ experience: 300, idleTotalXp: 900 }))
    expect(snapshot.activeXp).toBe(0)
    expect(snapshot.passiveXp).toBe(900)
    expect(snapshot.passiveRatio).toBe(Infinity)
  })

  it('returns a zero ratio when nothing has been earned yet', () => {
    const snapshot = getDualXpSnapshot(makeCharacter())
    expect(snapshot.passiveRatio).toBe(0)
  })

  it('counts the leading win streak from the most recent fights', () => {
    const history = [win(0), win(1), win(2), loss(3), win(4)]
    expect(countActiveWinStreak(history)).toBe(3)
  })

  it('caps the counted streak to the configured window', () => {
    const history = Array.from({ length: 10 }, (_, i) => win(i))
    expect(countActiveWinStreak(history)).toBe(DUAL_XP_CONFIG.STREAK_WINDOW)
  })
})

describe('dual XP multipliers', () => {
  it('keeps both channels neutral without any ledger', () => {
    const multipliers = getDualXpMultipliers(getDualXpSnapshot(makeCharacter()))
    expect(multipliers.active).toBe(1)
    expect(multipliers.passive).toBe(1)
    expect(multipliers.passiveCapFactor).toBe(1)
    expect(multipliers.synergyBonus).toBe(0)
    expect(multipliers.streakBonus).toBe(0)
  })

  it('does not cap passive XP while the ledger stays under the ratio', () => {
    const snapshot = getDualXpSnapshot(makeCharacter({ experience: 2000, idleTotalXp: 500 }))
    const multipliers = getDualXpMultipliers(snapshot)
    expect(multipliers.passiveCapFactor).toBe(1)
    expect(multipliers.passive).toBe(1)
  })

  it('soft-caps passive XP when the passive ledger dominates', () => {
    const snapshot = getDualXpSnapshot(makeCharacter({ experience: 2000, idleTotalXp: 8000 }))
    const multipliers = getDualXpMultipliers(snapshot)
    const allowed = DUAL_XP_CONFIG.MAX_PASSIVE_RATIO * (snapshot.activeXp + DUAL_XP_CONFIG.PASSIVE_GRACE_XP)
    expect(multipliers.passiveCapFactor).toBeCloseTo(allowed / snapshot.passiveXp)
    expect(multipliers.passiveCapFactor).toBeLessThan(1)
  })

  it('never lets the passive cap fall below the configured floor', () => {
    const snapshot = getDualXpSnapshot(makeCharacter({ experience: 1_000_000, idleTotalXp: 90_000_000 }))
    const multipliers = getDualXpMultipliers(snapshot)
    expect(multipliers.passiveCapFactor).toBe(DUAL_XP_CONFIG.PASSIVE_CAP_FLOOR)
  })

  it('grants a synergy bonus to active XP proportional to the passive share', () => {
    const snapshot = getDualXpSnapshot(makeCharacter({ experience: 10_000, idleTotalXp: 9000 }))
    const multipliers = getDualXpMultipliers(snapshot)
    expect(multipliers.synergyBonus).toBeCloseTo(DUAL_XP_CONFIG.SYNERGY_BONUS * 0.9)
    expect(multipliers.active).toBeCloseTo(1 + DUAL_XP_CONFIG.SYNERGY_BONUS * 0.9)
  })

  it('turns an active win streak into a passive bonus, capped', () => {
    const three = getDualXpSnapshot(makeCharacter({ fightHistory: [win(0), win(1), win(2)] }))
    expect(getDualXpMultipliers(three).streakBonus).toBeCloseTo(0.3)

    const many = getDualXpSnapshot(makeCharacter({ fightHistory: Array.from({ length: 8 }, (_, i) => win(i)) }))
    expect(getDualXpMultipliers(many).streakBonus).toBe(DUAL_XP_CONFIG.STREAK_BONUS_CAP)
  })

  it('combines the passive cap with the streak bonus', () => {
    const snapshot = getDualXpSnapshot(makeCharacter({
      experience: 1000,
      idleTotalXp: 100_000,
      fightHistory: [win(0), win(1)],
    }))
    const multipliers = getDualXpMultipliers(snapshot)
    expect(multipliers.passive).toBeCloseTo(
      multipliers.passiveCapFactor * (1 + DUAL_XP_CONFIG.STREAK_BONUS_PER_WIN * 2),
    )
  })

  it('matches the ledger helper used by the idle server', () => {
    for (const [active, passive, streak] of [
      [0, 0, 0],
      [1000, 500, 0],
      [1000, 10_000, 2],
      [50, 500_000, 5],
    ]) {
      const snapshot = { activeXp: active, passiveXp: passive, passiveRatio: 0, activeStreak: streak }
      expect(getPassiveXpMultiplierFromLedger(active, passive, streak)).toBe(
        getDualXpMultipliers(snapshot).passive,
      )
    }
  })
})

describe('dual XP application', () => {
  it('floors active gains after the multiplier', () => {
    const multipliers = { active: 1.2, passive: 1, passiveCapFactor: 1, synergyBonus: 0.2, streakBonus: 0 }
    expect(applyActiveXpMultiplier(100, multipliers)).toBe(120)
    expect(applyActiveXpMultiplier(101, multipliers)).toBe(121)
  })

  it('floors passive gains after the multiplier', () => {
    const multipliers = { active: 1, passive: 0.35, passiveCapFactor: 0.35, synergyBonus: 0, streakBonus: 0 }
    expect(applyPassiveXpMultiplier(100, multipliers)).toBe(35)
    expect(applyPassiveXpMultiplier(0, multipliers)).toBe(0)
  })

  it('never returns a negative gain', () => {
    const multipliers = { active: 0, passive: 0, passiveCapFactor: 0, synergyBonus: 0, streakBonus: 0 }
    expect(applyActiveXpMultiplier(-10, multipliers)).toBe(0)
    expect(applyPassiveXpMultiplier(-10, multipliers)).toBe(0)
  })
})

describe('dual XP display', () => {
  it('formats both ledgers and the passive share', () => {
    const split = formatDualXpSplit(getDualXpSnapshot(makeCharacter({ experience: 10_000, idleTotalXp: 9000 })))
    expect(split.active).toBe('1,000')
    expect(split.passive).toBe('9,000')
    expect(split.passiveShare).toBe(90)
  })

  it('exposes the split through the character helper', () => {
    const result = getDualXpForCharacter(makeCharacter({ experience: 500, idleTotalXp: 500 }))
    expect(result.snapshot.activeXp).toBe(0)
    expect(result.snapshot.passiveXp).toBe(500)
    expect(result.split.passiveShare).toBe(100)
  })
})
