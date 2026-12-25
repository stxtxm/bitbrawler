import { describe, it, expect } from 'vitest'
import { DUAL_XP_CONFIG } from '../../config/dualXPConfig'
import {
  calculateActiveXp,
  calculateDualXp,
  calculatePassiveXp,
  clampPassiveXp,
  getActiveXpMultiplier,
  getPassiveRatio,
  getPassiveXpMultiplier,
} from '../../utils/dualXpUtils'

describe('Dual XP calculators (edge cases)', () => {
  describe('getActiveXpMultiplier', () => {
    it('is exactly the configured multiplier at streak 0', () => {
      expect(getActiveXpMultiplier(0)).toBe(DUAL_XP_CONFIG.ACTIVE_XP_MULTIPLIER)
    })

    it('follows STREAK_MULTIPLIER^streak while under the cap', () => {
      expect(getActiveXpMultiplier(2)).toBeCloseTo(
        DUAL_XP_CONFIG.ACTIVE_XP_MULTIPLIER * DUAL_XP_CONFIG.STREAK_MULTIPLIER ** 2,
        10,
      )
    })

    it('is monotonic and bounded by the cap', () => {
      let previous = getActiveXpMultiplier(0)
      for (let streak = 1; streak <= DUAL_XP_CONFIG.STREAK_CAP + 5; streak += 1) {
        const current = getActiveXpMultiplier(streak)
        expect(current).toBeGreaterThanOrEqual(previous)
        previous = current
      }
      expect(getActiveXpMultiplier(DUAL_XP_CONFIG.STREAK_CAP)).toBe(
        DUAL_XP_CONFIG.ACTIVE_XP_MULTIPLIER * DUAL_XP_CONFIG.STREAK_MULTIPLIER ** DUAL_XP_CONFIG.STREAK_CAP,
      )
    })

    it('keeps a fractional streak continuous and still capped', () => {
      const fractional = getActiveXpMultiplier(2.5)
      expect(fractional).toBeGreaterThan(getActiveXpMultiplier(2))
      expect(fractional).toBeLessThan(getActiveXpMultiplier(3))
      expect(getActiveXpMultiplier(DUAL_XP_CONFIG.STREAK_CAP + 0.9)).toBe(
        getActiveXpMultiplier(DUAL_XP_CONFIG.STREAK_CAP),
      )
    })

    it('ignores negative and non-finite streaks', () => {
      for (const invalid of [-1, -100, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
        expect(getActiveXpMultiplier(invalid)).toBe(DUAL_XP_CONFIG.ACTIVE_XP_MULTIPLIER)
      }
    })
  })

  describe('getPassiveXpMultiplier', () => {
    it('adds SYNERGY_PER_ACTIVE_FIGHT per fight up to SYNERGY_BONUS', () => {
      const oneFight = DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER * (1 + DUAL_XP_CONFIG.SYNERGY_PER_ACTIVE_FIGHT)
      expect(getPassiveXpMultiplier(1)).toBeCloseTo(oneFight, 10)
      const capped = DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER * (1 + DUAL_XP_CONFIG.SYNERGY_BONUS)
      expect(getPassiveXpMultiplier(DUAL_XP_CONFIG.SYNERGY_FIGHTS_CAP)).toBeCloseTo(capped, 10)
      expect(getPassiveXpMultiplier(DUAL_XP_CONFIG.SYNERGY_FIGHTS_CAP * 10)).toBeCloseTo(capped, 10)
    })

    it('reaches the full synergy bonus exactly when the fights cap is hit', () => {
      expect(DUAL_XP_CONFIG.SYNERGY_FIGHTS_CAP * DUAL_XP_CONFIG.SYNERGY_PER_ACTIVE_FIGHT).toBeGreaterThanOrEqual(
        DUAL_XP_CONFIG.SYNERGY_BONUS,
      )
    })

    it('stays below the active multiplier (passive never out-earns active per unit)', () => {
      expect(getPassiveXpMultiplier(DUAL_XP_CONFIG.SYNERGY_FIGHTS_CAP)).toBeLessThan(
        getActiveXpMultiplier(DUAL_XP_CONFIG.STREAK_CAP),
      )
    })

    it('ignores negative and non-finite fight counts', () => {
      for (const invalid of [-5, Number.NaN, Number.POSITIVE_INFINITY]) {
        expect(getPassiveXpMultiplier(invalid)).toBe(DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER)
      }
    })
  })

  describe('clampPassiveXp / getPassiveRatio', () => {
    it('caps at exactly MAX_PASSIVE_RATIO and keeps the boundary value', () => {
      const active = 120
      const cap = active * DUAL_XP_CONFIG.MAX_PASSIVE_RATIO
      expect(clampPassiveXp(cap, active)).toBe(cap)
      expect(clampPassiveXp(cap + 1, active)).toBe(cap)
    })

    it('floors fractional values', () => {
      expect(clampPassiveXp(10.9, 100)).toBe(10)
      expect(clampPassiveXp(199.9, 100)).toBe(199)
    })

    it('keeps uncapped passive when active is 0 (idle-only session)', () => {
      expect(clampPassiveXp(37.8, 0)).toBe(37)
      expect(getPassiveRatio(0, 37)).toBe(0)
    })

    it('reports a ratio of exactly MAX_PASSIVE_RATIO when saturated', () => {
      expect(getPassiveRatio(100, 200)).toBe(DUAL_XP_CONFIG.MAX_PASSIVE_RATIO)
    })

    it('never returns a negative ratio', () => {
      expect(getPassiveRatio(-100, 50)).toBe(0)
      expect(getPassiveRatio(100, -50)).toBe(0)
      expect(getPassiveRatio(Number.NaN, 50)).toBe(0)
    })
  })

  describe('calculateActiveXp / calculatePassiveXp', () => {
    it('floors the active gain', () => {
      const raw = 97 * getActiveXpMultiplier(3)
      expect(calculateActiveXp(97, 3)).toBe(Math.floor(raw))
    })

    it('applies the passive multiplier without reference', () => {
      expect(calculatePassiveXp(1000, 2)).toBe(
        Math.floor(1000 * getPassiveXpMultiplier(2)),
      )
    })

    it('clamps the passive gain against the active reference', () => {
      expect(calculatePassiveXp(10000, 10, 10)).toBe(20)
    })

    it('treats a 0 active reference as "no cap" only when omitted', () => {
      const uncapped = calculatePassiveXp(1000, 0)
      const cappedByZero = calculatePassiveXp(1000, 0, 0)
      expect(uncapped).toBeGreaterThan(0)
      expect(cappedByZero).toBe(Math.floor(1000 * DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER))
    })

    it('returns 0 for invalid bases', () => {
      expect(calculateActiveXp(-10, 4)).toBe(0)
      expect(calculateActiveXp(Number.NaN, 4)).toBe(0)
      expect(calculatePassiveXp(-10, 4)).toBe(0)
      expect(calculatePassiveXp(Number.POSITIVE_INFINITY, 4)).toBe(0)
    })
  })

  describe('balance guards (#1935)', () => {
    it('verrouille les valeurs calibrées sur le signal QA #1920', () => {
      expect(DUAL_XP_CONFIG.ACTIVE_XP_MULTIPLIER).toBe(1)
      expect(DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER).toBe(0.3)
      expect(DUAL_XP_CONFIG.MAX_PASSIVE_RATIO).toBe(2)
      expect(DUAL_XP_CONFIG.SYNERGY_BONUS).toBe(0.2)
      expect(DUAL_XP_CONFIG.SYNERGY_PER_ACTIVE_FIGHT).toBe(0.05)
      expect(DUAL_XP_CONFIG.SYNERGY_FIGHTS_CAP).toBe(4)
      expect(DUAL_XP_CONFIG.STREAK_MULTIPLIER).toBe(1.1)
      expect(DUAL_XP_CONFIG.STREAK_CAP).toBe(10)
    })

    it('garde le gain passif par unité sous le gain actif, même en synergie maximale', () => {
      expect(getPassiveXpMultiplier(DUAL_XP_CONFIG.SYNERGY_FIGHTS_CAP)).toBeLessThan(
        getActiveXpMultiplier(0),
      )
      expect(getPassiveXpMultiplier(DUAL_XP_CONFIG.SYNERGY_FIGHTS_CAP)).toBeCloseTo(0.36, 10)
    })

    it('empêche le passif de dépasser deux fois l’actif quel que soit le niveau', () => {
      for (const activeXp of [1, 50, 1000, 99999]) {
        for (const passiveXp of [0, activeXp, activeXp * 10, Number.MAX_SAFE_INTEGER]) {
          expect(getPassiveRatio(activeXp, clampPassiveXp(passiveXp, activeXp))).toBeLessThanOrEqual(
            DUAL_XP_CONFIG.MAX_PASSIVE_RATIO,
          )
        }
      }
    })
  })

  describe('calculateDualXp', () => {
    it('never exceeds the passive cap and flags it', () => {
      const result = calculateDualXp({
        activeBaseXp: 50,
        passiveBaseXp: 5000,
        activeStreak: 1,
        recentActiveFights: 4,
      })
      expect(result.passiveCapped).toBe(true)
      expect(result.passiveXp).toBe(Math.floor(result.activeXp * DUAL_XP_CONFIG.MAX_PASSIVE_RATIO))
      expect(result.passiveRatio).toBeLessThanOrEqual(DUAL_XP_CONFIG.MAX_PASSIVE_RATIO)
    })

    it('does not flag the cap when passive fits under it', () => {
      const result = calculateDualXp({
        activeBaseXp: 200,
        passiveBaseXp: 10,
        activeStreak: 0,
        recentActiveFights: 0,
      })
      expect(result.passiveCapped).toBe(false)
      expect(result.passiveXp).toBe(Math.floor(10 * DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER))
    })

    it('keeps passive XP when the active gain is zero', () => {
      const result = calculateDualXp({
        activeBaseXp: 0,
        passiveBaseXp: 80,
        activeStreak: 0,
        recentActiveFights: 0,
      })
      expect(result.activeXp).toBe(0)
      expect(result.passiveXp).toBe(24)
      expect(result.passiveRatio).toBe(0)
      expect(result.passiveCapped).toBe(false)
    })

    it('is deterministic for identical inputs', () => {
      const input = { activeBaseXp: 123, passiveBaseXp: 456, activeStreak: 3, recentActiveFights: 2 }
      expect(calculateDualXp(input)).toEqual(calculateDualXp(input))
    })

    it('increases the active gain with the streak and the passive gain with active fights', () => {
      const base = { activeBaseXp: 100, passiveBaseXp: 100 }
      const low = calculateDualXp({ ...base, activeStreak: 0, recentActiveFights: 0 })
      const high = calculateDualXp({ ...base, activeStreak: 4, recentActiveFights: 3 })
      expect(high.activeXp).toBeGreaterThan(low.activeXp)
      expect(high.passiveXp).toBeGreaterThan(low.passiveXp)
    })
  })
})
