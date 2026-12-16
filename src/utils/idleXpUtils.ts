import { IDLE_CONFIG } from '../config/idleConfig'
import { getRule } from '../config/remoteConfig'
import { calculateFightXp } from './xpUtils'
import { isBurstActive } from '../data/liveOps'
import { Character } from '../types/Character'
import { getDailyResetKey } from './dailyReset'
import { calculatePassiveXp } from './dualXpUtils'

export interface IdleActiveContext {
  recentActiveFights: number
  activeWinStreak: number
  activeXpReference: number
}

export function calculateIdleXp(won: boolean, playerLevel: number): number {
  return Math.floor(calculateFightXp(won, playerLevel) * IDLE_CONFIG.XP_MODIFIER)
}

export function calculateOfflineIdleXp(won: boolean, playerLevel: number): number {
  return Math.floor(calculateIdleXp(won, playerLevel) * IDLE_CONFIG.OFFLINE_XP_MODIFIER)
}

export function calculateDualIdleXp(
  won: boolean,
  playerLevel: number,
  context: IdleActiveContext,
): number {
  const synergyFights = context.recentActiveFights + context.activeWinStreak
  return calculatePassiveXp(calculateIdleXp(won, playerLevel), synergyFights, context.activeXpReference)
}

export function calculateDualOfflineIdleXp(
  won: boolean,
  playerLevel: number,
  context: IdleActiveContext,
): number {
  const synergyFights = context.recentActiveFights + context.activeWinStreak
  return calculatePassiveXp(
    calculateOfflineIdleXp(won, playerLevel),
    synergyFights,
    context.activeXpReference,
  )
}

export function getIdleActiveContext(
  character: Character | null | undefined,
  now: number = Date.now(),
): IdleActiveContext {
  const dayKey = getDailyResetKey(now)
  const today = (character?.fightHistory ?? [])
    .filter((fight) => Number.isFinite(fight.date) && getDailyResetKey(fight.date) === dayKey)
    .sort((left, right) => right.date - left.date)

  let activeWinStreak = 0
  for (const fight of today) {
    if (!fight.won) break
    activeWinStreak++
  }

  return {
    recentActiveFights: today.length,
    activeWinStreak,
    activeXpReference: today.reduce((total, fight) => {
      const xp = fight.xpGained
      return total + (typeof xp === 'number' && Number.isFinite(xp) ? Math.max(0, xp) : 0)
    }, 0),
  }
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


