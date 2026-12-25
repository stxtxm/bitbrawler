import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { DUAL_XP_CONFIG } from '../../config/dualXPConfig'
import { awardActiveFight, getDualXpStoreSnapshot, initDualXpStore } from '../../dualXP/store'
import { clearDualXpSession } from '../../dualXP/storage'
import { useDualXP } from '../../hooks/useDualXP'

afterEach(() => {
  initDualXpStore(null)
  clearDualXpSession()
})

describe('useDualXP', () => {
  it('expose un état initial vide', () => {
    const { result } = renderHook(() => useDualXP({ characterId: 'char-1' }))

    expect(result.current.activeXp).toBe(0)
    expect(result.current.passiveXp).toBe(0)
    expect(result.current.totalXp).toBe(0)
    expect(result.current.passiveRatio).toBe(0)
    expect(result.current.passiveCapped).toBe(false)
    expect(result.current.synergy.total).toBe(1)
  })

  it('enregistre un combat actif gagné et met à jour la série', () => {
    const { result } = renderHook(() => useDualXP({ characterId: 'char-1' }))

    let gain = 0
    act(() => {
      gain = result.current.recordActiveFight(100)
    })

    expect(gain).toBe(100)
    expect(result.current.activeXp).toBe(100)
    expect(result.current.synergy.winStreak).toBe(1)
    expect(result.current.synergy.comboStacks).toBe(1)
  })

  it('applique les multiplicateurs de synergie au combat suivant', () => {
    const { result } = renderHook(() => useDualXP({ characterId: 'char-1' }))

    let firstGain = 0
    act(() => {
      firstGain = result.current.recordActiveFight(100)
    })

    let secondGain = 0
    act(() => {
      secondGain = result.current.recordActiveFight(100)
    })

    expect(secondGain).toBeGreaterThan(firstGain)
    expect(result.current.synergy.total).toBeGreaterThan(1)
    expect(result.current.synergy.winStreak).toBe(2)
  })

  it('réinitialise la synergie après une défaite', () => {
    const { result } = renderHook(() => useDualXP({ characterId: 'char-1' }))

    act(() => {
      result.current.recordActiveFight(100)
      result.current.recordActiveFight(100)
    })
    expect(result.current.synergy.winStreak).toBe(2)

    act(() => {
      result.current.recordActiveFight(100, { won: false })
    })

    expect(result.current.synergy.winStreak).toBe(0)
    expect(result.current.synergy.comboStacks).toBe(0)
  })

  it('prévisualise le gain actif sans modifier la session', () => {
    const { result } = renderHook(() => useDualXP({ characterId: 'char-1' }))
    const before = getDualXpStoreSnapshot()

    const preview = result.current.previewActiveFight(100)

    expect(preview).toBeGreaterThan(0)
    expect(getDualXpStoreSnapshot()).toBe(before)
  })

  it('crédite l’XP passive et la borne à deux fois l’XP active', () => {
    const { result } = renderHook(() => useDualXP({ characterId: 'char-1' }))

    act(() => {
      result.current.recordActiveFight(100)
    })

    let gain = 0
    act(() => {
      gain = result.current.recordPassiveGain(10_000)
    })

    expect(gain).toBe(100 * DUAL_XP_CONFIG.MAX_PASSIVE_RATIO)
    expect(result.current.passiveXp).toBe(100 * DUAL_XP_CONFIG.MAX_PASSIVE_RATIO)
    expect(result.current.passiveCapped).toBe(true)

    let overflow = -1
    act(() => {
      overflow = result.current.recordPassiveGain(10_000)
    })
    expect(overflow).toBe(0)
  })

  it('prévisualise le gain passif sans modifier la session', () => {
    const { result } = renderHook(() => useDualXP({ characterId: 'char-1' }))
    const before = getDualXpStoreSnapshot()

    const preview = result.current.previewPassive(100)

    expect(preview).toBe(
      Math.floor(100 * DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER),
    )
    expect(getDualXpStoreSnapshot()).toBe(before)
  })

  it('réinitialise la session', () => {
    const { result } = renderHook(() => useDualXP({ characterId: 'char-1' }))

    act(() => {
      result.current.recordActiveFight(100)
      result.current.recordPassiveGain(100)
    })

    act(() => {
      result.current.reset()
    })

    expect(result.current.activeXp).toBe(0)
    expect(result.current.passiveXp).toBe(0)
    expect(result.current.synergy.winStreak).toBe(0)
  })

  it('suit le personnage actif et recharge sa session', () => {
    const { result, rerender } = renderHook(
      ({ characterId }: { characterId: string }) => useDualXP({ characterId }),
      { initialProps: { characterId: 'char-1' } },
    )

    act(() => {
      result.current.recordActiveFight(50)
    })
    expect(result.current.activeXp).toBe(50)

    rerender({ characterId: 'char-2' })
    expect(result.current.activeXp).toBe(0)

    rerender({ characterId: 'char-1' })
    expect(result.current.activeXp).toBe(50)
  })

  it('se met à jour quand la session change hors du hook', () => {
    const { result } = renderHook(() => useDualXP({ characterId: 'char-1' }))

    act(() => {
      awardActiveFight(40, { won: true })
    })

    expect(result.current.activeXp).toBe(40)
  })
})
