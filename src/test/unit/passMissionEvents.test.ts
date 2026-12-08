import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  MAX_MISSION_EVENTS,
  clearMissionEvents,
  countMissionEvents,
  getMissionEventsKey,
  getSeasonId,
  readMissionEvents,
  recordMissionEvent,
} from '../../utils/passMissionEvents'
import { getSeasonWindow } from '../../data/liveOps'

const SEASON = '2026-12'
const CHAR = 'char-123'

describe('passMissionEvents', () => {
  beforeEach(() => {
    clearMissionEvents()
    localStorage.clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    clearMissionEvents()
    localStorage.clear()
  })

  it('returns an empty journal when nothing is stored', () => {
    expect(readMissionEvents(SEASON, CHAR)).toEqual([])
  })

  it('records and reads back a fight event', () => {
    const events = recordMissionEvent('fight', SEASON, CHAR)
    expect(events).toHaveLength(1)
    expect(events[0].kind).toBe('fight')
    expect(typeof events[0].at).toBe('number')
    expect(readMissionEvents(SEASON, CHAR)).toEqual(events)
  })

  it('storage key includes season and character', () => {
    expect(getMissionEventsKey(SEASON, CHAR)).toBe(`pass_mission_events_${SEASON}_${CHAR}`)
    expect(getMissionEventsKey(SEASON)).toBe(`pass_mission_events_${SEASON}`)
  })

  it('isolates events per season', () => {
    recordMissionEvent('fight', '2026-12', CHAR)
    recordMissionEvent('fight', '2026-12', CHAR)
    recordMissionEvent('fight', '2027-01', CHAR)

    expect(readMissionEvents('2026-12', CHAR)).toHaveLength(2)
    expect(readMissionEvents('2027-01', CHAR)).toHaveLength(1)
  })

  it('isolates events per character', () => {
    recordMissionEvent('fight', SEASON, 'char-A')
    recordMissionEvent('fight', SEASON, 'char-B')
    recordMissionEvent('fight', SEASON, 'char-B')

    expect(readMissionEvents(SEASON, 'char-A')).toHaveLength(1)
    expect(readMissionEvents(SEASON, 'char-B')).toHaveLength(2)
  })

  it('bounds the journal and drops the oldest events', () => {
    for (let i = 0; i < MAX_MISSION_EVENTS + 25; i++) {
      recordMissionEvent('fight', SEASON, CHAR)
    }

    const events = readMissionEvents(SEASON, CHAR)
    expect(events).toHaveLength(MAX_MISSION_EVENTS)
    expect(events.every(event => event.kind === 'fight')).toBe(true)
  })

  it('caps an oversized stored journal on read', () => {
    const oversized = Array.from({ length: MAX_MISSION_EVENTS + 50 }, (_, index) => ({
      kind: 'fight',
      at: index,
    }))
    localStorage.setItem(getMissionEventsKey(SEASON, CHAR), JSON.stringify(oversized))

    expect(readMissionEvents(SEASON, CHAR)).toHaveLength(MAX_MISSION_EVENTS)
  })

  it('persists the journal to localStorage', () => {
    recordMissionEvent('fight', SEASON, CHAR)
    const raw = localStorage.getItem(getMissionEventsKey(SEASON, CHAR))
    expect(raw).toBeTruthy()
    expect(JSON.parse(raw!)).toHaveLength(1)
  })

  it('ignores corrupted storage content', () => {
    localStorage.setItem(getMissionEventsKey(SEASON, CHAR), '{not-json')
    expect(readMissionEvents(SEASON, CHAR)).toEqual([])

    localStorage.setItem(getMissionEventsKey(SEASON, CHAR), JSON.stringify([{ kind: 'nope', at: 'x' }, null, 42]))
    expect(readMissionEvents(SEASON, CHAR)).toEqual([])
  })

  it('ignores invalid season ids', () => {
    expect(recordMissionEvent('fight', '', CHAR)).toEqual([])
    expect(readMissionEvents('', CHAR)).toEqual([])
  })

  it('falls back to memory when localStorage is unavailable', () => {
    vi.stubGlobal('localStorage', undefined)

    recordMissionEvent('fight', SEASON, CHAR)
    recordMissionEvent('fight', SEASON, CHAR)

    expect(readMissionEvents(SEASON, CHAR)).toHaveLength(2)
  })

  it('does not throw when localStorage write fails', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded')
    })

    expect(() => recordMissionEvent('fight', SEASON, CHAR)).not.toThrow()
    expect(readMissionEvents(SEASON, CHAR)).toHaveLength(1)
  })

  it('clears a whole season for every character', () => {
    recordMissionEvent('fight', SEASON, 'char-A')
    recordMissionEvent('fight', SEASON, 'char-B')
    recordMissionEvent('fight', '2027-01', 'char-A')

    clearMissionEvents(SEASON)

    expect(readMissionEvents(SEASON, 'char-A')).toEqual([])
    expect(readMissionEvents(SEASON, 'char-B')).toEqual([])
    expect(readMissionEvents('2027-01', 'char-A')).toHaveLength(1)
  })

  it('clears everything without arguments', () => {
    recordMissionEvent('fight', SEASON, CHAR)
    recordMissionEvent('fight', '2027-01', CHAR)

    clearMissionEvents()

    expect(readMissionEvents(SEASON, CHAR)).toEqual([])
    expect(readMissionEvents('2027-01', CHAR)).toEqual([])
  })
})

describe('getSeasonId', () => {
  it('matches the live ops season window id', () => {
    const date = new Date('2026-12-08T12:00:00Z')
    expect(getSeasonId(date)).toBe(getSeasonWindow(date).id)
  })

  it('is stable within a season and changes with the window', () => {
    const first = getSeasonId(new Date('2026-12-08T12:00:00Z'))
    const sameSeason = getSeasonId(new Date('2026-12-09T12:00:00Z'))
    const nextSeason = getSeasonId(new Date('2027-06-08T12:00:00Z'))

    expect(first).toBe(sameSeason)
    expect(nextSeason).not.toBe(first)
  })
})

describe('countMissionEvents', () => {
  beforeEach(() => {
    clearMissionEvents()
    localStorage.clear()
  })

  afterEach(() => {
    clearMissionEvents()
    localStorage.clear()
  })

  it('counts events of a single kind for one character', () => {
    recordMissionEvent('salvage', SEASON, CHAR)
    recordMissionEvent('salvage', SEASON, CHAR)
    recordMissionEvent('streak', SEASON, CHAR)
    recordMissionEvent('salvage', SEASON, 'other-char')

    expect(countMissionEvents(SEASON, 'salvage', CHAR)).toBe(2)
    expect(countMissionEvents(SEASON, 'streak', CHAR)).toBe(1)
    expect(countMissionEvents(SEASON, 'idle_claim', CHAR)).toBe(0)
  })

  it('returns zero for an unknown season', () => {
    expect(countMissionEvents('', 'salvage', CHAR)).toBe(0)
  })
})
