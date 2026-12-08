import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  loadPassProgress,
  savePassProgress,
  clearPassProgress,
  addPassXpStorage,
  claimPassTierStorage,
  isPassTierClaimed,
  getPassStorageKey,
  normalizePassProgress,
  mergePassProgress,
  isMissingSeasonProgressTable,
  isSyncableCharacterId,
  loadSeasonProgress,
  saveSeasonProgress,
  hydratePassProgress,
} from '../../utils/passStorage'

const supabaseMock = vi.hoisted(() => ({
  from: vi.fn(),
  select: vi.fn(),
  eq: vi.fn(),
  maybeSingle: vi.fn(),
  upsert: vi.fn(),
}))

vi.mock('../../config/supabase', () => ({
  supabase: { from: supabaseMock.from },
}))

const SEASON = '2026-09'
const CHAR = 'char-123'
const UUID = '11111111-1111-4111-8111-111111111111'

describe('passStorage', () => {
  beforeEach(() => {
    clearPassProgress()
    localStorage.clear()
    supabaseMock.from.mockReset()
    supabaseMock.select.mockReset()
    supabaseMock.eq.mockReset()
    supabaseMock.maybeSingle.mockReset()
    supabaseMock.upsert.mockReset()
    supabaseMock.select.mockReturnValue({ eq: supabaseMock.eq })
    supabaseMock.eq.mockReturnValue({ eq: supabaseMock.eq, maybeSingle: supabaseMock.maybeSingle })
    supabaseMock.from.mockReturnValue({
      select: supabaseMock.select,
      upsert: supabaseMock.upsert,
    })
  })

  it('returns default progress when nothing stored', () => {
    expect(loadPassProgress(SEASON, CHAR)).toEqual({ xp: 0, claimed: [] })
  })

  it('saves and loads progress', () => {
    savePassProgress(SEASON, { xp: 250, claimed: [1, 2] }, CHAR)
    expect(loadPassProgress(SEASON, CHAR)).toEqual({ xp: 250, claimed: [1, 2] })
  })

  it('storage key includes season and character', () => {
    expect(getPassStorageKey(SEASON, CHAR)).toBe(`pass_progress_${SEASON}_${CHAR}`)
    expect(getPassStorageKey(SEASON)).toBe(`pass_progress_${SEASON}`)
  })

  it('isolates progress per season', () => {
    savePassProgress('2026-09', { xp: 100, claimed: [1] }, CHAR)
    savePassProgress('2026-10', { xp: 500, claimed: [1, 2, 3] }, CHAR)
    expect(loadPassProgress('2026-09', CHAR).xp).toBe(100)
    expect(loadPassProgress('2026-10', CHAR).xp).toBe(500)
  })

  it('isolates progress per character', () => {
    savePassProgress(SEASON, { xp: 100, claimed: [1] }, 'char-A')
    savePassProgress(SEASON, { xp: 900, claimed: [1, 2] }, 'char-B')
    expect(loadPassProgress(SEASON, 'char-A').xp).toBe(100)
    expect(loadPassProgress(SEASON, 'char-B').xp).toBe(900)
  })

  it('persists to localStorage', () => {
    savePassProgress(SEASON, { xp: 300, claimed: [1] }, CHAR)
    const raw = localStorage.getItem(getPassStorageKey(SEASON, CHAR))
    expect(raw).toBeTruthy()
    expect(JSON.parse(raw!).xp).toBe(300)
  })

  it('clearPassProgress removes specific season+char', () => {
    savePassProgress(SEASON, { xp: 100, claimed: [1] }, CHAR)
    savePassProgress(SEASON, { xp: 200, claimed: [2] }, 'other')
    clearPassProgress(SEASON, CHAR)
    expect(loadPassProgress(SEASON, CHAR)).toEqual({ xp: 0, claimed: [] })
    expect(loadPassProgress(SEASON, 'other')).toEqual({ xp: 200, claimed: [2] })
  })

  it('clearPassProgress without args clears all', () => {
    savePassProgress(SEASON, { xp: 100, claimed: [] }, CHAR)
    savePassProgress('2026-10', { xp: 200, claimed: [] }, CHAR)
    clearPassProgress()
    expect(loadPassProgress(SEASON, CHAR)).toEqual({ xp: 0, claimed: [] })
    expect(loadPassProgress('2026-10', CHAR)).toEqual({ xp: 0, claimed: [] })
  })

  it('addPassXpStorage increments xp', () => {
    savePassProgress(SEASON, { xp: 100, claimed: [] }, CHAR)
    const next = addPassXpStorage(SEASON, 50, CHAR)
    expect(next.xp).toBe(150)
    expect(loadPassProgress(SEASON, CHAR).xp).toBe(150)
  })

  it('addPassXpStorage ignores negative amount', () => {
    savePassProgress(SEASON, { xp: 100, claimed: [] }, CHAR)
    const next = addPassXpStorage(SEASON, -20, CHAR)
    expect(next.xp).toBe(100)
  })

  it('claimPassTierStorage adds tier to claimed', () => {
    savePassProgress(SEASON, { xp: 500, claimed: [] }, CHAR)
    expect(claimPassTierStorage(SEASON, 2, CHAR)).toBe(true)
    expect(loadPassProgress(SEASON, CHAR).claimed).toContain(2)
  })

  it('claimPassTierStorage returns false if already claimed', () => {
    savePassProgress(SEASON, { xp: 500, claimed: [2] }, CHAR)
    expect(claimPassTierStorage(SEASON, 2, CHAR)).toBe(false)
  })

  it('claimPassTierStorage sorts claimed tiers', () => {
    savePassProgress(SEASON, { xp: 500, claimed: [5] }, CHAR)
    claimPassTierStorage(SEASON, 2, CHAR)
    expect(loadPassProgress(SEASON, CHAR).claimed).toEqual([2, 5])
  })

  it('isPassTierClaimed works', () => {
    savePassProgress(SEASON, { xp: 100, claimed: [3] }, CHAR)
    expect(isPassTierClaimed(SEASON, 3, CHAR)).toBe(true)
    expect(isPassTierClaimed(SEASON, 4, CHAR)).toBe(false)
  })
})

describe('passStorage normalization', () => {
  beforeEach(() => {
    clearPassProgress()
    localStorage.clear()
  })

  it('floors xp and keeps it non-negative', () => {
    expect(normalizePassProgress({ xp: 12.9, claimed: [] })).toEqual({ xp: 12, claimed: [] })
    expect(normalizePassProgress({ xp: -5, claimed: [] })).toEqual({ xp: 0, claimed: [] })
    expect(normalizePassProgress({ xp: Number.NaN, claimed: [] })).toEqual({ xp: 0, claimed: [] })
  })

  it('sorts and dedupes claimed, drops invalid entries', () => {
    const normalized = normalizePassProgress({ xp: 10, claimed: [3, 1, 3, 0, -2, 1.5, 2] })
    expect(normalized.claimed).toEqual([1, 2, 3])
  })

  it('keeps a boolean premium flag and omits non-boolean ones', () => {
    expect(normalizePassProgress({ xp: 0, claimed: [], premium: true }).premium).toBe(true)
    expect('premium' in normalizePassProgress({ xp: 0, claimed: [], premium: 'yes' })).toBe(false)
  })

  it('sanitizes corrupted localStorage payloads on load', () => {
    localStorage.setItem(
      getPassStorageKey(SEASON, CHAR),
      JSON.stringify({ xp: 'oops', claimed: [2, 2, 1, 'x'] }),
    )
    expect(loadPassProgress(SEASON, CHAR)).toEqual({ xp: 0, claimed: [1, 2] })
  })

  it('persists premium across save/load', () => {
    savePassProgress(SEASON, { xp: 40, claimed: [1], premium: true }, CHAR)
    expect(loadPassProgress(SEASON, CHAR)).toEqual({ xp: 40, claimed: [1], premium: true })
  })

  it('mergePassProgress unions claims and keeps the highest xp', () => {
    const merged = mergePassProgress(
      { xp: 50, claimed: [1, 3] },
      { xp: 80, claimed: [2, 3], premium: true },
    )
    expect(merged).toEqual({ xp: 80, claimed: [1, 2, 3], premium: true })
  })

  it('mergePassProgress falls back to the local track without remote data', () => {
    expect(mergePassProgress({ xp: 10, claimed: [2] }, null)).toEqual({ xp: 10, claimed: [2] })
  })
})

describe('passStorage season_progress sync (optional table)', () => {
  beforeEach(() => {
    clearPassProgress()
    localStorage.clear()
    supabaseMock.from.mockClear()
    supabaseMock.select.mockClear()
    supabaseMock.eq.mockClear()
    supabaseMock.maybeSingle.mockReset()
    supabaseMock.upsert.mockReset()
    supabaseMock.select.mockReturnValue({ eq: supabaseMock.eq })
    supabaseMock.eq.mockReturnValue({ eq: supabaseMock.eq, maybeSingle: supabaseMock.maybeSingle })
    supabaseMock.from.mockReturnValue({
      select: supabaseMock.select,
      upsert: supabaseMock.upsert,
    })
  })

  it('detects a missing table from Postgres and PostgREST error codes', () => {
    expect(isMissingSeasonProgressTable({ code: '42P01' })).toBe(true)
    expect(isMissingSeasonProgressTable({ code: 'PGRST205' })).toBe(true)
    expect(isMissingSeasonProgressTable({ message: 'relation "season_progress" does not exist' })).toBe(true)
    expect(isMissingSeasonProgressTable({ code: '23505', message: 'duplicate key' })).toBe(false)
    expect(isMissingSeasonProgressTable(null)).toBe(false)
  })

  it('only syncs UUID character ids', () => {
    expect(isSyncableCharacterId(UUID)).toBe(true)
    expect(isSyncableCharacterId('char-123')).toBe(false)
    expect(isSyncableCharacterId(undefined)).toBe(false)
  })

  it('reads a season row and normalizes it', async () => {
    supabaseMock.maybeSingle.mockResolvedValue({
      data: { xp: 120, claimed: [2, 1, 2], premium: true },
      error: null,
    })
    await expect(loadSeasonProgress(SEASON, UUID)).resolves.toEqual({
      xp: 120,
      claimed: [1, 2],
      premium: true,
    })
  })

  it('returns null when the table is missing', async () => {
    supabaseMock.maybeSingle.mockResolvedValue({
      data: null,
      error: { code: '42P01', message: 'relation "season_progress" does not exist' },
    })
    await expect(loadSeasonProgress(SEASON, UUID)).resolves.toBeNull()
  })

  it('never queries Supabase for a non-UUID id', async () => {
    await expect(loadSeasonProgress(SEASON, CHAR)).resolves.toBeNull()
    expect(supabaseMock.from).not.toHaveBeenCalled()
  })

  it('upserts normalized progress without premium when absent', async () => {
    supabaseMock.upsert.mockResolvedValue({ error: null })
    await expect(saveSeasonProgress(SEASON, { xp: 10, claimed: [2, 1] }, UUID)).resolves.toBe(true)
    expect(supabaseMock.upsert).toHaveBeenCalledWith(
      { character_id: UUID, season_id: SEASON, xp: 10, claimed: [1, 2] },
      { onConflict: 'character_id,season_id' },
    )
  })

  it('upserts the premium flag when present', async () => {
    supabaseMock.upsert.mockResolvedValue({ error: null })
    await saveSeasonProgress(SEASON, { xp: 10, claimed: [], premium: true }, UUID)
    expect(supabaseMock.upsert).toHaveBeenCalledWith(
      { character_id: UUID, season_id: SEASON, xp: 10, claimed: [], premium: true },
      { onConflict: 'character_id,season_id' },
    )
  })

  it('reports a failed upsert instead of throwing', async () => {
    supabaseMock.upsert.mockResolvedValue({
      error: { code: '42P01', message: 'relation "season_progress" does not exist' },
    })
    await expect(saveSeasonProgress(SEASON, { xp: 10, claimed: [] }, UUID)).resolves.toBe(false)
  })

  it('hydrates from localStorage when the table is missing', async () => {
    savePassProgress(SEASON, { xp: 50, claimed: [1] }, UUID)
    supabaseMock.maybeSingle.mockResolvedValue({
      data: null,
      error: { code: 'PGRST205', message: 'Could not find the table season_progress' },
    })
    await expect(hydratePassProgress(SEASON, UUID)).resolves.toEqual({ xp: 50, claimed: [1] })
    expect(loadPassProgress(SEASON, UUID)).toEqual({ xp: 50, claimed: [1] })
  })

  it('merges remote progress into the local track', async () => {
    savePassProgress(SEASON, { xp: 50, claimed: [1] }, UUID)
    supabaseMock.maybeSingle.mockResolvedValue({
      data: { xp: 80, claimed: [2], premium: false },
      error: null,
    })
    await expect(hydratePassProgress(SEASON, UUID)).resolves.toEqual({ xp: 80, claimed: [1, 2] })
    expect(loadPassProgress(SEASON, UUID)).toEqual({ xp: 80, claimed: [1, 2] })
  })
})
