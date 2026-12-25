import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  applyDailyLoginClaim,
  buildIdleBatchUpdate,
  getServerDailyResetKey,
  isMissingIdleBatchFunction,
} from '../../../api/idle-processor'
import { runIdleProcessor } from '../../../api/runIdleProcessor'

const { createClientMock } = vi.hoisted(() => ({ createClientMock: vi.fn() }))

vi.mock('@supabase/supabase-js', () => ({
  createClient: (...args: unknown[]) => createClientMock(...args),
}))

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  createClientMock.mockReset()
})

const START = Date.parse('2026-12-05T10:00:00Z')

const makeRow = (lastIdleCheck: string) => ({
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
  last_daily_essence_claim: getServerDailyResetKey(START),
  idle_boost_until: null as string | null,
  idle_boost_mult: 1,
})

interface ClientOptions {
  rows?: Record<string, unknown>[]
  rpcResult?: { data: unknown; error: { code?: string; message: string } | null }
}

/** Minimal PostgREST-shaped client: only what the cron path touches. */
const makeClient = ({ rows = [], rpcResult }: ClientOptions) => {
  const orderCalls: unknown[][] = []
  const client = {
  orderCalls,
  from: () => {
    const builder = {
      select() { return builder },
      or() { return builder },
      is() { return builder },
      order(...args: unknown[]) { orderCalls.push(args); return builder },
      limit() { return builder },
      eq() { return builder },
      maybeSingle: async () => ({ data: null, error: null }),
      // Anti-conflict read of the legacy path.
      single: async () => ({ data: null, error: null }),
      update: () => ({ eq: async () => ({ error: null }) }),
      then: (resolve: (value: unknown) => unknown) => resolve({ data: rows, error: null }),
    }
    return builder
  },
  rpc: vi.fn(async () => rpcResult ?? { data: rows.length, error: null }),
  }
  return client
}

const runCron = (client: unknown): Promise<Response> => {
  createClientMock.mockReturnValue(client)
  return runIdleProcessor(
    new Request('https://example.test/api/idle-processor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    }),
    { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'test-key' },
  )
}

describe('idle cron batches every write into one RPC', () => {
  it('builds one row per candidate, carrying the value the sweep read', () => {
    vi.useFakeTimers()
    vi.setSystemTime(START)
    const lastCheck = new Date(START - 13 * 60_000).toISOString()
    const row = buildIdleBatchUpdate(
      {
        id: 'hero-id',
        char: makeRow(lastCheck) as any,
        lastCheck: Date.parse(lastCheck),
        dailyTrackingAvailable: true,
      },
      1,
      START,
    )
    expect(row).not.toBeNull()
    expect(row?.id).toBe('hero-id')
    // The RPC refuses the row when this value moved in the meantime.
    expect(row?.expected_last_check).toBe(lastCheck)
    // A 13-minute gap is past IDLE_SWEEP_WINDOW_MS: the new watermark is written.
    expect(row?.last_idle_check).toBe(new Date(START).toISOString())
    expect(Number(row?.idle_total_xp)).toBeGreaterThan(0)
  })

  it('skips a character with nothing to persist (no budget, daily claim already taken)', () => {
    vi.useFakeTimers()
    vi.setSystemTime(START)
    const lastCheck = new Date(START - 60_000).toISOString()
    const char = makeRow(lastCheck)
    const { character, claimed } = applyDailyLoginClaim(char as any, true, START)
    const row = buildIdleBatchUpdate(
      { id: 'hero-id', char: character as any, lastCheck: Date.parse(lastCheck), dailyTrackingAvailable: true },
      1,
      START,
    )
    expect(claimed).toBeGreaterThan(0)
    // The daily claim already happened at START, so a second one is not due.
    expect(row).toBeNull()
  })

  it('writes the whole batch with a single RPC call and one candidate SELECT', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(START)
    const lastCheck = new Date(START - 13 * 60_000).toISOString()
    const rows = [makeRow(lastCheck), { ...makeRow(lastCheck), id: 'hero-2' }]
    const client = makeClient({ rows })

    const res = await runCron(client)
    const body = (await res.json()) as { mode: string; processed: number; applied: number }

    expect(res.status).toBe(200)
    expect(body.mode).toBe('batch')
    expect(body.processed).toBe(2)
    expect(body.applied).toBe(2)
    expect(client.rpc).toHaveBeenCalledTimes(1)
    const call = client.rpc.mock.calls[0] as unknown as [string, { p_updates: unknown[] }]
    const [fn, args] = call
    expect(fn).toBe('apply_idle_updates')
    expect(args.p_updates).toHaveLength(2)
  })

  it('sweeps the oldest idle checks first so deep rows cannot starve', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(START)
    const lastCheck = new Date(START - 13 * 60_000).toISOString()
    const client = makeClient({ rows: [makeRow(lastCheck)] })

    const res = await runCron(client)

    expect(res.status).toBe(200)
    // Without this ordering the sweep re-picks the first physical rows every
    // 12 minutes and deeper characters never receive offline XP/essence.
    expect(client.orderCalls).toContainEqual([
      'last_idle_check',
      { ascending: true, nullsFirst: true },
    ])
  })

  it('falls back to per-character writes while the migration is pending', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(START)
    const lastCheck = new Date(START - 13 * 60_000).toISOString()
    const client = makeClient({
      rows: [makeRow(lastCheck)],
      rpcResult: { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.apply_idle_updates' } },
    })

    const res = await runCron(client)
    const body = (await res.json()) as { mode: string; applied: number }

    expect(res.status).toBe(200)
    expect(body.mode).toBe('legacy')
    expect(body.applied).toBe(1)
  })

  it('surfaces a real write failure instead of silently granting nothing', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(START)
    const lastCheck = new Date(START - 13 * 60_000).toISOString()
    const client = makeClient({
      rows: [makeRow(lastCheck)],
      rpcResult: { data: null, error: { code: '42501', message: 'permission denied for function apply_idle_updates' } },
    })

    const res = await runCron(client)
    expect(res.status).toBe(500)
    expect(((await res.json()) as { error: string }).error).toMatch(/permission denied/)
  })

  it('recognises a missing RPC from either PostgREST or Postgres', () => {
    expect(isMissingIdleBatchFunction({ code: 'PGRST202', message: 'Could not find the function' })).toBe(true)
    expect(isMissingIdleBatchFunction({ code: '42883', message: 'function does not exist' })).toBe(true)
    expect(isMissingIdleBatchFunction({
      message: 'Could not find a relationship with apply_idle_updates in the schema cache',
    })).toBe(true)
    expect(isMissingIdleBatchFunction({ code: '42501', message: 'permission denied' })).toBe(false)
    expect(isMissingIdleBatchFunction(null)).toBe(false)
  })
})