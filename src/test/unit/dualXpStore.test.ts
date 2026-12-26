import { afterEach, describe, expect, it, vi } from 'vitest'
import { DUAL_XP_CONFIG } from '../../config/dualXPConfig'
import {
  awardActiveFight,
  awardPassiveGain,
  commitActiveFight,
  getDualXpCharacterState,
  getDualXpSession,
  getDualXpStoreSnapshot,
  initDualXpStore,
  resetDualXpStore,
  subscribeDualXp,
} from '../../dualXP/store'
import { clearDualXpSession, loadDualXpSession } from '../../dualXP/storage'
import { createDualXpSession } from '../../dualXP/session'

afterEach(() => {
  initDualXpStore(null)
  clearDualXpSession()
  vi.restoreAllMocks()
})

describe('dual XP store', () => {
  it('démarre sur une session vide', () => {
    initDualXpStore(null)
    const snapshot = getDualXpStoreSnapshot()
    expect(snapshot.activeXp).toBe(0)
    expect(snapshot.passiveXp).toBe(0)
    expect(snapshot.totalXp).toBe(0)
  })

  it('charge la session persistée d’un personnage', () => {
    initDualXpStore('char-1')
    awardActiveFight(100, { won: true })
    const persisted = loadDualXpSession('char-1')

    initDualXpStore(null)
    initDualXpStore('char-1')

    expect(getDualXpSession()).toEqual(persisted)
    expect(getDualXpStoreSnapshot().activeXp).toBe(100)
  })

  it('isole les sessions lors d’un changement de personnage', () => {
    initDualXpStore('char-1')
    awardActiveFight(100, { won: true })

    initDualXpStore('char-2')
    expect(getDualXpStoreSnapshot().activeXp).toBe(0)
    awardActiveFight(40, { won: false })

    initDualXpStore('char-1')
    expect(getDualXpStoreSnapshot().activeXp).toBe(100)
  })

  it('accorde et persiste l’XP active d’un combat gagné', () => {
    initDualXpStore('char-1')
    const gain = awardActiveFight(100, { won: true })
    expect(gain.xpGained).toBe(100)
    expect(getDualXpStoreSnapshot().activeXp).toBe(100)
    expect(loadDualXpSession('char-1').activeXp).toBe(100)
  })

  it('crédite l’XP déjà accordée par l’écran de combat', () => {
    initDualXpStore('char-1')
    commitActiveFight(137, { won: true })
    expect(getDualXpStoreSnapshot().activeXp).toBe(137)
    expect(getDualXpSession().synergy.winStreak).toBe(1)
  })

  it('plafonne l’XP passive à deux fois l’XP active', () => {
    initDualXpStore('char-1')
    awardActiveFight(100, { won: true })
    for (let index = 0; index < 10; index += 1) {
      awardPassiveGain(10_000)
    }
    expect(getDualXpStoreSnapshot().passiveXp).toBe(100 * DUAL_XP_CONFIG.MAX_PASSIVE_RATIO)
    expect(getDualXpStoreSnapshot().passiveRatio).toBe(DUAL_XP_CONFIG.MAX_PASSIVE_RATIO)
    expect(getDualXpStoreSnapshot().passiveCapped).toBe(true)
  })

  it('notifie les abonnés et se désabonne proprement', () => {
    initDualXpStore('char-1')
    const listener = vi.fn()
    const unsubscribe = subscribeDualXp(listener)

    awardActiveFight(50, { won: true })
    expect(listener).toHaveBeenCalledTimes(1)

    unsubscribe()
    awardActiveFight(50, { won: true })
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('garde une référence de snapshot stable entre deux lectures', () => {
    initDualXpStore('char-1')
    const first = getDualXpStoreSnapshot()
    expect(getDualXpStoreSnapshot()).toBe(first)

    awardActiveFight(10, { won: true })
    const second = getDualXpStoreSnapshot()
    expect(second).not.toBe(first)
    expect(getDualXpStoreSnapshot()).toBe(second)
  })

  it('hydrate la session depuis le personnage quand rien n’est stocké localement', () => {
    initDualXpStore('char-1', { ...createDualXpSession(), activeXp: 200, passiveXp: 30 })
    expect(getDualXpStoreSnapshot().activeXp).toBe(200)
    expect(getDualXpStoreSnapshot().passiveXp).toBe(30)
    expect(loadDualXpSession('char-1').activeXp).toBe(200)
  })

  it('garde la session locale quand elle est plus récente que celle du personnage', () => {
    initDualXpStore('char-1')
    awardActiveFight(100, { won: true }, undefined, 5000)
    initDualXpStore(null)

    initDualXpStore('char-1', { ...createDualXpSession(), activeXp: 10, updatedAt: 1000 })
    expect(getDualXpStoreSnapshot().activeXp).toBe(100)
  })

  it('adopte la session du personnage quand elle est plus récente', () => {
    initDualXpStore('char-1')
    awardActiveFight(100, { won: true }, undefined, 1000)
    initDualXpStore(null)

    initDualXpStore('char-1', { ...createDualXpSession(), activeXp: 900, updatedAt: 2000 })
    expect(getDualXpStoreSnapshot().activeXp).toBe(900)
  })

  it('expose l’état persistable du personnage actif', () => {
    initDualXpStore('char-1')
    expect(getDualXpCharacterState()).toBeUndefined()

    awardActiveFight(100, { won: true }, undefined, 4242)
    expect(getDualXpCharacterState()).toMatchObject({ activeXp: 100, updatedAt: 4242 })
    expect(getDualXpCharacterState('char-2')).toBeUndefined()
  })

  it('réinitialise la session courante en la persistant', () => {
    initDualXpStore('char-1')
    awardActiveFight(100, { won: true })
    awardPassiveGain(50)

    resetDualXpStore()

    expect(getDualXpStoreSnapshot().totalXp).toBe(0)
    expect(loadDualXpSession('char-1').activeXp).toBe(0)
    expect(loadDualXpSession('char-1').passiveXp).toBe(0)
  })
})
