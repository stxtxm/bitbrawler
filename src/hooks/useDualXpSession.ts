import { useCallback, useEffect, useSyncExternalStore } from 'react'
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

export function useDualXpSession(characterId?: string | null): UseDualXpSessionResult {
  useEffect(() => {
    initDualXpStore(characterId)
  }, [characterId])

  const snapshot = useSyncExternalStore(
    subscribeDualXp,
    getDualXpStoreSnapshot,
    getDualXpStoreSnapshot,
  )

  const reset = useCallback(() => resetDualXpStore(), [])

  return { ...snapshot, reset }
}
