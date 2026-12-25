import {
  isEmptyDualXpState,
  parseCharacterDualXp,
  type CharacterDualXpState,
} from './characterState'
import {
  commitActiveFightXp,
  createDualXpSession,
  getDualXpSessionSnapshot,
  parseDualXpSession,
  previewPassiveXp,
  recordActiveFightXp,
  recordPassiveGain,
  type ActiveFightXpGain,
  type DualXpSession,
  type DualXpSessionSnapshot,
  type PassiveXpGain,
} from './session'
import type { ActiveFightOutcome } from './synergies'
import { loadDualXpRecord, saveDualXpSession } from './storage'

let activeCharacterId: string | null = null
let session: DualXpSession = createDualXpSession()
let updatedAt = 0
let snapshot: DualXpSessionSnapshot = getDualXpSessionSnapshot(session)
const listeners = new Set<() => void>()

function notify(): void {
  snapshot = getDualXpSessionSnapshot(session)
  listeners.forEach((listener) => listener())
}

function persist(): void {
  if (activeCharacterId) saveDualXpSession(activeCharacterId, session, updatedAt)
}

function pickInitialRecord(
  characterId: string,
  persisted?: CharacterDualXpState | null,
): { session: DualXpSession; updatedAt: number } {
  const local = loadDualXpRecord(characterId)
  const remote = persisted ? parseCharacterDualXp(persisted) : undefined
  if (!remote) return { session: local.session, updatedAt: local.updatedAt }
  const remoteAt = remote.updatedAt ?? 0
  if (!local.exists || isEmptyDualXpState(local.session)) {
    return { session: parseDualXpSession(remote), updatedAt: remoteAt }
  }
  if (remoteAt > local.updatedAt) {
    return { session: parseDualXpSession(remote), updatedAt: remoteAt }
  }
  return { session: local.session, updatedAt: local.updatedAt }
}

function applyCharacter(
  characterId?: string | null,
  persisted?: CharacterDualXpState | null,
): void {
  const id = characterId ?? null
  if (id === activeCharacterId) {
    if (id && persisted && isEmptyDualXpState(session)) {
      const remote = parseCharacterDualXp(persisted)
      if (remote && !isEmptyDualXpState(remote)) {
        session = parseDualXpSession(remote)
        updatedAt = remote.updatedAt ?? Date.now()
        persist()
        notify()
      }
    }
    return
  }
  activeCharacterId = id
  if (!id) {
    session = createDualXpSession()
    updatedAt = 0
  } else {
    const initial = pickInitialRecord(id, persisted)
    session = initial.session
    updatedAt = initial.updatedAt
    if (updatedAt > 0 || !isEmptyDualXpState(session)) persist()
  }
  notify()
}

export function initDualXpStore(
  characterId?: string | null,
  persisted?: CharacterDualXpState | null,
): void {
  applyCharacter(characterId, persisted)
}

export function getDualXpStoreSnapshot(): DualXpSessionSnapshot {
  return snapshot
}

export function getDualXpSession(): DualXpSession {
  return session
}

export function getDualXpCharacterState(
  characterId?: string | null,
): CharacterDualXpState | undefined {
  if (!activeCharacterId) return undefined
  if (characterId !== undefined && characterId !== null && characterId !== activeCharacterId) {
    return undefined
  }
  if (isEmptyDualXpState(session) && updatedAt <= 0) return undefined
  return { ...session, updatedAt }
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
  updatedAt = now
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
  updatedAt = now
  persist()
  notify()
}

export function awardPassiveGain(
  baseXp: number,
  characterId?: string | null,
  now: number = Date.now(),
): PassiveXpGain {
  if (characterId !== undefined) applyCharacter(characterId)
  const gain = recordPassiveGain(session, baseXp)
  session = gain.session
  updatedAt = now
  persist()
  notify()
  return gain
}

export function previewPassiveGain(baseXp: number): number {
  return previewPassiveXp(session, baseXp)
}

export function resetDualXpStore(now: number = Date.now()): void {
  session = createDualXpSession()
  updatedAt = now
  persist()
  notify()
}
