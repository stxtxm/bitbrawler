import { IDLE_CONFIG } from '../config/idleConfig'
import { getRule } from '../config/remoteConfig'
import { calculateFightXp } from './xpUtils'
import { isBurstActive } from '../data/liveOps'

export function calculateIdleXp(won: boolean, playerLevel: number, xpMultiplier = 1): number {
  const safeMultiplier = Math.max(0, xpMultiplier)
  return Math.floor(calculateFightXp(won, playerLevel) * IDLE_CONFIG.XP_MODIFIER * safeMultiplier)
}

export function calculateOfflineIdleXp(won: boolean, playerLevel: number, xpMultiplier = 1): number {
  return Math.floor(calculateIdleXp(won, playerLevel, xpMultiplier) * IDLE_CONFIG.OFFLINE_XP_MODIFIER)
}

export function calculateIdleEssence(
  won: boolean,
  playerLevel: number,
  intelligence?: number,
  focus?: number,
): number {
  const burstMult = isBurstActive() ? IDLE_CONFIG.BURST.ESSENCE_MULT : 1
  const remoteBaseRate = getRule('IDLE.ESSENCE_RATE', IDLE_CONFIG.ESSENCE.BASE_RATE)
  const baseRate = won ? remoteBaseRate : remoteBaseRate * IDLE_CONFIG.ESSENCE.LOSS_RATIO
  const levelScaling = 1 + (playerLevel - 1) * IDLE_CONFIG.ESSENCE.LEVEL_SCALE
  const statMultiplier = Math.max(0.5, 1 + ((intelligence ?? 10) + (focus ?? 10) - 20) * 0.01)
  const earlyGameMult = playerLevel <= IDLE_CONFIG.ESSENCE.EARLY_GAME_MAX_LEVEL
    ? IDLE_CONFIG.ESSENCE.EARLY_GAME_MULT
    : 1
  return baseRate * levelScaling * statMultiplier * burstMult * earlyGameMult
}


