import { computeMissionXp, resolveSeasonMissions } from '../data/passMissions'
import { getMonthlySeasonId } from '../data/seasonalPass'
import {
  countMissionEvents,
  getSeasonId as getMissionSeasonId,
  recordMissionEvent,
  type MissionEventKind,
} from './passMissionEvents'
import { addPassXpStorage, saveSeasonProgress } from './passStorage'

const STORAGE_PREFIX = 'pass_mission_rewards'

const memoryStore = new Map<string, string[]>()

function isLocalStorageAvailable(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem !== undefined
  } catch {
    return false
  }
}

export function getMissionRewardKey(missionSeasonId: string, characterId?: string): string {
  if (characterId) return `${STORAGE_PREFIX}_${missionSeasonId}_${characterId}`
  return `${STORAGE_PREFIX}_${missionSeasonId}`
}

function normalize(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return [...new Set(raw.filter((value): value is string => typeof value === 'string' && value.length > 0))]
}

export function readMissionRewards(missionSeasonId: string, characterId?: string): string[] {
  if (!missionSeasonId) return []
  const key = getMissionRewardKey(missionSeasonId, characterId)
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

function writeMissionRewards(missionSeasonId: string, characterId: string | undefined, ids: string[]): void {
  const key = getMissionRewardKey(missionSeasonId, characterId)
  const next = normalize(ids)
  memoryStore.set(key, next)
  if (!isLocalStorageAvailable()) return
  try {
    localStorage.setItem(key, JSON.stringify(next))
  } catch {
    return
  }
}

export function clearMissionRewards(missionSeasonId?: string, characterId?: string): void {
  const matches = (key: string): boolean => {
    if (!missionSeasonId) return key.startsWith(STORAGE_PREFIX)
    const seasonKey = getMissionRewardKey(missionSeasonId)
    if (!characterId) return key === seasonKey || key.startsWith(`${seasonKey}_`)
    return key === getMissionRewardKey(missionSeasonId, characterId)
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

export interface MissionRewardOptions {
  passSeasonId?: string
  missionSeasonId?: string
  characterId?: string
}

export function creditMissionRewards(options: MissionRewardOptions = {}): number {
  const missionSeasonId = options.missionSeasonId ?? getMissionSeasonId()
  const passSeasonId = options.passSeasonId ?? getMonthlySeasonId()
  if (!missionSeasonId || !passSeasonId) return 0
  const missions = resolveSeasonMissions(passSeasonId)
  if (missions.length === 0) return 0

  const rewarded = new Set(readMissionRewards(missionSeasonId, options.characterId))
  const counts = new Map<string, number>()
  const completed: Array<{ id: string; xp: number }> = []

  for (const mission of missions) {
    if (rewarded.has(mission.id)) continue
    const target = typeof mission.target === 'number' && mission.target > 0 ? Math.floor(mission.target) : 0
    if (target <= 0) continue
    if (!counts.has(mission.kind)) {
      counts.set(mission.kind, countMissionEvents(missionSeasonId, mission.kind, options.characterId))
    }
    if ((counts.get(mission.kind) ?? 0) < target) continue
    const xp = computeMissionXp(mission.kind, target)
    if (xp <= 0) continue
    completed.push({ id: mission.id, xp })
  }

  if (completed.length === 0) return 0

  const gained = completed.reduce((sum, reward) => sum + reward.xp, 0)
  writeMissionRewards(
    missionSeasonId,
    options.characterId,
    [...rewarded, ...completed.map(reward => reward.id)],
  )
  const next = addPassXpStorage(passSeasonId, gained, options.characterId)
  void saveSeasonProgress(passSeasonId, next, options.characterId)
  return gained
}

export function recordMissionProgress(
  kind: MissionEventKind,
  seasonId: string,
  characterId?: string,
): number {
  recordMissionEvent(kind, seasonId, characterId)
  return creditMissionRewards({ missionSeasonId: seasonId, characterId })
}
