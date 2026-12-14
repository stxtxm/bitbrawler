import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  applyPassiveCap,
  calculatePassiveXp,
  getEquipmentXpBonus,
  getPassiveXpMultiplier,
} from '../../dualXP/passive'
import { calculateOfflineIdleXp } from '../../utils/idleXpUtils'
import { calculateOfflineFights } from '../../utils/idleEfficiencyUtils'
import { IDLE_CONFIG } from '../../config/idleConfig'

const HOUR_MS = 60 * 60 * 1000

describe('dualXP passive config', () => {
  it('caps passive XP at twice the active XP', () => {
    expect(IDLE_CONFIG.DUAL_XP.MAX_PASSIVE_RATIO).toBe(2)
  })

  it('keeps the equipment bonus bounded and positive', () => {
    expect(IDLE_CONFIG.DUAL_XP.PASSIVE_EQUIPMENT_XP_PER_POINT).toBeGreaterThan(0)
    expect(IDLE_CONFIG.DUAL_XP.PASSIVE_EQUIPMENT_XP_CAP).toBeGreaterThan(0)
    expect(IDLE_CONFIG.DUAL_XP.PASSIVE_EQUIPMENT_XP_CAP).toBeLessThan(1)
  })
})

describe('getEquipmentXpBonus', () => {
  it('returns no bonus without equipment', () => {
    expect(getEquipmentXpBonus(0)).toBe(0)
  })

  it('grows linearly with equipment stat points', () => {
    const one = getEquipmentXpBonus(1)
    const ten = getEquipmentXpBonus(10)
    expect(one).toBeCloseTo(IDLE_CONFIG.DUAL_XP.PASSIVE_EQUIPMENT_XP_PER_POINT, 10)
    expect(ten).toBeCloseTo(10 * IDLE_CONFIG.DUAL_XP.PASSIVE_EQUIPMENT_XP_PER_POINT, 10)
  })

  it('caps the equipment bonus', () => {
    expect(getEquipmentXpBonus(100000)).toBe(IDLE_CONFIG.DUAL_XP.PASSIVE_EQUIPMENT_XP_CAP)
  })

  it('ignores negative or non-finite equipment power', () => {
    expect(getEquipmentXpBonus(-5)).toBe(0)
    expect(getEquipmentXpBonus(Number.NaN)).toBe(0)
    expect(getEquipmentXpBonus(Number.POSITIVE_INFINITY)).toBe(0)
  })
})

describe('getPassiveXpMultiplier', () => {
  it('is 1 without equipment', () => {
    expect(getPassiveXpMultiplier(0)).toBe(1)
  })

  it('adds the equipment bonus to the base multiplier', () => {
    expect(getPassiveXpMultiplier(10)).toBeCloseTo(1 + getEquipmentXpBonus(10), 10)
  })

  it('never goes below 1', () => {
    expect(getPassiveXpMultiplier(-10)).toBe(1)
  })
})

describe('applyPassiveCap', () => {
  it('lets passive XP grow freely under the cap', () => {
    expect(applyPassiveCap(50, 100)).toBe(50)
  })

  it('caps passive XP at MAX_PASSIVE_RATIO times active XP', () => {
    expect(applyPassiveCap(500, 100)).toBe(Math.floor(100 * IDLE_CONFIG.DUAL_XP.MAX_PASSIVE_RATIO))
  })

  it('keeps passive XP when there is no active XP', () => {
    expect(applyPassiveCap(40, 0)).toBe(40)
  })

  it('never returns a negative or non-finite value', () => {
    expect(applyPassiveCap(-10, 100)).toBe(0)
    expect(applyPassiveCap(Number.NaN, 100)).toBe(0)
    expect(applyPassiveCap(10, Number.NaN)).toBe(10)
  })
})

describe('calculatePassiveXp', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-14T10:00:00Z'))
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('returns nothing without offline time', () => {
    const result = calculatePassiveXp({ level: 10, offlineMs: 0, won: true })
    expect(result.fights).toBe(0)
    expect(result.xp).toBe(0)
    expect(result.capped).toBe(false)
  })

  it('scales with offline time through the offline fight budget', () => {
    const short = calculatePassiveXp({ level: 10, offlineMs: HOUR_MS, won: true })
    const long = calculatePassiveXp({ level: 10, offlineMs: 2 * HOUR_MS, won: true })
    expect(short.fights).toBe(calculateOfflineFights(HOUR_MS, IDLE_CONFIG.TIMER_INTERVAL))
    expect(long.fights).toBeGreaterThan(short.fights)
    expect(long.xp).toBeGreaterThan(short.xp)
  })

  it('computes the raw XP from the offline per-fight XP', () => {
    const offlineMs = HOUR_MS
    const fights = calculateOfflineFights(offlineMs, IDLE_CONFIG.TIMER_INTERVAL)
    const result = calculatePassiveXp({ level: 10, offlineMs, won: true })
    expect(result.rawXp).toBe(fights * calculateOfflineIdleXp(true, 10))
    expect(result.xp).toBe(result.rawXp)
  })

  it('scales with level', () => {
    const low = calculatePassiveXp({ level: 5, offlineMs: HOUR_MS, won: true })
    const high = calculatePassiveXp({ level: 40, offlineMs: HOUR_MS, won: true })
    expect(high.xp).toBeGreaterThan(low.xp)
  })

  it('pays less on a loss than on a win', () => {
    const win = calculatePassiveXp({ level: 10, offlineMs: HOUR_MS, won: true })
    const loss = calculatePassiveXp({ level: 10, offlineMs: HOUR_MS, won: false })
    expect(loss.xp).toBeLessThan(win.xp)
    expect(loss.xp).toBeGreaterThan(0)
  })

  it('adds the equipment bonus to the passive gain', () => {
    const bare = calculatePassiveXp({ level: 10, offlineMs: HOUR_MS, won: true })
    const geared = calculatePassiveXp({ level: 10, offlineMs: HOUR_MS, won: true, equipmentPoints: 10 })
    expect(geared.rawXp).toBe(Math.floor(bare.rawXp * getPassiveXpMultiplier(10)))
    expect(geared.xp).toBeGreaterThan(bare.xp)
  })

  it('caps the gain against the active XP reference', () => {
    const reference = calculatePassiveXp({ level: 10, offlineMs: HOUR_MS, won: true })
    const activeXp = Math.floor(reference.rawXp / 10)
    const result = calculatePassiveXp({
      level: 10,
      offlineMs: HOUR_MS,
      won: true,
      activeXp,
    })
    expect(result.capped).toBe(true)
    expect(result.xp).toBe(Math.floor(activeXp * IDLE_CONFIG.DUAL_XP.MAX_PASSIVE_RATIO))
    expect(result.rawXp).toBe(reference.rawXp)
  })

  it('is not capped without an active XP reference', () => {
    const result = calculatePassiveXp({ level: 10, offlineMs: 8 * HOUR_MS, won: true })
    expect(result.capped).toBe(false)
    expect(result.xp).toBe(result.rawXp)
  })

  it('respects the offline fight cap for very long absences', () => {
    const result = calculatePassiveXp({ level: 10, offlineMs: 48 * HOUR_MS, won: true })
    expect(result.fights).toBeLessThanOrEqual(IDLE_CONFIG.MAX_IDLE_FIGHTS)
    expect(result.fights).toBe(
      calculateOfflineFights(IDLE_CONFIG.MAX_OFFLINE_HOURS * HOUR_MS, IDLE_CONFIG.TIMER_INTERVAL),
    )
  })
})
