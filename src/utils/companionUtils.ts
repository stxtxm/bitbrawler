import { getCompanionDef, COMPANION_MAX_LEVEL, COMPANION_XP_PER_LEVEL, type CompanionDef, type CompanionPassive } from '../data/companions'
import type { Character } from '../types/Character'

export interface CompanionJournalEntry {
  day: string
  kind: 'return' | 'bored' | 'evolved'
  text: string
}

export interface CharacterCompanion {
  id?: string
  xp?: number
  level?: number
  journal?: CompanionJournalEntry[]
  pity?: number
}

export const COMPANION_MAX_XP_BONUS = 0.15

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function toFiniteNonNegative(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0
  return Math.max(0, Math.floor(value))
}

function normalizeCompanionId(id: unknown): string | undefined {
  if (typeof id !== 'string') return undefined
  const trimmed = id.trim()
  if (!trimmed) return undefined
  return trimmed
}

function normalizeCompanion(companion: unknown): CharacterCompanion | undefined {
  if (!companion || typeof companion !== 'object') return undefined
  const raw = companion as Record<string, unknown>
  const id = normalizeCompanionId(raw.id)
  const xp = toFiniteNonNegative(raw.xp)
  const level = raw.level === undefined ? undefined : clamp(toFiniteNonNegative(raw.level), 1, COMPANION_MAX_LEVEL)
  const journal = Array.isArray(raw.journal)
    ? raw.journal
        .filter((entry): entry is CompanionJournalEntry => Boolean(entry) && typeof entry === 'object')
        .map((entry) => {
          const e = entry as unknown as Record<string, unknown>
          const day = typeof e.day === 'string' ? e.day : ''
          const kind: CompanionJournalEntry['kind'] =
            e.kind === 'return' || e.kind === 'bored' || e.kind === 'evolved' ? e.kind : 'return'
          const text = typeof e.text === 'string' ? e.text : ''
          return { day, kind, text }
        })
        .filter((entry): entry is CompanionJournalEntry => Boolean(entry.day && entry.text))
    : undefined
  const pity = raw.pity === undefined ? undefined : toFiniteNonNegative(raw.pity)
  const normalized: CharacterCompanion = {}
  if (id) normalized.id = id
  if (xp > 0) normalized.xp = xp
  if (level !== undefined) normalized.level = level
  if (journal && journal.length > 0) normalized.journal = journal
  if (pity !== undefined) normalized.pity = pity
  return Object.keys(normalized).length > 0 ? normalized : undefined
}

export function getCompanionDefForCharacter(companion: unknown): CompanionDef | undefined {
  const normalized = normalizeCompanion(companion)
  if (!normalized?.id) return undefined
  return getCompanionDef(normalized.id)
}

export function getCompanionXpForLevel(level: number): number {
  const safeLevel = clamp(toFiniteNonNegative(level) || 1, 1, COMPANION_MAX_LEVEL)
  if (safeLevel <= 1) return 0
  return (safeLevel - 1) * COMPANION_XP_PER_LEVEL
}

export function getCompanionLevel(xp: number): number {
  const safeXp = toFiniteNonNegative(xp)
  const level = Math.floor(safeXp / COMPANION_XP_PER_LEVEL) + 1
  return clamp(level, 1, COMPANION_MAX_LEVEL)
}

export function getCompanionXpProgress(companion: unknown): { level: number; xpInLevel: number; xpForNextLevel: number; isMaxLevel: boolean } {
  const normalized = normalizeCompanion(companion)
  const xp = normalized?.xp ?? 0
  const level = getCompanionLevel(xp)
  if (level >= COMPANION_MAX_LEVEL) {
    return { level: COMPANION_MAX_LEVEL, xpInLevel: 0, xpForNextLevel: 0, isMaxLevel: true }
  }
  const levelStart = getCompanionXpForLevel(level)
  return {
    level,
    xpInLevel: Math.max(0, xp - levelStart),
    xpForNextLevel: COMPANION_XP_PER_LEVEL,
    isMaxLevel: false,
  }
}

export function getCompanionPassiveAtLevel(companion: unknown): CompanionPassive | null {
  const def = getCompanionDefForCharacter(companion)
  if (!def) return null
  const level = getCompanionXpProgress(companion).level
  if (level < 1) return null
  return def.passives[0] ?? null
}

export function getCompanionXpMultiplier(companion: unknown): number {
  const passive = getCompanionPassiveAtLevel(companion)
  if (!passive || passive.type !== 'xpPercent') return 1
  const bonus = clamp(passive.value / 100, 0, COMPANION_MAX_XP_BONUS)
  return 1 + bonus
}

function normalizeMonsterKey(key: string): string {
  return key.trim().toLowerCase()
}

function hasMonsterCounter(counters: Record<string, number> | undefined, companionId: string): boolean {
  if (!counters) return false
  const target = normalizeMonsterKey(companionId)
  for (const [key, value] of Object.entries(counters)) {
    if (normalizeMonsterKey(key) !== target) continue
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) return true
  }
  return false
}

export function isCompanionUnlocked(companionId: string, character: Pick<Character, 'monsterKills' | 'monsterEncounters'>): boolean {
  const normalizedId = normalizeCompanionId(companionId)
  if (!normalizedId) return false
  return hasMonsterCounter(character.monsterKills, normalizedId) || hasMonsterCounter(character.monsterEncounters, normalizedId)
}

export function getCompanionJournalLine(
  companion: unknown,
  lastSeenDay: string | null | undefined,
  fightsToday: number,
  currentDay: string,
): CompanionJournalEntry | null {
  const normalized = normalizeCompanion(companion)
  if (!normalized?.id) return null
  if (lastSeenDay && lastSeenDay !== currentDay) {
    return { day: currentDay, kind: 'return', text: 'Ton compagnon est content de te revoir.' }
  }
  if (!lastSeenDay || fightsToday <= 0) {
    return { day: currentDay, kind: 'bored', text: 'Ton compagnon s’ennuie un peu aujourd’hui.' }
  }
  return null
}

export function applyCompanionIdleXp(companion: unknown, idleXp: number): CharacterCompanion | undefined {
  const normalized = normalizeCompanion(companion)
  if (!normalized?.id) return normalized
  const gain = toFiniteNonNegative(idleXp)
  const currentXp = normalized.xp ?? 0
  const nextXp = currentXp + gain
  const level = getCompanionLevel(nextXp)
  const result: CharacterCompanion = {
    ...normalized,
    xp: nextXp,
    level,
  }
  return result
}

export function mergeCompanionState(local: unknown, server: unknown): CharacterCompanion | undefined {
  const localNormalized = normalizeCompanion(local)
  const serverNormalized = normalizeCompanion(server)
  if (!localNormalized && !serverNormalized) return undefined
  if (!localNormalized) return serverNormalized
  if (!serverNormalized) return localNormalized

  const id = localNormalized.id ?? serverNormalized.id
  const xp = Math.max(localNormalized.xp ?? 0, serverNormalized.xp ?? 0)
  const level = clamp(Math.max(localNormalized.level ?? 1, serverNormalized.level ?? 1, getCompanionLevel(xp)), 1, COMPANION_MAX_LEVEL)
  const pity = Math.max(localNormalized.pity ?? 0, serverNormalized.pity ?? 0)

  const journalMap = new Map<string, CompanionJournalEntry>()
  for (const entry of [...(serverNormalized.journal ?? []), ...(localNormalized.journal ?? [])]) {
    const key = `${entry.day}:${entry.kind}:${entry.text}`
    if (!journalMap.has(key)) journalMap.set(key, entry)
  }
  const journal = Array.from(journalMap.values()).slice(-20)

  const merged: CharacterCompanion = {}
  if (id) merged.id = id
  if (xp > 0) merged.xp = xp
  merged.level = level
  if (pity > 0) merged.pity = pity
  if (journal.length > 0) merged.journal = journal
  return merged
}
