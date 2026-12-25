import type { Character } from '../types/Character'
import type { Element, ItemSlot } from '../types/Item'
import type { CombatResult } from '../utils/combatUtils'
import { getItemById } from '../utils/equipmentUtils'
import type { ActiveFightOutcome } from './synergies'

const EQUIPMENT_SLOTS: ItemSlot[] = ['weapon', 'armor', 'accessory']

export const COMBAT_MS_PER_ROUND = 1000

export type CombatResultSummary = Pick<CombatResult, 'rounds' | 'timeline'>

export interface CombatPerformance {
  hpRemainingRatio?: number
  durationMs?: number
}

export function getCombatPerformance(
  combatResult: CombatResultSummary | null | undefined,
  playerMaxHp: number,
): CombatPerformance {
  if (!combatResult) return {}
  const finalSnapshot = combatResult.timeline[combatResult.timeline.length - 1]
  const maxHp = Number.isFinite(playerMaxHp) && playerMaxHp > 0 ? playerMaxHp : 0
  const hpRemainingRatio =
    finalSnapshot && maxHp > 0
      ? Math.min(1, Math.max(0, finalSnapshot.attackerHp / maxHp))
      : undefined
  const durationMs =
    Number.isFinite(combatResult.rounds) && combatResult.rounds > 0
      ? Math.round(combatResult.rounds * COMBAT_MS_PER_ROUND)
      : undefined
  return { hpRemainingRatio, durationMs }
}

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
