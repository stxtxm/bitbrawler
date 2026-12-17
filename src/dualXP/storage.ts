import { createDualXpSession, parseDualXpSession, type DualXpSession } from './session'

const STORAGE_KEY = 'bitbrawler_dual_xp'
const STORAGE_VERSION = 2

export interface DualXpRecord {
  session: DualXpSession
  updatedAt: number
  exists: boolean
}

interface StoredDualXpRecord {
  session: DualXpSession
  updatedAt: number
}

const memoryStore = new Map<string, StoredDualXpRecord>()

function isLocalStorageAvailable(): boolean {
  try {
    return typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function'
  } catch {
    return false
  }
}

function getStoreKey(characterId: string): string {
  return `${STORAGE_KEY}_${characterId}`
}

function emptyRecord(): DualXpRecord {
  return { session: createDualXpSession(), updatedAt: 0, exists: false }
}

function readMemory(key: string): DualXpRecord {
  const memory = memoryStore.get(key)
  return memory ? { ...memory, exists: true } : emptyRecord()
}

function sanitizeUpdatedAt(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.floor(value)
    : 0
}

function parseStoredRecord(raw: unknown): StoredDualXpRecord | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const record = raw as Record<string, unknown>
  const sessionSource = 'session' in record ? record.session : record
  return {
    session: parseDualXpSession(sessionSource),
    updatedAt: sanitizeUpdatedAt(record.updatedAt),
  }
}

export function loadDualXpRecord(characterId: string): DualXpRecord {
  const key = getStoreKey(characterId)
  if (!isLocalStorageAvailable()) return readMemory(key)
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return readMemory(key)
    const parsed = parseStoredRecord(JSON.parse(raw))
    return parsed ? { ...parsed, exists: true } : emptyRecord()
  } catch {
    return readMemory(key)
  }
}

export function loadDualXpSession(characterId: string): DualXpSession {
  return loadDualXpRecord(characterId).session
}

export function saveDualXpSession(
  characterId: string,
  session: DualXpSession,
  updatedAt: number = Date.now(),
): void {
  const key = getStoreKey(characterId)
  const record: StoredDualXpRecord = {
    session: parseDualXpSession(session),
    updatedAt: sanitizeUpdatedAt(updatedAt),
  }
  if (!isLocalStorageAvailable()) {
    memoryStore.set(key, record)
    return
  }
  try {
    localStorage.setItem(key, JSON.stringify({ version: STORAGE_VERSION, ...record }))
  } catch {
    memoryStore.set(key, record)
  }
}

export function clearDualXpSession(characterId?: string): void {
  if (characterId) {
    memoryStore.delete(getStoreKey(characterId))
    try {
      localStorage.removeItem(getStoreKey(characterId))
    } catch {
    }
    return
  }
  memoryStore.clear()
  try {
    const keys: string[] = []
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index)
      if (key?.startsWith(STORAGE_KEY)) keys.push(key)
    }
    keys.forEach((key) => localStorage.removeItem(key))
  } catch {
  }
}
