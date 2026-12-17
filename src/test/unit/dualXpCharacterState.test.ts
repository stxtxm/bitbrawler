import { describe, expect, it } from 'vitest'
import {
  isEmptyDualXpState,
  mergeCharacterDualXp,
  parseCharacterDualXp,
  serializeCharacterDualXp,
} from '../../dualXP/characterState'
import { createDualXpSession, recordActiveFightXp } from '../../dualXP/session'
import { SYNERGY_CONFIG } from '../../dualXP/synergies'

describe('parseCharacterDualXp', () => {
  it('retourne undefined pour une valeur absente, vide ou invalide', () => {
    expect(parseCharacterDualXp(undefined)).toBeUndefined()
    expect(parseCharacterDualXp(null)).toBeUndefined()
    expect(parseCharacterDualXp({})).toBeUndefined()
    expect(parseCharacterDualXp([])).toBeUndefined()
    expect(parseCharacterDualXp('not json')).toBeUndefined()
    expect(parseCharacterDualXp(42)).toBeUndefined()
  })

  it('relit la forme camelCase historique du store', () => {
    const session = recordActiveFightXp(createDualXpSession(), {
      baseXp: 120,
      won: true,
    }).session
    const parsed = parseCharacterDualXp(session)
    expect(parsed?.activeXp).toBe(120)
    expect(parsed?.passiveXp).toBe(0)
    expect(parsed?.synergy.winStreak).toBe(1)
    expect(parsed?.updatedAt).toBeUndefined()
  })

  it('relit une forme snake_case venue de la base', () => {
    const parsed = parseCharacterDualXp({
      active_xp: 300,
      passive_xp: 42,
      combo_stacks: 3,
      last_win_at: 1700000000000,
      win_streak: 4,
      harmony_element: 'fire',
      harmony_bonus: 0.15,
      mastery_score: 0.5,
      mastery_fights: 8,
      updated_at: 1700000001000,
    })
    expect(parsed).toEqual({
      activeXp: 300,
      passiveXp: 42,
      synergy: {
        comboStacks: 3,
        lastWinAt: 1700000000000,
        winStreak: 4,
        harmonyElement: 'fire',
        harmonyBonus: 0.15,
        masteryScore: 0.5,
        masteryFights: 8,
      },
      updatedAt: 1700000001000,
    })
  })

  it('relit une session imbriquée avec updatedAt', () => {
    const parsed = parseCharacterDualXp({
      updatedAt: 1700000002000,
      session: {
        activeXp: 90,
        passiveXp: 12,
        synergy: { winStreak: 2, comboStacks: 2, harmonyElement: 'water' },
      },
    })
    expect(parsed?.activeXp).toBe(90)
    expect(parsed?.passiveXp).toBe(12)
    expect(parsed?.synergy.winStreak).toBe(2)
    expect(parsed?.synergy.harmonyElement).toBe('water')
    expect(parsed?.updatedAt).toBe(1700000002000)
  })

  it('accepte une chaîne JSON et ignore les champs inconnus', () => {
    const parsed = parseCharacterDualXp(
      JSON.stringify({ activeXp: 55, legacyFlag: true, synergy: { winStreak: 1 } }),
    )
    expect(parsed?.activeXp).toBe(55)
    expect(parsed?.synergy.winStreak).toBe(1)
    expect(parsed).not.toHaveProperty('legacyFlag')
  })

  it('borne les valeurs invalides', () => {
    const parsed = parseCharacterDualXp({
      activeXp: -5,
      passiveXp: Number.NaN,
      synergy: {
        winStreak: -2,
        comboStacks: 999,
        lastWinAt: Number.POSITIVE_INFINITY,
        harmonyElement: 'plasma',
        harmonyBonus: 9,
        masteryScore: 4,
        masteryFights: -1,
      },
    })
    expect(parsed?.activeXp).toBe(0)
    expect(parsed?.passiveXp).toBe(0)
    expect(parsed?.synergy.winStreak).toBe(0)
    expect(parsed?.synergy.comboStacks).toBe(SYNERGY_CONFIG.COMBO.MAX_STACKS)
    expect(parsed?.synergy.lastWinAt).toBeNull()
    expect(parsed?.synergy.harmonyElement).toBeNull()
    expect(parsed?.synergy.harmonyBonus).toBe(SYNERGY_CONFIG.HARMONY.MAX_BONUS)
    expect(parsed?.synergy.masteryScore).toBe(1)
    expect(parsed?.synergy.masteryFights).toBe(0)
  })
})

describe('serializeCharacterDualXp', () => {
  it('produit une forme normalisée relisible par le parseur', () => {
    const session = recordActiveFightXp(createDualXpSession(), {
      baseXp: 80,
      won: true,
      hpRemainingRatio: 1,
      durationMs: 2000,
    }).session
    const serialized = serializeCharacterDualXp({ ...session, updatedAt: 123 })
    expect(serialized.updatedAt).toBe(123)
    expect(parseCharacterDualXp(serialized)).toEqual(serialized)
  })

  it('normalise une entrée sale au lieu de la propager', () => {
    const serialized = serializeCharacterDualXp({
      activeXp: -10,
      passiveXp: 2.9,
      synergy: {
        comboStacks: 99,
        lastWinAt: null,
        winStreak: 1,
        harmonyElement: null,
        harmonyBonus: 0,
        masteryScore: 0,
        masteryFights: 0,
      },
    })
    expect(serialized.activeXp).toBe(0)
    expect(serialized.passiveXp).toBe(2)
    expect(serialized.synergy.comboStacks).toBe(SYNERGY_CONFIG.COMBO.MAX_STACKS)
  })
})

describe('isEmptyDualXpState', () => {
  it('reconnaît une session vierge', () => {
    expect(isEmptyDualXpState(createDualXpSession())).toBe(true)
  })

  it('détecte la moindre progression', () => {
    const session = recordActiveFightXp(createDualXpSession(), { baseXp: 10, won: true }).session
    expect(isEmptyDualXpState(session)).toBe(false)
    expect(isEmptyDualXpState({ ...createDualXpSession(), passiveXp: 1 })).toBe(false)
  })
})

describe('mergeCharacterDualXp', () => {
  it('garde la version la plus récente', () => {
    const older = { ...createDualXpSession(), activeXp: 10, updatedAt: 1 }
    const newer = { ...createDualXpSession(), activeXp: 20, updatedAt: 2 }
    expect(mergeCharacterDualXp(older, newer)?.activeXp).toBe(20)
    expect(mergeCharacterDualXp(newer, older)?.activeXp).toBe(20)
  })

  it('préfère la version non vide quand aucune date n’existe', () => {
    const empty = createDualXpSession()
    const progress = { ...createDualXpSession(), activeXp: 5 }
    expect(mergeCharacterDualXp(empty, progress)?.activeXp).toBe(5)
    expect(mergeCharacterDualXp(progress, empty)?.activeXp).toBe(5)
    expect(mergeCharacterDualXp(empty, undefined)).toBeUndefined()
  })
})
