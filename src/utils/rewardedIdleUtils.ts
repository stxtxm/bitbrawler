import { GAME_RULES } from '../config/gameRules'
import { REWARDED_AD_MESSAGES } from '../config/rewardedAdConfig'
import { Character } from '../types/Character'
import { applyCompanionIdleXp } from './companionUtils'
import { consumeAd, getAdsRemaining } from './rewardedAdUtils'
import { gainXp } from './xpUtils'

export interface OfflineGainsSnapshot {
  fights: number
  xp: number
  levels: number
  essence: number
  timeAway: number
}

export type OfflineDoubleError =
  | 'ads_exhausted'
  | 'already_claimed'
  | 'no_gains'
  | 'ad_not_consumed'

export type OfflineDoubleResult =
  | {
      status: 'claimed'
      character: Character
      bonusXp: number
      bonusEssence: number
      bonusLevels: number
    }
  | {
      status: 'error'
      error: OfflineDoubleError
      message: string
    }

export const OFFLINE_DOUBLE_MESSAGES = {
  adsExhausted: REWARDED_AD_MESSAGES.dailyCapReached,
  alreadyClaimed: REWARDED_AD_MESSAGES.alreadyConsumed,
  noGains: 'Aucun gain à doubler cette fois-ci.',
  adNotConsumed: REWARDED_AD_MESSAGES.reservationMissing,
  claimFailed:
    'Le doublement a échoué : aucune récompense supplémentaire n’a été créditée.',
} as const

const CLAIM_STORAGE_PREFIX = 'bitbrawler_offline_double_claims_'
const MAX_CLAIMS_PER_CHARACTER = 20
const DEFAULT_CHARACTER_ID = 'default'
const claimMemory = new Map<string, string[]>()

const hasLocalStorage = (): boolean => {
  try {
    return typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function'
  } catch {
    return false
  }
}

export const getOfflineDoubleStorageKey = (characterId: string): string =>
  `${CLAIM_STORAGE_PREFIX}${characterId}`

const readClaimedSignatures = (characterId: string): string[] => {
  if (!hasLocalStorage()) return claimMemory.get(characterId) ?? []
  try {
    const raw = localStorage.getItem(getOfflineDoubleStorageKey(characterId))
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter((value): value is string => typeof value === 'string')
  } catch {
    return []
  }
}

const writeClaimedSignatures = (characterId: string, signatures: string[]): void => {
  const capped = signatures.slice(-MAX_CLAIMS_PER_CHARACTER)
  claimMemory.set(characterId, capped)
  if (!hasLocalStorage()) return
  try {
    localStorage.setItem(getOfflineDoubleStorageKey(characterId), JSON.stringify(capped))
  } catch {
    return
  }
}

export const getOfflineDoubleClaimKey = (gains: OfflineGainsSnapshot): string =>
  [gains.timeAway, gains.fights, gains.xp, gains.levels, gains.essence].join(':')

export const isOfflineDoubleClaimed = (
  characterId: string | undefined,
  gains: OfflineGainsSnapshot,
): boolean => {
  const id = characterId || DEFAULT_CHARACTER_ID
  return readClaimedSignatures(id).includes(getOfflineDoubleClaimKey(gains))
}

export const canDoubleOfflineGains = (
  characterId?: string,
  now: number = Date.now(),
): boolean => getAdsRemaining(characterId, now) > 0

const buildDoubledCharacter = (
  character: Character,
  bonusXp: number,
  bonusEssence: number,
): { character: Character; bonusLevels: number } => {
  const medalXpBonus = character.medalXpBonus
  const withXp: Character = {
    ...character,
    experience: (character.experience ?? 0) + bonusXp,
    medalXpBonus: 0,
  }
  const normalized = gainXp(withXp, 0).updatedCharacter
  const bonusLevels = Math.max(0, (normalized.level ?? 1) - (character.level ?? 1))

  return {
    bonusLevels,
    character: {
      ...normalized,
      medalXpBonus,
      essence: (character.essence ?? 0) + bonusEssence,
      statPoints:
        (normalized.statPoints ?? 0) + bonusLevels * GAME_RULES.STATS.POINTS_PER_LEVEL,
      idleTotalXp: (character.idleTotalXp ?? 0) + bonusXp,
      companion: applyCompanionIdleXp(character.companion, bonusXp),
    },
  }
}

export interface ClaimOfflineDoubleOptions {
  character: Character
  gains: OfflineGainsSnapshot
  characterId?: string
  now?: number
}

export function claimOfflineDouble({
  character,
  gains,
  characterId,
  now = Date.now(),
}: ClaimOfflineDoubleOptions): OfflineDoubleResult {
  const id = characterId || character.id || DEFAULT_CHARACTER_ID
  const bonusXp = Math.max(0, Math.floor(gains.xp))
  const bonusEssence = Math.max(0, gains.essence)

  if (bonusXp <= 0 && bonusEssence <= 0) {
    return { status: 'error', error: 'no_gains', message: OFFLINE_DOUBLE_MESSAGES.noGains }
  }

  const claimKey = getOfflineDoubleClaimKey(gains)
  const claimed = readClaimedSignatures(id)
  if (claimed.includes(claimKey)) {
    return {
      status: 'error',
      error: 'already_claimed',
      message: OFFLINE_DOUBLE_MESSAGES.alreadyClaimed,
    }
  }

  if (getAdsRemaining(id, now) <= 0) {
    return {
      status: 'error',
      error: 'ads_exhausted',
      message: OFFLINE_DOUBLE_MESSAGES.adsExhausted,
    }
  }

  const { character: doubledCharacter, bonusLevels } = buildDoubledCharacter(
    character,
    bonusXp,
    bonusEssence,
  )

  if (!consumeAd('offline_double', id, now)) {
    return {
      status: 'error',
      error: 'ad_not_consumed',
      message: OFFLINE_DOUBLE_MESSAGES.adNotConsumed,
    }
  }

  writeClaimedSignatures(id, [...claimed, claimKey])

  return {
    status: 'claimed',
    character: doubledCharacter,
    bonusXp,
    bonusEssence,
    bonusLevels,
  }
}
