import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useGame } from '../context/GameContext'
import {
  PASS_MAX_LEVEL,
  PASS_XP_PER_LEVEL,
  PASS_XP_PER_FIGHT,
  PASS_XP_PER_FORGE,
  PASS_XP_PER_IDLE_CLAIM,
  PASS_REWARDS,
  getPassLevel,
  getPassProgress,
  getPassRewards,
  SEASONAL_PASS_TIERS,
  getPassTierForXp,
  getPassProgressPct,
  getNextTierXp,
  getXpToNextTier,
  PASS_MAX_XP,
  PASS_MAX_TIER,
  PASS_PREMIUM_REWARDS,
  getMonthlySeasonId,
  type PassPremiumReward,
  type PassRewardType,
} from '../data/seasonalPass'
import {
  hydratePassProgress,
  isSyncableCharacterId,
  loadPassProgress,
  savePassProgress,
  saveSeasonProgress,
  type PassProgress,
} from '../utils/passStorage'
import {
  countMissionEvents,
  getSeasonId as getMissionSeasonId,
  type MissionEventKind,
} from '../utils/passMissionEvents'
import { creditMissionRewards } from '../utils/passMissionRewards'

export const PASS_STORAGE_KEY = 'bitbrawler_pass_progress'

export interface PassProgressState {
  xp: number
  claimed: number[]
  seasonId?: string
}

interface StoredPassMap {
  [characterId: string]: PassProgressState
}

export interface PassMissionLike {
  id?: string
  kind: string
  target?: number
  label?: string
}

export interface PassMissionView {
  id: string
  label: string
  progress: number
  target: number
  xp: number
  complete: boolean
}

export interface PassMissionSource {
  getMissionsForSeason: (seasonId: string) => readonly PassMissionLike[]
  computeMissionXp: (kind: string, count: number) => number
}

const defaultState: PassProgressState = { xp: 0, claimed: [] }
const NO_PREMIUM_CLAIMED: number[] = []

let memoryStore: StoredPassMap = {}
let listeners: Array<(map: StoredPassMap) => void> = []

try {
  const raw = localStorage.getItem(PASS_STORAGE_KEY)
  if (raw) {
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object') {
      memoryStore = parsed as StoredPassMap
    }
  }
} catch { /* ignore */ }

function persistStore() {
  try {
    localStorage.setItem(PASS_STORAGE_KEY, JSON.stringify(memoryStore))
  } catch { /* ignore */ }
}

function notifyListeners() {
  listeners.forEach(fn => fn({ ...memoryStore }))
}

function sortUnique(values: number[]): number[] {
  return [...new Set(values.filter(v => Number.isInteger(v) && v > 0))].sort((a, b) => a - b)
}

function sanitizeState(raw: unknown): PassProgressState {
  if (!raw || typeof raw !== 'object') return { ...defaultState }
  const r = raw as Record<string, unknown>
  const xp = typeof r.xp === 'number' && Number.isFinite(r.xp) && r.xp >= 0 ? Math.floor(r.xp) : 0
  const claimedRaw = Array.isArray(r.claimed) ? r.claimed : []
  const claimed = sortUnique(
    claimedRaw.filter((v): v is number => Number.isInteger(v) && v >= 1 && v <= PASS_MAX_LEVEL),
  )
  const state: PassProgressState = { xp, claimed }
  if (typeof r.seasonId === 'string' && r.seasonId.length > 0) state.seasonId = r.seasonId
  return state
}

export function getStoredPassProgress(characterId: string): PassProgressState {
  if (!characterId) return { ...defaultState }
  const entry = memoryStore[characterId]
  return entry ? sanitizeState(entry) : { ...defaultState }
}

export function setStoredPassProgress(characterId: string, state: PassProgressState): void {
  if (!characterId) return
  memoryStore[characterId] = sanitizeState(state)
  persistStore()
  notifyListeners()
}

function withSeasonStamp(state: PassProgressState, seasonId?: string): PassProgressState {
  const stamp = seasonId ?? state.seasonId
  return stamp ? { ...state, seasonId: stamp } : state
}

export function addStoredPassXp(characterId: string, amount: number, seasonId?: string): PassProgressState {
  const current = getStoredPassProgress(characterId)
  const delta = Number.isFinite(amount) && amount > 0 ? Math.floor(amount) : 0
  const next = withSeasonStamp({ xp: current.xp + delta, claimed: current.claimed }, seasonId)
  setStoredPassProgress(characterId, next)
  return next
}

export function claimStoredPassReward(characterId: string, level: number, seasonId?: string): boolean {
  const current = getStoredPassProgress(characterId)
  const lvl = getPassLevel(current.xp)
  if (!Number.isInteger(level) || level < 1 || level > PASS_MAX_LEVEL) return false
  if (current.claimed.includes(level)) return false
  if (lvl < level) return false
  const next = withSeasonStamp(
    { xp: current.xp, claimed: sortUnique([...current.claimed, level]) },
    seasonId,
  )
  setStoredPassProgress(characterId, next)
  return true
}

export function resetStoredPassProgress(characterId: string): void {
  if (!characterId) return
  delete memoryStore[characterId]
  persistStore()
  notifyListeners()
}

export function getPassStorageSnapshot(): StoredPassMap {
  return { ...memoryStore }
}

function resolveInitialState(characterId: string | undefined, characterPass?: PassProgressState): PassProgressState {
  if (!characterId) return sanitizeState(characterPass)
  const stored = memoryStore[characterId]
  if (stored) return sanitizeState(stored)
  if (characterPass) {
    const sanitized = sanitizeState(characterPass)
    memoryStore[characterId] = sanitized
    persistStore()
    return sanitized
  }
  return { ...defaultState }
}

// --- SeasonId compat layer ---
export const getDefaultSeasonId = getMonthlySeasonId

export interface UsePassProgressOptions {
  seasonId?: string
  missions?: PassMissionSource
  missionSeasonId?: string
}

export interface UsePassProgressReturn {
  seasonId: string
  passXp: number
  xp: number
  level: number
  currentTier: number
  progress: ReturnType<typeof getPassProgress>
  progressPct: number
  claimed: number[]
  premium: boolean
  premiumClaimed: number[]
  premiumRewards: PassPremiumReward[]
  missions: PassMissionView[]
  nextTierXp: number | null
  xpToNext: number
  maxXp: number
  maxTier: number
  maxLevel: number
  tiers: typeof SEASONAL_PASS_TIERS
  nextReward: ReturnType<typeof getPassRewards>
  claimableRewards: typeof PASS_REWARDS
  xpPerFight: number
  xpPerForge: number
  xpPerIdleClaim: number
  xpPerLevel: number
  addPassXp: (amount: number) => void
  addMissionXp: (kind: string, count: number) => number
  addXp: (amount: number) => void
  addFightXp: () => void
  addForgeXp: () => void
  addIdleClaimXp: () => void
  claimTier: (tier: number) => boolean
  claimReward: (level: number) => boolean
  canClaim: (tier: number) => boolean
  isClaimed: (tier: number) => boolean
  resetProgress: () => void
}

export function usePassProgress(options?: UsePassProgressOptions): UsePassProgressReturn {
  const { activeCharacter, addEssence, setCharacter } = useGame()
  const seasonId = options?.seasonId ?? getDefaultSeasonId()
  const missions = options?.missions
  const missionSeasonId = options?.missionSeasonId ?? getMissionSeasonId()
  const characterId = (activeCharacter?.id ?? activeCharacter?.seed ?? '') as string
  const charId = characterId
  const essenceQueue = useRef<Promise<unknown>>(Promise.resolve())

  // Legacy state for master compatibility (PASS_STORAGE_KEY)
  const [legacyState, setLegacyState] = useState<PassProgressState>(() =>
    resolveInitialState(charId, (activeCharacter as unknown as { passProgress?: PassProgressState })?.passProgress),
  )

  // Progressive track state for PR #951 (seasonId scoped)
  const [progressState, setProgressState] = useState<PassProgress>(() =>
    loadPassProgress(seasonId, characterId || undefined),
  )

  useEffect(() => {
    setLegacyState(resolveInitialState(charId, (activeCharacter as unknown as { passProgress?: PassProgressState })?.passProgress))
  }, [charId])

  useEffect(() => {
    setProgressState(loadPassProgress(seasonId, characterId || undefined))
    if (!isSyncableCharacterId(characterId)) return
    let cancelled = false
    void hydratePassProgress(seasonId, characterId).then(merged => {
      if (!cancelled) setProgressState(merged)
    })
    return () => {
      cancelled = true
    }
  }, [seasonId, characterId])

  useEffect(() => {
    const fn = (map: StoredPassMap) => {
      if (!charId) return
      const entry = map[charId]
      setLegacyState(entry ? sanitizeState(entry) : { ...defaultState })
    }
    listeners.push(fn)
    return () => {
      listeners = listeners.filter(f => f !== fn)
    }
  }, [charId])

  useEffect(() => {
    if (!missions) return
    const gained = creditMissionRewards({
      passSeasonId: seasonId,
      missionSeasonId,
      characterId: characterId || undefined,
    })
    if (gained > 0) setProgressState(loadPassProgress(seasonId, characterId || undefined))
  }, [missions, seasonId, missionSeasonId, characterId])

  const persistProgress = useCallback(
    (next: PassProgress) => {
      savePassProgress(seasonId, next, characterId || undefined)
      void saveSeasonProgress(seasonId, next, characterId || undefined)
      setProgressState(next)
    },
    [seasonId, characterId],
  )

  const creditEssence = useCallback(
    (amount: number) => {
      if (!addEssence || !Number.isFinite(amount) || amount <= 0) return
      essenceQueue.current = essenceQueue.current
        .then(() => addEssence(amount))
        .catch(() => null)
    },
    [addEssence],
  )

  const grantCosmeticMarker = useCallback(
    (marker: string) => {
      if (!setCharacter || !activeCharacter) return
      const cosmetics = activeCharacter.achievementCosmetics ?? []
      if (cosmetics.includes(marker)) return
      setCharacter({ ...activeCharacter, achievementCosmetics: [...cosmetics, marker] })
    },
    [activeCharacter, setCharacter],
  )

  const creditReward = useCallback(
    (type: PassRewardType, amount: number, marker: string) => {
      if (type === 'essence') {
        creditEssence(amount)
        return
      }
      grantCosmeticMarker(marker)
    },
    [creditEssence, grantCosmeticMarker],
  )

  const addPassXp = useCallback(
    (amount: number) => {
      if (amount <= 0 || !Number.isFinite(amount)) return
      const delta = Math.floor(amount)
      const current = loadPassProgress(seasonId, characterId || undefined)
      const next: PassProgress = { ...current, xp: current.xp + delta }
      persistProgress(next)
      if (charId) addStoredPassXp(charId, delta, seasonId)
    },
    [seasonId, characterId, persistProgress, charId],
  )

  const addMissionXp = useCallback(
    (kind: string, count: number): number => {
      if (!missions) return 0
      const mission = missions.getMissionsForSeason(seasonId).find(m => m.kind === kind)
      if (!mission) return 0
      const safeCount = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0
      if (safeCount <= 0) return 0
      const bounded = typeof mission.target === 'number' && mission.target > 0
        ? Math.min(safeCount, Math.floor(mission.target))
        : safeCount
      const xp = missions.computeMissionXp(kind, bounded)
      if (!Number.isFinite(xp) || xp <= 0) return 0
      const gained = Math.floor(xp)
      addPassXp(gained)
      return gained
    },
    [missions, seasonId, addPassXp],
  )

  const addXp = useCallback(
    (amount: number) => {
      const delta = Number.isFinite(amount) && amount > 0 ? Math.floor(amount) : 0
      if (delta <= 0) return
      if (charId) {
        addStoredPassXp(charId, delta, seasonId)
        const legacy = getStoredPassProgress(charId)
        const progressive = loadPassProgress(seasonId, characterId || undefined)
        const next: PassProgress = {
          ...progressive,
          xp: Math.max(progressive.xp, legacy.xp),
          claimed: sortUnique([...progressive.claimed, ...legacy.claimed]),
        }
        savePassProgress(seasonId, next, characterId || undefined)
        void saveSeasonProgress(seasonId, next, characterId || undefined)
        setProgressState(next)
      } else {
        addPassXp(delta)
      }
    },
    [charId, seasonId, characterId, addPassXp],
  )

  const addFightXp = useCallback(() => addXp(PASS_XP_PER_FIGHT), [addXp])
  const addForgeXp = useCallback(() => addXp(PASS_XP_PER_FORGE), [addXp])
  const addIdleClaimXp = useCallback(() => addXp(PASS_XP_PER_IDLE_CLAIM), [addXp])

  const claimTier = useCallback(
    (tier: number): boolean => {
      const tierDef = SEASONAL_PASS_TIERS.find(t => t.level === tier)
      if (!tierDef) return false
      const current = loadPassProgress(seasonId, characterId || undefined)
      const legacy = charId ? getStoredPassProgress(charId) : { ...defaultState }
      const legacyConflict = charId !== '' && legacy.seasonId === seasonId && legacy.claimed.includes(tier)
      if (current.claimed.includes(tier) || legacyConflict) {
        if (legacyConflict && !current.claimed.includes(tier)) {
          persistProgress({ ...current, claimed: sortUnique([...current.claimed, tier]) })
        }
        return false
      }
      if (current.xp < tierDef.xpRequired) {
        // fallback to legacy level check for compat
        const lvl = getPassLevel(current.xp)
        if (lvl < tier) return false
      }
      const next: PassProgress = {
        ...current,
        claimed: sortUnique([...current.claimed, tier]),
      }
      persistProgress(next)
      if (charId) {
        setStoredPassProgress(charId, {
          xp: legacy.xp,
          claimed: sortUnique([...legacy.claimed, tier]),
          seasonId,
        })
      }
      creditReward(
        tierDef.reward.type,
        tierDef.reward.amount,
        `pass_${seasonId}_tier_${tier}_${tierDef.reward.type}`,
      )
      return true
    },
    [seasonId, characterId, persistProgress, charId, creditReward],
  )

  const claimReward = useCallback(
    (level: number): boolean => {
      if (!charId) return false
      const progressive = loadPassProgress(seasonId, characterId || undefined)
      const legacy = getStoredPassProgress(charId)
      if (progressive.claimed.includes(level) || legacy.claimed.includes(level)) {
        if (!progressive.claimed.includes(level)) {
          const synced: PassProgress = {
            ...progressive,
            claimed: sortUnique([...progressive.claimed, level]),
          }
          savePassProgress(seasonId, synced, characterId || undefined)
          setProgressState(synced)
        }
        if (!legacy.claimed.includes(level)) {
          setStoredPassProgress(charId, {
            xp: legacy.xp,
            claimed: sortUnique([...legacy.claimed, level]),
            seasonId,
          })
        }
        return false
      }
      const tierDef = SEASONAL_PASS_TIERS.find(t => t.level === level)
      const unlocked = tierDef
        ? Math.max(progressive.xp, legacy.xp) >= tierDef.xpRequired
        : getPassLevel(legacy.xp) >= level
      if (!unlocked) return false
      setStoredPassProgress(charId, {
        xp: legacy.xp,
        claimed: sortUnique([...legacy.claimed, level]),
        seasonId,
      })
      const next: PassProgress = {
        ...progressive,
        claimed: sortUnique([...progressive.claimed, level]),
      }
      savePassProgress(seasonId, next, characterId || undefined)
      void saveSeasonProgress(seasonId, next, characterId || undefined)
      setProgressState(next)
      const reward = getPassRewards(level)
      if (reward) {
        creditReward(
          reward.type,
          reward.amount ?? 0,
          `pass_${seasonId}_reward_${level}_${reward.type}`,
        )
      }
      return true
    },
    [charId, seasonId, characterId, creditReward],
  )

  const canClaimLegacy = useCallback(
    (lvl: number) => {
      if (legacyState.claimed.includes(lvl)) return false
      return legacyState.claimed ? getPassLevel(legacyState.xp) >= lvl && lvl >= 1 && lvl <= PASS_MAX_LEVEL : false
    },
    [legacyState],
  )

  // Progressive derived values - use progressState as source of truth when seasonId is explicit, else legacy
  const effectiveXp = options?.seasonId ? progressState.xp : legacyState.xp
  const effectiveClaimed = options?.seasonId ? progressState.claimed : legacyState.claimed

  const currentTier = useMemo(() => getPassTierForXp(effectiveXp), [effectiveXp])
  const progressPct = useMemo(() => getPassProgressPct(effectiveXp), [effectiveXp])
  const nextTierXp = useMemo(() => getNextTierXp(effectiveXp), [effectiveXp])
  const xpToNext = useMemo(() => getXpToNextTier(effectiveXp), [effectiveXp])

  const missionViews = useMemo<PassMissionView[]>(() => {
    if (!missions) return []
    return missions.getMissionsForSeason(seasonId).map((mission, index) => {
      const target = typeof mission.target === 'number' && mission.target > 0 ? Math.floor(mission.target) : 1
      const count = countMissionEvents(
        missionSeasonId,
        mission.kind as MissionEventKind,
        characterId || undefined,
      )
      const progress = Math.min(Math.max(0, count), target)
      const complete = progress >= target
      return {
        id: mission.id ?? `${mission.kind}-${index}`,
        label: mission.label ?? mission.kind,
        progress,
        target,
        xp: complete ? missions.computeMissionXp(mission.kind, target) : 0,
        complete,
      }
    })
  }, [missions, seasonId, missionSeasonId, characterId])

  const premium = progressState.premium === true
  const premiumClaimed = NO_PREMIUM_CLAIMED
  const premiumRewards = PASS_PREMIUM_REWARDS

  const level = getPassLevel(legacyState.xp)
  const progress = getPassProgress(legacyState.xp)

  const isClaimed = useCallback(
    (tier: number): boolean => effectiveClaimed.includes(tier),
    [effectiveClaimed],
  )

  const canClaim = useCallback(
    (tier: number): boolean => {
      if (options?.seasonId) {
        const tierDef = SEASONAL_PASS_TIERS.find(t => t.level === tier)
        if (!tierDef) return false
        if (effectiveClaimed.includes(tier)) return false
        return effectiveXp >= tierDef.xpRequired
      }
      return canClaimLegacy(tier)
    },
    [options?.seasonId, effectiveClaimed, effectiveXp, canClaimLegacy],
  )

  const resetProgress = useCallback(() => {
    const next: PassProgress = { xp: 0, claimed: [] }
    persistProgress(next)
    if (charId) resetStoredPassProgress(charId)
  }, [persistProgress, charId])

  const nextReward = (() => {
    const nextLvl = level + 1
    if (nextLvl > PASS_MAX_LEVEL) return null
    return getPassRewards(nextLvl)
  })()

  const claimableRewards = PASS_REWARDS.filter(r => r.level <= level && !legacyState.claimed.includes(r.level))

  return {
    seasonId,
    passXp: effectiveXp,
    xp: legacyState.xp,
    level,
    currentTier,
    progress,
    progressPct,
    claimed: effectiveClaimed,
    premium,
    premiumClaimed,
    premiumRewards,
    missions: missionViews,
    nextTierXp,
    xpToNext,
    maxXp: PASS_MAX_XP,
    maxTier: PASS_MAX_TIER,
    maxLevel: PASS_MAX_LEVEL,
    tiers: SEASONAL_PASS_TIERS,
    nextReward,
    claimableRewards,
    xpPerFight: PASS_XP_PER_FIGHT,
    xpPerForge: PASS_XP_PER_FORGE,
    xpPerIdleClaim: PASS_XP_PER_IDLE_CLAIM,
    xpPerLevel: PASS_XP_PER_LEVEL,
    addPassXp,
    addMissionXp,
    addXp,
    addFightXp,
    addForgeXp,
    addIdleClaimXp,
    claimTier,
    claimReward,
    canClaim,
    isClaimed,
    resetProgress,
  }
}
