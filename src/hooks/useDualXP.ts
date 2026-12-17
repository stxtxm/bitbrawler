import { useCallback } from 'react'
import { buildFightOutcome, type FightOutcomeInput } from '../dualXP/combat'
import { previewActiveXp, type DualXpSessionSnapshot } from '../dualXP/session'
import {
  awardActiveFight,
  awardPassiveGain,
  getDualXpSession,
  previewPassiveGain,
} from '../dualXP/store'
import { useDualXpSession } from './useDualXpSession'

export interface UseDualXPOptions {
  characterId?: string | null
}

export interface UseDualXPResult extends DualXpSessionSnapshot {
  recordActiveFight: (baseXp: number, outcome?: FightOutcomeInput) => number
  recordPassiveGain: (baseXp: number) => number
  previewActiveFight: (baseXp: number, won?: boolean) => number
  previewPassive: (baseXp: number) => number
  reset: () => void
}

export function useDualXP(options: UseDualXPOptions = {}): UseDualXPResult {
  const characterId = options.characterId ?? null
  const session = useDualXpSession(characterId)

  const storeCharacterId = characterId ?? undefined

  const recordActiveFight = useCallback(
    (baseXp: number, outcome: FightOutcomeInput = { won: true }): number =>
      awardActiveFight(baseXp, buildFightOutcome(outcome), storeCharacterId).xpGained,
    [storeCharacterId],
  )

  const recordPassiveGain = useCallback(
    (baseXp: number): number => awardPassiveGain(baseXp, storeCharacterId).xpGained,
    [storeCharacterId],
  )

  const previewActiveFight = useCallback(
    (baseXp: number, won = true): number =>
      previewActiveXp(getDualXpSession(), baseXp, won),
    [],
  )

  const previewPassive = useCallback((baseXp: number): number => previewPassiveGain(baseXp), [])

  return {
    ...session,
    recordActiveFight,
    recordPassiveGain,
    previewActiveFight,
    previewPassive,
  }
}
