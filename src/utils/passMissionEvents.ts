export type MissionEventKind = 'fight' | 'salvage' | 'idle_claim' | 'streak'

export interface MissionEvent {
  kind: MissionEventKind
  at: number
}

const STORAGE_PREFIX = 'pass_mission_events'
export const MAX_MISSION_EVENTS = 200

const memoryStore = new Map<string, MissionEvent[]>()

function isLocalStorageAvailable(): boolean {
  try {
    return typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function'
  } catch {
    return false
  }
}

export function getMissionEventsKey(seasonId: string, characterId?: string): string {
  if (characterId) return `${STORAGE_PREFIX}_${seasonId}_${characterId}`
  return `${STORAGE_PREFIX}_${seasonId}`
}

function sanitizeEvents(value: unknown): MissionEvent[] {
  if (!Array.isArray(value)) return []
  const kinds: MissionEventKind[] = ['fight', 'salvage', 'idle_claim', 'streak']
  return value
    .filter((entry): entry is MissionEvent => {
      if (!entry || typeof entry !== 'object') return false
      const candidate = entry as Partial<MissionEvent>
      return kinds.includes(candidate.kind as MissionEventKind) && typeof candidate.at === 'number'
    })
    .map((entry) => ({ kind: entry.kind, at: entry.at }))
    .slice(-MAX_MISSION_EVENTS)
}

function writeEvents(key: string, events: MissionEvent[]): void {
  memoryStore.set(key, events)
  if (!isLocalStorageAvailable()) return
  try {
    localStorage.setItem(key, JSON.stringify(events))
  } catch {
    // quota or private mode: the in-memory journal still works for this session
  }
}

export function readMissionEvents(seasonId: string, characterId?: string): MissionEvent[] {
  if (!seasonId) return []
  const key = getMissionEventsKey(seasonId, characterId)
  if (!isLocalStorageAvailable()) return [...(memoryStore.get(key) ?? [])]
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return []
    return sanitizeEvents(JSON.parse(raw) as unknown)
  } catch {
    return []
  }
}

export function recordMissionEvent(
  kind: MissionEventKind,
  seasonId: string,
  characterId?: string,
  now: number = Date.now(),
): MissionEvent[] {
  if (!seasonId) return []
  const next = [...readMissionEvents(seasonId, characterId), { kind, at: now }].slice(
    -MAX_MISSION_EVENTS,
  )
  writeEvents(getMissionEventsKey(seasonId, characterId), next)
  return next
}

export function countMissionEvents(
  seasonId: string,
  kind: MissionEventKind,
  characterId?: string,
): number {
  return readMissionEvents(seasonId, characterId).filter((event) => event.kind === kind).length
}

export function purgeMissionEvents(seasonId: string, characterId?: string): void {
  if (!seasonId) return
  if (characterId) {
    const key = getMissionEventsKey(seasonId, characterId)
    memoryStore.delete(key)
    if (isLocalStorageAvailable()) {
      try {
        localStorage.removeItem(key)
      } catch {
        // ignore
      }
    }
    return
  }

  const prefix = `${STORAGE_PREFIX}_${seasonId}`
  for (const key of Array.from(memoryStore.keys())) {
    if (key === prefix || key.startsWith(`${prefix}_`)) memoryStore.delete(key)
  }
  if (!isLocalStorageAvailable()) return
  try {
    const keys: string[] = []
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i)
      if (key && (key === prefix || key.startsWith(`${prefix}_`))) keys.push(key)
    }
    keys.forEach((key) => localStorage.removeItem(key))
  } catch {
    // ignore
  }
}

export function getMissionSeasonId(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}
