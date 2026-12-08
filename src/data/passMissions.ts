export type PassMissionKind = 'fight' | 'salvage' | 'idle_claim' | 'streak'

export type PassMissionTheme = 'arena' | 'forge' | 'idle' | 'streak'

export interface PassMissionDefinition {
  id: string
  seasonId: string
  theme: PassMissionTheme
  kind: PassMissionKind
  target: number
  xp: number
  label: string
}

export interface PassMissionProgress {
  current: number
  target: number
  ratio: number
  complete: boolean
  xp: number
}

export const PASS_MISSION_XP_PER_ACTION: Record<PassMissionKind, number> = {
  fight: 25,
  salvage: 15,
  idle_claim: 10,
  streak: 5,
}

export const PASS_MISSION_SEASON_IDS = ['S01', 'S02', 'S03'] as const

export const PASS_MISSIONS: Record<string, PassMissionDefinition[]> = {
  S01: [
    { id: 's01-fight-intro', seasonId: 'S01', theme: 'arena', kind: 'fight', target: 12, xp: 300, label: 'Remporter 12 combats' },
    { id: 's01-fight-rush', seasonId: 'S01', theme: 'arena', kind: 'fight', target: 18, xp: 450, label: 'Remporter 18 combats supplémentaires' },
    { id: 's01-salvage', seasonId: 'S01', theme: 'forge', kind: 'salvage', target: 6, xp: 90, label: 'Recycler 6 objets à la forge' },
    { id: 's01-idle', seasonId: 'S01', theme: 'idle', kind: 'idle_claim', target: 10, xp: 100, label: 'Récupérer 10 récompenses idle' },
    { id: 's01-streak', seasonId: 'S01', theme: 'streak', kind: 'streak', target: 3, xp: 15, label: 'Atteindre un streak de 3' },
  ],
  S02: [
    { id: 's02-fight-intro', seasonId: 'S02', theme: 'arena', kind: 'fight', target: 14, xp: 350, label: 'Remporter 14 combats' },
    { id: 's02-fight-rush', seasonId: 'S02', theme: 'arena', kind: 'fight', target: 16, xp: 400, label: 'Remporter 16 combats supplémentaires' },
    { id: 's02-salvage', seasonId: 'S02', theme: 'forge', kind: 'salvage', target: 8, xp: 120, label: 'Recycler 8 objets à la forge' },
    { id: 's02-idle', seasonId: 'S02', theme: 'idle', kind: 'idle_claim', target: 12, xp: 120, label: 'Récupérer 12 récompenses idle' },
    { id: 's02-streak', seasonId: 'S02', theme: 'streak', kind: 'streak', target: 5, xp: 25, label: 'Atteindre un streak de 5' },
  ],
  S03: [
    { id: 's03-fight-intro', seasonId: 'S03', theme: 'arena', kind: 'fight', target: 15, xp: 375, label: 'Remporter 15 combats' },
    { id: 's03-fight-rush', seasonId: 'S03', theme: 'arena', kind: 'fight', target: 15, xp: 375, label: 'Remporter 15 combats supplémentaires' },
    { id: 's03-salvage', seasonId: 'S03', theme: 'forge', kind: 'salvage', target: 10, xp: 150, label: 'Recycler 10 objets à la forge' },
    { id: 's03-idle', seasonId: 'S03', theme: 'idle', kind: 'idle_claim', target: 14, xp: 140, label: 'Récupérer 14 récompenses idle' },
    { id: 's03-streak', seasonId: 'S03', theme: 'streak', kind: 'streak', target: 7, xp: 35, label: 'Atteindre un streak de 7' },
  ],
}

export function getMissionsForSeason(seasonId: string): PassMissionDefinition[] {
  return [...(PASS_MISSIONS[seasonId] ?? [])]
}

function getRotationIndex(seasonId: string): number {
  const seasonMatch = /^S(\d+)$/i.exec(seasonId)
  if (seasonMatch) return Number(seasonMatch[1]) - 1
  const monthMatch = /^\d{4}-(\d{2})$/.exec(seasonId)
  if (monthMatch) return Number(monthMatch[1]) - 1
  return 0
}

export function resolveSeasonMissions(seasonId: string): PassMissionDefinition[] {
  if (PASS_MISSIONS[seasonId]) return getMissionsForSeason(seasonId)
  const count = PASS_MISSION_SEASON_IDS.length
  const index = ((getRotationIndex(seasonId) % count) + count) % count
  return getMissionsForSeason(PASS_MISSION_SEASON_IDS[index])
}

export function computeMissionXp(kind: PassMissionKind, count: number): number {
  if (!Number.isInteger(count) || count <= 0) return 0
  return count * PASS_MISSION_XP_PER_ACTION[kind]
}

export function getMissionProgress(mission: PassMissionDefinition, count: number): PassMissionProgress {
  const safeCount = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0
  const current = Math.min(safeCount, mission.target)
  const complete = current >= mission.target
  return {
    current,
    target: mission.target,
    ratio: mission.target > 0 ? current / mission.target : 0,
    complete,
    xp: complete ? mission.xp : 0,
  }
}
