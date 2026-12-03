import { describe, expect, it } from 'vitest'
import {
  applyCompanionIdleXp,
  getCompanionJournalLine,
  getCompanionLevel,
  getCompanionPassiveAtLevel,
  getCompanionXpForLevel,
  getCompanionXpMultiplier,
  isCompanionUnlocked,
  mergeCompanionState,
} from '../../utils/companionUtils'

describe('companionUtils', () => {
  it('computes level progression bounded to 1..50', () => {
    expect(getCompanionLevel(0)).toBe(1)
    expect(getCompanionLevel(119)).toBe(1)
    expect(getCompanionLevel(120)).toBe(2)
    expect(getCompanionXpForLevel(1)).toBe(0)
    expect(getCompanionXpForLevel(2)).toBe(120)
    expect(getCompanionLevel(999999)).toBe(50)
  })

  it('returns a capped XP multiplier and single passive', () => {
    expect(getCompanionXpMultiplier(undefined)).toBe(1)
    expect(getCompanionXpMultiplier({ id: 'goblin', xp: 0 })).toBe(1.05)
    expect(getCompanionXpMultiplier({ id: 'wraith', xp: 0 })).toBe(1.1)
    expect(getCompanionXpMultiplier({ id: 'void_titan', xp: 0 })).toBe(1.15)
    const passive = getCompanionPassiveAtLevel({ id: 'goblin', xp: 500 })
    expect(passive?.type).toBe('xpPercent')
  })

  it('normalizes legacy monster keys for unlock checks', () => {
    expect(isCompanionUnlocked('goblin', { monsterKills: { GOBLIN: 1 } })).toBe(true)
    expect(isCompanionUnlocked('goblin', { monsterEncounters: { goblin: 2 } })).toBe(true)
    expect(isCompanionUnlocked('ogre', { monsterKills: { goblin: 1 } })).toBe(false)
  })

  it('produces return/bored journal lines without combat', () => {
    expect(getCompanionJournalLine({ id: 'goblin' }, '2026-12-02', 0, '2026-12-03')?.kind).toBe('return')
    expect(getCompanionJournalLine({ id: 'goblin' }, '2026-12-03', 0, '2026-12-03')?.kind).toBe('bored')
    expect(getCompanionJournalLine({ id: 'goblin' }, '2026-12-03', 2, '2026-12-03')).toBeNull()
  })

  it('applies idle XP without mutating input', () => {
    const input = { id: 'goblin', xp: 100, level: 1 }
    const next = applyCompanionIdleXp(input, 30)
    expect(input).toEqual({ id: 'goblin', xp: 100, level: 1 })
    expect(next?.xp).toBe(130)
    expect(next?.level).toBe(2)
  })

  it('merges local and server companion state without regressing XP', () => {
    const merged = mergeCompanionState(
      { id: 'goblin', xp: 200, level: 2, pity: 1, journal: [{ day: '2026-12-03', kind: 'bored', text: 'b' }] },
      { id: 'goblin', xp: 260, level: 3, pity: 2, journal: [{ day: '2026-12-02', kind: 'return', text: 'r' }] },
    )
    expect(merged?.xp).toBe(260)
    expect(merged?.level).toBe(3)
    expect(merged?.pity).toBe(2)
    expect(merged?.journal?.length).toBe(2)
  })
})
