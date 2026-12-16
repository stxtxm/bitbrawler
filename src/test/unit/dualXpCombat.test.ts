import { describe, expect, it } from 'vitest'
import { buildFightOutcome, getCharacterElement } from '../../dualXP/combat'
import type { Character } from '../../types/Character'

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
})
