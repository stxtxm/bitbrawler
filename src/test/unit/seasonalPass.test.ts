import { describe, it, expect } from 'vitest'
import {
  SEASONAL_PASS_TIERS,
  PASS_MAX_TIER,
  PASS_MAX_XP,
  PASS_MAX_LEVEL,
  PASS_SEASON_DAYS,
  PASS_BUFFER_DAYS,
  PASS_SEASON_CYCLE_DAYS,
  PASS_SEASON_THEMES,
  PASS_PREMIUM_REWARDS,
  getSeasonId,
  getSeasonDay,
  isSeasonBufferDay,
  getSeasonTheme,
  getPassTierForXp,
  getPassTier,
  getPassProgressPct,
  getNextTierXp,
  getXpToNextTier,
  PASS_XP_SOURCES,
} from '../../data/seasonalPass'

describe('seasonalPass config', () => {
  it('has exactly 30 tiers', () => {
    expect(SEASONAL_PASS_TIERS).toHaveLength(30)
    expect(PASS_MAX_TIER).toBe(30)
  })

  it('tiers are sequential level 1..30', () => {
    SEASONAL_PASS_TIERS.forEach((t, i) => {
      expect(t.level).toBe(i + 1)
    })
  })

  it('PASS_MAX_LEVEL stays aligned with the tier track', () => {
    expect(PASS_MAX_LEVEL).toBe(SEASONAL_PASS_TIERS.length)
  })

  it('xpRequired is strictly increasing', () => {
    for (let i = 1; i < SEASONAL_PASS_TIERS.length; i++) {
      expect(SEASONAL_PASS_TIERS[i].xpRequired).toBeGreaterThan(SEASONAL_PASS_TIERS[i - 1].xpRequired)
    }
  })

  it('reward types are known free-track types', () => {
    const allowed = new Set(['essence', 'reroll', 'pity', 'biome_token', 'skin', 'palette', 'frame'])
    SEASONAL_PASS_TIERS.forEach(t => {
      expect(allowed.has(t.reward.type)).toBe(true)
      expect(t.reward.amount).toBeGreaterThan(0)
    })
  })

  it('contains essence rewards with amounts 5/10/15', () => {
    const essenceAmounts = SEASONAL_PASS_TIERS.filter(t => t.reward.type === 'essence').map(t => t.reward.amount)
    expect(essenceAmounts.length).toBeGreaterThan(0)
    essenceAmounts.forEach(a => expect([5, 10, 15].includes(a)).toBe(true))
  })

  it('contains at least one reroll reward', () => {
    expect(SEASONAL_PASS_TIERS.some(t => t.reward.type === 'reroll')).toBe(true)
  })

  it('contains at least one pity reward with amount 2', () => {
    const pity = SEASONAL_PASS_TIERS.filter(t => t.reward.type === 'pity')
    expect(pity.length).toBeGreaterThan(0)
    pity.forEach(p => expect(p.reward.amount).toBe(2))
  })

  it('contains at least one biome_token reward', () => {
    expect(SEASONAL_PASS_TIERS.some(t => t.reward.type === 'biome_token')).toBe(true)
  })

  it('exposes cosmetic rewards without any stat field', () => {
    const cosmetics = SEASONAL_PASS_TIERS.filter(t => ['skin', 'palette', 'frame'].includes(t.reward.type))
    expect(cosmetics.length).toBeGreaterThanOrEqual(3)
    cosmetics.forEach(t => {
      expect(Object.keys(t.reward).sort()).toEqual(['amount', 'type'])
    })
  })

  it('PASS_MAX_XP equals last tier xpRequired', () => {
    expect(PASS_MAX_XP).toBe(SEASONAL_PASS_TIERS[SEASONAL_PASS_TIERS.length - 1].xpRequired)
  })

  it('PASS_XP_SOURCES has fight, forge, idle', () => {
    expect(PASS_XP_SOURCES.fight).toBeGreaterThan(0)
    expect(PASS_XP_SOURCES.forge).toBeGreaterThan(0)
    expect(PASS_XP_SOURCES.idle).toBeGreaterThan(0)
  })
})

describe('season calendar', () => {
  it('runs 14 days plus 1-2 buffer days', () => {
    expect(PASS_SEASON_DAYS).toBe(14)
    expect(PASS_BUFFER_DAYS).toBeGreaterThanOrEqual(1)
    expect(PASS_BUFFER_DAYS).toBeLessThanOrEqual(2)
    expect(PASS_SEASON_CYCLE_DAYS).toBe(PASS_SEASON_DAYS + PASS_BUFFER_DAYS)
  })

  it('formats season ids as YYYY-Snn', () => {
    const id = getSeasonId(new Date('2026-01-01T12:00:00+01:00'))
    expect(id).toMatch(/^\d{4}-S\d{2}$/)
    expect(id).toBe('2026-S01')
  })

  it('keeps the same key during buffer days then resets', () => {
    const active = new Date('2026-01-14T12:00:00+01:00')
    const buffer = new Date('2026-01-15T12:00:00+01:00')
    const next = new Date('2026-01-17T12:00:00+01:00')
    expect(getSeasonId(active)).toBe('2026-S01')
    expect(getSeasonId(buffer)).toBe('2026-S01')
    expect(getSeasonId(next)).toBe('2026-S02')
    expect(isSeasonBufferDay(active)).toBe(false)
    expect(isSeasonBufferDay(buffer)).toBe(true)
    expect(getSeasonDay(buffer)).toBe(PASS_SEASON_DAYS + 1)
  })

  it('resolves the day in Europe/Paris, not UTC', () => {
    expect(getSeasonId(new Date('2026-01-16T22:30:00Z'))).toBe('2026-S01')
    expect(getSeasonId(new Date('2026-01-16T23:30:00Z'))).toBe('2026-S02')
  })

  it('numbers seasons with two digits', () => {
    const id = getSeasonId(new Date('2026-12-31T12:00:00+01:00'))
    expect(id).toMatch(/^2026-S\d{2}$/)
    expect(id).toBe('2026-S23')
  })
})

describe('season themes', () => {
  it('has 2-3 unique cosmetic themes', () => {
    expect(PASS_SEASON_THEMES.length).toBeGreaterThanOrEqual(2)
    expect(PASS_SEASON_THEMES.length).toBeLessThanOrEqual(3)
    expect(new Set(PASS_SEASON_THEMES.map(t => t.id)).size).toBe(PASS_SEASON_THEMES.length)
  })

  it('themes carry no stat fields', () => {
    PASS_SEASON_THEMES.forEach(theme => {
      expect('stats' in theme).toBe(false)
      expect(theme.accent).toMatch(/^#[0-9a-f]{6}$/i)
      expect(theme.background).toMatch(/^#[0-9a-f]{6}$/i)
      expect(theme.frame).toMatch(/^#[0-9a-f]{6}$/i)
    })
  })

  it('rotates the theme between consecutive seasons', () => {
    const first = getSeasonTheme('2026-S01')
    const second = getSeasonTheme('2026-S02')
    expect(PASS_SEASON_THEMES).toContain(first)
    expect(first).not.toBe(second)
  })

  it('falls back to the first theme for an invalid id', () => {
    expect(getSeasonTheme('not-a-season')).toBe(PASS_SEASON_THEMES[0])
  })
})

describe('season calibration', () => {
  const dailyXp = PASS_XP_SOURCES.fight + PASS_XP_SOURCES.forge + PASS_XP_SOURCES.idle

  it('reaches tier 30 in 10-12 days on a one-fight day', () => {
    const days = PASS_MAX_XP / dailyXp
    expect(days).toBeGreaterThanOrEqual(10)
    expect(days).toBeLessThanOrEqual(12)
  })

  it('finishes before the season ends', () => {
    expect(PASS_MAX_XP).toBeLessThan(PASS_SEASON_DAYS * dailyXp)
  })

  it('weights the single observed fight as the main source', () => {
    expect(PASS_XP_SOURCES.fight).toBeGreaterThanOrEqual(PASS_XP_SOURCES.forge + PASS_XP_SOURCES.idle)
  })
})

describe('getPassTierForXp', () => {
  it('returns 0 when xp is 0', () => {
    expect(getPassTierForXp(0)).toBe(0)
  })

  it('returns 1 when xp equals first tier requirement', () => {
    expect(getPassTierForXp(SEASONAL_PASS_TIERS[0].xpRequired)).toBe(1)
  })

  it('returns correct tier for xp between thresholds', () => {
    const t1 = SEASONAL_PASS_TIERS[0].xpRequired
    expect(getPassTierForXp(t1 - 1)).toBe(0)
    expect(getPassTierForXp(t1)).toBe(1)
    const t5 = SEASONAL_PASS_TIERS[4].xpRequired
    expect(getPassTierForXp(t5)).toBe(5)
    expect(getPassTierForXp(t5 - 1)).toBe(4)
  })

  it('returns 30 when xp >= max', () => {
    expect(getPassTierForXp(PASS_MAX_XP)).toBe(30)
    expect(getPassTierForXp(PASS_MAX_XP + 1000)).toBe(30)
  })
})

describe('getPassProgressPct', () => {
  it('returns 0 at 0 xp', () => {
    expect(getPassProgressPct(0)).toBe(0)
  })

  it('returns 100 at max xp', () => {
    expect(getPassProgressPct(PASS_MAX_XP)).toBe(100)
    expect(getPassProgressPct(PASS_MAX_XP + 500)).toBe(100)
  })

  it('returns proportional percentage', () => {
    const half = Math.floor(PASS_MAX_XP / 2)
    const pct = getPassProgressPct(half)
    expect(pct).toBeGreaterThan(40)
    expect(pct).toBeLessThan(60)
  })
})

describe('getNextTierXp / getXpToNextTier', () => {
  it('returns first tier xp when at 0', () => {
    expect(getNextTierXp(0)).toBe(SEASONAL_PASS_TIERS[0].xpRequired)
    expect(getXpToNextTier(0)).toBe(SEASONAL_PASS_TIERS[0].xpRequired)
  })

  it('returns null / 0 when at max', () => {
    expect(getNextTierXp(PASS_MAX_XP)).toBeNull()
    expect(getXpToNextTier(PASS_MAX_XP)).toBe(0)
  })

  it('returns correct next tier after tier 5', () => {
    const xp = SEASONAL_PASS_TIERS[4].xpRequired
    expect(getNextTierXp(xp)).toBe(SEASONAL_PASS_TIERS[5].xpRequired)
  })
})

describe('getPassTier', () => {
  it('returns tier by level', () => {
    expect(getPassTier(1)?.level).toBe(1)
    expect(getPassTier(30)?.level).toBe(30)
  })

  it('returns undefined for invalid level', () => {
    expect(getPassTier(99)).toBeUndefined()
    expect(getPassTier(0)).toBeUndefined()
  })
})

describe('PASS_PREMIUM_REWARDS', () => {
  it('exposes at least one cosmetic reward', () => {
    expect(PASS_PREMIUM_REWARDS.length).toBeGreaterThan(0)
  })

  it('only contains cosmetic reward types, never stats', () => {
    const cosmetics = new Set(['skin', 'palette', 'frame', 'cosmetic_frag'])
    PASS_PREMIUM_REWARDS.forEach(r => {
      expect(cosmetics.has(r.type)).toBe(true)
      expect(r.label.length).toBeGreaterThan(0)
      expect(r.amount).toBeGreaterThan(0)
    })
  })

  it('uses unique tiers within the 1..30 track', () => {
    const tiers = PASS_PREMIUM_REWARDS.map(r => r.tier)
    expect(new Set(tiers).size).toBe(tiers.length)
    tiers.forEach(tier => {
      expect(Number.isInteger(tier)).toBe(true)
      expect(tier).toBeGreaterThanOrEqual(1)
      expect(tier).toBeLessThanOrEqual(PASS_MAX_LEVEL)
    })
  })
})
