import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { calculateIdleEssence as clientIdleEssence } from '../../utils/idleXpUtils'
import {
  OFFLINE_ESSENCE_MODIFIER,
  calculateIdleEssence as serverIdleEssence,
  loadEssenceRate,
} from '../../../api/idle-processor'
import {
  clearCacheForTesting,
  setCacheForTesting,
  type RemoteRuleKey,
} from '../../config/remoteConfig'
import { IDLE_CONFIG } from '../../config/idleConfig'

const LOCAL_BASE_RATE = IDLE_CONFIG.ESSENCE.BASE_RATE
const REMOTE_RATE = 0.36

const EMPTY_RULES: Record<RemoteRuleKey, number> = {
  'COMBAT.XP_WIN': 0,
  'COMBAT.XP_LOSS': 0,
  'PVE.STAT_MULTIPLIER': 0,
  'PVE.XP_MODIFIER': 0,
  'SHOP.PRICE_MULTIPLIER': 0,
  'LOOTBOX.EPIC_WEIGHT': 0,
  'IDLE.ESSENCE_RATE': 0,
}

function cacheRemoteRate(rate: number): void {
  setCacheForTesting({ ...EMPTY_RULES, 'IDLE.ESSENCE_RATE': rate })
}

function configClient(value: unknown): SupabaseClient {
  return {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: { key: 'IDLE.ESSENCE_RATE', value }, error: null }),
        }),
      }),
    }),
  } as unknown as SupabaseClient
}

function failingClient(): SupabaseClient {
  return {
    from: () => {
      throw new Error('network down')
    },
  } as unknown as SupabaseClient
}

function expectedEssence(baseRate: number, won = true, level = 10): number {
  const appliedRate = won ? baseRate : baseRate * IDLE_CONFIG.ESSENCE.LOSS_RATIO
  const levelScaling = 1 + (level - 1) * IDLE_CONFIG.ESSENCE.LEVEL_SCALE
  const earlyGameMult = level <= IDLE_CONFIG.ESSENCE.EARLY_GAME_MAX_LEVEL
    ? IDLE_CONFIG.ESSENCE.EARLY_GAME_MULT
    : 1
  return appliedRate * levelScaling * earlyGameMult
}

describe('IDLE.ESSENCE_RATE remote config', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-09-14T10:00:00Z'))
    clearCacheForTesting()
  })

  afterEach(() => {
    clearCacheForTesting()
    vi.useRealTimers()
  })

  it('applique la valeur distante côté client', () => {
    cacheRemoteRate(REMOTE_RATE)
    expect(clientIdleEssence(true, 10)).toBeCloseTo(expectedEssence(REMOTE_RATE), 10)
  })

  it('applique la valeur distante côté serveur', async () => {
    const rate = await loadEssenceRate(configClient(REMOTE_RATE))
    expect(rate).toBe(REMOTE_RATE)
    expect(serverIdleEssence(true, 10, 10, 10, rate)).toBeCloseTo(
      expectedEssence(REMOTE_RATE) * OFFLINE_ESSENCE_MODIFIER,
      10,
    )
  })

  it('garde la parité client/serveur pour une même valeur distante', async () => {
    cacheRemoteRate(REMOTE_RATE)
    const serverRate = await loadEssenceRate(configClient(REMOTE_RATE))
    for (const level of [1, 5, 10, 20]) {
      for (const won of [true, false]) {
        const client = clientIdleEssence(won, level, 12, 8)
        const server = serverIdleEssence(won, level, 12, 8, serverRate)
        expect(server).toBeCloseTo(client * OFFLINE_ESSENCE_MODIFIER, 10)
      }
    }
  })

  it('retombe sur les constantes locales quand le réseau échoue des deux côtés', async () => {
    expect(clientIdleEssence(true, 10)).toBeCloseTo(expectedEssence(LOCAL_BASE_RATE), 10)
    const rate = await loadEssenceRate(failingClient())
    expect(rate).toBe(LOCAL_BASE_RATE)
    expect(serverIdleEssence(true, 10, 10, 10, rate)).toBeCloseTo(
      expectedEssence(LOCAL_BASE_RATE) * OFFLINE_ESSENCE_MODIFIER,
      10,
    )
  })

  it('ignore une valeur distante invalide côté serveur', async () => {
    for (const invalid of [NaN, Infinity, -1, 'oops'] as unknown[]) {
      expect(await loadEssenceRate(configClient(invalid))).toBe(LOCAL_BASE_RATE)
    }
  })

  it('ignore une valeur distante invalide côté client', () => {
    cacheRemoteRate(NaN)
    expect(clientIdleEssence(true, 10)).toBeCloseTo(expectedEssence(LOCAL_BASE_RATE), 10)
  })
})
