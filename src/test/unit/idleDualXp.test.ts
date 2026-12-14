import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  calculateDualIdleXp,
  calculateDualOfflineIdleXp,
  calculateIdleXp,
  getIdleActiveContext,
} from '../../utils/idleXpUtils'
import { DUAL_XP_CONFIG } from '../../config/dualXPConfig'
import { Character, FightHistory } from '../../types/Character'

const NOW = new Date('2026-12-14T12:00:00Z').getTime()

const entry = (date: string, won: boolean, xpGained: number): FightHistory => ({
  date: new Date(date).getTime(),
  opponentName: 'Adversaire',
  won,
  xpGained,
})

const makeCharacter = (fightHistory: FightHistory[] = []): Character => ({
  seed: 'hero-seed',
  name: 'Hero',
  gender: 'male',
  level: 10,
  experience: 0,
  strength: 10,
  vitality: 10,
  dexterity: 10,
  luck: 10,
  intelligence: 10,
  focus: 10,
  hp: 100,
  maxHp: 100,
  wins: 0,
  losses: 0,
  fightsLeft: 5,
  lastFightReset: NOW,
  fightHistory,
})

describe('getIdleActiveContext', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('ne retient que les combats actifs du jour de reset Paris', () => {
    const context = getIdleActiveContext(makeCharacter([
      entry('2026-12-14T11:50:00Z', true, 100),
      entry('2026-12-14T10:00:00Z', false, 30),
      entry('2026-12-13T20:00:00Z', true, 500),
    ]))
    expect(context.recentActiveFights).toBe(2)
    expect(context.activeXpReference).toBe(130)
  })

  it('mesure la série de victoires actives consécutives', () => {
    const context = getIdleActiveContext(makeCharacter([
      entry('2026-12-14T11:50:00Z', true, 100),
      entry('2026-12-14T11:40:00Z', true, 100),
      entry('2026-12-14T11:30:00Z', false, 30),
      entry('2026-12-14T11:20:00Z', true, 100),
    ]))
    expect(context.activeWinStreak).toBe(2)
  })

  it('ignore les XP invalides et les dates non finies', () => {
    const context = getIdleActiveContext(makeCharacter([
      { date: NOW, opponentName: 'A', won: true, xpGained: -50 },
      { date: NOW, opponentName: 'B', won: true, xpGained: Number.NaN },
      { date: Number.NaN, opponentName: 'C', won: true, xpGained: 999 },
    ]))
    expect(context.activeXpReference).toBe(0)
    expect(context.recentActiveFights).toBe(2)
  })

  it('retourne un contexte vide sans historique', () => {
    expect(getIdleActiveContext(makeCharacter())).toEqual({
      recentActiveFights: 0,
      activeWinStreak: 0,
      activeXpReference: 0,
    })
  })
})

describe('calculateDualIdleXp', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('remplace le multiplicateur idle par le multiplicateur passif dual', () => {
    const base = calculateIdleXp(true, 10)
    expect(calculateDualIdleXp(true, 10, getIdleActiveContext(makeCharacter()))).toBe(
      Math.floor(base * DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER),
    )
  })

  it('booste le passif via les combats actifs récents', () => {
    const empty = calculateDualIdleXp(true, 10, getIdleActiveContext(makeCharacter()))
    const active = calculateDualIdleXp(true, 10, getIdleActiveContext(makeCharacter([
      entry('2026-12-14T11:50:00Z', true, 0),
      entry('2026-12-14T11:40:00Z', true, 0),
      entry('2026-12-14T11:30:00Z', true, 0),
    ])))
    expect(active).toBeGreaterThan(empty)
    expect(active).toBeLessThanOrEqual(
      Math.floor(calculateIdleXp(true, 10) * DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER * (1 + DUAL_XP_CONFIG.SYNERGY_BONUS)),
    )
  })

  it('booste le passif via la série de victoires actives', () => {
    const withStreak = calculateDualIdleXp(true, 10, getIdleActiveContext(makeCharacter([
      entry('2026-12-14T11:50:00Z', true, 0),
      entry('2026-12-14T11:40:00Z', true, 0),
    ])))
    const withoutStreak = calculateDualIdleXp(true, 10, getIdleActiveContext(makeCharacter([
      entry('2026-12-14T11:50:00Z', true, 0),
      entry('2026-12-14T11:40:00Z', false, 0),
    ])))
    expect(withStreak).toBeGreaterThan(withoutStreak)
  })

  it('plafonne le gain passif à 2x lXP active de référence', () => {
    const gain = calculateDualIdleXp(true, 50, {
      recentActiveFights: 0,
      activeWinStreak: 0,
      activeXpReference: 5,
    })
    expect(gain).toBe(Math.floor(5 * DUAL_XP_CONFIG.MAX_PASSIVE_RATIO))
  })

  it('ne plafonne pas quand aucune XP active na été gagnée', () => {
    const gain = calculateDualIdleXp(true, 50, getIdleActiveContext(makeCharacter()))
    expect(gain).toBeGreaterThan(10)
  })
})

describe('calculateDualOfflineIdleXp', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('applique la même règle dual au gain offline réduit', () => {
    const context = getIdleActiveContext(makeCharacter())
    expect(calculateDualOfflineIdleXp(true, 10, context)).toBe(
      Math.floor(calculateDualIdleXp(true, 10, context) / 2),
    )
  })

  it('applique aussi le plafond de ratio aux gains offline', () => {
    const gain = calculateDualOfflineIdleXp(true, 50, {
      recentActiveFights: 0,
      activeWinStreak: 0,
      activeXpReference: 2,
    })
    expect(gain).toBeLessThanOrEqual(Math.floor(2 * DUAL_XP_CONFIG.MAX_PASSIVE_RATIO))
  })
})
