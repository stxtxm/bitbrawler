import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { Character } from '../../types/Character'
import { calculateCombatStats } from '../../utils/combatUtils'
import { createQueryBuilder, characterToSupabaseRow } from '../utils/supabaseMock'

const { mockSupabaseFrom } = vi.hoisted(() => ({
  mockSupabaseFrom: vi.fn(),
}))

vi.mock('../../config/supabase', () => ({
  supabase: { from: mockSupabaseFrom },
}))

async function getMatchDifficultyLabel(matchType: 'balanced' | 'similar' | 'pve') {
  const { getMatchDifficultyLabel: fn } = await import('../../utils/matchmakingUtils')
  return fn(matchType)
}

async function findOpponent(player: Character) {
  const { findOpponent: fo } = await import('../../utils/matchmakingUtils')
  return fo(player)
}

const BASE_CHARACTER: Character = {
  name: 'Player',
  gender: 'male' as const,
  seed: 'player-seed',
  level: 1,
  hp: 100,
  maxHp: 100,
  strength: 10,
  vitality: 10,
  dexterity: 10,
  luck: 10,
  intelligence: 10,
  focus: 10,
  experience: 0,
  wins: 0,
  losses: 0,
  fightsLeft: 5,
  lastFightReset: Date.now(),
  fightHistory: [],
  foughtToday: [],
  statPoints: 0,
  pendingFight: undefined,
  inventory: [],
  lastLootRoll: 0,
  incomingFightHistory: [],
  isBot: false,
  id: 'player-1',
}

function makePlayer(overrides: Partial<Character> = {}): Character {
  return { ...BASE_CHARACTER, ...overrides }
}

function makeRow(character: Character) {
  const row = characterToSupabaseRow(character)
  return {
    ...row,
    level: character.level,
  }
}

describe('getMatchDifficultyLabel', () => {
  it('returns BALANCED MATCH for balanced type', async () => {
    expect(await getMatchDifficultyLabel('balanced')).toBe('BALANCED MATCH')
  })

  it('returns FAIR MATCH for similar type', async () => {
    expect(await getMatchDifficultyLabel('similar')).toBe('FAIR MATCH')
  })

  it('returns MONSTER BATTLE for pve type', async () => {
    expect(await getMatchDifficultyLabel('pve')).toBe('MONSTER BATTLE')
  })

  it('returns MATCH for unknown type', async () => {
    expect(await getMatchDifficultyLabel('unknown' as any)).toBe('MATCH')
  })
})

function totalPower(character: Character): number {
  return calculateCombatStats(character).totalPower
}

describe('findOpponent', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('returns null when no opponents exist', async () => {
    const builder = createQueryBuilder({ data: [] })
    mockSupabaseFrom.mockReturnValue(builder)

    const result = await findOpponent(makePlayer())
    expect(result).toBeNull()
  })

  it('returns null when query errors', async () => {
    const builder = createQueryBuilder({ data: null, error: { message: 'DB error' } })
    mockSupabaseFrom.mockReturnValue(builder)

    const result = await findOpponent(makePlayer())
    expect(result).toBeNull()
  })

  it('returns null when data array is empty', async () => {
    const builder = createQueryBuilder({ data: [] })
    mockSupabaseFrom.mockReturnValue(builder)

    const result = await findOpponent(makePlayer())
    expect(result).toBeNull()
  })

  it('returns match result with opponent at same level', async () => {
    const rows = [makeRow(makePlayer({ id: 'opp-1', name: 'Opponent' }))]
    const builder = createQueryBuilder({ data: rows })
    mockSupabaseFrom.mockReturnValue(builder)

    const player = makePlayer({ level: 5 })
    const result = await findOpponent(player)

    expect(result).not.toBeNull()
    expect(result!.opponent.id).toBe('opp-1')
    expect(['balanced', 'similar']).toContain(result!.matchType)
    expect(result!.candidates).toHaveLength(1)
  })

  it('excludes the player from candidates', async () => {
    const rows = [
      makeRow(makePlayer({ id: 'player-1', name: 'Self' })),
      makeRow(makePlayer({ id: 'opp-1', name: 'Opponent' })),
    ]
    const builder = createQueryBuilder({ data: rows })
    mockSupabaseFrom.mockReturnValue(builder)

    const player = makePlayer({ id: 'player-1' })
    const result = await findOpponent(player)

    expect(result).not.toBeNull()
    expect(result!.opponent.id).toBe('opp-1')
  })

  it('excludes opponents already fought today', async () => {
    const rows = [
      makeRow(makePlayer({ id: 'opp-1', name: 'Already Fought' })),
      makeRow(makePlayer({ id: 'opp-2', name: 'Fresh Opponent' })),
    ]
    const builder = createQueryBuilder({ data: rows })
    mockSupabaseFrom.mockReturnValue(builder)

    const player = makePlayer({ id: 'player-1', foughtToday: ['opp-1'] })
    const result = await findOpponent(player)

    expect(result).not.toBeNull()
    expect(result!.opponent.id).toBe('opp-2')
  })

  it('returns null when all candidates are filtered out', async () => {
    const rows = [makeRow(makePlayer({ id: 'player-1' }))]
    const builder = createQueryBuilder({ data: rows })
    mockSupabaseFrom.mockReturnValue(builder)

    const player = makePlayer({ id: 'player-1' })
    const result = await findOpponent(player)

    expect(result).toBeNull()
  })

  it('returns null when all candidates were fought today', async () => {
    const rows = [
      makeRow(makePlayer({ id: 'opp-1' })),
      makeRow(makePlayer({ id: 'opp-2' })),
    ]
    const builder = createQueryBuilder({ data: rows })
    mockSupabaseFrom.mockReturnValue(builder)

    const player = makePlayer({ id: 'player-1', foughtToday: ['opp-1', 'opp-2'] })
    const result = await findOpponent(player)

    expect(result).toBeNull()
  })

  it('queries characters at the player level', async () => {
    const builder = createQueryBuilder({ data: [makeRow(makePlayer({ id: 'opp-1' }))] })
    mockSupabaseFrom.mockReturnValue(builder)

    const player = makePlayer({ level: 7 })
    await findOpponent(player)

    expect(mockSupabaseFrom).toHaveBeenCalledWith('characters')
  })

  it('sorts candidates by closest combat power', async () => {
    const rows = [
      makeRow(makePlayer({ id: 'opp-weak', strength: 1, level: 3 })),
      makeRow(makePlayer({ id: 'opp-mid', strength: 8, level: 3 })),
      makeRow(makePlayer({ id: 'opp-strong', strength: 15, level: 3 })),
    ]
    const builder = createQueryBuilder({ data: rows })
    mockSupabaseFrom.mockReturnValue(builder)

    const player = makePlayer({ level: 3 })
    const result = await findOpponent(player)

    expect(result).not.toBeNull()
    expect(result!.candidates).toHaveLength(3)
  })

  it('keeps the existing random top-5 draw on push levels', async () => {
    const rows = [
      makeRow(makePlayer({ id: 'opp-1', strength: 1, level: 5 })),
      makeRow(makePlayer({ id: 'opp-2', strength: 10, level: 5 })),
      makeRow(makePlayer({ id: 'opp-3', strength: 20, level: 5 })),
    ]
    mockSupabaseFrom.mockReturnValue(createQueryBuilder({ data: rows }))
    const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0)

    const player = makePlayer({ level: 5 })
    const result = await findOpponent(player)

    expect(randomSpy).toHaveBeenCalled()
    expect(result).not.toBeNull()
    expect(result!.opponent.id).toBe(result!.candidates[0].id)
    const powerDiff = Math.abs(totalPower(result!.opponent) - totalPower(player))
    expect(result!.matchType).toBe(powerDiff <= 5 ? 'balanced' : 'similar')
  })

  it('restricts the draw to weaker opponents on breathe levels', async () => {
    const rows = [
      makeRow(makePlayer({ id: 'opp-weak', strength: 2, level: 4 })),
      makeRow(makePlayer({ id: 'opp-strong-1', strength: 25, level: 4 })),
      makeRow(makePlayer({ id: 'opp-strong-2', strength: 40, level: 4 })),
    ]
    mockSupabaseFrom.mockReturnValue(createQueryBuilder({ data: rows }))

    const player = makePlayer({ level: 4, strength: 10 })
    const playerPower = totalPower(player)
    const result = await findOpponent(player)

    expect(result).not.toBeNull()
    expect(result!.opponent.id).toBe('opp-weak')
    expect(totalPower(result!.opponent)).toBeLessThanOrEqual(playerPower)
    expect(result!.candidates).toHaveLength(3)
  })

  it('falls back to the weakest available opponent when none is weaker', async () => {
    const rows = [
      makeRow(makePlayer({ id: 'strongest', strength: 60, level: 4 })),
      makeRow(makePlayer({ id: 'least-strong', strength: 20, level: 4 })),
      makeRow(makePlayer({ id: 'strong', strength: 40, level: 4 })),
    ]
    mockSupabaseFrom.mockReturnValue(createQueryBuilder({ data: rows }))

    const player = makePlayer({ level: 4, strength: 1 })
    const result = await findOpponent(player)

    expect(result).not.toBeNull()
    expect(result!.opponent.id).toBe('least-strong')
  })

  it('draws deterministically on breathe levels without Math.random', async () => {
    const rows = [
      makeRow(makePlayer({ id: 'opp-a', strength: 1, level: 4 })),
      makeRow(makePlayer({ id: 'opp-b', strength: 8, level: 4 })),
      makeRow(makePlayer({ id: 'opp-c', strength: 12, level: 4 })),
      makeRow(makePlayer({ id: 'opp-d', strength: 30, level: 4 })),
    ]
    mockSupabaseFrom.mockReturnValue(createQueryBuilder({ data: rows }))
    const randomSpy = vi.spyOn(Math, 'random')

    const player = makePlayer({ level: 4 })
    const first = await findOpponent(player)
    const second = await findOpponent(player)

    expect(first).not.toBeNull()
    expect(second).not.toBeNull()
    expect(second!.opponent.id).toBe(first!.opponent.id)
    expect(randomSpy).not.toHaveBeenCalled()
  })

  it('returns the only candidate on a breathe level', async () => {
    const rows = [makeRow(makePlayer({ id: 'solo', level: 4 }))]
    mockSupabaseFrom.mockReturnValue(createQueryBuilder({ data: rows }))

    const result = await findOpponent(makePlayer({ level: 4 }))

    expect(result).not.toBeNull()
    expect(result!.opponent.id).toBe('solo')
  })

  it('returns null on a breathe level when no opponents exist', async () => {
    mockSupabaseFrom.mockReturnValue(createQueryBuilder({ data: [] }))

    const result = await findOpponent(makePlayer({ level: 4 }))

    expect(result).toBeNull()
  })

  it('returns null on a breathe level when the query errors', async () => {
    mockSupabaseFrom.mockReturnValue(
      createQueryBuilder({ data: null, error: { message: 'DB error' } }),
    )

    const result = await findOpponent(makePlayer({ level: 4 }))

    expect(result).toBeNull()
  })
})
