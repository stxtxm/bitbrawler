import { describe, expect, it } from 'vitest'
import { applyIdleBoostMultiplierServer, getBoostMult } from '../../../api/idle-processor'

describe('idle-processor boost mirror', () => {
  it('applies active boost multiplier', () => {
    const char = {
      level: 10,
      hp: 100,
      maxHp: 100,
      strength: 10,
      vitality: 10,
      dexterity: 10,
      luck: 10,
      intelligence: 10,
      focus: 10,
      experience: 0,
      statPoints: 0,
      idle_boost_until: Date.parse('2026-09-14T12:00:00Z'),
      idle_boost_mult: 2,
    }
    expect(getBoostMult(char as any, Date.parse('2026-09-14T10:00:00Z'))).toBe(2)
    expect(applyIdleBoostMultiplierServer(100, char as any, Date.parse('2026-09-14T10:00:00Z'))).toBe(200)
  })

  it('does not apply expired boost', () => {
    const char = {
      level: 10,
      hp: 100,
      maxHp: 100,
      strength: 10,
      vitality: 10,
      dexterity: 10,
      luck: 10,
      intelligence: 10,
      focus: 10,
      experience: 0,
      statPoints: 0,
      idle_boost_until: Date.parse('2026-09-14T09:00:00Z'),
      idle_boost_mult: 3,
    }
    expect(getBoostMult(char as any, Date.parse('2026-09-14T10:00:00Z'))).toBe(1)
    expect(applyIdleBoostMultiplierServer(100, char as any, Date.parse('2026-09-14T10:00:00Z'))).toBe(100)
  })

  it('defaults to no boost when fields are missing', () => {
    const char = {
      level: 10,
      hp: 100,
      maxHp: 100,
      strength: 10,
      vitality: 10,
      dexterity: 10,
      luck: 10,
      intelligence: 10,
      focus: 10,
      experience: 0,
      statPoints: 0,
    }
    expect(getBoostMult(char as any, Date.parse('2026-09-14T10:00:00Z'))).toBe(1)
    expect(applyIdleBoostMultiplierServer(100, char as any, Date.parse('2026-09-14T10:00:00Z'))).toBe(100)
  })
})
