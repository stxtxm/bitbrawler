import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useIdleCombat } from '../../hooks/useIdleCombat'
import { Character, FightHistory } from '../../types/Character'
import { calculateIdleXp } from '../../utils/idleXpUtils'

const { generateMock, simMock } = vi.hoisted(() => ({
  generateMock: vi.fn(),
  simMock: vi.fn(),
}))

vi.mock('../../utils/monsterUtils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../utils/monsterUtils')>()
  return {
    ...actual,
    generateMonsterForPlayer: (...args: unknown[]) => generateMock(...args),
    getReferenceMonster: () => ({
      level: 10, seed: 'reference', name: 'Reference', gender: 'male',
      experience: 0, strength: 10, vitality: 10, dexterity: 10, luck: 10,
      intelligence: 10, focus: 10, hp: 100, maxHp: 100, wins: 0, losses: 0,
      fightsLeft: 0, lastFightReset: 0,
      equippedItems: { weapon: null, armor: null, accessory: null },
    }),
  }
})

vi.mock('../../utils/combatUtils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../utils/combatUtils')>()
  return {
    ...actual,
    simulateCombat: (...args: unknown[]) => simMock(...args),
  }
})

vi.mock('../../utils/idleEfficiencyUtils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../utils/idleEfficiencyUtils')>()
  return {
    ...actual,
    computeEfficiency: () => ({
      powerRatio: 1,
      efficiency: 1,
      effectiveInterval: 12000,
      xpBonusMultiplier: 1,
    }),
  }
})

vi.mock('../../data/liveOps', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../data/liveOps')>()
  return { ...actual, isBurstActive: () => false }
})

vi.mock('../../utils/biomeSurge', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../utils/biomeSurge')>()
  return { ...actual, getSurgeEssenceMultiplier: () => 1 }
})

const NOW = new Date('2026-12-14T12:00:00Z').getTime()

const makeCharacter = (fightHistory: FightHistory[] = []): Character => ({
  id: 'hero-id',
  seed: 'hero-seed',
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
  lastFightReset: NOW,
  lastActive: NOW,
  equippedItems: { weapon: null, armor: null, accessory: null },
  fightHistory,
})

const fight = (won: boolean, xpGained: number, date = '2026-12-14T11:00:00Z'): FightHistory => ({
  date: new Date(date).getTime(),
  opponentName: 'Adversaire',
  won,
  xpGained,
})

describe('intégration Dual XP — useIdleCombat', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    generateMock.mockReset()
    simMock.mockReset()
    generateMock.mockImplementation(() => ({
      character: {
        seed: 'goblin', name: 'Goblin', gender: 'male', experience: 0,
        level: 1, strength: 1, vitality: 1, dexterity: 1, luck: 1,
        intelligence: 1, focus: 1, hp: 10, maxHp: 10, wins: 0, losses: 0,
        fightsLeft: 0, lastFightReset: 0,
        equippedItems: { weapon: null, armor: null, accessory: null },
      },
      def: { id: 'GOBLIN', name: 'Goblin' },
    }))
    simMock.mockImplementation((attacker: Character) => ({
      winner: 'attacker',
      timeline: [{ attackerHp: (attacker.hp ?? 100) - 1, defenderHp: 0 }],
    }))
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  function firstFightXp(fightHistory: FightHistory[] = []): number {
    const { result } = renderHook(() =>
      useIdleCombat({
        character: makeCharacter(fightHistory),
        isPaused: false,
        onCharacterUpdate: vi.fn(),
      }),
    )
    act(() => {
      vi.advanceTimersByTime(3100)
    })
    expect(result.current.combatLog.length).toBe(1)
    return result.current.combatLog[0].xpGained
  }

  it('crédite l XP passive dual sans combats actifs récents', () => {
    const expected = Math.floor(calculateIdleXp(true, 10) * 0.3)
    expect(firstFightXp()).toBe(expected)
  })

  it('booste l XP passive via les combats actifs récents', () => {
    const baseline = Math.floor(calculateIdleXp(true, 10) * 0.3)
    const xp = firstFightXp([
      fight(true, 0),
      fight(true, 0),
      fight(true, 0),
    ])
    expect(xp).toBeGreaterThan(baseline)
  })

  it('applique le plafond de ratio face à une XP active faible', () => {
    const xp = firstFightXp([fight(true, 2)])
    expect(xp).toBeLessThanOrEqual(4)
  })

  it('estime le XP par minute avec la même règle passive', () => {
    const { result } = renderHook(() =>
      useIdleCombat({
        character: makeCharacter(),
        isPaused: false,
        onCharacterUpdate: vi.fn(),
      }),
    )
    const expected = Math.round(Math.floor(calculateIdleXp(true, 10) * 0.3) * 5)
    expect(result.current.efficiencyData?.xpPerMinute).toBe(expected)
  })
})
