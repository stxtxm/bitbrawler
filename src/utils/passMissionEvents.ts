import { getSeasonWindow } from '../data/liveOps'

export type MissionEventKind = 'fight' | 'salvage' | 'idle_claim' | 'streak'

export interface MissionEvent {
  kind: MissionEventKind
  at: number
}

export const MAX_MISSION_EVENTS = 200

const MISSION_EVENT_KINDS: MissionEventKind[] = ['fight', 'salvage', 'idle_claim', 'streak']

const STORAGE_PREFIX = 'pass_mission_events'

const memoryStore = new Map<string, MissionEvent[]>()

function isLocalStorageAvailable(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem !== undefined
  } catch {
    return false
  }
}

export function getSeasonId(date: Date = new Date()): string {
  return getSeasonWindow(date).id
}

export function getMissionEventsKey(seasonId: string, characterId?: string): string {
  if (characterId) return `${STORAGE_PREFIX}_${seasonId}_${characterId}`
  return `${STORAGE_PREFIX}_${seasonId}`
}

function isMissionEvent(value: unknown): value is MissionEvent {
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>
  if (typeof record.at !== 'number' || !Number.isFinite(record.at)) return false
  return MISSION_EVENT_KINDS.includes(record.kind as MissionEventKind)
}

function normalize(raw: unknown): MissionEvent[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter(isMissionEvent)
    .slice(-MAX_MISSION_EVENTS)
    .map(event => ({ kind: event.kind, at: event.at }))
}

export function readMissionEvents(seasonId: string, characterId?: string): MissionEvent[] {
  if (!seasonId) return []
  const key = getMissionEventsKey(seasonId, characterId)
  const memory = memoryStore.get(key) ?? []
  if (!isLocalStorageAvailable()) return [...memory]
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return [...memory]
    return normalize(JSON.parse(raw))
  } catch {
    return [...memory]
  }
}

export function recordMissionEvent(
  kind: MissionEventKind,
  seasonId: string,
  characterId?: string,
): MissionEvent[] {
  if (!seasonId || !MISSION_EVENT_KINDS.includes(kind)) return []
  const key = getMissionEventsKey(seasonId, characterId)
  const next = [...readMissionEvents(seasonId, characterId), { kind, at: Date.now() }]
    .slice(-MAX_MISSION_EVENTS)
  memoryStore.set(key, next)
  if (isLocalStorageAvailable()) {
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch {
      return next
    }
  }
  return next
}

export function countMissionEvents(
  seasonId: string,
  kind: MissionEventKind,
  characterId?: string,
): number {
  if (!seasonId || !MISSION_EVENT_KINDS.includes(kind)) return 0
  return readMissionEvents(seasonId, characterId).filter(event => event.kind === kind).length
}

export function clearMissionEvents(seasonId?: string, characterId?: string): void {
  const matches = (key: string): boolean => {
    if (!seasonId) return key.startsWith(STORAGE_PREFIX)
    const seasonKey = getMissionEventsKey(seasonId)
    if (!characterId) return key === seasonKey || key.startsWith(`${seasonKey}_`)
    return key === getMissionEventsKey(seasonId, characterId)
  }

  for (const key of Array.from(memoryStore.keys())) {
    if (matches(key)) memoryStore.delete(key)
  }

  if (!isLocalStorageAvailable()) return
  try {
    const keys: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key && matches(key)) keys.push(key)
    }
    keys.forEach(key => localStorage.removeItem(key))
  } catch {
    return
  }
}
