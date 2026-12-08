import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  clearMissionRewards,
  creditMissionRewards,
  getMissionRewardKey,
  readMissionRewards,
  recordMissionProgress,
} from '../../utils/passMissionRewards'
import { clearMissionEvents, recordMissionEvent } from '../../utils/passMissionEvents'
import { clearPassProgress, loadPassProgress } from '../../utils/passStorage'

const PASS_SEASON = '2026-01'
const MISSION_SEASON = 'S01'
const CHAR = 'char-123'

function record(kind: 'fight' | 'salvage' | 'idle_claim' | 'streak', times: number, characterId = CHAR): void {
  for (let i = 0; i < times; i++) recordMissionEvent(kind, MISSION_SEASON, characterId)
}

function credit(characterId = CHAR): number {
  return creditMissionRewards({
    passSeasonId: PASS_SEASON,
    missionSeasonId: MISSION_SEASON,
    characterId,
  })
}

describe('passMissionRewards', () => {
  beforeEach(() => {
    localStorage.clear()
    clearMissionEvents()
    clearMissionRewards()
    clearPassProgress()
  })

  afterEach(() => {
    vi.useRealTimers()
    localStorage.clear()
    clearMissionEvents()
    clearMissionRewards()
    clearPassProgress()
  })

  it('builds a storage key per mission season and character', () => {
    expect(getMissionRewardKey(MISSION_SEASON, CHAR)).toBe(`pass_mission_rewards_${MISSION_SEASON}_${CHAR}`)
    expect(getMissionRewardKey(MISSION_SEASON)).toBe(`pass_mission_rewards_${MISSION_SEASON}`)
  })

  it('does not credit an incomplete mission', () => {
    record('fight', 11)
    expect(credit()).toBe(0)
    expect(loadPassProgress(PASS_SEASON, CHAR).xp).toBe(0)
    expect(readMissionRewards(MISSION_SEASON, CHAR)).toEqual([])
  })

  it('credits the mission XP once the target is reached', () => {
    record('fight', 12)
    expect(credit()).toBe(300)
    expect(loadPassProgress(PASS_SEASON, CHAR).xp).toBe(300)
    expect(readMissionRewards(MISSION_SEASON, CHAR)).toEqual(['s01-fight-intro'])
  })

  it('is idempotent when the same events are replayed', () => {
    record('fight', 12)
    expect(credit()).toBe(300)
    expect(credit()).toBe(0)
    expect(credit()).toBe(0)
    expect(loadPassProgress(PASS_SEASON, CHAR).xp).toBe(300)
  })

  it('credits a second mission sharing the same kind at its own target', () => {
    record('fight', 12)
    expect(credit()).toBe(300)
    record('fight', 6)
    expect(credit()).toBe(450)
    record('fight', 20)
    expect(credit()).toBe(0)
    expect(loadPassProgress(PASS_SEASON, CHAR).xp).toBe(750)
  })

  it('credits salvage, idle claim and streak missions', () => {
    record('salvage', 6)
    record('idle_claim', 10)
    record('streak', 3)
    expect(credit()).toBe(205)
    expect(loadPassProgress(PASS_SEASON, CHAR).xp).toBe(205)
  })

  it('backfills missions completed before the reward ledger existed', () => {
    record('fight', 12)
    expect(readMissionRewards(MISSION_SEASON, CHAR)).toEqual([])
    expect(credit()).toBe(300)
    expect(loadPassProgress(PASS_SEASON, CHAR).xp).toBe(300)
  })

  it('isolates rewards per character', () => {
    record('fight', 12, CHAR)
    record('fight', 12, 'other-char')
    expect(credit(CHAR)).toBe(300)
    expect(loadPassProgress(PASS_SEASON, 'other-char').xp).toBe(0)
    expect(credit('other-char')).toBe(300)
    expect(loadPassProgress(PASS_SEASON, 'other-char').xp).toBe(300)
  })

  it('resets rewards when the mission season changes', () => {
    record('fight', 12)
    expect(credit()).toBe(300)
    for (let i = 0; i < 12; i++) recordMissionEvent('fight', 'S02', CHAR)
    expect(
      creditMissionRewards({ passSeasonId: PASS_SEASON, missionSeasonId: 'S02', characterId: CHAR }),
    ).toBe(300)
    expect(loadPassProgress(PASS_SEASON, CHAR).xp).toBe(600)
  })

  it('credits through recordMissionProgress with the current monthly season', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-15T12:00:00Z'))
    for (let i = 0; i < 12; i++) recordMissionProgress('fight', MISSION_SEASON, CHAR)
    expect(loadPassProgress('2026-01', CHAR).xp).toBe(300)
    recordMissionProgress('fight', MISSION_SEASON, CHAR)
    expect(loadPassProgress('2026-01', CHAR).xp).toBe(300)
  })

  it('clears the reward ledger', () => {
    record('fight', 12)
    credit()
    clearMissionRewards(MISSION_SEASON, CHAR)
    expect(readMissionRewards(MISSION_SEASON, CHAR)).toEqual([])
    expect(credit()).toBe(300)
  })
})
