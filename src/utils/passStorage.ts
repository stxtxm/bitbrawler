import { supabase } from '../config/supabase'

export interface PassProgress {
  xp: number
  claimed: number[]
  premium?: boolean
}

interface DbErrorLike {
  code?: string
  message?: string
}

const STORAGE_PREFIX = 'pass_progress'
const SEASON_PROGRESS_TABLE = 'season_progress'
const CHARACTER_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const memoryStore = new Map<string, PassProgress>()

function isLocalStorageAvailable(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem !== undefined
  } catch {
    return false
  }
}

export function normalizePassProgress(raw: unknown): PassProgress {
  if (!raw || typeof raw !== 'object') return { xp: 0, claimed: [] }
  const record = raw as { xp?: unknown; claimed?: unknown; premium?: unknown }
  const xp = typeof record.xp === 'number' && Number.isFinite(record.xp) && record.xp > 0
    ? Math.floor(record.xp)
    : 0
  const claimedRaw = Array.isArray(record.claimed) ? record.claimed : []
  const claimed = [...new Set(
    claimedRaw.filter((value): value is number => Number.isInteger(value) && value > 0),
  )].sort((a, b) => a - b)
  if (typeof record.premium === 'boolean') return { xp, claimed, premium: record.premium }
  return { xp, claimed }
}

export function getPassStorageKey(seasonId: string, characterId?: string): string {
  if (characterId) return `${STORAGE_PREFIX}_${seasonId}_${characterId}`
  return `${STORAGE_PREFIX}_${seasonId}`
}

export function loadPassProgress(seasonId: string, characterId?: string): PassProgress {
  const key = getPassStorageKey(seasonId, characterId)
  if (!isLocalStorageAvailable()) {
    return memoryStore.get(key) ?? { xp: 0, claimed: [] }
  }
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return memoryStore.get(key) ?? { xp: 0, claimed: [] }
    return normalizePassProgress(JSON.parse(raw))
  } catch {
    return memoryStore.get(key) ?? { xp: 0, claimed: [] }
  }
}

export function savePassProgress(seasonId: string, data: PassProgress, characterId?: string): void {
  const key = getPassStorageKey(seasonId, characterId)
  const normalized = normalizePassProgress(data)
  memoryStore.set(key, normalized)
  if (!isLocalStorageAvailable()) return
  try {
    localStorage.setItem(key, JSON.stringify(normalized))
  } catch {
    // ignore
  }
}

export function clearPassProgress(seasonId?: string, characterId?: string): void {
  if (seasonId) {
    const key = getPassStorageKey(seasonId, characterId)
    memoryStore.delete(key)
    try {
      localStorage?.removeItem(key)
    } catch { /* ignore */ }
    if (!characterId) {
      const prefix = `${STORAGE_PREFIX}_${seasonId}`
      for (const k of Array.from(memoryStore.keys())) {
        if (k.startsWith(prefix)) memoryStore.delete(k)
      }
      try {
        const keys: string[] = []
        for (let i = 0; i < (localStorage?.length ?? 0); i++) {
          const lk = localStorage.key(i)
          if (lk?.startsWith(prefix)) keys.push(lk)
        }
        keys.forEach(k => localStorage.removeItem(k))
      } catch { /* ignore */ }
    }
  } else {
    memoryStore.clear()
    try {
      const keys: string[] = []
      for (let i = 0; i < (localStorage?.length ?? 0); i++) {
        const lk = localStorage.key(i)
        if (lk?.startsWith(STORAGE_PREFIX)) keys.push(lk)
      }
      keys.forEach(k => localStorage.removeItem(k))
    } catch { /* ignore */ }
  }
}

export function addPassXpStorage(seasonId: string, amount: number, characterId?: string): PassProgress {
  const current = loadPassProgress(seasonId, characterId)
  const delta = Number.isFinite(amount) && amount > 0 ? Math.floor(amount) : 0
  const next: PassProgress = { ...current, xp: current.xp + delta }
  savePassProgress(seasonId, next, characterId)
  return next
}

export function claimPassTierStorage(seasonId: string, tier: number, characterId?: string): boolean {
  const current = loadPassProgress(seasonId, characterId)
  if (current.claimed.includes(tier)) return false
  const next: PassProgress = {
    ...current,
    claimed: [...current.claimed, tier].sort((a, b) => a - b),
  }
  savePassProgress(seasonId, next, characterId)
  return true
}

export function isPassTierClaimed(seasonId: string, tier: number, characterId?: string): boolean {
  const current = loadPassProgress(seasonId, characterId)
  return current.claimed.includes(tier)
}

export function isSyncableCharacterId(characterId?: string): characterId is string {
  return typeof characterId === 'string' && CHARACTER_ID_RE.test(characterId)
}

export function isMissingSeasonProgressTable(error: DbErrorLike | null | undefined): boolean {
  if (!error) return false
  if (error.code === '42P01' || error.code === 'PGRST205') return true
  const message = error.message ?? ''
  return /season_progress/i.test(message) && /(does not exist|schema cache|could not find)/i.test(message)
}

export async function loadSeasonProgress(
  seasonId: string,
  characterId?: string,
): Promise<PassProgress | null> {
  if (!seasonId || !isSyncableCharacterId(characterId)) return null
  try {
    const { data, error } = await supabase
      .from(SEASON_PROGRESS_TABLE)
      .select('xp,claimed,premium')
      .eq('character_id', characterId)
      .eq('season_id', seasonId)
      .maybeSingle()
    if (error || !data) return null
    return normalizePassProgress(data)
  } catch {
    return null
  }
}

export async function saveSeasonProgress(
  seasonId: string,
  data: PassProgress,
  characterId?: string,
): Promise<boolean> {
  if (!seasonId || !isSyncableCharacterId(characterId)) return false
  const normalized = normalizePassProgress(data)
  const payload: {
    character_id: string
    season_id: string
    xp: number
    claimed: number[]
    premium?: boolean
  } = {
    character_id: characterId,
    season_id: seasonId,
    xp: normalized.xp,
    claimed: normalized.claimed,
  }
  if (typeof normalized.premium === 'boolean') payload.premium = normalized.premium
  try {
    const { error } = await supabase
      .from(SEASON_PROGRESS_TABLE)
      .upsert(payload, { onConflict: 'character_id,season_id' })
    return !error
  } catch {
    return false
  }
}

export function mergePassProgress(local: PassProgress, remote?: PassProgress | null): PassProgress {
  const base = normalizePassProgress(local)
  if (!remote) return base
  const other = normalizePassProgress(remote)
  const merged: PassProgress = {
    xp: Math.max(base.xp, other.xp),
    claimed: [...new Set([...base.claimed, ...other.claimed])].sort((a, b) => a - b),
  }
  if (base.premium || other.premium) merged.premium = true
  return merged
}

export async function hydratePassProgress(
  seasonId: string,
  characterId?: string,
): Promise<PassProgress> {
  const local = loadPassProgress(seasonId, characterId)
  const remote = await loadSeasonProgress(seasonId, characterId)
  if (!remote) return local
  const merged = mergePassProgress(local, remote)
  const changed =
    merged.xp !== local.xp ||
    merged.claimed.length !== local.claimed.length ||
    merged.premium !== local.premium
  if (changed) savePassProgress(seasonId, merged, characterId)
  return merged
}
