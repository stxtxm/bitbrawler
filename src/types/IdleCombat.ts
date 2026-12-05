export interface IdleCombatEntry {
  timestamp: number
  monsterId: string
  monsterName: string
  won: boolean
  xpGained: number
  damageTaken: number
}

export type ScenePhase = 'running' | 'monster_appears' | 'combat' | 'result'

export interface IdlePackInfo {
  size: number
  index: number
}

export interface IdleEfficiencyData {
  powerRatio: number
  efficiency: number
  effectiveInterval: number
  xpPerMinute: number
  essencePerMinute: number
  streakBonus: number
  streakMilestone: number | null
  nextLevelTime: number | null
  speedEfficiency: number
  statEssenceMultiplier: number
}

export interface IdleBoostState {
  mult: number
  until: number
  remainingMs: number
}
