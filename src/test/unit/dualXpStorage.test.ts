import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  clearDualXpSession,
  loadDualXpRecord,
  loadDualXpSession,
  saveDualXpSession,
} from '../../dualXP/storage'
import { createDualXpSession, recordActiveFightXp } from '../../dualXP/session'

function sampleSession() {
  return recordActiveFightXp(createDualXpSession(), { baseXp: 120, won: true }).session
}

afterEach(() => {
  clearDualXpSession()
  vi.restoreAllMocks()
})

describe('dual XP storage', () => {
  it('retourne une session vide pour un personnage inconnu', () => {
    expect(loadDualXpSession('unknown')).toEqual(createDualXpSession())
  })

  it('persiste et recharge la session d’un personnage', () => {
    const session = sampleSession()
    saveDualXpSession('char-1', session)
    expect(loadDualXpSession('char-1')).toEqual(session)
  })

  it('isole les sessions par personnage', () => {
    const first = sampleSession()
    const second = recordActiveFightXp(createDualXpSession(), { baseXp: 40, won: false }).session
    saveDualXpSession('char-1', first)
    saveDualXpSession('char-2', second)
    expect(loadDualXpSession('char-1')).toEqual(first)
    expect(loadDualXpSession('char-2')).toEqual(second)
  })

  it('efface une session ou toutes les sessions', () => {
    saveDualXpSession('char-1', sampleSession())
    saveDualXpSession('char-2', sampleSession())
    clearDualXpSession('char-1')
    expect(loadDualXpSession('char-1')).toEqual(createDualXpSession())
    expect(loadDualXpSession('char-2')).not.toEqual(createDualXpSession())
    clearDualXpSession()
    expect(loadDualXpSession('char-2')).toEqual(createDualXpSession())
  })

  it('ignore des données corrompues', () => {
    localStorage.setItem('bitbrawler_dual_xp_char-1', '{not json')
    expect(loadDualXpSession('char-1')).toEqual(createDualXpSession())
  })

  it('expose un enregistrement horodaté pour la fusion avec le personnage', () => {
    const session = sampleSession()
    saveDualXpSession('char-1', session, 1700000000000)
    const record = loadDualXpRecord('char-1')
    expect(record.exists).toBe(true)
    expect(record.updatedAt).toBe(1700000000000)
    expect(record.session).toEqual(session)
  })

  it('relit l’ancien format brut (session seule) sans updatedAt', () => {
    localStorage.setItem('bitbrawler_dual_xp_char-1', JSON.stringify(sampleSession()))
    const record = loadDualXpRecord('char-1')
    expect(record.exists).toBe(true)
    expect(record.updatedAt).toBe(0)
    expect(record.session.activeXp).toBe(120)
  })

  it('signale l’absence d’enregistrement', () => {
    const record = loadDualXpRecord('unknown')
    expect(record.exists).toBe(false)
    expect(record.updatedAt).toBe(0)
    expect(record.session).toEqual(createDualXpSession())
  })

  it('retombe sur la mémoire quand localStorage échoue', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage unavailable')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage unavailable')
    })
    const session = sampleSession()
    saveDualXpSession('char-1', session)
    expect(loadDualXpSession('char-1')).toEqual(session)
  })
})
