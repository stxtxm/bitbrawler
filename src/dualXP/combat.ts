import type { Character } from '../types/Character'
import type { Element, ItemSlot } from '../types/Item'
import { getItemById } from '../utils/equipmentUtils'
import type { ActiveFightOutcome } from './synergies'

const EQUIPMENT_SLOTS: ItemSlot[] = ['weapon', 'armor', 'accessory']

export function getCharacterElement(character: Character | null | undefined): Element | null {
  const equipped = character?.equippedItems
  if (!equipped) return null
  for (const slot of EQUIPMENT_SLOTS) {
    const element = getItemById(equipped[slot])?.element
    if (element) return element
  }
  return null
}

export interface FightOutcomeInput {
  won: boolean
  player?: Character | null
  opponent?: Character | null
  hpRemainingRatio?: number
  durationMs?: number
}

export function buildFightOutcome(input: FightOutcomeInput): ActiveFightOutcome {
  return {
    won: input.won,
    playerElement: getCharacterElement(input.player),
    opponentElement: getCharacterElement(input.opponent),
    hpRemainingRatio: input.hpRemainingRatio,
    durationMs: input.durationMs,
  }
}
