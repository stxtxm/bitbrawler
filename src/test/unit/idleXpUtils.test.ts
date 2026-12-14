import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  calculateIdleXp,
  calculateOfflineIdleXp,
  calculateIdleEssence,
} from '../../utils/idleXpUtils'
import { IDLE_CONFIG } from '../../config/idleConfig'

describe('idleXpUtils', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-09-14T10:00:00Z'))
  })
  afterEach(() => {
    vi.useRealTimers()
  })
  describe('calculateOfflineIdleXp', () => {
    it('should be exactly half of active idle XP per fight (fixed variance)', () => {
      const spy = vi.spyOn(Math, 'random').mockReturnValue(0.5)
      try {
        expect(calculateOfflineIdleXp(true, 1)).toBe(Math.floor(calculateIdleXp(true, 1) * IDLE_CONFIG.OFFLINE_XP_MODIFIER))
        expect(calculateOfflineIdleXp(false, 10)).toBe(Math.floor(calculateIdleXp(false, 10) * IDLE_CONFIG.OFFLINE_XP_MODIFIER))
      } finally {
        spy.mockRestore()
      }
    })

    it('should always be less than active idle XP', () => {
      for (const level of [1, 5, 10, 20]) {
        expect(calculateOfflineIdleXp(true, level)).toBeLessThanOrEqual(calculateIdleXp(true, level))
        expect(calculateOfflineIdleXp(false, level)).toBeLessThanOrEqual(calculateIdleXp(false, level))
      }
    })

    it('should be positive for wins and losses at any level', () => {
      for (const level of [1, 10, 50]) {
        expect(calculateOfflineIdleXp(true, level)).toBeGreaterThan(0)
        expect(calculateOfflineIdleXp(false, level)).toBeGreaterThan(0)
      }
    })

    it('should scale with level', () => {
      expect(calculateOfflineIdleXp(true, 20)).toBeGreaterThan(calculateOfflineIdleXp(true, 1))
    })
  })

  describe('calculateIdleXp', () => {
    it('should apply XP_MODIFIER to fight XP', () => {
      expect(calculateIdleXp(true, 1)).toBeLessThanOrEqual(Math.floor(90 * 1.1 * IDLE_CONFIG.XP_MODIFIER))
      expect(calculateIdleXp(true, 1)).toBeGreaterThan(0)
    })

    it('should apply an optional passive multiplier on top of the idle modifier', () => {
      const spy = vi.spyOn(Math, 'random').mockReturnValue(0.5)
      try {
        const base = calculateIdleXp(true, 10)
        expect(calculateIdleXp(true, 10, 0.5)).toBe(Math.floor(base * 0.5))
        expect(calculateIdleXp(true, 10, 1)).toBe(base)
      } finally {
        spy.mockRestore()
      }
    })

    it('should never award XP with a zero multiplier and ignore negative ones', () => {
      expect(calculateIdleXp(true, 10, 0)).toBe(0)
      expect(calculateIdleXp(true, 10, -1)).toBe(0)
    })

    it('should forward the multiplier to offline XP', () => {
      const spy = vi.spyOn(Math, 'random').mockReturnValue(0.5)
      try {
        expect(calculateOfflineIdleXp(true, 10, 0.4)).toBe(
          Math.floor(calculateIdleXp(true, 10, 0.4) * IDLE_CONFIG.OFFLINE_XP_MODIFIER),
        )
      } finally {
        spy.mockRestore()
      }
    })
  })

  describe('calculateIdleEssence', () => {
    it('should give more essence on win than loss', () => {
      expect(calculateIdleEssence(true, 5)).toBeGreaterThan(calculateIdleEssence(false, 5))
    })

    it('should scale with level above the early-game boost', () => {
      // Levels 1-5 get a x2 accessibility boost (#1388), so compare post-boost levels.
      expect(calculateIdleEssence(true, 20)).toBeGreaterThan(calculateIdleEssence(true, 6))
    })
  })

  describe('Weekend Burst (live)', () => {
    beforeEach(() => {
      vi.setSystemTime(new Date('2026-09-19T10:00:00Z'))
    })

    it('still awards XP and essence during burst (no more idle pause)', () => {
      expect(calculateIdleXp(true, 10)).toBeGreaterThan(0)
      expect(calculateOfflineIdleXp(true, 10)).toBeGreaterThan(0)
      expect(calculateIdleEssence(true, 10)).toBeGreaterThan(0)
    })

    it('boosts essence x1.5 during burst', () => {
      const burst = calculateIdleEssence(true, 10, 12, 12)
      vi.setSystemTime(new Date('2026-09-14T10:00:00Z'))
      const calm = calculateIdleEssence(true, 10, 12, 12)
      expect(burst).toBeCloseTo(calm * IDLE_CONFIG.BURST.ESSENCE_MULT, 10)
    })
  })

})
