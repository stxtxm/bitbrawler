import { describe, it, expect } from 'vitest'
import { DUAL_XP_CONFIG } from '../../config/dualXPConfig'
import { SYNERGY_CONFIG, calculateSynergyMultiplier } from '../../dualXP/synergies'
import {
  createDualXpSession,
  getActiveFightMultiplier,
  getDualXpSessionSnapshot,
  parseDualXpSession,
  previewActiveXp,
  previewPassiveXp,
  recordActiveFightXp,
  recordPassiveGain,
} from '../../dualXP/session'

describe('createDualXpSession', () => {
  it('démarre avec une session vide', () => {
    const session = createDualXpSession()
    expect(session.activeXp).toBe(0)
    expect(session.passiveXp).toBe(0)
    expect(session.synergy.winStreak).toBe(0)
    expect(session.synergy.comboStacks).toBe(0)
  })
})

describe('recordActiveFightXp', () => {
  it('accorde l’XP de base à la première victoire', () => {
    const gain = recordActiveFightXp(createDualXpSession(), { baseXp: 100, won: true })
    expect(gain.xpGained).toBe(100)
    expect(gain.session.activeXp).toBe(100)
    expect(gain.session.synergy.winStreak).toBe(1)
    expect(gain.session.synergy.comboStacks).toBe(1)
  })

  it('augmente le gain avec la série de victoires', () => {
    const first = recordActiveFightXp(createDualXpSession(), { baseXp: 100, won: true })
    const second = recordActiveFightXp(first.session, { baseXp: 100, won: true })
    const third = recordActiveFightXp(second.session, { baseXp: 100, won: true })
    expect(second.xpGained).toBeGreaterThan(first.xpGained)
    expect(third.xpGained).toBeGreaterThan(second.xpGained)
  })

  it('garde l’XP de base mais casse la série après une défaite', () => {
    const win = recordActiveFightXp(createDualXpSession(), { baseXp: 100, won: true })
    const loss = recordActiveFightXp(win.session, { baseXp: 60, won: false })
    expect(loss.xpGained).toBe(60)
    expect(loss.session.synergy.winStreak).toBe(0)
    expect(loss.session.synergy.comboStacks).toBe(0)
    expect(loss.session.activeXp).toBe(win.session.activeXp + 60)
  })

  it('plafonne le multiplicateur total', () => {
    let session = createDualXpSession()
    for (let index = 0; index < 30; index += 1) {
      session = recordActiveFightXp(session, {
        baseXp: 100,
        won: true,
        hpRemainingRatio: 1,
        durationMs: 1000,
      }).session
      expect(getActiveFightMultiplier(session)).toBeLessThanOrEqual(
        SYNERGY_CONFIG.MAX_TOTAL_MULTIPLIER,
      )
    }
    expect(session.synergy.winStreak).toBe(30)
  })

  it('ignore une XP de base invalide', () => {
    for (const baseXp of [-10, Number.NaN, Number.POSITIVE_INFINITY]) {
      const gain = recordActiveFightXp(createDualXpSession(), { baseXp, won: true })
      expect(gain.xpGained).toBe(0)
      expect(gain.session.activeXp).toBe(0)
    }
  })

  it('prévisualise sans modifier l’état', () => {
    const session = createDualXpSession()
    const preview = previewActiveXp(session, 100, true)
    expect(preview).toBe(100)
    expect(session.activeXp).toBe(0)
    expect(session.synergy.winStreak).toBe(0)
  })

  it('prévisualise le gain de la prochaine victoire avec la série courante', () => {
    const win = recordActiveFightXp(createDualXpSession(), { baseXp: 100, won: true })
    const preview = previewActiveXp(win.session, 100, true)
    const gain = recordActiveFightXp(win.session, { baseXp: 100, won: true })
    expect(preview).toBe(gain.xpGained)
  })
})

describe('recordPassiveGain', () => {
  it('applique le multiplicateur passif de base', () => {
    const gain = recordPassiveGain(createDualXpSession(), 100)
    expect(gain.xpGained).toBe(Math.floor(100 * DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER))
    expect(gain.capped).toBe(false)
  })

  it('est boosté par les combats actifs récents', () => {
    const win = recordActiveFightXp(createDualXpSession(), { baseXp: 100, won: true })
    const boosted = recordPassiveGain(win.session, 100)
    const baseline = recordPassiveGain(createDualXpSession(), 100)
    expect(boosted.xpGained).toBeGreaterThan(baseline.xpGained)
  })

  it('plafonne le cumul passif à deux fois l’XP active', () => {
    const win = recordActiveFightXp(createDualXpSession(), { baseXp: 100, won: true })
    let session = win.session
    let total = 0
    for (let index = 0; index < 10; index += 1) {
      const gain = recordPassiveGain(session, 10_000)
      session = gain.session
      total += gain.xpGained
    }
    expect(session.passiveXp).toBe(100 * DUAL_XP_CONFIG.MAX_PASSIVE_RATIO)
    expect(total).toBe(100 * DUAL_XP_CONFIG.MAX_PASSIVE_RATIO)
  })

  it('retourne 0 une fois le plafond atteint et le signale', () => {
    const win = recordActiveFightXp(createDualXpSession(), { baseXp: 100, won: true })
    const first = recordPassiveGain(win.session, 10_000)
    const second = recordPassiveGain(first.session, 10_000)
    expect(first.capped).toBe(true)
    expect(second.xpGained).toBe(0)
    expect(second.capped).toBe(true)
  })

  it('ne plafonne pas sans XP active de référence', () => {
    const gain = recordPassiveGain(createDualXpSession(), 1000)
    expect(gain.xpGained).toBe(Math.floor(1000 * DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER))
    expect(gain.capped).toBe(false)
  })

  it('prévisualise sans modifier l’état', () => {
    const session = createDualXpSession()
    const preview = previewPassiveXp(session, 100)
    expect(preview).toBe(Math.floor(100 * DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER))
    expect(session.passiveXp).toBe(0)
  })

  it('compose le gain passif avec le multiplicateur global de synergie', () => {
    const now = 1_000_000
    const win = recordActiveFightXp(createDualXpSession(), { baseXp: 100, won: true, now })
    const gain = recordPassiveGain(win.session, 100, now)
    expect(gain.xpGained).toBe(
      Math.floor(
        100 * DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER * calculateSynergyMultiplier(win.session.synergy, now),
      ),
    )
  })

  it('la série de victoires booste le gain passif', () => {
    const first = recordActiveFightXp(createDualXpSession(), { baseXp: 100, won: true })
    const second = recordActiveFightXp(first.session, { baseXp: 100, won: true })
    expect(recordPassiveGain(second.session, 100).xpGained).toBeGreaterThan(
      recordPassiveGain(first.session, 100).xpGained,
    )
  })

  it('l’harmonie élémentaire booste le gain passif', () => {
    const neutral = recordActiveFightXp(createDualXpSession(), { baseXp: 100, won: true })
    const harmony = recordActiveFightXp(createDualXpSession(), {
      baseXp: 100,
      won: true,
      playerElement: 'fire',
      opponentElement: 'wind',
    })
    expect(recordPassiveGain(harmony.session, 100).xpGained).toBeGreaterThan(
      recordPassiveGain(neutral.session, 100).xpGained,
    )
  })

  it('la maîtrise du combat actif booste le gain passif', () => {
    const neutral = recordActiveFightXp(createDualXpSession(), { baseXp: 100, won: true })
    const mastered = recordActiveFightXp(createDualXpSession(), {
      baseXp: 100,
      won: true,
      durationMs: 1000,
      hpRemainingRatio: 1,
    })
    expect(recordPassiveGain(mastered.session, 100).xpGained).toBeGreaterThan(
      recordPassiveGain(neutral.session, 100).xpGained,
    )
  })

  it('le combo expiré ne booste plus le gain passif', () => {
    const now = 1_000_000
    const win = recordActiveFightXp(createDualXpSession(), { baseXp: 100, won: true, now })
    const fresh = recordPassiveGain(win.session, 100, now)
    const expired = recordPassiveGain(win.session, 100, now + SYNERGY_CONFIG.COMBO.DURATION_MS + 1)
    expect(expired.xpGained).toBeLessThan(fresh.xpGained)
  })
})

describe('getDualXpSessionSnapshot', () => {
  it('expose le ratio et la part passive', () => {
    const win = recordActiveFightXp(createDualXpSession(), { baseXp: 100, won: true })
    const passive = recordPassiveGain(win.session, 100)
    const snapshot = getDualXpSessionSnapshot(passive.session)
    expect(snapshot.activeXp).toBe(100)
    expect(snapshot.passiveXp).toBe(passive.xpGained)
    expect(snapshot.passiveRatio).toBeCloseTo(passive.xpGained / 100, 5)
    expect(snapshot.passiveShare).toBeCloseTo(passive.xpGained / (100 + passive.xpGained), 5)
    expect(snapshot.passiveCapped).toBe(false)
  })

  it('signale le plafond atteint', () => {
    const win = recordActiveFightXp(createDualXpSession(), { baseXp: 100, won: true })
    let session = win.session
    for (let index = 0; index < 5; index += 1) {
      session = recordPassiveGain(session, 10_000).session
    }
    const snapshot = getDualXpSessionSnapshot(session)
    expect(snapshot.passiveRatio).toBe(DUAL_XP_CONFIG.MAX_PASSIVE_RATIO)
    expect(snapshot.passiveCapped).toBe(true)
  })

  it('expose la ventilation des synergies', () => {
    const win = recordActiveFightXp(createDualXpSession(), {
      baseXp: 100,
      won: true,
      playerElement: 'fire',
      opponentElement: 'wind',
      hpRemainingRatio: 1,
      durationMs: 2000,
    })
    const snapshot = getDualXpSessionSnapshot(win.session)
    expect(snapshot.synergy.winStreak).toBe(1)
    expect(snapshot.synergy.combo).toBeGreaterThan(1)
    expect(snapshot.synergy.streak).toBeGreaterThan(1)
    expect(snapshot.synergy.harmony).toBeGreaterThan(1)
    expect(snapshot.synergy.harmonyElement).toBe('fire')
    expect(snapshot.synergy.total).toBeLessThanOrEqual(SYNERGY_CONFIG.MAX_TOTAL_MULTIPLIER)
  })

  it('expose le multiplicateur passif synergique', () => {
    const now = 1_000_000
    const win = recordActiveFightXp(createDualXpSession(), { baseXp: 100, won: true, now })
    const snapshot = getDualXpSessionSnapshot(win.session, now)
    expect(snapshot.passiveMultiplier).toBeCloseTo(
      DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER * snapshot.synergy.total,
    )
  })

  it('reste stable pour un même état', () => {
    const session = createDualXpSession()
    expect(getDualXpSessionSnapshot(session)).toEqual(getDualXpSessionSnapshot(session))
  })
})

describe('parseDualXpSession', () => {
  it('fait un aller-retour sur une session valide', () => {
    const win = recordActiveFightXp(createDualXpSession(), { baseXp: 120, won: true })
    const session = recordPassiveGain(win.session, 80).session
    expect(parseDualXpSession(JSON.parse(JSON.stringify(session)))).toEqual(session)
  })

  it('retombe sur une session vide pour des données invalides', () => {
    for (const invalid of [null, undefined, 42, 'oops', [], {}]) {
      expect(parseDualXpSession(invalid)).toEqual(createDualXpSession())
    }
  })

  it('borne les valeurs hors limites', () => {
    const parsed = parseDualXpSession({
      activeXp: -5,
      passiveXp: Number.POSITIVE_INFINITY,
      synergy: {
        comboStacks: 999,
        lastWinAt: 'yesterday',
        winStreak: -2,
        harmonyElement: 'plasma',
        harmonyBonus: -1,
        masteryScore: 5,
        masteryFights: -3,
      },
    })
    expect(parsed.activeXp).toBe(0)
    expect(parsed.passiveXp).toBe(0)
    expect(parsed.synergy.comboStacks).toBe(SYNERGY_CONFIG.COMBO.MAX_STACKS)
    expect(parsed.synergy.lastWinAt).toBeNull()
    expect(parsed.synergy.winStreak).toBe(0)
    expect(parsed.synergy.harmonyElement).toBeNull()
    expect(parsed.synergy.harmonyBonus).toBe(0)
    expect(parsed.synergy.masteryScore).toBe(1)
    expect(parsed.synergy.masteryFights).toBe(0)
  })

  it('conserve un élément harmonique valide', () => {
    const parsed = parseDualXpSession({
      activeXp: 10,
      passiveXp: 4,
      synergy: {
        comboStacks: 2,
        lastWinAt: 1234,
        winStreak: 3,
        harmonyElement: 'dark',
        harmonyBonus: 0.15,
        masteryScore: 0.5,
        masteryFights: 7,
      },
    })
    expect(parsed.synergy.harmonyElement).toBe('dark')
    expect(parsed.synergy.lastWinAt).toBe(1234)
    expect(parsed.synergy.masteryScore).toBe(0.5)
  })
})
