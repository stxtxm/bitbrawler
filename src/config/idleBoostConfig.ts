export type IdleBoostId = 'surge' | 'overdrive'

export interface IdleBoostDefinition {
  id: IdleBoostId
  cost: number
  multiplier: number
  durationMinutes: number
}

export const IDLE_BOOSTS: readonly IdleBoostDefinition[] = [
  { id: 'surge', cost: 30, multiplier: 2, durationMinutes: 240 },
  { id: 'overdrive', cost: 60, multiplier: 3, durationMinutes: 120 },
] as const

export function getIdleBoostDefinition(id: string): IdleBoostDefinition | null {
  return IDLE_BOOSTS.find((boost) => boost.id === id) ?? null
}
