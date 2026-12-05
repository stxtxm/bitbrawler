import { IDLE_CONFIG } from '../config/idleConfig'
import { calculateFightXp } from './xpUtils'
import { isBurstActive } from '../data/liveOps'
import { Character } from '../types/Character'
import { getActiveBoost } from './idleBoostUtils'

export function calculateIdleXp(won: boolean, playerLevel: number): number {
  return Math.floor(calculateFightXp(won, playerLevel) * IDLE_CONFIG.XP_MODIFIER)
}

export function calculateOfflineIdleXp(won: boolean, playerLevel: number): number {
  return Math.floor(calculateIdleXp(won, playerLevel) * IDLE_CONFIG.OFFLINE_XP_MODIFIER)
}

export function applyIdleBoostMultiplier(
  xp: number,
  character: Pick<Character, 'idle_boost_until' | 'idle_boost_mult'> | null | undefined,
  now: number = Date.now(),
): number {
  if (!Number.isFinite(xp) || xp <= 0) return 0
  const active = getActiveBoost(character, now)
  if (!active) return Math.floor(xp)
  return Math.floor(xp * active.mult)
}

export function calculateIdleEssence(
  won: boolean,
  playerLevel: number,
  intelligence?: number,
  focus?: number,
): number {
  const burstMult = isBurstActive() ? IDLE_CONFIG.BURST.ESSENCE_MULT : 1
  const baseRate = won ? IDLE_CONFIG.ESSENCE.BASE_RATE : IDLE_CONFIG.ESSENCE.BASE_RATE * IDLE_CONFIG.ESSENCE.LOSS_RATIO
  const levelScaling = 1 + (playerLevel - 1) * IDLE_CONFIG.ESSENCE.LEVEL_SCALE
  const statMultiplier = Math.max(0.5, 1 + ((intelligence ?? 10) + (focus ?? 10) - 20) * 0.01)
  const earlyGameMult = playerLevel <= IDLE_CONFIG.ESSENCE.EARLY_GAME_MAX_LEVEL
    ? IDLE_CONFIG.ESSENCE.EARLY_GAME_MULT
    : 1
  return baseRate * levelScaling * statMultiplier * burstMult * earlyGameMult
}


