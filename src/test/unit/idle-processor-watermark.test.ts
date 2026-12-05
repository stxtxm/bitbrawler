import { afterEach, describe, expect, it, vi } from 'vitest'
import { runIdleProcessor } from '../../../api/runIdleProcessor'
import { getServerDailyResetKey } from '../../../api/idle-processor'

const { createClientMock } = vi.hoisted(() => ({
  createClientMock: vi.fn(),
}))

vi.mock('@supabase/supabase-js', () => ({
  createClient: (...args: unknown[]) => createClientMock(...args),
}))

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('idle processor watermark', () => {
  it('keeps short absences so they accumulate into an offline XP fight', async () => {
    vi.useFakeTimers()
    const start = Date.parse('2026-09-14T10:00:00Z')
    vi.setSystemTime(start)

    const lastIdleCheck = new Date(start).toISOString()
    const row = {
      id: 'hero-id',
      name: 'Test Hero',
      level: 1,
      hp: 100,
      max_hp: 100,
      strength: 10,
      vitality: 10,
      dexterity: 10,
      luck: 10,
      intelligence: 10,
      focus: 10,
      experience: 0,
      stat_points: 0,
      last_idle_check: lastIdleCheck,
      last_active: lastIdleCheck,
      auto_mode: false,
      is_bot: false,
      equipped_items: { weapon: null, armor: null, accessory: null },
      idle_streak: 0,
      idle_max_streak: 0,
      idle_total_kills: 0,
      idle_total_xp: 0,
      essence: 0,
      last_daily_essence_claim: getServerDailyResetKey(start - 24 * 60 * 60_000),
      idle_boost_until: null as string | null,
      idle_boost_mult: 1,
    }
    const writes: Array<Record<string, unknown>> = []
    const client = {
      from: () => {
        let selected = ''
        const builder = {
          select(columns: string) {
            selected = columns
            return builder
          },
          eq() {
            return builder
          },
          single: async () => ({
            data: selected === 'last_idle_check'
              ? { last_idle_check: row.last_idle_check }
              : row,
            error: null,
          }),
          update(values: Record<string, unknown>) {
            writes.push(values)
            Object.assign(row, values)
            return { eq: async () => ({ error: null }) }
          },
        }
        return builder
      },
    }
    createClientMock.mockReturnValue(client)

    const process = () => runIdleProcessor(
      new Request('https://example.test/api/idle-processor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ character_id: row.id }),
      }),
      { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'test-key' },
    )

    vi.setSystemTime(start + 5 * 60_000)
    const first = await process()
    const firstData = await first.json() as { fights: number; xp: number; updated: { lastIdleCheck: string } }
    expect(firstData.fights).toBe(0)
    expect(firstData.xp).toBe(0)
    expect(firstData.updated.lastIdleCheck).toBe(lastIdleCheck)
    expect(writes).toHaveLength(1)
    expect(writes[0]).not.toHaveProperty('last_idle_check')

    vi.setSystemTime(start + 13 * 60_000)
    const second = await process()
    const secondData = await second.json() as { fights: number; xp: number; updated: { lastIdleCheck: string } }
    expect(secondData.fights).toBe(1)
    expect(secondData.xp).toBeGreaterThan(0)
    expect(secondData.updated.lastIdleCheck).not.toBe(lastIdleCheck)
    expect(writes).toHaveLength(2)
    expect(writes[1]).toHaveProperty('last_idle_check')
  })

  it('applies idle boost when active and not expired (XP multiplied)', async () => {
    vi.useFakeTimers()
    const start = Date.parse('2026-09-14T10:00:00Z')
    vi.setSystemTime(start)

    const lastIdleCheck = new Date(start).toISOString()
    const baseRow = {
      id: 'hero-id',
      name: 'Test Hero',
      level: 1,
      hp: 100,
      max_hp: 100,
      strength: 10,
      vitality: 10,
      dexterity: 10,
      luck: 10,
      intelligence: 10,
      focus: 10,
      experience: 0,
      stat_points: 0,
      last_idle_check: lastIdleCheck,
      last_active: lastIdleCheck,
      auto_mode: false,
      is_bot: false,
      equipped_items: { weapon: null, armor: null, accessory: null },
      idle_streak: 0,
      idle_max_streak: 0,
      idle_total_kills: 0,
      idle_total_xp: 0,
      essence: 0,
      last_daily_essence_claim: getServerDailyResetKey(start - 24 * 60 * 60_000),
      idle_boost_until: null as string | null,
      idle_boost_mult: 1,
    }

    const makeClient = (row: typeof baseRow) => ({
      from: () => {
        let selected = ''
        const builder = {
          select(columns: string) {
            selected = columns
            return builder
          },
          eq() {
            return builder
          },
          single: async () => ({
            data: selected === 'last_idle_check'
              ? { last_idle_check: row.last_idle_check }
              : row,
            error: null,
          }),
          update() {
            return { eq: async () => ({ error: null }) }
          },
        }
        return builder
      },
    })

    const process = () => runIdleProcessor(
      new Request('https://example.test/api/idle-processor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ character_id: baseRow.id }),
      }),
      { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'test-key' },
    )

    vi.setSystemTime(start + 13 * 60_000)
    const spy = vi.spyOn(Math, 'random').mockReturnValue(0.5)
    try {
      createClientMock.mockReturnValue(makeClient({ ...baseRow, idle_boost_until: null, idle_boost_mult: 1 }))
      const resNoBoost = await process()
      const dataNoBoost = await resNoBoost.json() as { fights: number; xp: number }
      expect(dataNoBoost.fights).toBe(1)
      const xpNoBoost = dataNoBoost.xp

      createClientMock.mockReturnValue(makeClient({
        ...baseRow,
        idle_boost_until: new Date(start + 60 * 60_000).toISOString(),
        idle_boost_mult: 2,
      }))
      const resBoost = await process()
      const dataBoost = await resBoost.json() as { fights: number; xp: number }
      expect(dataBoost.fights).toBe(1)
      expect(dataBoost.xp).toBeGreaterThanOrEqual(xpNoBoost * 2 - 2)
      expect(dataBoost.xp).toBeLessThanOrEqual(xpNoBoost * 2 + 2)
    } finally {
      spy.mockRestore()
    }
  })

  it('does not apply idle boost when expired (XP unchanged)', async () => {
    vi.useFakeTimers()
    const start = Date.parse('2026-09-14T10:00:00Z')
    vi.setSystemTime(start)

    const lastIdleCheck = new Date(start).toISOString()
    const baseRow = {
      id: 'hero-id',
      name: 'Test Hero',
      level: 1,
      hp: 100,
      max_hp: 100,
      strength: 10,
      vitality: 10,
      dexterity: 10,
      luck: 10,
      intelligence: 10,
      focus: 10,
      experience: 0,
      stat_points: 0,
      last_idle_check: lastIdleCheck,
      last_active: lastIdleCheck,
      auto_mode: false,
      is_bot: false,
      equipped_items: { weapon: null, armor: null, accessory: null },
      idle_streak: 0,
      idle_max_streak: 0,
      idle_total_kills: 0,
      idle_total_xp: 0,
      essence: 0,
      last_daily_essence_claim: getServerDailyResetKey(start - 24 * 60 * 60_000),
      idle_boost_until: null as string | null,
      idle_boost_mult: 1,
    }

    const makeClient = (row: typeof baseRow) => ({
      from: () => {
        let selected = ''
        const builder = {
          select(columns: string) {
            selected = columns
            return builder
          },
          eq() {
            return builder
          },
          single: async () => ({
            data: selected === 'last_idle_check'
              ? { last_idle_check: row.last_idle_check }
              : row,
            error: null,
          }),
          update() {
            return { eq: async () => ({ error: null }) }
          },
        }
        return builder
      },
    })

    const process = () => runIdleProcessor(
      new Request('https://example.test/api/idle-processor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ character_id: baseRow.id }),
      }),
      { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'test-key' },
    )

    vi.setSystemTime(start + 13 * 60_000)
    const spy = vi.spyOn(Math, 'random').mockReturnValue(0.5)
    try {
      createClientMock.mockReturnValue(makeClient({ ...baseRow, idle_boost_until: null, idle_boost_mult: 1 }))
      const resNoBoost = await process()
      const dataNoBoost = await resNoBoost.json() as { fights: number; xp: number }
      const xpNoBoost = dataNoBoost.xp

      createClientMock.mockReturnValue(makeClient({
        ...baseRow,
        idle_boost_until: new Date(start - 1000).toISOString(),
        idle_boost_mult: 3,
      }))
      const resExpired = await process()
      const dataExpired = await resExpired.json() as { fights: number; xp: number }
      expect(dataExpired.fights).toBe(1)
      expect(dataExpired.xp).toBe(xpNoBoost)
    } finally {
      spy.mockRestore()
    }
  })
})
