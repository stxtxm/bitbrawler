import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { useDualXpSession } from '../../hooks/useDualXpSession'
import { awardActiveFight, initDualXpStore } from '../../dualXP/store'
import { clearDualXpSession } from '../../dualXP/storage'

afterEach(() => {
  initDualXpStore(null)
  clearDualXpSession()
})

describe('useDualXpSession', () => {
  it('expose l’état de la session du personnage', () => {
    const { result } = renderHook(() => useDualXpSession('char-1'))
    expect(result.current.activeXp).toBe(0)
    expect(result.current.passiveXp).toBe(0)
    expect(result.current.passiveRatio).toBe(0)
  })

  it('se met à jour quand la session change', () => {
    const { result } = renderHook(() => useDualXpSession('char-1'))
    act(() => {
      awardActiveFight(100, { won: true })
    })
    expect(result.current.activeXp).toBe(100)
    expect(result.current.synergy.winStreak).toBe(1)
  })

  it('suit le changement de personnage', () => {
    const { result, rerender } = renderHook(
      ({ characterId }: { characterId: string }) => useDualXpSession(characterId),
      { initialProps: { characterId: 'char-1' } },
    )
    act(() => {
      awardActiveFight(100, { won: true })
    })
    expect(result.current.activeXp).toBe(100)

    rerender({ characterId: 'char-2' })
    expect(result.current.activeXp).toBe(0)
  })

  it('réinitialise la session via reset', () => {
    const { result } = renderHook(() => useDualXpSession('char-1'))
    act(() => {
      awardActiveFight(100, { won: true })
    })
    act(() => {
      result.current.reset()
    })
    expect(result.current.activeXp).toBe(0)
    expect(result.current.totalXp).toBe(0)
  })
})
