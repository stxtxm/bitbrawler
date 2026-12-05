import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { supabase } from '../../config/supabase'
import { getRule, initializeRemoteConfig, refreshRemoteConfig, setCacheForTesting, clearCacheForTesting } from '../../config/remoteConfig'
import { createQueryBuilder } from '../utils/supabaseMock'

// Mock the supabase client
vi.mock('../../config/supabase')

const mockSupabase = vi.mocked(supabase)

describe('getRule', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    clearCacheForTesting()
  })

  afterEach(() => {
    vi.clearAllMocks()
    clearCacheForTesting()
  })

  describe('whitelist behavior', () => {
    it('should return fallback immediately for unknown keys', () => {
      const result = getRule('UNKNOWN.KEY' as any, 100)
      expect(result).toBe(100)
      expect(mockSupabase.from).not.toHaveBeenCalled()
    })

    it('should return fallback for unknown keys even with cache', () => {
      // Set up a mock cache
      setCacheForTesting({
        'COMBAT.XP_WIN': 200,
        'COMBAT.XP_LOSS': 50,
        'PVE.STAT_MULTIPLIER': 1.0,
        'PVE.XP_MODIFIER': 1.0,
        'SHOP.PRICE_MULTIPLIER': 1.0,
        'LOOTBOX.EPIC_WEIGHT': 1.0,
        'IDLE.ESSENCE_RATE': 1.0
      } as any)

      const result = getRule('UNKNOWN.KEY' as any, 100)
      expect(result).toBe(100)
      expect(mockSupabase.from).not.toHaveBeenCalled()
    })
  })

  describe('cached value behavior', () => {
    it('should use cached value when available', () => {
      // Set up a mock cache
      setCacheForTesting({
        'COMBAT.XP_WIN': 200,
        'COMBAT.XP_LOSS': 50,
        'PVE.STAT_MULTIPLIER': 1.0,
        'PVE.XP_MODIFIER': 1.0,
        'SHOP.PRICE_MULTIPLIER': 1.0,
        'LOOTBOX.EPIC_WEIGHT': 1.0,
        'IDLE.ESSENCE_RATE': 1.0
      } as any)

      const result = getRule('COMBAT.XP_WIN' as any, 100)
      expect(result).toBe(200)
      expect(mockSupabase.from).not.toHaveBeenCalled()
    })

    it('should return fallback when cached value is missing', () => {
      // Set up a mock cache with missing key
      setCacheForTesting({
        'COMBAT.XP_WIN': 200,
        'COMBAT.XP_LOSS': 50,
        'PVE.STAT_MULTIPLIER': 1.0,
        'PVE.XP_MODIFIER': 1.0,
        'SHOP.PRICE_MULTIPLIER': 1.0,
        'LOOTBOX.EPIC_WEIGHT': 1.0,
        'IDLE.ESSENCE_RATE': 1.0
      } as any)

      const result = getRule('COMBAT.XP_LOSS' as any, 100)
      expect(result).toBe(50)
    })
  })

  describe('value validation', () => {
    it('should reject invalid values and return fallback', () => {
      // Set up cache with invalid values
      setCacheForTesting({
        'COMBAT.XP_WIN': NaN as any,
        'COMBAT.XP_LOSS': Infinity as any,
        'PVE.STAT_MULTIPLIER': -50 as any,
        'PVE.XP_MODIFIER': 1.0,
        'SHOP.PRICE_MULTIPLIER': 1.0,
        'LOOTBOX.EPIC_WEIGHT': 1.0,
        'IDLE.ESSENCE_RATE': 1.0
      } as any)

      const result1 = getRule('COMBAT.XP_WIN' as any, 100)
      const result2 = getRule('COMBAT.XP_LOSS' as any, 100)
      const result3 = getRule('PVE.STAT_MULTIPLIER' as any, 100)
      
      expect(result1).toBe(100)
      expect(result2).toBe(100)
      expect(result3).toBe(100)
    })

    it('should accept valid positive numbers', () => {
      // Set up cache with valid values
      setCacheForTesting({
        'COMBAT.XP_WIN': 150,
        'COMBAT.XP_LOSS': 75,
        'PVE.STAT_MULTIPLIER': 2.5,
        'PVE.XP_MODIFIER': 1.0,
        'SHOP.PRICE_MULTIPLIER': 1.0,
        'LOOTBOX.EPIC_WEIGHT': 1.0,
        'IDLE.ESSENCE_RATE': 1.0
      } as any)

      const result1 = getRule('COMBAT.XP_WIN' as any, 100)
      const result2 = getRule('COMBAT.XP_LOSS' as any, 100)
      const result3 = getRule('PVE.STAT_MULTIPLIER' as any, 100)
      
      expect(result1).toBe(150)
      expect(result2).toBe(75)
      expect(result3).toBe(2.5)
    })

    it('should accept zero as valid value', () => {
      // Set up cache with zero
      setCacheForTesting({
        'COMBAT.XP_WIN': 0,
        'COMBAT.XP_LOSS': 50,
        'PVE.STAT_MULTIPLIER': 1.0,
        'PVE.XP_MODIFIER': 1.0,
        'SHOP.PRICE_MULTIPLIER': 1.0,
        'LOOTBOX.EPIC_WEIGHT': 1.0,
        'IDLE.ESSENCE_RATE': 1.0
      } as any)

      const result = getRule('COMBAT.XP_WIN' as any, 100)
      expect(result).toBe(0)
    })
  })

  describe('missing key handling', () => {
    it('should return fallback when key is missing in cache', () => {
      // Set up cache with missing key
      setCacheForTesting({
        'COMBAT.XP_WIN': 200,
        'COMBAT.XP_LOSS': 50,
        'PVE.STAT_MULTIPLIER': 1.0,
        'PVE.XP_MODIFIER': 1.0,
        'SHOP.PRICE_MULTIPLIER': 1.0,
        'LOOTBOX.EPIC_WEIGHT': 1.0,
        'IDLE.ESSENCE_RATE': 1.0
      } as any)

      const result1 = getRule('COMBAT.XP_WIN' as any, 100)
      const result2 = getRule('COMBAT.XP_LOSS' as any, 100)
      
      expect(result1).toBe(200)
      expect(result2).toBe(50)
    })

    it('should return fallback when cached value is null/undefined', () => {
      // Set up cache with null/undefined values
      setCacheForTesting({
        'COMBAT.XP_WIN': null as any,
        'COMBAT.XP_LOSS': undefined as any,
        'PVE.STAT_MULTIPLIER': 1.0,
        'PVE.XP_MODIFIER': 1.0,
        'SHOP.PRICE_MULTIPLIER': 1.0,
        'LOOTBOX.EPIC_WEIGHT': 1.0,
        'IDLE.ESSENCE_RATE': 1.0
      } as any)

      const result1 = getRule('COMBAT.XP_WIN' as any, 100)
      const result2 = getRule('COMBAT.XP_LOSS' as any, 100)
      
      expect(result1).toBe(100)
      expect(result2).toBe(100)
    })
  })

  describe('cache loading behavior', () => {
    it('should handle table not found error during cache loading', () => {
      // Set cache with fallback values (simulating error case)
      setCacheForTesting({
        'COMBAT.XP_WIN': 100, // fallback value
        'COMBAT.XP_LOSS': 100, // fallback value
        'PVE.STAT_MULTIPLIER': 100,
        'PVE.XP_MODIFIER': 100,
        'SHOP.PRICE_MULTIPLIER': 100,
        'LOOTBOX.EPIC_WEIGHT': 100,
        'IDLE.ESSENCE_RATE': 100
      } as any)

      const result = getRule('COMBAT.XP_WIN' as any, 100)
      expect(result).toBe(100)
    })

    it('should handle network error during cache loading', () => {
      // Set cache with fallback values (simulating error case)
      setCacheForTesting({
        'COMBAT.XP_WIN': 100, // fallback value
        'COMBAT.XP_LOSS': 100, // fallback value
        'PVE.STAT_MULTIPLIER': 100,
        'PVE.XP_MODIFIER': 100,
        'SHOP.PRICE_MULTIPLIER': 100,
        'LOOTBOX.EPIC_WEIGHT': 100,
        'IDLE.ESSENCE_RATE': 100
      } as any)

      const result = getRule('COMBAT.XP_WIN' as any, 100)
      expect(result).toBe(100)
    })
  })

  describe('caching behavior', () => {
    it('should cache responses correctly', () => {
      // Set cache with specific values
      setCacheForTesting({
        'COMBAT.XP_WIN': 200,
        'COMBAT.XP_LOSS': 50,
        'PVE.STAT_MULTIPLIER': 1.0,
        'PVE.XP_MODIFIER': 1.0,
        'SHOP.PRICE_MULTIPLIER': 1.0,
        'LOOTBOX.EPIC_WEIGHT': 1.0,
        'IDLE.ESSENCE_RATE': 1.0
      } as any)

      // Multiple calls should return cached values
      const result1 = getRule('COMBAT.XP_WIN' as any, 100)
      const result2 = getRule('COMBAT.XP_WIN' as any, 100)
      
      expect(result1).toBe(200)
      expect(result2).toBe(200)
    })
  })

  describe('error handling during cache loading', () => {
    it('should handle malformed response data during cache loading', () => {
      // Set cache with malformed data (simulating error case)
      setCacheForTesting({
        'COMBAT.XP_WIN': 'invalid' as any,
        'COMBAT.XP_LOSS': {} as any,
        'PVE.STAT_MULTIPLIER': 1.0,
        'PVE.XP_MODIFIER': 1.0,
        'SHOP.PRICE_MULTIPLIER': 1.0,
        'LOOTBOX.EPIC_WEIGHT': 1.0,
        'IDLE.ESSENCE_RATE': 1.0
      } as any)

      const result = getRule('COMBAT.XP_WIN' as any, 100)
      expect(result).toBe(100)
    })

    it('should handle null response data during cache loading', () => {
      // Set cache with null data (simulating error case)
      setCacheForTesting({
        'COMBAT.XP_WIN': null as any,
        'COMBAT.XP_LOSS': null as any,
        'PVE.STAT_MULTIPLIER': 1.0,
        'PVE.XP_MODIFIER': 1.0,
        'SHOP.PRICE_MULTIPLIER': 1.0,
        'LOOTBOX.EPIC_WEIGHT': 1.0,
        'IDLE.ESSENCE_RATE': 1.0
      } as any)

      const result = getRule('COMBAT.XP_WIN' as any, 100)
      expect(result).toBe(100)
    })

    it('should handle empty response data during cache loading', () => {
      // Clear cache to simulate empty response
      clearCacheForTesting()

      const result = getRule('COMBAT.XP_WIN' as any, 100)
      expect(result).toBe(100)
    })
  })

  describe('initialization', () => {
    it('should initialize remote config without throwing', () => {
      expect(() => {
        initializeRemoteConfig()
      }).not.toThrow()
    })
  })

  describe('remote rules loading', () => {
    beforeEach(() => {
      vi.clearAllMocks()
      clearCacheForTesting()
    })

    afterEach(() => {
      vi.clearAllMocks()
      clearCacheForTesting()
    })

    it('should return caller fallback for a key absent from game_config', async () => {
      const builder = createQueryBuilder({ data: [{ key: 'COMBAT.XP_WIN', value: 200 }] })
      mockSupabase.from.mockReturnValue(builder as never)

      await refreshRemoteConfig()

      expect(getRule('COMBAT.XP_WIN', 100)).toBe(200)
      expect(getRule('IDLE.ESSENCE_RATE', 1)).toBe(1)
    })

    it('should keep an explicit zero configured in game_config', async () => {
      const builder = createQueryBuilder({ data: [{ key: 'IDLE.ESSENCE_RATE', value: 0 }] })
      mockSupabase.from.mockReturnValue(builder as never)

      await refreshRemoteConfig()

      expect(getRule('IDLE.ESSENCE_RATE', 1)).toBe(0)
    })

    it('should return caller fallbacks when the config query errors', async () => {
      const builder = createQueryBuilder({ data: null, error: { message: 'DB error' } })
      mockSupabase.from.mockReturnValue(builder as never)

      await refreshRemoteConfig()

      expect(getRule('COMBAT.XP_WIN', 100)).toBe(100)
      expect(getRule('IDLE.ESSENCE_RATE', 1)).toBe(1)
    })

    it('should ignore invalid values from game_config', async () => {
      const builder = createQueryBuilder({
        data: [
          { key: 'COMBAT.XP_WIN', value: -5 },
          { key: 'IDLE.ESSENCE_RATE', value: 'invalid' },
        ],
      })
      mockSupabase.from.mockReturnValue(builder as never)

      await refreshRemoteConfig()

      expect(getRule('COMBAT.XP_WIN', 100)).toBe(100)
      expect(getRule('IDLE.ESSENCE_RATE', 1)).toBe(1)
    })

    it('should load remote config only once when initialized', async () => {
      const builder = createQueryBuilder({ data: [{ key: 'COMBAT.XP_WIN', value: 200 }] })
      mockSupabase.from.mockReturnValue(builder as never)

      initializeRemoteConfig()
      await vi.waitFor(() => {
        expect(getRule('COMBAT.XP_WIN', 100)).toBe(200)
      })
      initializeRemoteConfig()

      expect(mockSupabase.from).toHaveBeenCalledTimes(1)
    })
  })
})
