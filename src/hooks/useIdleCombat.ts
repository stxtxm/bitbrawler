import { useState, useEffect, useRef, useCallback, useSyncExternalStore } from 'react'
import { saveIdleSnapshot, loadIdleSnapshot, clearIdleSnapshot } from '../utils/idleSnapshotUtils'
import { Character } from '../types/Character'
import { IdleCombatEntry, ScenePhase, IdleEfficiencyData, IdlePackInfo } from '../types/IdleCombat'
import { Element } from '../types/Item'
import { IDLE_CONFIG } from '../config/idleConfig'
import { isBurstActive } from '../data/liveOps'
import { generateMonsterForPlayer, getReferenceMonster, generateMonster, getMonsterElement } from '../utils/monsterUtils'
import { simulateCombat, calculateCombatStats } from '../utils/combatUtils'
import { gainXp, getXpProgress } from '../utils/xpUtils'
import { GAME_RULES, getIdleWinEssence } from '../config/gameRules'
import { calculateIdleXp, calculateOfflineIdleXp, calculateIdleEssence } from '../utils/idleXpUtils'
import { applyIdleBoost } from '../utils/idleBoostUtils'
import { applyEquipmentToCharacter } from '../utils/equipmentUtils'
import { COMBAT_BALANCE } from '../config/combatBalance'
import {
  computeEfficiency,
  computeDisplayData,
  calculateNextLevelTime,
  calculateStatEssenceMultiplier,
  calculateSpeedEfficiency,
  calculateOfflineFights,
} from '../utils/idleEfficiencyUtils'
import { MonsterId } from '../data/monsterAssets'
import { getBiomeForCharacter, getBiomeRewardMultiplier, getSelectedBiomeId, getUnlockedBiomes, setSelectedBiomeId, type BiomeId } from '../data/biomes'
import { getSurgeEssenceMultiplier, incrementBountyProgress } from '../utils/biomeSurge'
import { BIOME_RUSH_BONUS, getEffectiveRushBiome, getRushSpawnContext, isRushActive } from '../utils/biomeRushUtils'
import { incrementMonsterCounter, mergeMonsterCounters } from '../utils/bestiaryUtils'
import { toFiniteTimestamp } from '../utils/timestampUtils'
import { applyCompanionIdleXp, mergeCompanionState } from '../utils/companionUtils'
import {
  claimOfflineDouble,
  OFFLINE_DOUBLE_MESSAGES,
  type OfflineDoubleResult,
  type OfflineGainsSnapshot,
} from '../utils/rewardedIdleUtils'
import { getSeasonId } from '../utils/passMissionEvents'
import { recordMissionProgress } from '../utils/passMissionRewards'
import { awardPassiveGain, getDualXpStoreSnapshot, subscribeDualXp } from '../dualXP/store'
import {
  chooseReturnRite,
  consumeReturnRiteFight,
  ensureReturnRiteOffers,
  getReturnRiteBuffs,
  getReturnRiteDefinition,
  type ReturnRiteBuffs,
  type ReturnRiteDefinition,
  type ReturnRiteId,
} from '../utils/returnRites'
import { grantFreeReroll } from '../utils/shopStorage'
import { postIdleProcessor } from '../utils/idleApi'
import { shouldYield, yieldToMainThread } from '../utils/asyncResilience'

interface UseIdleCombatOptions {
  character: Character | null
  isPaused: boolean
  onCharacterUpdate: (char: Character) => void
  onSyncCharacter?: (char: Character) => void
  onLevelUp?: (levelsGained: number, newLevel: number) => void
}

interface UseIdleCombatReturn {
  combatLog: IdleCombatEntry[]
  currentMonster: MonsterId | null
  backgroundMonster: MonsterId | null
  idleXpGained: number
  lastCombatResult: 'win' | 'lose' | null
  lastCombatXp: number
  scenePhase: ScenePhase
  idleFightsCount: number
  offlineGains: { fights: number; xp: number; levels: number; essence: number; timeAway: number } | null
  clearOfflineGains: () => void
  doubleOfflineGains: () => OfflineDoubleResult
  currentStreak: number
  totalKills: number
  idleTotalXp: number
  efficiencyData: IdleEfficiencyData | null
  remainingSeconds: number | null
  packInfo: IdlePackInfo | null
  eliteName: string | null
  eliteElement: Element | null
  activeBiomeId: BiomeId
  selectedBiomeId: BiomeId | null
  unlockedBiomeIds: BiomeId[]
  biomeRewardMultiplier: number
  selectBiome: (id: BiomeId) => void
  returnRiteOffers: ReturnRiteDefinition[]
  selectedReturnRiteId: ReturnRiteId | null
  selectReturnRite: (id: ReturnRiteId) => void
  returnRiteBuffs: ReturnRiteBuffs
}

// Deterministic pack schedule (every 8th visit, every 4th in burst):
// punctual, testable, and shifts no RNG stream for the combat sim.
function rollPackSize(level: number, visits: number): number {
  if ((level ?? 1) < IDLE_CONFIG.PACK.MIN_LEVEL) return 1
  const period = isBurstActive() ? 4 : 8
  if (visits % period !== 0) return 1
  const size = level >= 20 && visits % 2 === 0 ? 3 : 2
  return Math.min(size, IDLE_CONFIG.PACK.MAX_SIZE)
}

function idleEssenceForFight(
  won: boolean,
  level: number,
  intelligence: number,
  focus: number,
): number {
  if (!won) return calculateIdleEssence(false, level, intelligence, focus)
  const burstMult = isBurstActive() ? IDLE_CONFIG.BURST.ESSENCE_MULT : 1
  return getIdleWinEssence(true, level) * calculateStatEssenceMultiplier(intelligence, focus) * burstMult
}

export function getIdleRushRewardMultiplier(
  activeBiomeId: BiomeId,
  unlockedBiomeIds: readonly BiomeId[],
  now: Date = new Date(),
): number {
  const permanentMultiplier = getBiomeRewardMultiplier(activeBiomeId)
  if (!isRushActive(now)) return permanentMultiplier
  // Bonus sur la base du biome ACTIF si le biome rushé effectif y correspond
  // (fallback plains intégré par getEffectiveRushBiome) — même sémantique que
  // le miroir serveur (#1874), contrairement à une base prise sur le biome rushé.
  const rushBiomeId = getEffectiveRushBiome([...unlockedBiomeIds], now)
  return rushBiomeId === activeBiomeId ? permanentMultiplier + BIOME_RUSH_BONUS : permanentMultiplier
}

export function useIdleCombat({
  character,
  isPaused,
  onCharacterUpdate,
  onSyncCharacter,
  onLevelUp,
}: UseIdleCombatOptions): UseIdleCombatReturn {
  const [combatLog, setCombatLog] = useState<IdleCombatEntry[]>([])
  const [currentMonster, setCurrentMonster] = useState<MonsterId | null>(null)
  const [backgroundMonster, setBackgroundMonster] = useState<MonsterId | null>(null)
  const [idleXpGained, setIdleXpGained] = useState(0)
  const [lastCombatResult, setLastCombatResult] = useState<'win' | 'lose' | null>(null)
  const [lastCombatXp, setLastCombatXp] = useState(0)
  const [scenePhase, setScenePhase] = useState<ScenePhase>('running')
  // Bumped on visibility-return to restart the perpetual tick loop cleanly
  const [loopEpoch, setLoopEpoch] = useState(0)
  const [offlineGains, setOfflineGains] = useState<{ fights: number; xp: number; levels: number; essence: number; timeAway: number } | null>(null)
  const [currentStreak, setCurrentStreak] = useState(character?.idleStreak ?? 0)
  const [totalKills, setTotalKills] = useState(character?.idleTotalKills ?? 0)
  const [idleTotalXp, setIdleTotalXp] = useState(character?.idleTotalXp ?? 0)
  const [efficiencyData, setEfficiencyData] = useState<IdleEfficiencyData | null>(null)
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null)
  const [packInfo, setPackInfo] = useState<IdlePackInfo | null>(null)
  const [eliteName, setEliteName] = useState<string | null>(null)
  const [eliteElement, setEliteElement] = useState<Element | null>(null)
  const [selectedBiomeId, setSelectedBiomeIdState] = useState<BiomeId | null>(null)
  const [returnRites, setReturnRites] = useState<{ offers: ReturnRiteDefinition[]; selectedId: ReturnRiteId | null }>({
    offers: [],
    selectedId: null,
  })
  const [returnRiteBuffs, setReturnRiteBuffs] = useState<ReturnRiteBuffs>(() => getReturnRiteBuffs(''))
  const biomeRewardRef = useRef<number>(1)

  const dualXp = useSyncExternalStore(subscribeDualXp, getDualXpStoreSnapshot, getDualXpStoreSnapshot)

  useEffect(() => {
    if (!character) { setSelectedBiomeIdState(null); return }
    setSelectedBiomeIdState(getSelectedBiomeId(character))
  }, [character?.id, character?.seed])

  const activeBiome = character ? getBiomeForCharacter(character) : { id: 'plains' as BiomeId, rewardMultiplier: 1 }
  const activeBiomeId = activeBiome.id as BiomeId
  const unlockedBiomeIds = character ? getUnlockedBiomes(character).map((b) => b.id) : ['plains' as BiomeId]
  const biomeRewardMultiplier = getIdleRushRewardMultiplier(activeBiomeId, unlockedBiomeIds)
  biomeRewardRef.current = biomeRewardMultiplier

  const selectBiome = useCallback((id: BiomeId) => {
    if (!character) return
    if (!getUnlockedBiomes(character).some((b) => b.id === id)) return
    if (id === activeBiomeId) return
    setSelectedBiomeId(character, id)
    setSelectedBiomeIdState(id)
    // UX: changement de biome immédiat en idle — on reset la scène et on relance
    // la boucle pour faire apparaître un monstre du nouveau biome.
    phaseTimers.current.forEach(clearTimeout)
    phaseTimers.current = []
    if (hardTimeoutRef.current) { clearTimeout(hardTimeoutRef.current); hardTimeoutRef.current = null }
    setCurrentMonster(null)
    setBackgroundMonster(null)
    setPackInfo(null)
    setEliteName(null)
    setEliteElement(null)
    setLastCombatResult(null)
    setLastCombatXp(0)
    packUntilRef.current = 0
    setScenePhase('running')
    setLoopEpoch((e) => e + 1)
  }, [character, activeBiomeId])

  const returnRiteCharId = character ? (character.id ?? character.seed) : ''

  useEffect(() => {
    if (!returnRiteCharId) {
      setReturnRites({ offers: [], selectedId: null })
      setReturnRiteBuffs(getReturnRiteBuffs(''))
      return
    }
    setReturnRites({ offers: [], selectedId: null })
    setReturnRiteBuffs(getReturnRiteBuffs(returnRiteCharId))
  }, [returnRiteCharId])

  useEffect(() => {
    if (!offlineGains || !returnRiteCharId) return
    const currentChar = charRef.current
    if (!currentChar) return
    const state = ensureReturnRiteOffers(returnRiteCharId, {
      day: new Date().toISOString().slice(0, 10),
      streak: streakRef.current,
      biomeId: getBiomeForCharacter(currentChar).id,
    })
    setReturnRites({
      offers: state.offers.map(getReturnRiteDefinition),
      selectedId: state.chosen,
    })
  }, [offlineGains, returnRiteCharId])

  const selectReturnRite = useCallback((id: ReturnRiteId) => {
    const currentChar = charRef.current
    if (!currentChar) return
    const charId = currentChar.id ?? currentChar.seed
    const result = chooseReturnRite(charId, id, Date.now())
    if (!result) return
    if (result.freeRerollsGranted > 0) {
      grantFreeReroll(charId, undefined, result.freeRerollsGranted)
    }
    if (result.essenceGranted > 0) {
      const updated = { ...currentChar, essence: (currentChar.essence ?? 0) + result.essenceGranted }
      onCharacterUpdate(updated)
      onSyncCharacter?.(updated)
    }
    setReturnRites({
      offers: result.state.offers.map(getReturnRiteDefinition),
      selectedId: result.state.chosen,
    })
    setReturnRiteBuffs(getReturnRiteBuffs(charId))
  }, [onCharacterUpdate, onSyncCharacter])

  const hasIdleSpeedBuff = returnRiteBuffs.idleSpeedRemainingMs > 0
  useEffect(() => {
    if (!hasIdleSpeedBuff || !returnRiteCharId) return
    const timer = setInterval(() => {
      setReturnRiteBuffs(getReturnRiteBuffs(returnRiteCharId))
    }, 30_000)
    return () => clearInterval(timer)
  }, [hasIdleSpeedBuff, returnRiteCharId])

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isPausedRef = useRef(isPaused)
  const charRef = useRef(character)
  const phaseTimers = useRef<ReturnType<typeof setTimeout>[]>([])
  const streakRef = useRef(currentStreak)
  const killsRef = useRef(totalKills)
  const idleXpRef = useRef(idleTotalXp)
  const effIntervalRef = useRef<number>(IDLE_CONFIG.TIMER_INTERVAL)
  const xpBonusRef = useRef<number>(1)
  const xpPerMinuteRef = useRef<number>(0)
  const xpRatePerSecRef = useRef<number>(0)
  const backgroundStartRef = useRef<number>(0)
  /** Tracks when the current fight started (used for hard timeout guard). */
  const fightStartTimeRef = useRef<number>(0)
  /** Reference to the hard timeout safety timer for the current fight. */
  const hardTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  /** Consecutive visit counter — drives the deterministic pack schedule. */
  const visitsRef = useRef(0)
  /** Timestamp until which the current pack visit runs — spaces out ticks. */
  const packUntilRef = useRef(0)

  isPausedRef.current = isPaused || !character
  charRef.current = character ?? charRef.current
  streakRef.current = currentStreak
  killsRef.current = totalKills
  idleXpRef.current = idleTotalXp

  const clearPhaseTimers = useCallback(() => {
    phaseTimers.current.forEach(t => clearTimeout(t))
    phaseTimers.current = []
    if (hardTimeoutRef.current !== null) {
      clearTimeout(hardTimeoutRef.current)
      hardTimeoutRef.current = null
    }
  }, [])

  // Advance idle/lastActive watermarks and sync to Supabase.
  // Called after each combat tick (both local + server sync).
  const syncWatermarks = useCallback(() => {
    const currentChar = charRef.current
    if (!currentChar) return
    const now = Date.now()
    const updated: Character = {
      ...currentChar,
      lastIdleCheck: now,
      lastActive: now,
    }
    if (onCharacterUpdate) onCharacterUpdate(updated)
    onSyncCharacter?.(updated)
  }, [onCharacterUpdate, onSyncCharacter])

  // Run local catch-up for offline gains (fallback when server is unreachable).
  // Returns computed gains or null if nothing happened.
  const runLocalCatchUp = useCallback(async (idleMs: number, currentChar: Character): Promise<{
    fights: number; xp: number; levels: number; essence: number; updatedChar: Character
  } | null> => {
    const effectiveInterval = effIntervalRef.current
    const numFights = calculateOfflineFights(idleMs, effectiveInterval)
    if (numFights <= 0) return null

    let char = { ...currentChar }
    let streak = currentChar.idleStreak ?? 0
    let kills = currentChar.idleTotalKills ?? 0
    let idleXpTotal = currentChar.idleTotalXp ?? 0
    let totalEssenceGain = 0
    let totalXpGained = 0

    const biomeId = getBiomeForCharacter(currentChar).id
    const rush = getRushSpawnContext(getUnlockedBiomes(currentChar).map((b) => b.id))

    for (let i = 0; i < numFights; i++) {
      if (shouldYield(i)) await yieldToMainThread()
      try {
        const monster = generateMonsterForPlayer(char.level, biomeId, char.ascensionLevel ?? 0, IDLE_CONFIG.COMBAT.MONSTER_POWER_MULT, rush)
        const result = simulateCombat(char, monster.character, { attackerHitPenalty: IDLE_CONFIG.COMBAT.PLAYER_HIT_PENALTY })
        const won = result.winner === 'attacker'

        const baseXp = calculateOfflineIdleXp(won, char.level)
        const xpBonus = Math.max(0, (xpBonusRef.current || 1) - 1)
        const streakBonus = Math.min(
          streak * IDLE_CONFIG.EFFICIENCY.STREAK_BONUS_PER_STEP,
          IDLE_CONFIG.EFFICIENCY.STREAK_BONUS_CAP,
        )
        const boostedBaseXp = applyIdleBoost(baseXp, currentChar, Date.now())
        const finalXp = Math.floor(boostedBaseXp * (1 + xpBonus) * (1 + streakBonus) * biomeRewardRef.current)
        const awardedXp = awardPassiveGain(finalXp, currentChar.id ?? currentChar.seed).xpGained

        const essenceGain = idleEssenceForFight(won, char.level, char.intelligence, char.focus) * xpBonusRef.current * getSurgeEssenceMultiplier(monster.def.id) * biomeRewardRef.current
        totalEssenceGain += essenceGain
        if (won && monster.def.id) incrementBountyProgress(monster.def.id)

        if (won) { streak++; kills++ } else { streak = 0 }
        totalXpGained += awardedXp
        idleXpTotal += awardedXp

        const xpResult = gainXp(char, awardedXp)
        const pointsGained = xpResult.levelsGained * GAME_RULES.STATS.POINTS_PER_LEVEL
        char = {
          ...xpResult.updatedCharacter,
          companion: applyCompanionIdleXp(char.companion, awardedXp),
          statPoints: (xpResult.updatedCharacter.statPoints || 0) + pointsGained,
          monsterEncounters: incrementMonsterCounter(char.monsterEncounters, monster.def.id),
          monsterKills: won
            ? incrementMonsterCounter(char.monsterKills, monster.def.id)
            : char.monsterKills,
        }
      } catch {
        continue
      }
    }

    const now = Date.now()
    const levelsGained = (char.level ?? 1) - (currentChar.level ?? 1)
    const freshest = charRef.current ?? currentChar
    const updatedChar: Character = {
      ...char,
      essence: Math.max(freshest.essence ?? 0, currentChar.essence ?? 0) + totalEssenceGain,
      idleStreak: streak,
      idleMaxStreak: Math.max(streak, char.idleMaxStreak ?? 0),
      idleTotalKills: kills,
      idleTotalXp: idleXpTotal,
      lastIdleCheck: now,
      lastActive: now,
    }

    return { fights: numFights, xp: totalXpGained, levels: levelsGained, essence: totalEssenceGain, updatedChar }
  }, [])

  // Call server idle processor and show popup with gains.
  // Falls back to local processing when the API is unreachable.
  const processOfflineOnServer = useCallback(async (timeAway: number) => {
    const currentChar = charRef.current
    if (!currentChar || !currentChar.id) return
    const idleCheckStart = toFiniteTimestamp(currentChar.lastIdleCheck)
      || toFiniteTimestamp(currentChar.lastActive)
    const idleTimeSinceCheck = idleCheckStart > 0 ? Date.now() - idleCheckStart : timeAway
    const offlineTimeToProcess = Math.max(timeAway, idleTimeSinceCheck)

    const snapshot = loadIdleSnapshot()

    // ── Attempt server-side processing ──
    let serverSuccess = false
    let serverData: any = null
    try {
      const res = await postIdleProcessor(currentChar.id)
      if (res.ok) {
        serverData = await res.json()
        if (serverData?.updated) serverSuccess = true
        else console.warn('[IdleCombat] Server returned no updated char', serverData?.conflict ? '(conflict)' : '')
      } else {
        console.warn('[IdleCombat] Server returned', res.status)
      }
    } catch (err) {
      console.warn('[IdleCombat] Server unreachable, using local fallback:', err)
    }

    if (serverSuccess && serverData) {
      // Merge server-processed character with local state, keeping the higher
      // of each field to avoid regression (local may be ahead due to debounce).
      // IMPORTANT: level and experience must stay a COHERENT pair. The old
      // merge took Math.max(level) + Math.max(experience) independently; when
      // the server computed its level from a stale DB row (e.g. right after a
      // PvP write) it returned a higher level with a lower XP, and the merge
      // combined it with the higher local XP → level below what the XP
      // justifies → the latent surplus re-converted into burst level-ups on
      // every kill (the "endless level-up" report after PvP fights).
      const sd = serverData
      const server = sd.updated ?? {}
      const maxExp = Math.max(currentChar.experience ?? 0, server.experience ?? 0)
      // Start from whichever side owns the max XP (its level is the coherent
      // one for that XP on that curve), force the max XP, then normalize:
      // gainXp(_, 0) never decreases the level and only bumps it while the XP
      // exceeds the next threshold — with medalXpBonus disabled so the
      // normalization itself never inflates the experience.
      const xpSource = maxExp === (currentChar.experience ?? 0) ? currentChar : server
      const leveled = gainXp({ ...xpSource, experience: maxExp, medalXpBonus: 0 }, 0).updatedCharacter

      const mergedCompanion = mergeCompanionState(currentChar.companion, server.companion)
      const updatedChar: Character = {
        ...currentChar,
        ...server,
        experience: maxExp,
        level: leveled.level,
        maxHp: Math.max(currentChar.maxHp ?? 100, server.maxHp ?? 100, leveled.maxHp ?? 100),
        hp: Math.max(currentChar.hp ?? 100, server.hp ?? 100, leveled.hp ?? 100),
        statPoints: Math.max(currentChar.statPoints ?? 0, server.statPoints ?? 0),
        essence: Math.max(currentChar.essence ?? 0, server.essence ?? 0),
        idleStreak: Math.max(currentChar.idleStreak ?? 0, server.idleStreak ?? 0),
        idleMaxStreak: Math.max(currentChar.idleMaxStreak ?? 0, server.idleMaxStreak ?? 0),
        idleTotalKills: Math.max(currentChar.idleTotalKills ?? 0, server.idleTotalKills ?? 0),
        idleTotalXp: Math.max(currentChar.idleTotalXp ?? 0, server.idleTotalXp ?? 0),
        companion: mergedCompanion ?? currentChar.companion ?? server.companion,
        lastIdleCheck: toFiniteTimestamp(server.lastIdleCheck)
          || toFiniteTimestamp(currentChar.lastIdleCheck)
          || Date.now(),
        lastActive: Date.now(),
      }
      onCharacterUpdate(updatedChar)

      const fights = sd.fights ?? 0
      let xp = sd.xp ?? 0
      let levels = sd.levels ?? 0
      let essence = sd.essence ?? 0

      // Use snapshot to compute total gains across entire absence
      // (cron may have already processed most of it — snapshot captures pre-absence state)
      if (snapshot && sd.updated) {
        const totalXp = Math.max(0, (sd.updated.experience ?? 0) - snapshot.experience)
        const totalLevels = Math.max(0, (sd.updated.level ?? 0) - snapshot.level)
        const totalEssence = Math.max(0, (sd.updated.essence ?? 0) - snapshot.essence)
        if (totalXp > 0 || totalLevels > 0 || totalEssence > 0) {
          xp = totalXp
          levels = totalLevels
          essence = totalEssence
        }
      }
      clearIdleSnapshot()

      if (xp > 0 || levels > 0 || essence > 0 || fights > 0) {
        setOfflineGains({ fights, xp, levels, essence, timeAway })
        return
      }

      // Serveur a répondu mais sans rien créditer (ex. last_idle_check déjà
      // avancé ou conflit) : ne pas renvoyer 0 silencieusement. On rejoue le
      // rattrapage local avec le temps réel d'absence.
      const local = await runLocalCatchUp(offlineTimeToProcess, currentChar)
      if (local && (local.xp > 0 || local.levels > 0 || local.essence > 0 || local.fights > 0)) {
        onCharacterUpdate(local.updatedChar)
        setOfflineGains({
          fights: local.fights,
          xp: local.xp,
          levels: local.levels,
          essence: local.essence,
          timeAway,
        })
      } else {
        // Toujours afficher la fenêtre de retour, même sans gains.
        setOfflineGains({ fights, xp, levels, essence, timeAway })
      }
      return
    }

    // ── Fallback: local processing ──
    clearIdleSnapshot()
    const result = await runLocalCatchUp(offlineTimeToProcess, currentChar)
    if (!result) {
      setOfflineGains({ fights: 0, xp: 0, levels: 0, essence: 0, timeAway })
      return
    }
    onCharacterUpdate(result.updatedChar)
    // No onLevelUp here: the WELCOME BACK popup already announces levels
    // gained, and the level-up FX would be hidden behind it anyway.
    setOfflineGains({
      fights: result.fights,
      xp: result.xp,
      levels: result.levels,
      essence: result.essence,
      timeAway,
    })
  }, [onCharacterUpdate, runLocalCatchUp])

  // On mount: process idle time > 30s and show popup.
  useEffect(() => {
    if (!character) return
    const lastActive = toFiniteTimestamp(character.lastActive)
    if (lastActive <= 0) return
    const idleMs = Date.now() - lastActive
    if (idleMs <= 30_000) return
    processOfflineOnServer(idleMs)
  }, [character?.id, character?.lastActive, processOfflineOnServer])

  // Compute stable efficiency data — recalculates only when stats/level/equip change,
  // NOT on every idle tick (XP, essence, watermarks).
  const effDepKey = character
    ? `${character.level}-${character.strength}-${character.vitality}-${character.dexterity}-${character.luck}-${character.intelligence}-${character.focus}-${JSON.stringify(character.equippedItems)}-${activeBiomeId}`
    : null
  useEffect(() => {
    if (!character) return
    const effectiveChar = applyEquipmentToCharacter(character)
    const playerStats = calculateCombatStats(effectiveChar)
    const refMonster = getReferenceMonster(effectiveChar.level, effectiveChar.ascensionLevel ?? 0)
    const monsterStats = calculateCombatStats(refMonster)
    const eff = computeEfficiency(playerStats, monsterStats, effectiveChar.dexterity)
    effIntervalRef.current = eff.effectiveInterval
    xpBonusRef.current = eff.xpBonusMultiplier
    const biomeReward = biomeRewardRef.current
    const avgXp = calculateIdleXp(true, effectiveChar.level) * biomeReward
    const avgEssencePerKill = idleEssenceForFight(true, effectiveChar.level, effectiveChar.intelligence, effectiveChar.focus) * eff.xpBonusMultiplier * biomeReward
    const fightsPerMinute = 60000 / eff.effectiveInterval
    const essencePerMinute = Math.round(avgEssencePerKill * fightsPerMinute * 100) / 100
    const speedEfficiency = calculateSpeedEfficiency(playerStats, monsterStats)
    const statEssenceMultiplier = calculateStatEssenceMultiplier(effectiveChar.intelligence ?? 10, effectiveChar.focus ?? 10)
    const display = computeDisplayData(eff.effectiveInterval, avgXp, streakRef.current, killsRef.current)
    const xpMinWithBonus = Math.round(
      display.xpPerMinute * eff.xpBonusMultiplier * dualXp.passiveMultiplier,
    )
    xpPerMinuteRef.current = xpMinWithBonus
    xpRatePerSecRef.current = xpMinWithBonus / 60
    const nextLevelTime = character.level >= 99 ? null : (() => {
      const progress = getXpProgress(character)
      return calculateNextLevelTime(
        xpMinWithBonus,
        progress.currentXpInLevel,
        progress.xpForNextLevel,
      )
    })()
    setRemainingSeconds(nextLevelTime)
    setEfficiencyData({
      powerRatio: eff.powerRatio,
      efficiency: eff.efficiency,
      effectiveInterval: eff.effectiveInterval,
      xpPerMinute: xpMinWithBonus,
      essencePerMinute,
      streakBonus: display.streakBonus,
      streakMilestone: display.streakMilestone,
      nextLevelTime,
      speedEfficiency,
      statEssenceMultiplier,
    })
  }, [effDepKey, activeBiomeId, biomeRewardMultiplier, dualXp.passiveMultiplier])

  // Recompute remainingSeconds when XP or level changes.
  // No real-time tick — the value only updates on XP/rate events.
  useEffect(() => {
    if (!character || xpRatePerSecRef.current <= 0) return
    if (character.level >= 99) { setRemainingSeconds(null); return }
    const progress = getXpProgress(character)
    const remaining = progress.xpForNextLevel - progress.currentXpInLevel
    const secs = Math.ceil(remaining / xpRatePerSecRef.current)
    setRemainingSeconds(remaining > 0 ? secs : null)
  }, [character?.experience, character?.level])

  const idleClaimRecordedRef = useRef<OfflineGainsSnapshot | null>(null)

  const recordIdleClaim = useCallback((gains: OfflineGainsSnapshot | null) => {
    if (!gains) return
    if (idleClaimRecordedRef.current === gains) return
    if (gains.xp <= 0 && gains.essence <= 0 && gains.fights <= 0 && gains.levels <= 0) return
    idleClaimRecordedRef.current = gains
    recordMissionProgress('idle_claim', getSeasonId(), charRef.current?.id)
  }, [])

  const clearOfflineGains = useCallback(() => {
    recordIdleClaim(offlineGains)
    setOfflineGains(null)
  }, [offlineGains, recordIdleClaim])

  const doubleOfflineGains = useCallback((): OfflineDoubleResult => {
    const currentChar = charRef.current
    if (!currentChar || !offlineGains) {
      return {
        status: 'error',
        error: 'no_gains',
        message: OFFLINE_DOUBLE_MESSAGES.noGains,
      }
    }
    const result = claimOfflineDouble({
      character: currentChar,
      gains: offlineGains,
      characterId: currentChar.id,
    })
    if (result.status === 'claimed') {
      recordIdleClaim(offlineGains)
      setOfflineGains(null)
      onCharacterUpdate(result.character)
      onSyncCharacter?.(result.character)
    }
    return result
  }, [offlineGains, onCharacterUpdate, onSyncCharacter, recordIdleClaim])

  const lastTickAtRef = useRef(Date.now())

  const runCombatTick = useCallback(() => {
    if (isPausedRef.current) return

    lastTickAtRef.current = Date.now()
    clearPhaseTimers()

    const currentChar = charRef.current
    if (!currentChar) return

    // Generate monster (or pack — deterministic schedule, no RNG stream shift)
    const level = currentChar.level ?? 1
    let biomeId
    try {
      biomeId = getBiomeForCharacter(currentChar).id
    } catch {
      return
    }
    visitsRef.current += 1
    const rush = getRushSpawnContext(getUnlockedBiomes(currentChar).map((b) => b.id))
    const packSize = rollPackSize(level, visitsRef.current)
    // Enraged elite leading the visit: same species, boosted levels, bonus
    // essence. Rare but punctual: every 20th visit (every 10th in burst).
    const eliteVisit =
      level >= IDLE_CONFIG.ELITE.MIN_LEVEL &&
      visitsRef.current % (isBurstActive() ? 10 : 20) === 0
    const members: Array<{ character: Character; def: { id: MonsterId; name: string }; elite: boolean }> = []
    try {
      for (let i = 0; i < packSize; i++) {
        const rolled = generateMonsterForPlayer(level, biomeId, currentChar.ascensionLevel ?? 0, IDLE_CONFIG.COMBAT.MONSTER_POWER_MULT, rush)
        members.push({ ...rolled, elite: false })
      }
      if (eliteVisit && members.length > 0) {
        const lead = members[0]
        members[0] = {
          ...lead,
          character: generateMonster(
            lead.def.id,
            level + IDLE_CONFIG.ELITE.LEVEL_BOOST - GAME_RULES.PVE.LEVEL_BOOST,
            currentChar.ascensionLevel ?? 0,
            IDLE_CONFIG.COMBAT.MONSTER_POWER_MULT,
          ),
          elite: true,
        }
      }
    } catch {
      return
    }

    // Record fight start time for hard timeout watchdog
    fightStartTimeRef.current = Date.now()

    setCurrentMonster(members[0].def.id)
    setBackgroundMonster(members[0].def.id)
    setPackInfo(packSize > 1 ? { size: packSize, index: 0 } : null)
    setEliteName(members[0].elite ? members[0].def.name : null)
    setEliteElement(members[0].elite ? getMonsterElement(members[0].def.id) : null)
    setScenePhase('monster_appears')

    // Helper: check if fight has exceeded the hard timeout
    const isHardTimedOut = (): boolean => {
      const elapsed = Date.now() - fightStartTimeRef.current
      if (elapsed >= COMBAT_BALANCE.fightHardTimeoutMs) {
        console.warn(`[IdleCombat] Hard timeout after ${elapsed}ms — force finishing fight`)
        clearPhaseTimers()
        syncWatermarks()
        setCurrentMonster(null)
        setBackgroundMonster(null)
        setPackInfo(null)
        setEliteName(null)
        setEliteElement(null)
        packUntilRef.current = 0
        setScenePhase('running')
        return true
      }
      return false
    }

    // Pack visit: members fight one after another in a single scene visit.
    // Idle never wounds: every member faces arrival-shape HP (level-up heals
    // still apply). Defeats still happen on sim odds + elites.
    let running: Character = { ...currentChar }
    let streak = streakRef.current
    let kills = killsRef.current
    let idleXp = idleXpRef.current
    let totalLevels = 0

    const after = (ms: number, fn: () => void): void => {
      phaseTimers.current.push(setTimeout(() => {
        if (isHardTimedOut()) return
        fn()
      }, ms))
    }

    const runMember = (i: number): void => {
      const member = members[i]
      if (i > 0) {
        setCurrentMonster(member.def.id)
        setPackInfo({ size: packSize, index: i })
        setEliteName(member.elite ? member.def.name : null)
        setEliteElement(member.elite ? getMonsterElement(member.def.id) : null)
        setScenePhase('monster_appears')
      }
      after(IDLE_CONFIG.MONSTER_APPEAR_DURATION, () => {
        setScenePhase('combat')

        const riteCharId = running.id ?? running.seed
        const riteBuffs = getReturnRiteBuffs(riteCharId)
        const result = simulateCombat({ ...running }, member.character, {
          attackerHitPenalty: IDLE_CONFIG.COMBAT.PLAYER_HIT_PENALTY,
          attackerDamageMultiplier: riteBuffs.damageMultiplier,
        })
        const won = result.winner === 'attacker'

        // Calculate XP with bonuses
        const baseXp = calculateIdleXp(won, running.level)
        const xpBonus = Math.max(0, (xpBonusRef.current || 1) - 1)
        const streakBonus = Math.min(
          streak * IDLE_CONFIG.EFFICIENCY.STREAK_BONUS_PER_STEP,
          IDLE_CONFIG.EFFICIENCY.STREAK_BONUS_CAP,
        )
        const boostedBaseXp = applyIdleBoost(baseXp, currentChar, Date.now())
        const finalXp = Math.floor(boostedBaseXp * (1 + xpBonus) * (1 + streakBonus) * biomeRewardRef.current * riteBuffs.xpMultiplier)
        const awardedXp = awardPassiveGain(finalXp, currentChar.id ?? currentChar.seed).xpGained

        if (riteBuffs.damageMultiplier > 1 || riteBuffs.xpMultiplier > 1) {
          let nextBuffs = riteBuffs
          if (riteBuffs.damageMultiplier > 1) nextBuffs = consumeReturnRiteFight(riteCharId, 'damage')
          if (riteBuffs.xpMultiplier > 1) nextBuffs = consumeReturnRiteFight(riteCharId, 'xp')
          setReturnRiteBuffs(nextBuffs)
        }

        setLastCombatResult(won ? 'win' : 'lose')
        setLastCombatXp(awardedXp)
        setIdleXpGained(prev => prev + awardedXp)

        // Update streak and kill counters
        if (won) {
          streak++
          kills++
        } else {
          streak = 0
        }
        idleXp += awardedXp

        // Accumulate essence per kill (scales with power ratio + stats, like XP).
        // Enraged elites pay double essence (live-only spectacle bonus).
        const essenceGain = idleEssenceForFight(won, running.level, running.intelligence, running.focus) * xpBonusRef.current * getSurgeEssenceMultiplier(member.def.id) * (member.elite ? IDLE_CONFIG.ELITE.ESSENCE_MULT : 1) * biomeRewardRef.current
        if (won) incrementBountyProgress(member.def.id)

        // Apply XP with updated idle stats and watermarks
        const xpResult = gainXp(running, awardedXp)
        const now = Date.now()
        // Re-read the freshest character: a discrete user action (lootbox roll,
        // salvage, equip) may have run during this multi-second tick. Preserving
        // its fields prevents the idle write-back from reverting them — e.g.
        // reverting lastLootRoll would let the daily lootbox be claimed twice.
        const latest = charRef.current ?? currentChar
        const updatedEssence = Math.max(latest.essence ?? 0, running.essence ?? 0) + essenceGain
        const updatedChar: Character = {
          ...xpResult.updatedCharacter,
          inventory: latest.inventory,
          lastLootRoll: latest.lastLootRoll,
          lootboxStreak: latest.lootboxStreak,
          equippedItems: latest.equippedItems,
          itemUpgrades: latest.itemUpgrades,
          essence: updatedEssence,
          companion: applyCompanionIdleXp(mergeCompanionState(latest.companion, running.companion), awardedXp),
          idleStreak: streak,
          idleMaxStreak: Math.max(streak, (currentChar.idleMaxStreak ?? 0)),
          idleTotalKills: kills,
          idleTotalXp: idleXp,
          statPoints: (xpResult.updatedCharacter.statPoints || 0) + xpResult.levelsGained * GAME_RULES.STATS.POINTS_PER_LEVEL,
          monsterEncounters: incrementMonsterCounter(
            mergeMonsterCounters(latest.monsterEncounters, running.monsterEncounters),
            member.def.id,
          ),
          monsterKills: won
            ? incrementMonsterCounter(
                mergeMonsterCounters(latest.monsterKills, running.monsterKills),
                member.def.id,
              )
            : mergeMonsterCounters(latest.monsterKills, running.monsterKills),
          lastIdleCheck: now,
          lastActive: now,
        }

        // Progress guard: during this multi-second tick (phase timers), a
        // discrete action or an offline merge may have advanced charRef beyond
        // our captured snapshot. Never regress level/experience/hp — adopt the
        // higher-progress side as a coherent block, keep fight cosmetics.
        const freshest = latest
        const fExp = freshest.experience ?? 0
        if (fExp > (updatedChar.experience ?? 0)) {
          updatedChar.experience = fExp
          updatedChar.level = Math.max(updatedChar.level ?? 1, freshest.level ?? 1)
          updatedChar.maxHp = Math.max(updatedChar.maxHp ?? 0, freshest.maxHp ?? 0)
          updatedChar.hp = Math.max(updatedChar.hp ?? 0, freshest.hp ?? 0)
          updatedChar.statPoints = Math.max(updatedChar.statPoints ?? 0, freshest.statPoints ?? 0)
          updatedChar.essence = Math.max(updatedChar.essence ?? 0, freshest.essence ?? 0)
        }
        running = updatedChar
        totalLevels += xpResult.levelsGained

        onCharacterUpdate(running)
        onSyncCharacter?.(running)

        setCurrentStreak(streak)
        setTotalKills(kills)
        setIdleTotalXp(idleXp)

        // Log
        const entry: IdleCombatEntry = {
          timestamp: Date.now(),
          monsterId: member.def.id,
          monsterName: member.def.name,
          won,
          xpGained: awardedXp,
          damageTaken: 0,
        }

        setCombatLog(prev => [...prev, entry])

        after(IDLE_CONFIG.COMBAT_DURATION, () => {
          setScenePhase('result')
        })
        after(IDLE_CONFIG.COMBAT_DURATION + IDLE_CONFIG.RESULT_DURATION, () => {
          if (!won || i + 1 >= members.length) {
            setCurrentMonster(null)
            setPackInfo(null)
            setEliteName(null)
            setEliteElement(null)
            setScenePhase('running')
            syncWatermarks()
            if (totalLevels > 0) {
              onLevelUp?.(totalLevels, running.level)
            }
            packUntilRef.current = 0
          } else {
            runMember(i + 1)
          }
        })
      })
    }
    runMember(0)
    packUntilRef.current =
      Date.now() + packSize * (IDLE_CONFIG.MONSTER_APPEAR_DURATION + IDLE_CONFIG.COMBAT_DURATION + IDLE_CONFIG.RESULT_DURATION)

    // Safety net: hard timeout watchdog that fires regardless of phase timer delays
    if (hardTimeoutRef.current !== null) {
      clearTimeout(hardTimeoutRef.current)
    }
    hardTimeoutRef.current = setTimeout(() => {
      isHardTimedOut()
      hardTimeoutRef.current = null
    }, COMBAT_BALANCE.fightHardTimeoutMs)
  }, [onCharacterUpdate, onSyncCharacter, onLevelUp, syncWatermarks, clearPhaseTimers])

  // Trigger first combat immediately, then repeat on dynamic interval.
  // loopEpoch is bumped on visibility-return so the whole perpetual chain
  // restarts cleanly after the background suspension (see visibilitychange).
  useEffect(() => {
    if (isPaused) {
      if (timerRef.current) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
      return
    }

    const tickLoop = () => {
      runCombatTick()
      // Schedule next tick with latest effective interval — but never cut a
      // running pack visit short: wait until its last result phase ends.
      if (!isPausedRef.current) {
        const speedChar = charRef.current
        const speedMultiplier = speedChar
          ? getReturnRiteBuffs(speedChar.id ?? speedChar.seed).idleSpeedMultiplier
          : 1
        const delay = Math.max(effIntervalRef.current / speedMultiplier, packUntilRef.current - Date.now() + 250)
        timerRef.current = setTimeout(tickLoop, delay)
      }
    }

    const firstTick = setTimeout(tickLoop, 1500)

    return () => {
      clearTimeout(firstTick)
      if (timerRef.current) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }
  }, [isPaused, runCombatTick, loopEpoch])

  // Self-healing watchdog: Android can freeze the page, drop visibilitychange
  // ordering or lose timers in ways no single handler covers. Every 4s in
  // foreground, if the runner SHOULD be ticking but hasn't for > interval+5s,
  // bump the epoch — the canonical effect restarts the whole loop.
  useEffect(() => {
    const watchdog = setInterval(() => {
      if (isPausedRef.current) return
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return
      const idleFor = Date.now() - lastTickAtRef.current
      if (idleFor > effIntervalRef.current + 5000) {
        setLoopEpoch(e => e + 1)
      }
    }, 4000)
    return () => clearInterval(watchdog)
  }, [])

  // Catch up missed idle combat when the page returns from background.
  // Browser throttles setTimeout in background tabs, so essence/XP don't
  // accumulate properly. This simulates the fights that should have occurred.
  // Handles gaps < 30s (server handles longer gaps via /api/idle-processor).
  const catchUpBackgroundFights = useCallback((elapsedMs: number) => {
    const currentChar = charRef.current
    if (!currentChar || isPausedRef.current) return

    const effectiveInterval = effIntervalRef.current
    const numFights = Math.floor(elapsedMs / effectiveInterval)
    if (numFights <= 0) return

    // Cap the number of catch-up fights to prevent processing too many at once
    const catchUpStart = Date.now()
    const maxCatchUpDuration = COMBAT_BALANCE.fightHardTimeoutMs
    let char = { ...currentChar }
    let streak = streakRef.current
    let kills = killsRef.current
    let idleTotalXp = idleXpRef.current
    let totalEssenceGain = 0
    let totalXpGained = 0

    const biomeId = getBiomeForCharacter(currentChar).id
    const rush = getRushSpawnContext(getUnlockedBiomes(currentChar).map((b) => b.id))

    for (let i = 0; i < numFights; i++) {
      // Check total catch-up wall-clock time — stop if exceeding hard timeout
      if (Date.now() - catchUpStart >= maxCatchUpDuration) {
        console.warn(`[IdleCombat] Catch-up timeout after ${Date.now() - catchUpStart}ms — processed ${i}/${numFights} fights`)
        break
      }
      try {
        const monster = generateMonsterForPlayer(char.level, biomeId, char.ascensionLevel ?? 0, IDLE_CONFIG.COMBAT.MONSTER_POWER_MULT, rush)
        const result = simulateCombat(char, monster.character, { attackerHitPenalty: IDLE_CONFIG.COMBAT.PLAYER_HIT_PENALTY })
        const won = result.winner === 'attacker'

        const baseXp = calculateOfflineIdleXp(won, char.level)
        const xpBonus = Math.max(0, (xpBonusRef.current || 1) - 1)
        const streakBonus = Math.min(
          streak * IDLE_CONFIG.EFFICIENCY.STREAK_BONUS_PER_STEP,
          IDLE_CONFIG.EFFICIENCY.STREAK_BONUS_CAP,
        )
        const boostedBaseXp = applyIdleBoost(baseXp, currentChar, Date.now())
        const finalXp = Math.floor(boostedBaseXp * (1 + xpBonus) * (1 + streakBonus) * biomeRewardRef.current)

        const essenceGain = idleEssenceForFight(won, char.level, char.intelligence, char.focus) * xpBonusRef.current * getSurgeEssenceMultiplier(monster.def.id) * biomeRewardRef.current
        totalEssenceGain += essenceGain
        if (won) incrementBountyProgress(monster.def.id)

        if (won) {
          streak++
          kills++
        } else {
          streak = 0
        }

        totalXpGained += finalXp
        idleTotalXp += finalXp

        const xpResult = gainXp(char, finalXp)
        const pointsGained = xpResult.levelsGained * GAME_RULES.STATS.POINTS_PER_LEVEL
        char = {
          ...xpResult.updatedCharacter,
          companion: applyCompanionIdleXp(char.companion, finalXp),
          statPoints: (xpResult.updatedCharacter.statPoints || 0) + pointsGained,
          monsterEncounters: incrementMonsterCounter(char.monsterEncounters, monster.def.id),
          monsterKills: won
            ? incrementMonsterCounter(char.monsterKills, monster.def.id)
            : char.monsterKills,
        }
      } catch {
        continue
      }
    }

    const now = Date.now()
    const freshest = charRef.current ?? currentChar
    const updatedChar: Character = {
      ...char,
      essence: Math.max(freshest.essence ?? 0, currentChar.essence ?? 0) + totalEssenceGain,
      idleStreak: streak,
      idleMaxStreak: Math.max(streak, char.idleMaxStreak ?? 0),
      idleTotalKills: kills,
      idleTotalXp: idleTotalXp,
      lastIdleCheck: now,
      lastActive: now,
    }

    // Same progress guard as runCombatTick: catch-up ran from a snapshot;
    // never regress fresher charRef progress (level/exp/hp/essence).
    if (freshest && freshest !== currentChar) {
      const fExp = freshest.experience ?? 0
      if (fExp > (updatedChar.experience ?? 0)) {
        updatedChar.experience = fExp
        updatedChar.level = Math.max(updatedChar.level ?? 1, freshest.level ?? 1)
        updatedChar.maxHp = Math.max(updatedChar.maxHp ?? 0, freshest.maxHp ?? 0)
        updatedChar.hp = Math.max(updatedChar.hp ?? 0, freshest.hp ?? 0)
        updatedChar.statPoints = Math.max(updatedChar.statPoints ?? 0, freshest.statPoints ?? 0)
        updatedChar.essence = Math.max(updatedChar.essence ?? 0, freshest.essence ?? 0)
      }
    }

    onCharacterUpdate(updatedChar)
    onSyncCharacter?.(updatedChar)
    if (char.level > currentChar.level) {
      onLevelUp?.(char.level - currentChar.level, char.level)
    }

    setCurrentStreak(streak)
    setTotalKills(kills)
    setIdleTotalXp(prev => prev + totalXpGained)
    setIdleXpGained(prev => prev + totalXpGained)
  }, [onCharacterUpdate, onSyncCharacter, onLevelUp])

  // Visibility change → track background time and persist watermarks on hide,
  // catch up missed fights on return (short gaps not handled by server).
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        backgroundStartRef.current = Date.now()
        const currentChar = charRef.current
        // Android/iOS PWAs throttle setTimeout while backgrounded: the queued
        // phase timers (fighting/result) and the tick loop would fire all at
        // once on resume, freezing or rewinding the scene. Suspend everything;
        // the visible branch restarts a clean cycle.
        clearPhaseTimers()
        if (timerRef.current) {
          clearTimeout(timerRef.current)
          timerRef.current = null
        }
        if (hardTimeoutRef.current !== null) {
          clearTimeout(hardTimeoutRef.current)
          hardTimeoutRef.current = null
        }
        if (!currentChar) return
        saveIdleSnapshot(currentChar.essence ?? 0, currentChar.experience ?? 0, currentChar.level ?? 1)
        const now = Date.now()
        onSyncCharacter?.({
          ...currentChar,
          lastIdleCheck: toFiniteTimestamp(currentChar.lastIdleCheck) || now,
          lastActive: now,
        } as Character)
      } else if (document.visibilityState === 'visible') {
        const bgMs = Date.now() - backgroundStartRef.current
        // Reset the scene to a clean running phase — stale phases from before
        // backgrounding must never replay after catch-up.
        clearPhaseTimers()
        setCurrentMonster(null)
        setPackInfo(null)
        setEliteName(null)
        setEliteElement(null)
        packUntilRef.current = 0
        setScenePhase('running')
        if (bgMs > 5000 && bgMs < 30000) {
          catchUpBackgroundFights(bgMs)
        } else if (bgMs >= 30000) {
          processOfflineOnServer(bgMs)
        }
        // Restart the PERPETUAL tick loop through its canonical effect
        // (bumping epoch re-runs the mount effect below). Manually scheduling
        // runCombatTick here would run a single orphan fight and then freeze.
        setLoopEpoch(e => e + 1)
      }
    }
    document.addEventListener('visibilitychange', handleVisibility)
    return () => document.removeEventListener('visibilitychange', handleVisibility)
  }, [onSyncCharacter, catchUpBackgroundFights, processOfflineOnServer, runCombatTick, clearPhaseTimers])

  // Sync watermarks to Supabase on unmount (no local state update, no lastActive
  // advance — keeps idle time intact for character switching).
  useEffect(() => {
    return () => {
      const currentChar = charRef.current
      if (currentChar) {
        onSyncCharacter?.(currentChar as Character)
      }
      clearPhaseTimers()
      if (timerRef.current) {
        clearTimeout(timerRef.current)
      }
    }
  }, [onSyncCharacter, clearPhaseTimers])

  return {
    combatLog,
    currentMonster,
    backgroundMonster,
    idleXpGained,
    lastCombatResult,
    lastCombatXp,
    scenePhase,
    idleFightsCount: combatLog.length,
    offlineGains,
    clearOfflineGains,
    doubleOfflineGains,
    currentStreak,
    totalKills,
    idleTotalXp,
    efficiencyData,
    remainingSeconds,
    packInfo,
    eliteName,
    eliteElement,
    activeBiomeId,
    selectedBiomeId,
    unlockedBiomeIds,
    biomeRewardMultiplier,
    selectBiome,
    returnRiteOffers: returnRites.offers,
    selectedReturnRiteId: returnRites.selectedId,
    selectReturnRite,
    returnRiteBuffs,
  }
}
