import { createDualXpSession, parseDualXpSession, type DualXpSession } from './session'

const STORAGE_KEY = 'bitbrawler_dual_xp'
const memoryStore = new Map<string, DualXpSession>()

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

export function loadDualXpSession(characterId: string): DualXpSession {
  const key = getStoreKey(characterId)
  if (!isLocalStorageAvailable()) {
    return memoryStore.get(key) ?? createDualXpSession()
  }
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return memoryStore.get(key) ?? createDualXpSession()
    return parseDualXpSession(JSON.parse(raw))
  } catch {
    return memoryStore.get(key) ?? createDualXpSession()
  }
}

export function saveDualXpSession(characterId: string, session: DualXpSession): void {
  const key = getStoreKey(characterId)
  const normalized = parseDualXpSession(session)
  if (!isLocalStorageAvailable()) {
    memoryStore.set(key, normalized)
    return
  }
  try {
    localStorage.setItem(key, JSON.stringify(normalized))
  } catch {
    memoryStore.set(key, normalized)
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
