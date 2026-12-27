import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { IDLE_CONFIG } from '../../config/idleConfig'
import { calculateIdleEssence } from '../../utils/idleXpUtils'

describe('idleConfig — essence economy tuning #930', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-09-14T10:00:00Z'))
  })
  afterEach(() => {
    vi.useRealTimers()
  })
  it('ESSENCE.BASE_RATE is 1.50 to offset the negative net essence flow (#2078)', () => {
    expect(IDLE_CONFIG.ESSENCE.BASE_RATE).toBe(1.50)
  })

  it('ESSENCE.LOSS_RATIO remains 0.3', () => {
    expect(IDLE_CONFIG.ESSENCE.LOSS_RATIO).toBe(0.3)
  })

  it('ESSENCE.LEVEL_SCALE is 0.15 to reward progression at high levels (#2122)', () => {
    expect(IDLE_CONFIG.ESSENCE.LEVEL_SCALE).toBe(0.15)
  })

  it('calculateIdleEssence win at level 10 uses the configured base and 0.15 level scale', () => {
    const essence = calculateIdleEssence(true, 10, 10, 10)
    expect(essence).toBeCloseTo(IDLE_CONFIG.ESSENCE.BASE_RATE * (1 + 9 * 0.15), 5)
  })

  it('calculateIdleEssence loss at level 10 is 30% of win', () => {
    const win = calculateIdleEssence(true, 10, 10, 10)
    const loss = calculateIdleEssence(false, 10, 10, 10)
    expect(loss).toBeCloseTo(win * 0.3, 5)
  })

  it('5 wins at level 10 total match the level-scaled base rate', () => {
    let total = 0
    for (let i = 0; i < 5; i++) total += calculateIdleEssence(true, 10, 10, 10)
    expect(total).toBeCloseTo(5 * IDLE_CONFIG.ESSENCE.BASE_RATE * (1 + 9 * IDLE_CONFIG.ESSENCE.LEVEL_SCALE), 5)
  })

  it('scales high-level essence gains progressively (#2122)', () => {
    const level10 = calculateIdleEssence(true, 10, 10, 10)
    const level30 = calculateIdleEssence(true, 30, 10, 10)
    expect(level30 / level10).toBeGreaterThan(2.2)
  })

  it('yields more than 1 essence per idle run at the 65% target win rate (#1867)', () => {
    const winRate = IDLE_CONFIG.COMBAT.TARGET_WIN_RATE
    const fightsPerRun = 3
    const win = calculateIdleEssence(true, 10, 10, 10)
    const loss = calculateIdleEssence(false, 10, 10, 10)
    const perRun = fightsPerRun * (winRate * win + (1 - winRate) * loss)
    expect(perRun).toBeGreaterThan(1)
  })

  it('yields at least 3 essence per idle run from the live faucet alone for QA-FRESH/MID (#2078, #2122)', () => {
    const fightsPerRun = 1.6
    const winRate = 0.777
    for (const level of [3, 10, 15]) {
      const win = calculateIdleEssence(true, level, 10, 10)
      const loss = calculateIdleEssence(false, level, 10, 10)
      const perRun = fightsPerRun * (winRate * win + (1 - winRate) * loss)
      expect(perRun).toBeGreaterThanOrEqual(3)
    }
  })

  it('doubles idle essence for levels 1-5 (QA-FRESH early game, #1388)', () => {
    const maxLevel = IDLE_CONFIG.ESSENCE.EARLY_GAME_MAX_LEVEL
    const mult = IDLE_CONFIG.ESSENCE.EARLY_GAME_MULT
    expect(mult).toBe(2)
    for (let level = 1; level <= maxLevel; level++) {
      const boosted = calculateIdleEssence(true, level, 10, 10)
      const expected = IDLE_CONFIG.ESSENCE.BASE_RATE * (1 + (level - 1) * IDLE_CONFIG.ESSENCE.LEVEL_SCALE) * mult
      expect(boosted).toBeCloseTo(expected, 5)
    }
  })

  it('keeps the early-game boost out of level 6 and above (non-regression)', () => {
    const level = IDLE_CONFIG.ESSENCE.EARLY_GAME_MAX_LEVEL + 1
    const essence = calculateIdleEssence(true, level, 10, 10)
    expect(essence).toBeCloseTo(IDLE_CONFIG.ESSENCE.BASE_RATE * (1 + (level - 1) * IDLE_CONFIG.ESSENCE.LEVEL_SCALE), 5)
  })
})

describe('idleConfig — combat difficulty #1847', () => {
  it('targets a ~65% idle win rate', () => {
    expect(IDLE_CONFIG.COMBAT.TARGET_WIN_RATE).toBe(0.65)
  })

  it('strengthens idle monsters by 10%', () => {
    expect(IDLE_CONFIG.COMBAT.MONSTER_POWER_MULT).toBe(1.1)
  })

  it('applies a 5-point miss malus to idle player attacks', () => {
    expect(IDLE_CONFIG.COMBAT.PLAYER_HIT_PENALTY).toBe(5)
  })
})
