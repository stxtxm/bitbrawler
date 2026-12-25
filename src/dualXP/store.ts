import {
  commitActiveFightXp,
  createDualXpSession,
  getDualXpSessionSnapshot,
  previewPassiveXp,
  recordActiveFightXp,
  recordPassiveGain,
  type ActiveFightXpGain,
  type DualXpSession,
  type DualXpSessionSnapshot,
  type PassiveXpGain,
} from './session'
import type { ActiveFightOutcome } from './synergies'
import { loadDualXpSession, saveDualXpSession } from './storage'

let activeCharacterId: string | null = null
let session: DualXpSession = createDualXpSession()
let snapshot: DualXpSessionSnapshot = getDualXpSessionSnapshot(session)
const listeners = new Set<() => void>()

function notify(): void {
  snapshot = getDualXpSessionSnapshot(session)
  listeners.forEach((listener) => listener())
}

function persist(): void {
  if (activeCharacterId) saveDualXpSession(activeCharacterId, session)
}

function applyCharacter(characterId?: string | null): void {
  const id = characterId ?? null
  if (id === activeCharacterId) return
  activeCharacterId = id
  session = id ? loadDualXpSession(id) : createDualXpSession()
  notify()
}

export function initDualXpStore(characterId?: string | null): void {
  applyCharacter(characterId)
}

export function getDualXpStoreSnapshot(): DualXpSessionSnapshot {
  return snapshot
}

export function getDualXpSession(): DualXpSession {
  return session
}

export function subscribeDualXp(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function awardActiveFight(
  baseXp: number,
  outcome: ActiveFightOutcome,
  characterId?: string | null,
  now: number = Date.now(),
): ActiveFightXpGain {
  if (characterId !== undefined) applyCharacter(characterId)
  const gain = recordActiveFightXp(session, { ...outcome, baseXp, now })
  session = gain.session
  persist()
  notify()
  return gain
}

export function commitActiveFight(
  xpGained: number,
  outcome: ActiveFightOutcome,
  characterId?: string | null,
  now: number = Date.now(),
): void {
  if (characterId !== undefined) applyCharacter(characterId)
  session = commitActiveFightXp(session, xpGained, outcome, now)
  persist()
  notify()
}

export function awardPassiveGain(
  baseXp: number,
  characterId?: string | null,
): PassiveXpGain {
  if (characterId !== undefined) applyCharacter(characterId)
  const gain = recordPassiveGain(session, baseXp)
  session = gain.session
  persist()
  notify()
  return gain
}

export function previewPassiveGain(baseXp: number): number {
  return previewPassiveXp(session, baseXp)
}

export function resetDualXpStore(): void {
  session = createDualXpSession()
  persist()
  notify()
}
