import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { Character } from '../../types/Character'
import { IDLE_BOOSTS } from '../../config/idleBoostConfig'
import {
  getActiveIdleBoost,
  getIdleBoostMultiplier,
  activateIdleBoost,
  applyIdleBoostToXp,
} from '../../utils/idleBoostUtils'

const NOW = new Date('2026-11-20T12:00:00Z').getTime()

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
  lastFightReset: NOW,
  essence: 100,
  ...overrides,
})

describe('idleBoostUtils', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(NOW))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe('IDLE_BOOSTS config', () => {
    it('exposes surge and overdrive boosts', () => {
      expect(IDLE_BOOSTS).toHaveLength(2)
      expect(IDLE_BOOSTS[0]).toMatchObject({
        id: 'surge',
        cost: 30,
        multiplier: 2,
        durationMinutes: 240,
      })
      expect(IDLE_BOOSTS[1]).toMatchObject({
        id: 'overdrive',
        cost: 60,
        multiplier: 3,
        durationMinutes: 120,
      })
    })
  })

  describe('getActiveIdleBoost', () => {
    it('returns null when no boost is active', () => {
      expect(getActiveIdleBoost(makeCharacter())).toBeNull()
    })

    it('returns the active boost when not expired', () => {
      const char = makeCharacter({
        activeIdleBoostId: 'surge',
        idleBoostEndsAt: NOW + 60_000,
      })
      expect(getActiveIdleBoost(char, NOW)).toMatchObject({ id: 'surge', multiplier: 2 })
    })

    it('returns null when boost is expired', () => {
      const char = makeCharacter({
        activeIdleBoostId: 'surge',
        idleBoostEndsAt: NOW - 1,
      })
      expect(getActiveIdleBoost(char, NOW)).toBeNull()
    })

    it('returns null when boost id is unknown', () => {
      const char = makeCharacter({
        activeIdleBoostId: 'unknown',
        idleBoostEndsAt: NOW + 60_000,
      })
      expect(getActiveIdleBoost(char, NOW)).toBeNull()
    })

    it('returns null when endsAt is missing', () => {
      const char = makeCharacter({ activeIdleBoostId: 'surge' })
      expect(getActiveIdleBoost(char, NOW)).toBeNull()
    })
  })

  describe('getIdleBoostMultiplier', () => {
    it('returns 1 when no active boost', () => {
      expect(getIdleBoostMultiplier(makeCharacter(), NOW)).toBe(1)
    })

    it('returns boost multiplier when active', () => {
      const char = makeCharacter({
        activeIdleBoostId: 'overdrive',
        idleBoostEndsAt: NOW + 60_000,
      })
      expect(getIdleBoostMultiplier(char, NOW)).toBe(3)
    })

    it('returns 1 when expired', () => {
      const char = makeCharacter({
        activeIdleBoostId: 'overdrive',
        idleBoostEndsAt: NOW - 1,
      })
      expect(getIdleBoostMultiplier(char, NOW)).toBe(1)
    })
  })

  describe('activateIdleBoost', () => {
    it('deducts essence and sets boost fields', () => {
      const char = makeCharacter({ essence: 100 })
      const result = activateIdleBoost(char, 'surge', NOW)
      expect(result.ok).toBe(true)
      if (result.ok) {
        expect(result.character.essence).toBe(70)
        expect(result.character.activeIdleBoostId).toBe('surge')
        expect(result.character.idleBoostEndsAt).toBe(NOW + 240 * 60 * 1000)
      }
    })

    it('activates overdrive with its own duration and cost', () => {
      const char = makeCharacter({ essence: 200 })
      const result = activateIdleBoost(char, 'overdrive', NOW)
      expect(result.ok).toBe(true)
      if (result.ok) {
        expect(result.character.essence).toBe(140)
        expect(result.character.activeIdleBoostId).toBe('overdrive')
        expect(result.character.idleBoostEndsAt).toBe(NOW + 120 * 60 * 1000)
      }
    })

    it('fails when essence is insufficient', () => {
      const char = makeCharacter({ essence: 10 })
      const result = activateIdleBoost(char, 'surge', NOW)
      expect(result.ok).toBe(false)
      if (!result.ok) {
        expect(result.reason).toBe('not_enough_essence')
      }
    })

    it('fails when boost id is unknown', () => {
      const char = makeCharacter({ essence: 100 })
      const result = activateIdleBoost(char, 'nope', NOW)
      expect(result.ok).toBe(false)
      if (!result.ok) {
        expect(result.reason).toBe('unknown_boost')
      }
    })

    it('does not stack when a boost is already active', () => {
      const char = makeCharacter({
        essence: 100,
        activeIdleBoostId: 'surge',
        idleBoostEndsAt: NOW + 60_000,
      })
      const result = activateIdleBoost(char, 'overdrive', NOW)
      expect(result.ok).toBe(false)
      if (!result.ok) {
        expect(result.reason).toBe('already_active')
      }
    })

    it('allows activation when previous boost is expired', () => {
      const char = makeCharacter({
        essence: 100,
        activeIdleBoostId: 'surge',
        idleBoostEndsAt: NOW - 1,
      })
      const result = activateIdleBoost(char, 'overdrive', NOW)
      expect(result.ok).toBe(true)
      if (result.ok) {
        expect(result.character.activeIdleBoostId).toBe('overdrive')
        expect(result.character.essence).toBe(40)
      }
    })

    it('treats missing essence as 0', () => {
      const char = makeCharacter()
      delete (char as Partial<Character>).essence
      const result = activateIdleBoost(char, 'surge', NOW)
      expect(result.ok).toBe(false)
    })
  })

  describe('applyIdleBoostToXp', () => {
    it('returns xp unchanged when no boost is active', () => {
      expect(applyIdleBoostToXp(100, makeCharacter(), NOW)).toBe(100)
    })

    it('applies multiplier and floors the result', () => {
      const char = makeCharacter({
        activeIdleBoostId: 'overdrive',
        idleBoostEndsAt: NOW + 60_000,
      })
      expect(applyIdleBoostToXp(101, char, NOW)).toBe(303)
    })

    it('returns base xp when boost expired', () => {
      const char = makeCharacter({
        activeIdleBoostId: 'surge',
        idleBoostEndsAt: NOW - 1,
      })
      expect(applyIdleBoostToXp(100, char, NOW)).toBe(100)
    })

    it('returns 0 for non-positive xp', () => {
      const char = makeCharacter({
        activeIdleBoostId: 'surge',
        idleBoostEndsAt: NOW + 60_000,
      })
      expect(applyIdleBoostToXp(0, char, NOW)).toBe(0)
    })
  })
})
