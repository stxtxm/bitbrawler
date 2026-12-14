import { describe, it, expect } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useDualXp } from '../../hooks/useDualXp'
import { Character } from '../../types/Character'

const makeCharacter = (overrides?: Partial<Character>): Character => ({
  seed: 'seed',
  name: 'Hero',
  gender: 'male',
  level: 10,
  experience: 1000,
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

describe('useDualXp', () => {
  it('returns null when no character is provided', () => {
    const { result } = renderHook(() => useDualXp(null))
    expect(result.current).toBeNull()
  })

  it('exposes the ledger split and multipliers of the character', () => {
    const { result } = renderHook(() => useDualXp(makeCharacter({ idleTotalXp: 400 })))
    expect(result.current?.snapshot.activeXp).toBe(600)
    expect(result.current?.snapshot.passiveXp).toBe(400)
    expect(result.current?.split.passiveShare).toBe(40)
    expect(result.current?.multipliers.active).toBeGreaterThan(1)
  })
})
