import { describe, expect, it } from 'vitest'
import {
  COMBAT_MS_PER_ROUND,
  buildFightOutcome,
  getCharacterElement,
  getCombatPerformance,
} from '../../dualXP/combat'
import type { Character } from '../../types/Character'
import type { CombatResult } from '../../utils/combatUtils'

function makeCharacter(equippedItems?: Character['equippedItems']): Character {
  return {
    seed: 'seed',
    name: 'QA-DUAL',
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
    lastFightReset: 0,
    equippedItems,
  }
}

describe('getCharacterElement', () => {
  it('retourne null sans équipement', () => {
    expect(getCharacterElement(makeCharacter())).toBeNull()
    expect(getCharacterElement(null)).toBeNull()
  })

  it('lit l’élément de l’arme en priorité', () => {
    const character = makeCharacter({
      weapon: 'flame_dagger',
      armor: 'mist_pauldrons',
      accessory: null,
    })
    expect(getCharacterElement(character)).toBe('fire')
  })

  it('ignore les emplacements vides ou inconnus', () => {
    const character = makeCharacter({
      weapon: 'unknown-item',
      armor: null,
      accessory: null,
    })
    expect(getCharacterElement(character)).toBeNull()
  })
})

describe('buildFightOutcome', () => {
  it('résout les éléments des deux combattants', () => {
    const outcome = buildFightOutcome({
      won: true,
      player: makeCharacter({ weapon: 'flame_dagger', armor: null, accessory: null }),
      opponent: makeCharacter({ weapon: null, armor: 'mist_pauldrons', accessory: null }),
    })
    expect(outcome.won).toBe(true)
    expect(outcome.playerElement).toBe('fire')
    expect(outcome.opponentElement).toBe('wind')
  })

  it('laisse les éléments indéfinis sans équipement', () => {
    const outcome = buildFightOutcome({ won: false })
    expect(outcome.won).toBe(false)
    expect(outcome.playerElement).toBeNull()
    expect(outcome.opponentElement).toBeNull()
  })

  it('transmet les métriques de performance au calcul de synergie', () => {
    const outcome = buildFightOutcome({
      won: true,
      hpRemainingRatio: 0.4,
      durationMs: 6000,
    })
    expect(outcome.hpRemainingRatio).toBe(0.4)
    expect(outcome.durationMs).toBe(6000)
  })
})

function makeCombatResult(overrides?: Partial<CombatResult>): CombatResult {
  return {
    winner: 'attacker',
    rounds: 4,
    details: [],
    timeline: [
      { attackerHp: 80, defenderHp: 60 },
      { attackerHp: 40, defenderHp: 0 },
    ],
    ...overrides,
  }
}

describe('getCombatPerformance', () => {
  it('déduit la survie du dernier snapshot et la vitesse du nombre de rounds', () => {
    expect(getCombatPerformance(makeCombatResult(), 80)).toEqual({
      hpRemainingRatio: 0.5,
      durationMs: 4 * COMBAT_MS_PER_ROUND,
    })
  })

  it('borne la survie entre 0 et 1', () => {
    const overkill = makeCombatResult({ timeline: [{ attackerHp: 500, defenderHp: 0 }] })
    expect(getCombatPerformance(overkill, 100).hpRemainingRatio).toBe(1)
    const wiped = makeCombatResult({ timeline: [{ attackerHp: -20, defenderHp: 90 }] })
    expect(getCombatPerformance(wiped, 100).hpRemainingRatio).toBe(0)
  })

  it('laisse la survie indéfinie sans timeline ou sans HP max valides', () => {
    expect(getCombatPerformance(makeCombatResult({ timeline: [] }), 100).hpRemainingRatio).toBeUndefined()
    expect(getCombatPerformance(makeCombatResult(), 0).hpRemainingRatio).toBeUndefined()
    expect(getCombatPerformance(makeCombatResult(), Number.NaN).hpRemainingRatio).toBeUndefined()
  })

  it('laisse la durée indéfinie sans rounds positifs', () => {
    expect(getCombatPerformance(makeCombatResult({ rounds: 0 }), 100).durationMs).toBeUndefined()
    expect(getCombatPerformance(makeCombatResult({ rounds: -3 }), 100).durationMs).toBeUndefined()
  })

  it('retourne une performance vide sans résultat de combat', () => {
    expect(getCombatPerformance(null, 100)).toEqual({})
    expect(getCombatPerformance(undefined, 100)).toEqual({})
  })
})
