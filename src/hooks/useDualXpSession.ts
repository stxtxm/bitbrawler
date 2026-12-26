import { useCallback, useEffect, useSyncExternalStore } from 'react'
import type { CharacterDualXpState } from '../dualXP/characterState'
import type { DualXpSessionSnapshot } from '../dualXP/session'
import {
  getDualXpStoreSnapshot,
  initDualXpStore,
  resetDualXpStore,
  subscribeDualXp,
} from '../dualXP/store'

export interface UseDualXpSessionResult extends DualXpSessionSnapshot {
  reset: () => void
}

export function useDualXpSession(
  characterId?: string | null,
  persisted?: CharacterDualXpState | null,
): UseDualXpSessionResult {
  useEffect(() => {
    initDualXpStore(characterId, persisted)
  }, [characterId, persisted])

  const snapshot = useSyncExternalStore(
    subscribeDualXp,
    getDualXpStoreSnapshot,
    getDualXpStoreSnapshot,
  )

  const reset = useCallback(() => resetDualXpStore(), [])

  return { ...snapshot, reset }
}
