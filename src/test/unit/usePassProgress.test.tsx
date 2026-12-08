import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { usePassProgress } from '../../hooks/usePassProgress'
import { clearPassProgress, savePassProgress } from '../../utils/passStorage'
import { resetStoredPassProgress } from '../../hooks/usePassProgress'
import { SEASONAL_PASS_TIERS } from '../../data/seasonalPass'
import { computeMissionXp, resolveSeasonMissions } from '../../data/passMissions'
import { clearMissionEvents, getSeasonId, recordMissionEvent } from '../../utils/passMissionEvents'
import { clearMissionRewards } from '../../utils/passMissionRewards'

const mockCharacter = {
  id: 'char-test',
  seed: 'seed-test',
  name: 'Hero',
  gender: 'male' as const,
  level: 5,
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
  lastFightReset: Date.now(),
  inventory: [],
  essence: 0,
  itemUpgrades: {},
  achievementCosmetics: [] as string[],
}

const gameMocks = vi.hoisted(() => ({
  addEssence: vi.fn(),
  setCharacter: vi.fn(),
}))

vi.mock('../../context/GameContext', () => ({
  useGame: vi.fn(() => ({
    activeCharacter: mockCharacter,
    addEssence: gameMocks.addEssence,
    setCharacter: gameMocks.setCharacter,
  })),
}))

const SEASON = '2026-09'

describe('usePassProgress hook', () => {
  beforeEach(() => {
    clearPassProgress()
    localStorage.clear()
    resetStoredPassProgress('char-test')
    gameMocks.addEssence.mockReset()
    gameMocks.setCharacter.mockReset()
    mockCharacter.achievementCosmetics = []
  })

  it('starts with 0 xp and tier 0', () => {
    const { result } = renderHook(() => usePassProgress({ seasonId: SEASON }))
    expect(result.current.passXp).toBe(0)
    expect(result.current.currentTier).toBe(0)
    expect(result.current.progressPct).toBe(0)
    expect(result.current.claimed).toEqual([])
  })

  it('addPassXp increments xp and updates tier', () => {
    const { result } = renderHook(() => usePassProgress({ seasonId: SEASON }))
    act(() => {
      result.current.addPassXp(100)
    })
    expect(result.current.passXp).toBe(100)
    expect(result.current.currentTier).toBe(SEASONAL_PASS_TIERS.filter(t => t.xpRequired <= 100).length)
  })

  it('addPassXp accumulates and progresses through tiers', () => {
    const { result } = renderHook(() => usePassProgress({ seasonId: SEASON }))
    const tier5Xp = SEASONAL_PASS_TIERS[4].xpRequired
    act(() => {
      result.current.addPassXp(tier5Xp)
    })
    expect(result.current.currentTier).toBe(5)
    expect(result.current.progressPct).toBeGreaterThan(0)
  })

  it('progressPct reflects xp proportion', () => {
    const { result } = renderHook(() => usePassProgress({ seasonId: SEASON }))
    act(() => {
      result.current.addPassXp(result.current.maxXp)
    })
    expect(result.current.progressPct).toBe(100)
  })

  it('claimTier succeeds when tier unlocked', () => {
    const { result } = renderHook(() => usePassProgress({ seasonId: SEASON }))
    act(() => {
      result.current.addPassXp(SEASONAL_PASS_TIERS[0].xpRequired)
    })
    let claimed = false
    act(() => {
      claimed = result.current.claimTier(1)
    })
    expect(claimed).toBe(true)
    expect(result.current.claimed).toContain(1)
    expect(result.current.isClaimed(1)).toBe(true)
  })

  it('claimTier fails when tier not unlocked', () => {
    const { result } = renderHook(() => usePassProgress({ seasonId: SEASON }))
    let claimed = true
    act(() => {
      claimed = result.current.claimTier(5)
    })
    expect(claimed).toBe(false)
    expect(result.current.claimed).not.toContain(5)
  })

  it('claimTier fails when already claimed', () => {
    const { result } = renderHook(() => usePassProgress({ seasonId: SEASON }))
    act(() => {
      result.current.addPassXp(SEASONAL_PASS_TIERS[0].xpRequired)
    })
    act(() => {
      result.current.claimTier(1)
    })
    let second = true
    act(() => {
      second = result.current.claimTier(1)
    })
    expect(second).toBe(false)
  })

  it('canClaim returns false for locked or claimed tiers', () => {
    const { result } = renderHook(() => usePassProgress({ seasonId: SEASON }))
    expect(result.current.canClaim(1)).toBe(false)
    act(() => {
      result.current.addPassXp(SEASONAL_PASS_TIERS[0].xpRequired)
    })
    expect(result.current.canClaim(1)).toBe(true)
    act(() => {
      result.current.claimTier(1)
    })
    expect(result.current.canClaim(1)).toBe(false)
  })

  it('persists to localStorage and reloads', () => {
    const { result } = renderHook(() => usePassProgress({ seasonId: SEASON }))
    act(() => {
      result.current.addPassXp(250)
      result.current.claimTier(1)
    })
    const { result: result2 } = renderHook(() => usePassProgress({ seasonId: SEASON }))
    expect(result2.current.passXp).toBe(250)
    expect(result2.current.claimed).toContain(1)
  })

  it('resetProgress clears xp and claimed', () => {
    const { result } = renderHook(() => usePassProgress({ seasonId: SEASON }))
    act(() => {
      result.current.addPassXp(500)
      result.current.claimTier(1)
    })
    act(() => {
      result.current.resetProgress()
    })
    expect(result.current.passXp).toBe(0)
    expect(result.current.claimed).toEqual([])
    expect(result.current.currentTier).toBe(0)
  })

  it('ignores negative addPassXp', () => {
    const { result } = renderHook(() => usePassProgress({ seasonId: SEASON }))
    act(() => {
      result.current.addPassXp(-100)
    })
    expect(result.current.passXp).toBe(0)
  })

  it('exposes correct maxXp and maxTier', () => {
    const { result } = renderHook(() => usePassProgress({ seasonId: SEASON }))
    expect(result.current.maxXp).toBe(SEASONAL_PASS_TIERS[SEASONAL_PASS_TIERS.length - 1].xpRequired)
    expect(result.current.maxTier).toBe(30)
    expect(result.current.tiers).toHaveLength(30)
  })

  it('xpToNext and nextTierXp computed correctly at 0', () => {
    const { result } = renderHook(() => usePassProgress({ seasonId: SEASON }))
    expect(result.current.nextTierXp).toBe(SEASONAL_PASS_TIERS[0].xpRequired)
    expect(result.current.xpToNext).toBe(SEASONAL_PASS_TIERS[0].xpRequired)
  })

  it('nextTierXp is null at max', () => {
    const { result } = renderHook(() => usePassProgress({ seasonId: SEASON }))
    act(() => {
      result.current.addPassXp(result.current.maxXp)
    })
    expect(result.current.nextTierXp).toBeNull()
    expect(result.current.xpToNext).toBe(0)
  })
})

describe('usePassProgress reward credit', () => {
  beforeEach(() => {
    clearPassProgress()
    localStorage.clear()
    resetStoredPassProgress('char-test')
    gameMocks.addEssence.mockReset()
    gameMocks.setCharacter.mockReset()
    mockCharacter.achievementCosmetics = []
  })

  it('credits the essence reward exactly once per tier', async () => {
    const { result } = renderHook(() => usePassProgress({ seasonId: SEASON }))
    act(() => {
      result.current.addPassXp(SEASONAL_PASS_TIERS[0].xpRequired)
    })
    let first = false
    act(() => {
      first = result.current.claimTier(1)
    })
    expect(first).toBe(true)
    await waitFor(() => expect(gameMocks.addEssence).toHaveBeenCalledWith(5))

    let second = true
    act(() => {
      second = result.current.claimTier(1)
    })
    expect(second).toBe(false)
    expect(gameMocks.addEssence).toHaveBeenCalledTimes(1)
  })

  it('does not credit essence for a non-essence tier but records a cosmetic marker', async () => {
    const { result } = renderHook(() => usePassProgress({ seasonId: SEASON }))
    const tier3 = SEASONAL_PASS_TIERS[2]
    act(() => {
      result.current.addPassXp(tier3.xpRequired)
    })
    act(() => {
      result.current.claimTier(3)
    })
    await waitFor(() => expect(gameMocks.setCharacter).toHaveBeenCalledTimes(1))
    expect(gameMocks.addEssence).not.toHaveBeenCalled()
    const updated = gameMocks.setCharacter.mock.calls[0][0] as { achievementCosmetics?: string[] }
    expect(updated.achievementCosmetics?.some(marker => marker.includes('tier_3'))).toBe(true)
  })

  it('never grants stats when claiming', async () => {
    const { result } = renderHook(() => usePassProgress({ seasonId: SEASON }))
    act(() => {
      result.current.addPassXp(SEASONAL_PASS_TIERS[0].xpRequired)
    })
    act(() => {
      result.current.claimTier(1)
    })
    await waitFor(() => expect(gameMocks.addEssence).toHaveBeenCalled())
    expect(mockCharacter.strength).toBe(10)
    expect(mockCharacter.vitality).toBe(10)
    expect(gameMocks.setCharacter).not.toHaveBeenCalled()
  })

  it('claimReward credits the legacy reward once', async () => {
    const { result } = renderHook(() => usePassProgress())
    act(() => {
      result.current.addXp(100)
    })
    let first = false
    act(() => {
      first = result.current.claimReward(1)
    })
    expect(first).toBe(true)
    await waitFor(() => expect(gameMocks.addEssence).toHaveBeenCalledWith(5))

    let second = true
    act(() => {
      second = result.current.claimReward(1)
    })
    expect(second).toBe(false)
    expect(gameMocks.addEssence).toHaveBeenCalledTimes(1)
  })

  it('does not double-credit a tier claimed progressively then through the legacy path', async () => {
    const { result } = renderHook(() => usePassProgress({ seasonId: SEASON }))
    act(() => {
      result.current.addPassXp(SEASONAL_PASS_TIERS[0].xpRequired)
    })
    act(() => {
      result.current.claimTier(1)
    })
    await waitFor(() => expect(gameMocks.addEssence).toHaveBeenCalledTimes(1))

    let legacy = true
    act(() => {
      legacy = result.current.claimReward(1)
    })
    expect(legacy).toBe(false)
    expect(gameMocks.addEssence).toHaveBeenCalledTimes(1)
  })

  it('does not double-credit a tier claimed through the legacy path then progressively', async () => {
    const { result } = renderHook(() => usePassProgress({ seasonId: SEASON }))
    act(() => {
      result.current.addPassXp(SEASONAL_PASS_TIERS[0].xpRequired)
    })
    act(() => {
      result.current.claimReward(1)
    })
    await waitFor(() => expect(gameMocks.addEssence).toHaveBeenCalledTimes(1))

    let progressive = true
    act(() => {
      progressive = result.current.claimTier(1)
    })
    expect(progressive).toBe(false)
    expect(gameMocks.addEssence).toHaveBeenCalledTimes(1)
  })

  it('keeps claimed sorted and deduped after claims and reload', () => {
    const { result } = renderHook(() => usePassProgress({ seasonId: SEASON }))
    act(() => {
      result.current.addPassXp(SEASONAL_PASS_TIERS[4].xpRequired)
    })
    act(() => {
      result.current.claimTier(3)
      result.current.claimTier(1)
      result.current.claimTier(3)
      result.current.claimTier(2)
    })
    expect(result.current.claimed).toEqual([1, 2, 3])

    const { result: reloaded } = renderHook(() => usePassProgress({ seasonId: SEASON }))
    expect(reloaded.current.claimed).toEqual([1, 2, 3])
  })
})

describe('usePassProgress missions', () => {
  beforeEach(() => {
    clearPassProgress()
    localStorage.clear()
    resetStoredPassProgress('char-test')
    gameMocks.addEssence.mockReset()
    gameMocks.setCharacter.mockReset()
  })

  const makeMissions = () => ({
    getMissionsForSeason: vi.fn(() => [
      { kind: 'fight', target: 5 },
      { kind: 'salvage', target: 3 },
    ]),
    computeMissionXp: vi.fn((kind: string, count: number) => (kind === 'fight' ? count * 10 : count * 5)),
  })

  it('feeds mission XP into the pass track', () => {
    const missions = makeMissions()
    const { result } = renderHook(() => usePassProgress({ seasonId: SEASON, missions }))
    let gained = 0
    act(() => {
      gained = result.current.addMissionXp('fight', 3)
    })
    expect(gained).toBe(30)
    expect(result.current.passXp).toBe(30)
    expect(missions.getMissionsForSeason).toHaveBeenCalledWith(SEASON)
    expect(missions.computeMissionXp).toHaveBeenCalledWith('fight', 3)
  })

  it('bounds the mission count to the seasonal target', () => {
    const missions = makeMissions()
    const { result } = renderHook(() => usePassProgress({ seasonId: SEASON, missions }))
    act(() => {
      result.current.addMissionXp('fight', 99)
    })
    expect(missions.computeMissionXp).toHaveBeenCalledWith('fight', 5)
  })

  it('ignores unknown missions and non-positive counts', () => {
    const missions = makeMissions()
    const { result } = renderHook(() => usePassProgress({ seasonId: SEASON, missions }))
    let unknown = -1
    let negative = -1
    act(() => {
      unknown = result.current.addMissionXp('unknown', 2)
      negative = result.current.addMissionXp('fight', -2)
    })
    expect(unknown).toBe(0)
    expect(negative).toBe(0)
    expect(result.current.passXp).toBe(0)
  })

  it('does nothing when no mission source is provided', () => {
    const { result } = renderHook(() => usePassProgress({ seasonId: SEASON }))
    let gained = -1
    act(() => {
      gained = result.current.addMissionXp('fight', 2)
    })
    expect(gained).toBe(0)
    expect(result.current.passXp).toBe(0)
  })
})

describe('usePassProgress mission views', () => {
  const source = () => ({
    getMissionsForSeason: vi.fn(() => [
      { id: 'm-fight', kind: 'fight', target: 5, label: '5 combats' },
      { id: 'm-salvage', kind: 'salvage', target: 3, label: '3 salvages' },
    ]),
    computeMissionXp: vi.fn((kind: string, count: number) => (kind === 'fight' ? count * 25 : count * 15)),
  })

  beforeEach(() => {
    clearPassProgress()
    localStorage.clear()
    resetStoredPassProgress('char-test')
    clearMissionEvents()
    clearMissionRewards()
    gameMocks.addEssence.mockReset()
    gameMocks.setCharacter.mockReset()
  })

  it('exposes no mission views without a mission source', () => {
    const { result } = renderHook(() => usePassProgress({ seasonId: SEASON }))
    expect(result.current.missions).toEqual([])
  })

  it('derives mission progress from recorded events', () => {
    recordMissionEvent('fight', 'S01', 'char-test')
    recordMissionEvent('fight', 'S01', 'char-test')
    recordMissionEvent('fight', 'S01', 'char-test')
    recordMissionEvent('salvage', 'S01', 'char-test')
    const { result } = renderHook(() =>
      usePassProgress({ seasonId: SEASON, missions: source(), missionSeasonId: 'S01' }),
    )
    const fight = result.current.missions.find(v => v.id === 'm-fight')
    const salvage = result.current.missions.find(v => v.id === 'm-salvage')
    expect(fight).toMatchObject({ progress: 3, target: 5, complete: false })
    expect(salvage).toMatchObject({ progress: 1, target: 3, complete: false })
  })

  it('caps progress at the target and marks completed missions', () => {
    for (let i = 0; i < 9; i++) recordMissionEvent('salvage', 'S01', 'char-test')
    const { result } = renderHook(() =>
      usePassProgress({ seasonId: SEASON, missions: source(), missionSeasonId: 'S01' }),
    )
    const salvage = result.current.missions.find(v => v.id === 'm-salvage')
    expect(salvage).toMatchObject({ progress: 3, target: 3, complete: true })
  })

  it('ignores events from another season or character', () => {
    recordMissionEvent('fight', 'S02', 'char-test')
    recordMissionEvent('fight', 'S01', 'other-char')
    const { result } = renderHook(() =>
      usePassProgress({ seasonId: SEASON, missions: source(), missionSeasonId: 'S01' }),
    )
    expect(result.current.missions.find(v => v.id === 'm-fight')?.progress).toBe(0)
  })

  it('credits completed missions when the pass view opens', () => {
    const fightMissions = resolveSeasonMissions(SEASON).filter(m => m.kind === 'fight')
    const fightCount = Math.max(...fightMissions.map(m => m.target))
    const expectedXp = fightMissions.reduce((sum, m) => sum + computeMissionXp('fight', m.target), 0)
    for (let i = 0; i < fightCount; i++) recordMissionEvent('fight', getSeasonId(), 'char-test')
    const { result } = renderHook(() =>
      usePassProgress({ seasonId: SEASON, missions: source() }),
    )
    expect(result.current.passXp).toBe(expectedXp)
  })
})

describe('usePassProgress premium track', () => {
  beforeEach(() => {
    clearPassProgress()
    localStorage.clear()
    resetStoredPassProgress('char-test')
    gameMocks.addEssence.mockReset()
    gameMocks.setCharacter.mockReset()
  })

  it('is locked by default and only exposes cosmetic rewards', () => {
    const { result } = renderHook(() => usePassProgress({ seasonId: SEASON }))
    expect(result.current.premium).toBe(false)
    expect(result.current.premiumClaimed).toEqual([])
    expect(result.current.premiumRewards.length).toBeGreaterThan(0)
    const cosmetics = new Set(['skin', 'palette', 'frame', 'cosmetic_frag'])
    expect(result.current.premiumRewards.every(r => cosmetics.has(r.type))).toBe(true)
  })

  it('reflects the stored premium flag', () => {
    savePassProgress(SEASON, { xp: 0, claimed: [], premium: true }, 'char-test')
    const { result } = renderHook(() => usePassProgress({ seasonId: SEASON }))
    expect(result.current.premium).toBe(true)
  })
})
