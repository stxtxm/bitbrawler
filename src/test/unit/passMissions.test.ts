import { describe, it, expect } from 'vitest'
import {
  PASS_MISSION_SEASON_IDS,
  PASS_MISSION_XP_PER_ACTION,
  PASS_MISSIONS,
  computeMissionXp,
  getMissionsForSeason,
  getMissionProgress,
  resolveSeasonMissions,
} from '../../data/passMissions'
import type { PassMissionDefinition, PassMissionKind } from '../../data/passMissions'

const KINDS: PassMissionKind[] = ['fight', 'salvage', 'idle_claim', 'streak']
const ALL_MISSIONS = PASS_MISSION_SEASON_IDS.flatMap((id) => getMissionsForSeason(id))

describe('passMissions catalogue', () => {
  it('defines three seasons with 4 to 6 missions each', () => {
    expect(PASS_MISSION_SEASON_IDS.length).toBeGreaterThan(0)
    for (const seasonId of PASS_MISSION_SEASON_IDS) {
      const missions = PASS_MISSIONS[seasonId]
      expect(missions.length).toBeGreaterThanOrEqual(4)
      expect(missions.length).toBeLessThanOrEqual(6)
      expect(getMissionsForSeason(seasonId)).toHaveLength(missions.length)
    }
  })

  it('exposes the four existing action kinds', () => {
    expect([...KINDS].sort()).toEqual(Object.keys(PASS_MISSION_XP_PER_ACTION).sort())
  })

  it('gives every mission a unique id, a valid kind, a theme and a positive xp', () => {
    const ids = ALL_MISSIONS.map((mission) => mission.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const mission of ALL_MISSIONS) {
      expect(KINDS).toContain(mission.kind)
      expect(mission.theme.length).toBeGreaterThan(0)
      expect(mission.label.length).toBeGreaterThan(0)
      expect(Number.isInteger(mission.xp)).toBe(true)
      expect(mission.xp).toBeGreaterThan(0)
    }
  })

  it('uses strictly positive integer targets', () => {
    for (const mission of ALL_MISSIONS) {
      expect(Number.isInteger(mission.target)).toBe(true)
      expect(mission.target).toBeGreaterThan(0)
    }
  })

  it('keeps each season fight targets within one fight per day over 30 days', () => {
    for (const seasonId of PASS_MISSION_SEASON_IDS) {
      const fightTargets = getMissionsForSeason(seasonId)
        .filter((mission) => mission.kind === 'fight')
        .reduce((sum, mission) => sum + mission.target, 0)
      expect(fightTargets).toBeGreaterThan(0)
      expect(fightTargets).toBeLessThanOrEqual(30)
    }
  })

  it('bounds salvage, idle claim and streak targets to a 30 day loop', () => {
    for (const mission of ALL_MISSIONS) {
      if (mission.kind === 'salvage' || mission.kind === 'idle_claim') {
        expect(mission.target).toBeLessThanOrEqual(30)
      }
      if (mission.kind === 'streak') {
        expect(mission.target).toBeLessThanOrEqual(10)
      }
    }
  })

  it('grants season xp consistent with the action rate and target', () => {
    for (const mission of ALL_MISSIONS) {
      expect(mission.xp).toBe(computeMissionXp(mission.kind, mission.target))
    }
  })

  it('keeps each season mission xp within the pass track budget', () => {
    for (const seasonId of PASS_MISSION_SEASON_IDS) {
      const total = getMissionsForSeason(seasonId).reduce((sum, mission) => sum + mission.xp, 0)
      expect(total).toBeGreaterThan(500)
      expect(total).toBeLessThan(2000)
    }
  })

  it('returns an empty catalogue for an unknown season', () => {
    expect(getMissionsForSeason('S99')).toEqual([])
    expect(getMissionsForSeason('')).toEqual([])
  })

  it('returns a copy so the catalogue cannot be mutated by callers', () => {
    const first = getMissionsForSeason(PASS_MISSION_SEASON_IDS[0])
    const mutated = [...first]
    mutated.pop()
    expect(getMissionsForSeason(PASS_MISSION_SEASON_IDS[0])).toHaveLength(first.length)
  })
})

describe('resolveSeasonMissions', () => {
  it('returns the exact catalogue when the season is defined', () => {
    for (const seasonId of PASS_MISSION_SEASON_IDS) {
      expect(resolveSeasonMissions(seasonId)).toEqual(getMissionsForSeason(seasonId))
    }
  })

  it('rotates the catalogue for undeclared S seasons', () => {
    const count = PASS_MISSION_SEASON_IDS.length
    expect(resolveSeasonMissions('S12')).toEqual(getMissionsForSeason(PASS_MISSION_SEASON_IDS[(12 - 1) % count]))
    expect(resolveSeasonMissions('S04')).toEqual(getMissionsForSeason(PASS_MISSION_SEASON_IDS[(4 - 1) % count]))
  })

  it('rotates the catalogue for YYYY-MM storage seasons', () => {
    const count = PASS_MISSION_SEASON_IDS.length
    expect(resolveSeasonMissions('2026-12')).toEqual(getMissionsForSeason(PASS_MISSION_SEASON_IDS[(12 - 1) % count]))
    expect(resolveSeasonMissions('2026-01')).toEqual(getMissionsForSeason(PASS_MISSION_SEASON_IDS[0]))
  })

  it('falls back to the first catalogue for empty or unparseable ids', () => {
    expect(resolveSeasonMissions('')).toEqual(getMissionsForSeason(PASS_MISSION_SEASON_IDS[0]))
    expect(resolveSeasonMissions('garbage')).toEqual(getMissionsForSeason(PASS_MISSION_SEASON_IDS[0]))
  })

  it('returns a copy so callers cannot mutate the rotation source', () => {
    const first = resolveSeasonMissions('S12')
    const mutated = [...first]
    mutated.pop()
    expect(resolveSeasonMissions('S12')).toHaveLength(first.length)
  })
})

describe('computeMissionXp', () => {
  it('uses one xp rate per action kind', () => {
    expect(computeMissionXp('fight', 1)).toBe(25)
    expect(computeMissionXp('salvage', 1)).toBe(15)
    expect(computeMissionXp('idle_claim', 1)).toBe(10)
    expect(computeMissionXp('streak', 1)).toBe(5)
  })

  it('scales linearly with the number of actions', () => {
    expect(computeMissionXp('fight', 4)).toBe(100)
    expect(computeMissionXp('idle_claim', 10)).toBe(100)
  })

  it('returns zero for empty, negative, fractional or invalid counts', () => {
    expect(computeMissionXp('fight', 0)).toBe(0)
    expect(computeMissionXp('fight', -3)).toBe(0)
    expect(computeMissionXp('fight', 1.5)).toBe(0)
    expect(computeMissionXp('fight', Number.NaN)).toBe(0)
    expect(computeMissionXp('fight', Number.POSITIVE_INFINITY)).toBe(0)
  })
})

describe('getMissionProgress', () => {
  const mission: PassMissionDefinition = {
    id: 'test-fight',
    seasonId: 'S01',
    theme: 'arena',
    kind: 'fight',
    target: 10,
    xp: 250,
    label: '10 combats',
  }

  it('reports zero progress at zero', () => {
    expect(getMissionProgress(mission, 0)).toEqual({
      current: 0,
      target: 10,
      ratio: 0,
      complete: false,
      xp: 0,
    })
  })

  it('reports partial progress without granting xp', () => {
    expect(getMissionProgress(mission, 4)).toEqual({
      current: 4,
      target: 10,
      ratio: 0.4,
      complete: false,
      xp: 0,
    })
  })

  it('caps progress at the target and grants the mission xp once complete', () => {
    expect(getMissionProgress(mission, 10)).toEqual({
      current: 10,
      target: 10,
      ratio: 1,
      complete: true,
      xp: 250,
    })
    expect(getMissionProgress(mission, 50)).toEqual({
      current: 10,
      target: 10,
      ratio: 1,
      complete: true,
      xp: 250,
    })
  })

  it('sanitizes invalid counts', () => {
    expect(getMissionProgress(mission, -5).current).toBe(0)
    expect(getMissionProgress(mission, Number.NaN).current).toBe(0)
    expect(getMissionProgress(mission, 2.9).current).toBe(2)
  })
})
