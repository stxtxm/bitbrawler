import { useMemo } from 'react'
import type { Character } from '../types/Character'
import { getDualXpForCharacter, type DualXpResult } from '../utils/dualXpUtils'

export function useDualXp(character: Character | null | undefined): DualXpResult | null {
  return useMemo(() => (character ? getDualXpForCharacter(character) : null), [character])
}
