import { createContext, useState, useContext, ReactNode, useEffect, useCallback, useRef } from 'react';
import { supabase, type CharacterRow } from '../config/supabase';
import { Character, IncomingFightHistory, PendingFight } from '../types/Character';
import { gainActiveXp, calculateFightXp, getMaxLevel, getTotalXpForLevel } from '../utils/xpUtils';
import { getActiveWinXpMultiplier } from '../utils/activeBonusUtils';
import { getCompanionXpMultiplier, mergeCompanionState } from '../utils/companionUtils';
import { applyStatPoint, autoAllocateStatPoints, getHpForVitality, HP_PER_LEVEL, repairLuckOverflow, StatKey } from '../utils/statUtils';
import { GAME_RULES, getActiveWinEssence } from '../config/gameRules';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { findOpponent, MatchmakingResult } from '../utils/matchmakingUtils';
import { ITEM_ASSETS } from '../data/itemAssets';
import { canRollLootbox, computeNextStreak, getNewlyReachedMilestones, loadClaimedStreakMilestones, loadEpicPityState, rollLootbox, saveClaimedStreakMilestones, saveEpicPityState } from '../utils/lootboxUtils';
import { isFirstLootEligible, markFirstLootGranted } from '../utils/firstSessionGuarantee';
import {
  consumeAllChallengesBonus,
  getContractEssenceReward,
  recordArtisanChallenge,
  recordChasseurChallenge,
  recordCombatChallenge,
  type DailyChallengeUpdate,
} from '../utils/dailyChallengeUtils';
import { getDailyContract } from '../data/dailyContracts';
import { NotificationContext } from '../context/NotificationContext';
import { ItemSlot, PixelItemAsset } from '../types/Item';
import { getItemById } from '../utils/equipmentUtils';
import { simulateCombat } from '../utils/combatUtils';
import {
  createBossProgress,
  ensureBossDailyReset,
  getBossKillXp,
  getBossRewards,
  resolveBossAttack,
  getBossProgressForId,
  setBossProgressForId,
} from '../utils/bossUtils';

import { ABYSSAL_BOSS_ID, BOSS_ID, BossId } from '../data/bossAssets';
import { canRebirth } from '../data/rebirth';
import { applyRebirth } from '../utils/rebirthUtils';
import { getEffectiveFightsLeft, getMiddayRefillRemaining, isBurstActive, isBurstBonusUsed, markMiddayRefillUsed, unmarkMiddayRefillUsed } from '../data/liveOps';
import { toFiniteTimestamp } from '../utils/timestampUtils';
import {
  convertFromSupabase,
  convertToSupabase,
  getMissingOptionalColumn,
  isMissingAscensionColumn,
  isMissingMonsterCounterColumn,
  isMissingDailyEssenceClaimColumn,
  isMissingCompanionColumn,
  isMissingLootboxColumn,
  isMissingDualXpColumn,
  omitColumn,
  omitAscensionColumn,
  omitMonsterCounters,
  omitDailyEssenceClaim,
  omitCompanion,
  omitDualXp,
  SERVER_MERGE_SELECT_COLUMNS,
  SERVER_MERGE_SELECT_COLUMNS_NO_LOOTBOX,
  LEGACY_SERVER_MERGE_SELECT_COLUMNS,
} from '../utils/supabaseUtils';
import {
  INVENTORY_CAPACITY, COMBAT_LOG_HISTORY_CAP,
  normalizeCharacter, buildPendingOpponent, hydratePendingOpponent,
  clearLocalData, saveLocalData, loadLocalData,
  coerceMonotonicProgress,
  SyncResult,
} from '../utils/persistenceUtils';
import {
  getEssenceYield,
  performFusion,
  performUpgrade,
} from '../utils/forgeUtils';
import {
  buyShopOffer as buyShopOfferUtil,
  consumeShopRerollCredit,
  getShopOfferPurchaseInfo,
  rerollShopOffers as rerollShopOffersUtil,
  type ShopOffer,
  type ShopPurchase,
} from '../utils/shopUtils';
import { canPurchaseBoost, purchaseBoost } from '../utils/idleBoostUtils';
import type { IdleBoostId } from '../config/idleBoostConfig';
import { completeRecoveryQuest, getConsecutiveLosses, getSecondWindEssence, recordRecovery, startRecoveryQuest } from '../utils/comebackUtils';
import { claimDailyLoginEssence } from '../utils/dailyEssenceUtils';
import { clampAscensionLevel, getAscensionEssenceMultiplier, isAscensionUnlocked } from '../utils/ascensionUtils';
import { getDailyResetKey } from '../utils/dailyReset';
import { markOfferPurchased, markRerollUsed, getLockedOffer, lockShopSlot, unlockShopSlot } from '../utils/shopStorage';
import {
  checkMedals,
  applyMedalReward,
  getDefaultMedalProgress,
} from '../utils/medalUtils';
import type { MedalDef, SpecialMedalContext } from '../utils/medalUtils';
import { incrementMonsterCounter, mergeMonsterCounters } from '../utils/bestiaryUtils';
import { usePushReminders, type PushSubscriptionUpdate } from '../hooks/usePushReminders';
import {
  getWeekendSurgeActiveEvents,
  isWeekendSurgePveFree,
  recordWeekendSurgePveKill,
} from '../utils/biomeSurge';
import { setTelemetryLevel, trackEvent, trackFightOutcome } from '../utils/telemetry';
import { getSeasonId } from '../utils/passMissionEvents';
import { recordMissionProgress } from '../utils/passMissionRewards';
import { useCrewState, type UseCrewResult } from '../hooks/useCrewState';
import { calculateCrewRewards, type CrewMember, type CrewReward } from '../utils/crewUtils';
import { applyAchievementReward } from '../utils/achievementUtils';
import { planAutoSalvage } from '../utils/inventoryFilter';
import { loadAutoSalvageState } from '../utils/inventoryAutopilotStorage';
import { buildFightOutcome, getCombatPerformance } from '../dualXP/combat';
import { mergeCharacterDualXp } from '../dualXP/characterState';
import { awardActiveFight, getDualXpCharacterState } from '../dualXP/store';

interface GameContextType {
  activeCharacter: Character | null;
  loading: boolean;
  dbAvailable: boolean;
  lastXpGain: number | null;
  lastLevelUp: { levelsGained: number; newLevel: number; hpGained: number } | null;
  login: (name: string) => Promise<string | null>;
  logout: () => Promise<void>;
  setCharacter: (char: Character) => void;
  updatePushSubscription: (update: PushSubscriptionUpdate) => Promise<void>;
  retryConnection: () => Promise<boolean>;
  useFight: (
    won: boolean,
    xpGained: number,
    opponentName: string,
    opponentId: string,
    options?: { consumeEnergy?: boolean; characterOverride?: Character; opponentLevel?: number; pveMonsterId?: string }
  ) => Promise<{ xpGained: number; leveledUp: boolean; levelsGained: number; newLevel: number } | null>;
  useBossFight: (
    won: boolean,
    xpGained: number,
    bossName: string,
    options?: { consumeEnergy?: boolean; characterOverride?: Character; bossHpLeft?: number; bossId?: BossId }
  ) => Promise<{ xpGained: number; leveledUp: boolean; levelsGained: number; newLevel: number } | null>;
  findOpponent: () => Promise<MatchmakingResult | null>;
  clearXpNotifications: () => void;
  allocateStatPoint: (stat: StatKey) => Promise<Character | null>;
  saveStatAllocations: (allocations: Partial<Record<StatKey, number>>) => Promise<Character | null>;
  saveEquipment: (char: Character) => Promise<Character | null>;
  rollLootbox: () => Promise<PixelItemAsset | null>;
  startMatchmaking: () => Promise<MatchmakingResult | null>;
  setAutoMode: (enabled: boolean) => Promise<Character | null>;
  setAscensionLevel: (level: number) => Promise<Character | null>;
  performRebirth: () => Promise<boolean>;
  deleteCharacter: () => Promise<boolean>;
  syncCharacterToBackend: (char: Character) => Promise<void>;
  essence: number;
  addEssence: (amount: number) => Promise<Character | null>;
  spendEssence: (amount: number) => Promise<Character | null>;
  salvageItems: (itemId: string) => Promise<Character | null>;
  salvageBatch: (itemIds: string[]) => Promise<Character | null>;
  fuseItems: (items: PixelItemAsset[]) => Promise<{ result: PixelItemAsset | null; updatedChar: Character | null }>;
  upgradeItem: (itemId: string) => Promise<Character | null>;
  buyShopOffer: (index: number) => Promise<ShopPurchase | null>;
  rerollShopOffers: () => Promise<ShopOffer[] | null>;
  lockShopOffer: (offer: ShopOffer) => void;
  unlockShopOffer: () => void;
  lockedShopOffer: ShopOffer | null;
  purchaseIdleBoost: (boostId: IdleBoostId) => Promise<Character | null>;
  lastUnlockedMedal: MedalDef | null;
  clearMedalNotification: () => void;
  pityCount: number;
  epicPityCount: number;
  commonStreak: number;
  pityTriggered: boolean;
  crew: UseCrewResult;
}

const GameContext = createContext<GameContextType | undefined>(undefined);

interface CrewRewardRow {
  essence?: number | null;
  achievement_cosmetics?: string[] | null;
}

async function grantCrewKillRewards(
  members: CrewMember[],
  killerId: string | undefined,
  reward: CrewReward,
): Promise<void> {
  for (const member of members) {
    if (!member.id || member.id === killerId) continue;
    try {
      const { data, error } = await supabase
        .from('characters')
        .select('*')
        .eq('id', member.id)
        .single();
      if (error) continue;
      const row = data as CrewRewardRow | null;
      const current = Number(row?.essence ?? 0);
      const essence = (Number.isFinite(current) ? current : 0) + reward.essencePerMember;
      const cosmetics = Array.isArray(row?.achievement_cosmetics)
        ? [...row.achievement_cosmetics]
        : [];
      if (!cosmetics.includes(reward.bannerId)) cosmetics.push(reward.bannerId);
      const { error: updateError } = await supabase
        .from('characters')
        .update({ essence, achievement_cosmetics: cosmetics })
        .eq('id', member.id);
      if (updateError) {
        await supabase.from('characters').update({ essence }).eq('id', member.id);
      }
    } catch {
      continue;
    }
  }
}

export const GameProvider = ({ children }: { children: ReactNode }) => {
  const [activeCharacter, setActiveCharacter] = useState<Character | null>(null);
  const [loading, setLoading] = useState(true);
  const [dbAvailable, setDbAvailable] = useState(true);
  const [lastXpGain, setLastXpGain] = useState<number | null>(null);
  const [lastLevelUp, setLastLevelUp] = useState<{ levelsGained: number; newLevel: number; hpGained: number } | null>(null);
  const [lastUnlockedMedal, setLastUnlockedMedal] = useState<MedalDef | null>(null);
  const [lootboxPityCount, setLootboxPityCount] = useState(0);
  const [lootboxEpicPityCount, setLootboxEpicPityCount] = useState(0);
  const [lootboxCommonStreak, setLootboxCommonStreak] = useState(0);
  const [lastPityTriggered, setLastPityTriggered] = useState(false);
  const [lockedShopOffer, setLockedShopOffer] = useState<ShopOffer | null>(null);
  const isOnline = useOnlineStatus();
  const notificationContext = useContext(NotificationContext);
  usePushReminders(activeCharacter, getWeekendSurgeActiveEvents());
  const initiatedMatchmakingRef = useRef(false);
  const charRef = useRef<Character | null>(null)
  // Timestamp of the last foreground transition — wake-up grace window for
  // network calls (Android reconnects the radio a beat after unlock).
  const lastVisibleAtRef = useRef(Date.now())
  useEffect(() => {
    const h = () => {
      if (document.visibilityState === 'visible') lastVisibleAtRef.current = Date.now()
    }
    document.addEventListener('visibilitychange', h)
    return () => document.removeEventListener('visibilitychange', h)
  }, []);
  const persistCharacter = useCallback((character: Character) => {
    // Monotonic progress guard: async writers (medal checks resolving late,
    // stale merges) may carry snapshots with LOWER level/experience than the
    // current state. Persisting them regressed progression and replayed the
    // level-up FX on every kill. The higher-experience side wins as a block.
    const current = charRef.current;
    const guarded = coerceMonotonicProgress(character, current);
    const normalized = normalizeCharacter(guarded);
    // Single choke point for every level change (PvP, boss, idle, offline
    // merge): the monotonic guard already dropped stale snapshots, so any
    // remaining increase is a real level-up worth one telemetry row (#1230).
    if (current && normalized.level > current.level) {
      trackEvent('level_up', { from: current.level, to: normalized.level });
    }
    setTelemetryLevel(normalized.level);
    charRef.current = normalized;
    setActiveCharacter(normalized);
    saveLocalData(normalized);
    return normalized;
  }, []);

  // Keep the in-memory pity counters in sync with the loaded character so they
  // survive page reloads (was previously session-only React state — bug #690).
  // Epic pity falls back to localStorage when the optional server field is absent.
  useEffect(() => {
    setLootboxPityCount(activeCharacter?.lootboxPityCount ?? 0);
    const stored = activeCharacter?.id ? loadEpicPityState(activeCharacter.id) : null;
    setLootboxEpicPityCount(activeCharacter?.lootboxEpicPityCount ?? stored?.epicPityCount ?? 0);
    setLootboxCommonStreak(activeCharacter?.lootboxCommonStreak ?? stored?.commonStreak ?? 0);
  }, [activeCharacter]);

  useEffect(() => {
    const charId = activeCharacter?.id ?? activeCharacter?.seed;
    setLockedShopOffer(charId ? getLockedOffer(charId) : null);
  }, [activeCharacter]);

  // DB error handler
  const handleDbError = useCallback((error: any, context: string) => {
     console.error(`DB error (${context}):`, error);
    setDbAvailable(false);
  }, []);

  const addEssence = useCallback(async (amount: number): Promise<Character | null> => {
    const current = charRef.current ?? activeCharacter;
    if (!current?.id) return null;
    if (amount <= 0) return null;

    const newEssence = (current.essence ?? 0) + amount;
    const updatedChar = normalizeCharacter({
      ...current,
      essence: newEssence,
    });

    try {
      await supabase
        .from('characters')
        .update({ essence: newEssence })
        .eq('id', current.id);
      persistCharacter(updatedChar);
      return updatedChar;
    } catch (error) {
      handleDbError(error, 'add-essence');
      throw new Error('Connection error - essence not saved.');
    }
  }, [activeCharacter, handleDbError, persistCharacter]);

  const awardDailyContracts = useCallback(async (
    update: DailyChallengeUpdate,
  ): Promise<void> => {
    for (const id of update.completedContracts) {
      const reward = getContractEssenceReward(id);
      if (reward <= 0) continue;
      try {
        await addEssence(reward);
      } catch {
        continue;
      }
      notificationContext?.notify(
        `+${reward} essence — Contrat ${getDailyContract(id)?.label ?? id}`,
        'success',
        2500,
      );
    }
  }, [addEssence, notificationContext]);

  // Sync character with Supabase
  const syncCharacterWithSupabase = useCallback(async (character: Character): Promise<SyncResult> => {
    if (!character.id) return { status: 'missing' };

    try {
      const { data, error } = await supabase
        .from('characters')
        .select('*')
        .eq('id', character.id)
        .single();

      if (error || !data) {
        if (error?.code === 'PGRST116') { // Not found
          return { status: 'missing' };
        }
        throw error;
      }

      const supabaseData = convertFromSupabase(data);
      setDbAvailable(true);
      return {
        status: 'ok',
        character: {
          ...supabaseData,
          id: character.id
        }
      };
    } catch (error) {
      handleDbError(error, 'sync');
      return { status: 'error' };
    }
  }, [handleDbError]);

  const hasMedalChanges = (before: Character, after: Character): boolean => {
    return after.medalInventoryBonus !== before.medalInventoryBonus
      || after.medalXpBonus !== before.medalXpBonus
      || after.medalTitle !== before.medalTitle
      || after.medalAura !== before.medalAura
  }

  // ─── Debounced sync ─────────────────────────────────────────────────────
  // 60 s instead of 30 s: each flush is a SELECT + UPDATE pair, and every
  // PostgREST request is one Supabase API-gateway log line (Logs Ingest quota,
  // 1 GB on Free). Page-hide/logout still flush immediately, and the next idle
  // merge reconciles anything written server-side in the meantime.
  const DEBOUNCE_SYNC_MS = 60_000
  const pendingSyncCharRef = useRef<Character | null>(null)
  const syncToBackendTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Cross-source guard shared by flushSyncToBackend and logout-flush:
  // level+experience must come from the SAME side (max() independently
  // creates incoherent pairs that replay burst level-ups every kill).
  const mergeWithServerProgress = useCallback((local: Character, freshRow: any): Character => {
    const localExp = local.experience ?? 0
    const serverExp = freshRow?.experience ?? 0
    const xpSource = serverExp > localExp
      ? {
          experience: serverExp,
          level: freshRow.level ?? local.level,
          hp: Math.max(local.hp ?? 0, freshRow.hp ?? 0),
          maxHp: Math.max(local.maxHp ?? 0, freshRow.max_hp ?? 0),
        }
      : {
          experience: localExp,
          level: local.level ?? 1,
          hp: local.hp ?? 0,
          maxHp: local.maxHp ?? 0,
        }
    const pickBoss = (a: any, b: any): any => {
      if (!a) return b;
      if (!b) return a;
      if ((a.totalKills ?? 0) !== (b.totalKills ?? 0)) return (a.totalKills ?? 0) > (b.totalKills ?? 0) ? a : b;
      return (a.bossHp ?? 0) < (b.bossHp ?? 0) ? a : b;
    };
    const serverBossRaw: any = freshRow?.boss_progress;
    const serverIsMap = serverBossRaw && !serverBossRaw.bossId && typeof serverBossRaw === 'object';
    const serverBossMap: any = serverIsMap ? serverBossRaw : (serverBossRaw?.bossId ? { [serverBossRaw.bossId]: serverBossRaw } : {});
    const localAny: any = local as any;
    const localBossMap: any = { ...(localAny.bossProgresses ?? {}) };
    if (localAny.bossProgress?.bossId) localBossMap[localAny.bossProgress.bossId] = localBossMap[localAny.bossProgress.bossId] ?? localAny.bossProgress;
    if (localAny.abyssalBossProgress?.bossId) localBossMap[localAny.abyssalBossProgress.bossId] = localBossMap[localAny.abyssalBossProgress.bossId] ?? localAny.abyssalBossProgress;
    const bossIds = new Set<string>([...Object.keys(localBossMap), ...Object.keys(serverBossMap)]);
    const mergedProgresses: any = { ...localBossMap };
    for (const bossId of bossIds) {
      const merged = pickBoss(localBossMap[bossId], serverBossMap[bossId]);
      if (merged) mergedProgresses[bossId] = merged;
    }
    const mergedVoid = mergedProgresses.void_titan;
    const mergedAbyss = mergedProgresses.abyssal_monarch;
    const serverLastLootRoll = typeof freshRow?.last_loot_roll === 'number' ? freshRow.last_loot_roll : 0;
    const localLastLootRoll = local.lastLootRoll ?? 0;
    const takeServerLootbox = serverLastLootRoll > localLastLootRoll;
    return normalizeCharacter({
      ...local,
      ...xpSource,
      idleStreak: Math.max(local.idleStreak ?? 0, freshRow?.idle_streak ?? 0),
      idleMaxStreak: Math.max(local.idleMaxStreak ?? 0, freshRow?.idle_max_streak ?? 0),
      idleTotalKills: Math.max(local.idleTotalKills ?? 0, freshRow?.idle_total_kills ?? 0),
      idleTotalXp: Math.max(local.idleTotalXp ?? 0, freshRow?.idle_total_xp ?? 0),
      activeXp: Math.max(local.activeXp ?? 0, freshRow?.active_xp ?? 0),
      essence: Math.max(local.essence ?? 0, freshRow?.essence ?? 0),
      lastDailyEssenceClaim:
        freshRow?.last_daily_essence_claim ?? local.lastDailyEssenceClaim,
      statPoints: Math.max(local.statPoints ?? 0, freshRow?.stat_points ?? 0),
      monsterKills: mergeMonsterCounters(local.monsterKills, freshRow?.monster_kills),
      monsterEncounters: mergeMonsterCounters(local.monsterEncounters, freshRow?.monster_encounters),
      companion: mergeCompanionState(local.companion, freshRow?.companion) ?? local.companion,
      lastLootRoll: takeServerLootbox ? serverLastLootRoll : localLastLootRoll,
      lootboxStreak: takeServerLootbox
        ? (typeof freshRow?.lootbox_streak === 'number' ? freshRow.lootbox_streak : (local.lootboxStreak ?? 0))
        : (local.lootboxStreak ?? 0),
      bossProgress: mergedVoid ?? (local as any).bossProgress ?? undefined,
      bossProgresses: Object.keys(mergedProgresses).length > 0 ? mergedProgresses : undefined,
      abyssalBossProgress: mergedAbyss ?? (local as any).abyssalBossProgress ?? undefined,
      ...(() => {
        const localCompanion = (local as any).companion
        const serverCompanion = freshRow?.companion ?? undefined
        if (localCompanion !== undefined) return { companion: localCompanion }
        if (serverCompanion !== undefined) return { companion: serverCompanion }
        return {}
      })(),
    } as any)
  }, [])

  const fetchServerProgress = useCallback(async (characterId: string) => {
    const query = (columns: string) => supabase
      .from('characters')
      .select(columns)
      .eq('id', characterId)
      .single()
    const { data, error } = await query(SERVER_MERGE_SELECT_COLUMNS)
    if (error && (error.code === '42703' || isMissingMonsterCounterColumn(error) || isMissingCompanionColumn(error) || isMissingLootboxColumn(error) || isMissingDailyEssenceClaimColumn(error))) {
      const fallback = await query(SERVER_MERGE_SELECT_COLUMNS_NO_LOOTBOX)
      if (fallback.error && (fallback.error.code === '42703' || isMissingMonsterCounterColumn(fallback.error) || isMissingCompanionColumn(fallback.error) || isMissingDailyEssenceClaimColumn(fallback.error))) {
        const legacy = await query(LEGACY_SERVER_MERGE_SELECT_COLUMNS)
        return legacy.data
      }
      return fallback.data
    }
    return data
  }, [])

  const writeServerProgress = useCallback(async (
    characterId: string,
    payload: Partial<CharacterRow>,
  ) => {
    const write = (body: Partial<CharacterRow>) => supabase
      .from('characters')
      .update(body)
      .eq('id', characterId)
    let body: Partial<CharacterRow> = { ...payload }
    for (let i = 0; i < 4; i++) {
      const result = await write(body)
      if (!result.error) return result
      let next = body
      if (isMissingMonsterCounterColumn(result.error)) next = omitMonsterCounters(next)
      if (isMissingDailyEssenceClaimColumn(result.error)) next = omitDailyEssenceClaim(next)
      if (isMissingCompanionColumn(result.error)) next = omitCompanion(next)
      if (isMissingDualXpColumn(result.error)) next = omitDualXp(next)
      if (isMissingAscensionColumn(result.error)) next = omitAscensionColumn(next)
      const optionalColumn = getMissingOptionalColumn(result.error)
      if (optionalColumn) next = omitColumn(next, optionalColumn)
      if (next === body) return result
      body = next
    }
    return write(body)
  }, [])

  const flushSyncToBackend = useCallback(async () => {
    const toSync = pendingSyncCharRef.current
    pendingSyncCharRef.current = null
    syncToBackendTimeoutRef.current = null
    if (!toSync?.id) return
    const characterId = toSync.id

    const attempt = async (retriesLeft: number): Promise<void> => {
      try {
        // Cross-source guard: the idle cron may have granted XP/essence server-side
        // while this stale local snapshot sat in the queue. Never let a debounced
        // flush DOWNGRADE progress fields — take the max per field before writing.
        const fresh = await fetchServerProgress(characterId)
        const merged = fresh ? mergeWithServerProgress(toSync, fresh) : toSync
        const dualXp = getDualXpCharacterState(characterId)
        const { error } = await writeServerProgress(
          characterId,
          convertToSupabase(dualXp ? { ...merged, dualXp } : merged),
        )
        if (error) throw error
      } catch (error: any) {
        // Wake-up grace: timers resumed right after unlock can fire while the
        // radio is still reconnecting — replay once before flagging offline.
        const justWoke = Date.now() - lastVisibleAtRef.current < 5000
        if (retriesLeft > 0 && justWoke && document.visibilityState === 'visible') {
          setTimeout(() => { void attempt(retriesLeft - 1) }, 2500)
          return
        }
        handleDbError(error, 'sync-character')
      }
    }

    await attempt(1)
  }, [handleDbError, mergeWithServerProgress, fetchServerProgress, writeServerProgress])

  const syncCharacterToBackend = useCallback(async (char: Character) => {
    if (!char.id) return
    pendingSyncCharRef.current = char
    if (syncToBackendTimeoutRef.current === null) {
      syncToBackendTimeoutRef.current = setTimeout(() => {
        flushSyncToBackend()
      }, DEBOUNCE_SYNC_MS)
    }
  }, [flushSyncToBackend])

  // Flush pending sync when page is hidden (navigating away, closing tab)
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushSyncToBackend()
      }
    }
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility)
      if (syncToBackendTimeoutRef.current !== null) {
        clearTimeout(syncToBackendTimeoutRef.current)
      }
    }
  }, [flushSyncToBackend])

  const applyDailyLoginBonus = useCallback((char: Character): Character => {
    if (toFiniteTimestamp(char.lastActive) <= 0) return char;
    const now = Date.now();
    const amount = claimDailyLoginEssence(
      char.id ?? char.seed,
      now,
      GAME_RULES.ECONOMY.DAILY_LOGIN_ESSENCE,
      char.lastDailyEssenceClaim,
    );
    if (amount <= 0) return char;
    return normalizeCharacter({
      ...char,
      essence: (char.essence ?? 0) + amount,
      ...(char.lastDailyEssenceClaim !== undefined
        ? { lastDailyEssenceClaim: getDailyResetKey(now) }
        : {}),
    });
  }, []);

  // Load character on mount
  useEffect(() => {
  const loadCharacter = async () => {
      const localChar = loadLocalData();
      if (!localChar) {
        setLoading(false);
        return;
      }

      if (!localChar.id) {
        clearLocalData();
        setLoading(false);
        return;
      }

      if (!isOnline) {
        setActiveCharacter(repairLuckOverflow(normalizeCharacter(localChar)));
        setDbAvailable(false);
        setLoading(false);
        return;
      }

      const syncResult = await syncCharacterWithSupabase(localChar);
      if (syncResult.status === 'ok') {
        const serverChar = syncResult.character;
        const hasMoreXp = (localChar.experience ?? 0) > (serverChar.experience ?? 0);
        const bestChar = hasMoreXp ? localChar : serverChar;
        const pickBossProgress = (a: any, b: any): any => {
          if (!a) return b;
          if (!b) return a;
          if ((a.totalKills ?? 0) !== (b.totalKills ?? 0)) return (a.totalKills ?? 0) > (b.totalKills ?? 0) ? a : b;
          if ((a.bossHp ?? 0) !== (b.bossHp ?? 0)) return (a.bossHp ?? 0) < (b.bossHp ?? 0) ? a : b;
          return (a.lastAttackReset ?? 0) > (b.lastAttackReset ?? 0) ? a : b;
        };
        const anyBest: any = bestChar as any;
        const anyLocal: any = localChar as any;
        const anyServer: any = serverChar as any;
        const allBossIds = new Set<string>([
          ...Object.keys(anyLocal.bossProgresses ?? {}),
          ...Object.keys(anyServer.bossProgresses ?? {}),
          ...(anyLocal.bossProgress?.bossId ? [anyLocal.bossProgress.bossId] : []),
          ...(anyServer.bossProgress?.bossId ? [anyServer.bossProgress.bossId] : []),
          ...(anyLocal.abyssalBossProgress?.bossId ? [anyLocal.abyssalBossProgress.bossId] : []),
          ...(anyServer.abyssalBossProgress?.bossId ? [anyServer.abyssalBossProgress.bossId] : []),
        ]);
        const mergedProgresses: any = {};
        for (const bossId of allBossIds) {
          const merged = pickBossProgress(
            (anyLocal.bossProgresses ?? {})[bossId] ?? (bossId === 'void_titan' ? anyLocal.bossProgress : bossId === 'abyssal_monarch' ? anyLocal.abyssalBossProgress : undefined),
            (anyServer.bossProgresses ?? {})[bossId] ?? (bossId === 'void_titan' ? anyServer.bossProgress : bossId === 'abyssal_monarch' ? anyServer.abyssalBossProgress : undefined),
          );
          if (merged) mergedProgresses[bossId] = merged;
        }
        const mergedVoid = mergedProgresses.void_titan;
        const mergedAbyss = mergedProgresses.abyssal_monarch;
        const mergedChar: Character = {
          ...bestChar,
          bossProgress: mergedVoid ?? anyBest.bossProgress ?? anyLocal.bossProgress ?? undefined,
          bossProgresses: Object.keys(mergedProgresses).length > 0 ? mergedProgresses : undefined,
          abyssalBossProgress: mergedAbyss ?? anyBest.abyssalBossProgress ?? anyLocal.abyssalBossProgress ?? undefined,
          monsterKills: mergeMonsterCounters(anyLocal.monsterKills, anyServer.monsterKills),
          monsterEncounters: mergeMonsterCounters(anyLocal.monsterEncounters, anyServer.monsterEncounters),
          dualXp: mergeCharacterDualXp(anyLocal.dualXp, anyServer.dualXp),
        } as any;
        const normalized = normalizeCharacter(mergedChar);
        const withDailyBonus = applyDailyLoginBonus(normalized);
        const repaired = repairLuckOverflow(withDailyBonus);
        persistCharacter(repaired);
        setDbAvailable(true);
        // If local had more XP, sync it back to Supabase
        if (hasMoreXp || withDailyBonus !== normalized || repaired !== withDailyBonus) {
          syncCharacterToBackend(repaired);
        }
      } else if (syncResult.status === 'error') {
        setActiveCharacter(repairLuckOverflow(normalizeCharacter(localChar)));
        setDbAvailable(false);
      } else {
        // Status is 'missing' - character has been deleted on server
        clearLocalData();
        setActiveCharacter(null);
        setDbAvailable(true);
      }

      setLoading(false);
    };

    loadCharacter();
  }, [isOnline, persistCharacter, syncCharacterWithSupabase, syncCharacterToBackend, applyDailyLoginBonus]);


  // Characters are now reset centrally via GitHub Actions every 24h.
  // The frontend syncs the state on mount/login.

  // Login function
  const login = useCallback(async (name: string): Promise<string | null> => {
    try {
      const { data, error } = await supabase
        .from('characters')
        .select('*')
        .eq('name', name)
        .single();

      if (error) {
        if (error.code === 'PGRST116') { // Not found
          return "Fighter not found!";
        }
        throw error;
      }

      if (!data) {
        return "Fighter not found!";
      }

      const fullChar = normalizeCharacter({
        ...convertFromSupabase(data),
        id: data.id
      });
      const dailyEssence = claimDailyLoginEssence(
        fullChar.id ?? fullChar.seed,
        Date.now(),
        GAME_RULES.ECONOMY.DAILY_LOGIN_ESSENCE,
        fullChar.lastDailyEssenceClaim,
      );
      const loadedChar = dailyEssence > 0
        ? normalizeCharacter({
            ...fullChar,
            essence: (fullChar.essence ?? 0) + dailyEssence,
            ...(fullChar.lastDailyEssenceClaim !== undefined
              ? { lastDailyEssenceClaim: getDailyResetKey(Date.now()) }
              : {}),
          })
        : fullChar;

      const repairedChar = repairLuckOverflow(loadedChar);
      persistCharacter(repairedChar);
      if (dailyEssence > 0 || repairedChar !== loadedChar) syncCharacterToBackend(repairedChar);
      setDbAvailable(true);
      return null;
    } catch (error) {
      handleDbError(error, 'login');
      return "Connection error - please check your internet connection and try again";
    }
  }, [handleDbError, persistCharacter, syncCharacterToBackend]);

  // Logout function — flush le sync debounced (médailles/idle) avant de clear, sinon l'XP reste à 0 au prochain login
  const logout = useCallback(async () => {
    const toFlush = pendingSyncCharRef.current;
    if (toFlush?.id) {
      pendingSyncCharRef.current = null;
      if (syncToBackendTimeoutRef.current !== null) {
        clearTimeout(syncToBackendTimeoutRef.current);
        syncToBackendTimeoutRef.current = null;
      }
      try {
        // Same cross-source guard as flushSyncToBackend: never downgrade
        // server-side idle/cron gains with a stale snapshot at logout.
        const fresh = await fetchServerProgress(toFlush.id);
        const merged = fresh ? mergeWithServerProgress(toFlush, fresh) : toFlush;
        const dualXp = getDualXpCharacterState(toFlush.id);
        const { error } = await writeServerProgress(
          toFlush.id,
          convertToSupabase(dualXp ? { ...merged, dualXp } : merged),
        );
        if (error) handleDbError(error, 'logout-flush');
      } catch (e) {
        handleDbError(e, 'logout-flush');
      }
    }
    // Reset the progress-guard reference too: a NEW character created after
    // logout must never be coerced toward the previous one's level (#793 lesson).
    charRef.current = null;
    setActiveCharacter(null);
    clearLocalData();
  }, [handleDbError, mergeWithServerProgress, fetchServerProgress, writeServerProgress]);

  // Set character function
  const setCharacter = useCallback((char: Character) => {
    persistCharacter(char);
  }, [persistCharacter]);

  const crew = useCrewState({ activeCharacter, setCharacter, syncCharacterToBackend });

  // Update push subscription (opt-in/opt-out) and persist it
  const updatePushSubscription = useCallback(async (update: PushSubscriptionUpdate) => {
    if (!activeCharacter?.id) return;
    const updatedChar = normalizeCharacter({
      ...activeCharacter,
      pushEndpoint: update.push_endpoint ?? null,
      pushKeys: update.push_keys ?? null,
      pushSubscribed: update.push_subscribed,
    });
    persistCharacter(updatedChar);
    try {
      const { error } = await supabase
        .from('characters')
        .update(convertToSupabase(updatedChar, ['push_endpoint', 'push_keys', 'push_subscribed']))
        .eq('id', updatedChar.id);
      if (error) throw error;
    } catch (error) {
      handleDbError(error, 'push-subscription');
    }
  }, [activeCharacter, handleDbError, persistCharacter]);

  // Clear XP notifications
  const clearXpNotifications = useCallback(() => {
    setLastXpGain(null);
    setLastLevelUp(null);
  }, []);

  // Clear medal notification
  const clearMedalNotification = useCallback(() => {
    setLastUnlockedMedal(null);
  }, []);

  const retryConnection = useCallback(async (): Promise<boolean> => {
    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setDbAvailable(false);
        return false;
      }
      // Check Supabase connection by fetching server time
      const { error } = await supabase
        .from('server_time')
        .select('timestamp')
        .limit(1);
      
      if (error) throw error;
      
      setDbAvailable(true);
      return true;
    } catch (error) {
      console.error('Supabase retry failed:', error);
      setDbAvailable(false);
      return false;
    }
  }, []);

  // Non-blocking medal/achievement check.
  // Fires after a game action (fight, lootbox, forge) to check and apply medal unlocks.
  // Returns the updated character (with medal progress/rewards applied) or the original
  // character if the check fails — the main action must never be blocked by medal logic.
  const checkAndApplyMedals = useCallback(async (
    character: Character,
    extraContext?: SpecialMedalContext,
  ): Promise<Character> => {
    try {
      const currentProgress = character.medalProgress ?? getDefaultMedalProgress();
      const result = checkMedals(character, currentProgress, ITEM_ASSETS, extraContext);

      if (result.newlyUnlocked.length > 0) {
        let updatedChar: Character = { ...character, medalProgress: result.progress };
        for (const medal of result.newlyUnlocked) {
          updatedChar = applyMedalReward(updatedChar, medal.reward);
          setLastUnlockedMedal(medal);
        }
        return normalizeCharacter(updatedChar);
      }

      // Update progress even without new unlocks
      return { ...character, medalProgress: result.progress };
    } catch (error) {
      console.warn('Medal check failed (non-blocking):', error);
      return character;
    }
  }, []);

  const appendIncomingFightHistory = useCallback(async (
    targetCharacterId: string,
    entry: IncomingFightHistory,
    rewards?: { xp: number; essence: number }
  ) => {
    try {
      const { data, error } = await supabase
        .from('characters')
        .select('incoming_fight_history, essence, experience, level, stat_points, max_hp, hp, vitality')
        .eq('id', targetCharacterId)
        .single();

      if (error || !data) return;

      const existing = Array.isArray(data.incoming_fight_history) ? data.incoming_fight_history : [];
      const nextHistory = [entry, ...existing].slice(0, COMBAT_LOG_HISTORY_CAP);

      const updatePayload: Record<string, unknown> = { incoming_fight_history: nextHistory };

      if (rewards && (rewards.xp > 0 || rewards.essence > 0)) {
        const currentEssence = Number(data.essence ?? 0);
        const currentXp = Number(data.experience ?? 0);
        const currentLevel = Number(data.level ?? 1);
        const currentStatPoints = Number(data.stat_points ?? 0);
        const currentMaxHp = Number(data.max_hp ?? 0);
        const currentHp = Number(data.hp ?? 0);
        const vitality = Number(data.vitality ?? 1);

        const nextXp = currentXp + Math.max(0, Math.floor(rewards.xp));
        let nextLevel = currentLevel;
        let nextStatPoints = currentStatPoints;

        while (nextLevel < getMaxLevel()) {
          const xpNeeded = getTotalXpForLevel(nextLevel + 1);
          if (nextXp >= xpNeeded) {
            nextLevel++;
            nextStatPoints += GAME_RULES.STATS.POINTS_PER_LEVEL;
          } else {
            break;
          }
        }

        const levelsGained = nextLevel - currentLevel;
        const nextMaxHp = levelsGained > 0
          ? getHpForVitality(vitality, nextLevel)
          : currentMaxHp;
        const nextHp = levelsGained > 0
          ? Math.min(nextMaxHp, currentHp + Math.max(0, nextMaxHp - currentMaxHp))
          : currentHp;

        updatePayload.essence = currentEssence + Math.max(0, Math.floor(rewards.essence));
        updatePayload.experience = nextXp;
        updatePayload.level = nextLevel;
        updatePayload.stat_points = nextStatPoints;
        if (levelsGained > 0) {
          updatePayload.max_hp = nextMaxHp;
          updatePayload.hp = nextHp;
        }
      }

      await supabase
        .from('characters')
        .update(updatePayload)
        .eq('id', targetCharacterId);
    } catch (error) {
      console.warn('Failed to append incoming fight history:', error);
    }
  }, []);

  const useFight = useCallback(async (
    won: boolean,
    xpGained: number,
    opponentName: string,
    opponentId: string,
    options?: { consumeEnergy?: boolean; characterOverride?: Character; opponentLevel?: number; pveMonsterId?: string }
  ): Promise<{ xpGained: number; leveledUp: boolean; levelsGained: number; newLevel: number } | null> => {
    const pveMonsterId = options?.pveMonsterId;
    const isFieldOpsFight = !!pveMonsterId;
    // Prefer charRef.current (always forced by every persistCharacter) over the
    // React state: a stale activeCharacter here would let a PvP fight write a
    // level/experience pair WITHOUT the latest idle ticks to Supabase — the
    // server idle-processor then computes its gains from that stale row and the
    // offline merge ends up combining a server level with the fresher local XP
    // (burst level-ups in the idle view, see useIdleCombat offline merge).
    const baseCharacter = options?.characterOverride ?? charRef.current ?? activeCharacter;
    if (!baseCharacter?.id) return null;

    // Process XP gain and level up (active XP lifetime tracké pour la
    // contribution actif/idle et la synergie idle, cf. xpUtils.gainActiveXp)
    const xpResult = gainActiveXp(baseCharacter, xpGained);

    // Prepare history entry
    const historyEntry = {
      date: Date.now(),
      won,
      opponentName,
      xpGained,
    };

    // Maintain a max of 20 history entries
    const existingHistory = baseCharacter.fightHistory || [];
    const newHistory = [historyEntry, ...existingHistory].slice(0, 20);

    // Track daily opponents
    const existingFoughtToday = baseCharacter.foughtToday || [];
    const newFoughtToday = Array.from(new Set([...existingFoughtToday, opponentId])).filter(id => id);

    const pointsGained = xpResult.levelsGained * GAME_RULES.STATS.POINTS_PER_LEVEL;
    const existingPoints = baseCharacter.statPoints || 0;
    const weekendSurgePveFree = isFieldOpsFight && isWeekendSurgePveFree();
    const shouldConsumeEnergy =
      !weekendSurgePveFree && (options?.consumeEnergy ?? !baseCharacter.pendingFight);
    const consecutiveLosses = getConsecutiveLosses(newHistory);
    const secondWindEssence = isFieldOpsFight ? 0 : getSecondWindEssence(consecutiveLosses, won);
    const comebackKey = baseCharacter.id ?? baseCharacter.seed;
    if (!isFieldOpsFight && !won && consecutiveLosses >= GAME_RULES.COMEBACK.RECOVERY_QUEST_TRIGGER_LOSSES) {
      startRecoveryQuest(comebackKey, consecutiveLosses);
    }
    const recoveryReward = !isFieldOpsFight && won ? completeRecoveryQuest(comebackKey, true) : null;
    if (recoveryReward) recordRecovery(baseCharacter);
    const comebackEssence = secondWindEssence + (recoveryReward?.essence ?? 0);

    // Active win essence faucet: shared by PvP and PvE victories and scaled on
    // the player's level (#1318). Field Ops wins are active PvE wins, so they
    // use the same faucet — #1502's "zero essence" default was superseded by
    // the campaign #1318 payout shipped afterwards.
    const ascensionEssenceMultiplier = isFieldOpsFight
      ? getAscensionEssenceMultiplier(baseCharacter.ascensionLevel)
      : 1;
    const activeWinEssence = won
      ? Math.round(getActiveWinEssence(true, baseCharacter.level) * ascensionEssenceMultiplier * 100) / 100
      : 0;

    // Rewards are stored on the newest entry so the arena feed can show what
    // the attack actually paid out (not just the outcome).
    const historyWithRewards = [
      { ...historyEntry, essenceGained: comebackEssence + activeWinEssence },
      ...existingHistory,
    ].slice(0, 20);

    const monsterEncounters = isFieldOpsFight
      ? incrementMonsterCounter(baseCharacter.monsterEncounters, pveMonsterId)
      : baseCharacter.monsterEncounters;
    const monsterKills = isFieldOpsFight && won
      ? incrementMonsterCounter(baseCharacter.monsterKills, pveMonsterId)
      : baseCharacter.monsterKills;

    let updatedChar: Character = normalizeCharacter({
      ...xpResult.updatedCharacter,
      essence: (xpResult.updatedCharacter.essence ?? baseCharacter.essence ?? 0) + comebackEssence + activeWinEssence,
      fightsLeft: isFieldOpsFight
        ? (baseCharacter.fightsLeft ?? GAME_RULES.COMBAT.MAX_DAILY_FIGHTS)
        : Math.max(0, (baseCharacter.fightsLeft || 0) - (shouldConsumeEnergy ? 1 : 0)),
      pveFightsLeft: isFieldOpsFight
        ? (weekendSurgePveFree
            ? baseCharacter.pveFightsLeft
            : Math.max(0, (baseCharacter.pveFightsLeft ?? GAME_RULES.COMBAT.MAX_DAILY_PVE_FIGHTS) - 1))
        : baseCharacter.pveFightsLeft,
      monsterEncounters,
      monsterKills,
      wins: won ? (baseCharacter.wins || 0) + 1 : (baseCharacter.wins || 0),
      losses: won ? (baseCharacter.losses || 0) : (baseCharacter.losses || 0) + 1,
      fightHistory: historyWithRewards,
      foughtToday: newFoughtToday,
      statPoints: existingPoints + pointsGained,
      // Full heal after every PvP fight (documented design): nothing else
      // heals, so without this wounds accumulate forever and fights end in
      // 1-round KOs against already-weakened characters.
      hp: xpResult.updatedCharacter.maxHp ?? baseCharacter.maxHp ?? baseCharacter.hp,
      pendingFight: undefined
    });

    // Auto-allocate stat points in auto-mode (skip UI overlay fragility)
    if (updatedChar.autoMode && (updatedChar.statPoints || 0) > 0) {
      updatedChar = normalizeCharacter(
        autoAllocateStatPoints(updatedChar, updatedChar.statPoints || 0)
      );
    }

      try {
        const fightPayload: Partial<CharacterRow> = {
          fights_left: updatedChar.fightsLeft,
          level: updatedChar.level,
          experience: updatedChar.experience,
          active_xp: updatedChar.activeXp,
          wins: updatedChar.wins,
          losses: updatedChar.losses,
          fight_history: updatedChar.fightHistory,
          fought_today: updatedChar.foughtToday,
          essence: updatedChar.essence,
          stat_points: updatedChar.statPoints,
          strength: updatedChar.strength,
          vitality: updatedChar.vitality,
          dexterity: updatedChar.dexterity,
          luck: updatedChar.luck,
          intelligence: updatedChar.intelligence,
          focus: updatedChar.focus,
          hp: updatedChar.hp,
          max_hp: updatedChar.maxHp,
          pending_fight: null
        };
        if (isFieldOpsFight) {
          fightPayload.pve_fights_left = updatedChar.pveFightsLeft;
          fightPayload.monster_encounters = updatedChar.monsterEncounters;
          fightPayload.monster_kills = updatedChar.monsterKills;
        }
        const { error } = await writeServerProgress(baseCharacter.id!, fightPayload);

        if (error) throw error;

        persistCharacter(updatedChar);
        trackFightOutcome(won, updatedChar.level, consecutiveLosses);
        if (isFieldOpsFight) recordWeekendSurgePveKill(won);
        const ascensionLevel = baseCharacter.ascensionLevel ?? 0;
        if (isFieldOpsFight && won && ascensionLevel > 0) {
          trackEvent('ascension_bested', { ascension: ascensionLevel, boss: false });
        }
        initiatedMatchmakingRef.current = false;
        // Clear stale debounced sync (old 0xp) that would overwrite fresh XP on next flush/logout
        pendingSyncCharRef.current = null;
        if (syncToBackendTimeoutRef.current !== null) {
          clearTimeout(syncToBackendTimeoutRef.current);
          syncToBackendTimeoutRef.current = null;
        }

       // Non-blocking medal/achievement check after PvP fight
      checkAndApplyMedals(updatedChar, {}).then(charWithMedals => {
        persistCharacter(charWithMedals);
        if (hasMedalChanges(updatedChar, charWithMedals)) {
          syncCharacterToBackend(charWithMedals).catch(() => {});
        }
      }).catch(() => {});

      if (!isFieldOpsFight && opponentId && opponentId !== baseCharacter.id) {
        const defenderWon = !won;
        const attackerLevel = baseCharacter.level ?? 1;
        const defenseXp = defenderWon
          ? Math.min(
              GAME_RULES.PVP_DEFENSE.MAX_WIN_XP,
              GAME_RULES.PVP_DEFENSE.WIN_XP_BASE + Math.floor(attackerLevel * GAME_RULES.PVP_DEFENSE.WIN_XP_PER_ATTACKER_LEVEL),
            )
          : GAME_RULES.PVP_DEFENSE.LOSS_XP;
        const defenseEssence = defenderWon
          ? Math.min(
              GAME_RULES.PVP_DEFENSE.MAX_WIN_ESSENCE,
              GAME_RULES.PVP_DEFENSE.WIN_ESSENCE_BASE + Math.floor(attackerLevel * GAME_RULES.PVP_DEFENSE.WIN_ESSENCE_PER_ATTACKER_LEVEL),
            )
          : GAME_RULES.PVP_DEFENSE.LOSS_ESSENCE;

        const incomingEntry: IncomingFightHistory = {
          date: Date.now(),
          attackerName: baseCharacter.name,
          attackerId: baseCharacter.id,
          attackerIsBot: !!baseCharacter.isBot,
          won: defenderWon,
          source: 'player',
          xpGained: defenseXp,
          essenceGained: defenseEssence,
        };

        appendIncomingFightHistory(opponentId, incomingEntry, { xp: defenseXp, essence: defenseEssence }).catch((error) => {
          console.warn('Incoming fight history sync skipped:', error);
        });
      }

      // Set XP notifications
      setLastXpGain(xpGained);
      if (xpResult.leveledUp && !updatedChar.autoMode) {
        setLastLevelUp({
          levelsGained: xpResult.levelsGained,
          newLevel: xpResult.newLevel,
          hpGained: xpResult.levelsGained * HP_PER_LEVEL,
        });
      }

      if (baseCharacter.id) {
        await awardDailyContracts(recordCombatChallenge(baseCharacter.id));
        if (isFieldOpsFight && pveMonsterId) {
          await awardDailyContracts(
            recordChasseurChallenge(baseCharacter.id, pveMonsterId),
          );
        }
      }

      return {
        xpGained,
        leveledUp: xpResult.leveledUp,
        levelsGained: xpResult.levelsGained,
        newLevel: xpResult.newLevel
      };
    } catch (error: any) {
      // Check if character was deleted while playing
      if (error && (error.code === 'not-found' || error.message?.includes('not found'))) {
        clearLocalData();
        setActiveCharacter(null);
        throw new Error("Your character has been deleted or is no longer available.");
      }

      handleDbError(error, 'use-fight');
      throw new Error("Connection error - fight not counted. Please check your internet connection.");
    }
  }, [activeCharacter, appendIncomingFightHistory, awardDailyContracts, handleDbError, persistCharacter, writeServerProgress]);



  const useBossFight = useCallback(async (
    won: boolean,
    _xpGained: number,
    bossName: string,
    options?: { consumeEnergy?: boolean; characterOverride?: Character; bossHpLeft?: number; bossId?: BossId }
  ): Promise<{ xpGained: number; leveledUp: boolean; levelsGained: number; newLevel: number } | null> => {
    const baseCharacter = options?.characterOverride ?? activeCharacter;
    if (!baseCharacter) return null;

    const now = Date.now();
    const shouldConsume = options?.consumeEnergy ?? true;
    const bossId: BossId = options?.bossId ?? (bossName === 'ABYSSAL MONARCH' || bossName === 'FROSTPEAK MONARCH' ? ABYSSAL_BOSS_ID : BOSS_ID);

    // Progress starts fresh on first encounter; daily gauge refills at reset.
    const existingProgress = getBossProgressForId(baseCharacter, bossId) ?? (bossId === BOSS_ID ? baseCharacter.bossProgress : (baseCharacter as any).abyssalBossProgress);
    const baseProgress = existingProgress
      ? ensureBossDailyReset(existingProgress, now)
      : createBossProgress(baseCharacter, now, bossId);

    const finalBossHp = options?.bossHpLeft ?? baseProgress.bossHp;
    const crewPool = crew.crew;
    const useCrewPool = !!crewPool && crew.available && !crew.isFrozen
      && crewPool.pool.bossId === bossId && baseProgress.attacksLeft > 0;
    const damageDealt = Math.max(0, Math.floor(baseProgress.bossHp - finalBossHp));
    const crewAttack = useCrewPool && shouldConsume && damageDealt > 0 ? await crew.attack(damageDealt) : null;
    const routedToCrew = useCrewPool && crewAttack !== null;
    const poolKilled = routedToCrew && crewAttack?.killed === true;
    const crewReward = poolKilled && crewPool
      ? calculateCrewRewards(crewPool.pool, crewPool.members)
      : null;
    const consolationRewards = getBossRewards(baseCharacter, false, baseProgress, now);
    const rewards = routedToCrew
      ? poolKilled
        ? {
            xpGained: getBossKillXp(baseCharacter, bossId),
            essenceGained: crewReward?.essencePerMember ?? 0,
          }
        : won
          ? { xpGained: getBossKillXp(baseCharacter, bossId), essenceGained: 0 }
          : consolationRewards
      : getBossRewards(baseCharacter, won, baseProgress, now);
    const xpResult = gainActiveXp(baseCharacter, rewards.xpGained, 'boss');

    const historyEntry = {
      date: now,
      won,
      opponentName: bossName,
      xpGained: rewards.xpGained,
      essenceGained: rewards.essenceGained,
    };
    const newHistory = [historyEntry, ...(baseCharacter.fightHistory || [])].slice(0, 20);

    const pointsGained = xpResult.levelsGained * GAME_RULES.STATS.POINTS_PER_LEVEL;

    let updatedProgress: typeof baseProgress;
    let bossKilled = false;
    if (shouldConsume) {
      const resolution = resolveBossAttack(
        xpResult.updatedCharacter,
        baseProgress,
        finalBossHp,
        routedToCrew ? poolKilled : won,
        now,
      );
      updatedProgress = resolution.progress;
      bossKilled = resolution.killed;
    } else {
      updatedProgress = baseProgress;
    }

    let updatedChar: Character = normalizeCharacter({
      ...xpResult.updatedCharacter,
      // Full heal entre chaque combat boss/PvP : les PV remontent après le fight.
      hp: xpResult.updatedCharacter.maxHp ?? baseCharacter.maxHp ?? baseCharacter.hp,
      essence: (baseCharacter.essence ?? 0) + rewards.essenceGained,
      wins: won ? (baseCharacter.wins || 0) + 1 : (baseCharacter.wins || 0),
      losses: baseCharacter.losses || 0,
      fightHistory: newHistory,
      statPoints: (baseCharacter.statPoints || 0) + pointsGained,
      bossKills: (baseCharacter.bossKills ?? 0) + (bossKilled ? 1 : 0),
      crewContrib: routedToCrew
        ? (charRef.current?.crewContrib ?? baseCharacter.crewContrib ?? 0)
        : baseCharacter.crewContrib,
    } as any);
    updatedChar = setBossProgressForId(updatedChar, updatedProgress);

    if (updatedChar.autoMode && (updatedChar.statPoints || 0) > 0) {
      updatedChar = normalizeCharacter(
        autoAllocateStatPoints(updatedChar, updatedChar.statPoints || 0)
      );
    }

    if (crewReward && crewPool) {
      updatedChar = applyAchievementReward(updatedChar, {
        type: 'cosmetic',
        label: 'Crew Raid Banner',
        cosmeticId: crewReward.bannerId,
      });
      await grantCrewKillRewards(crewPool.members, baseCharacter.id, crewReward);
    }

    if (baseCharacter.id) {
      try {
        const anyUpdated: any = updatedChar;
        let bossProgressPayload: any = null;
        if (anyUpdated.bossProgresses && Object.keys(anyUpdated.bossProgresses).length > 0) {
          const keys = Object.keys(anyUpdated.bossProgresses);
          const hasAbyssal = !!anyUpdated.bossProgresses.abyssal_monarch || !!anyUpdated.abyssalBossProgress;
          if (!hasAbyssal && keys.length === 1 && keys[0] === 'void_titan') {
            bossProgressPayload = anyUpdated.bossProgress ?? anyUpdated.bossProgresses.void_titan;
          } else {
            bossProgressPayload = { ...anyUpdated.bossProgresses };
            if (anyUpdated.abyssalBossProgress && !bossProgressPayload.abyssal_monarch) bossProgressPayload.abyssal_monarch = anyUpdated.abyssalBossProgress;
          }
        } else {
          bossProgressPayload = anyUpdated.bossProgress ?? null;
        }
        const { error } = await supabase
          .from('characters')
          .update({
            level: updatedChar.level,
            experience: updatedChar.experience,
            wins: updatedChar.wins,
            losses: updatedChar.losses,
            fight_history: updatedChar.fightHistory,
            stat_points: updatedChar.statPoints,
            strength: updatedChar.strength,
            vitality: updatedChar.vitality,
            dexterity: updatedChar.dexterity,
            luck: updatedChar.luck,
            intelligence: updatedChar.intelligence,
            focus: updatedChar.focus,
            hp: updatedChar.hp,
            max_hp: updatedChar.maxHp,
            essence: updatedChar.essence,
            boss_progress: bossProgressPayload,
            ...(crewReward ? { achievement_cosmetics: updatedChar.achievementCosmetics } : {}),
          })
          .eq('id', baseCharacter.id);

        if (error) throw error;
      } catch (error: any) {
        handleDbError(error, 'use-boss-fight');
        throw new Error("Connection error - boss fight not saved. Please check your internet connection.");
      }
    }

    persistCharacter(updatedChar);
    trackEvent('boss_attempt', { boss: bossName, won });
    const ascensionLevel = baseCharacter.ascensionLevel ?? 0;
    if (won && ascensionLevel > 0) {
      trackEvent('ascension_bested', { ascension: ascensionLevel, boss: true });
    }
    // Clear stale debounced sync that would overwrite fresh XP
    pendingSyncCharRef.current = null;
    if (syncToBackendTimeoutRef.current !== null) {
      clearTimeout(syncToBackendTimeoutRef.current);
      syncToBackendTimeoutRef.current = null;
    }

    setLastXpGain(rewards.xpGained);
    if (xpResult.leveledUp && !updatedChar.autoMode) {
      setLastLevelUp({
        levelsGained: xpResult.levelsGained,
        newLevel: xpResult.newLevel,
        hpGained: xpResult.levelsGained * HP_PER_LEVEL,
      });
    }

    if (baseCharacter.id) {
      await awardDailyContracts(recordCombatChallenge(baseCharacter.id));
      await awardDailyContracts(recordChasseurChallenge(baseCharacter.id, bossId));
    }

    return {
      xpGained: rewards.xpGained,
      leveledUp: xpResult.leveledUp,
      levelsGained: xpResult.levelsGained,
      newLevel: xpResult.newLevel,
    };
  }, [activeCharacter, awardDailyContracts, crew, handleDbError, persistCharacter]);

  const allocateStatPoint = useCallback(async (stat: StatKey): Promise<Character | null> => {
    if (!activeCharacter?.id) return null;
    if (!activeCharacter.statPoints || activeCharacter.statPoints <= 0) return null;

    const updatedChar = normalizeCharacter(applyStatPoint(activeCharacter, stat));

     try {
       const { error } = await supabase
        .from('characters')
        .update({
          [stat]: (updatedChar as any)[stat],
          hp: updatedChar.hp,
          max_hp: updatedChar.maxHp,
          stat_points: updatedChar.statPoints,
          focus: updatedChar.focus
        })
        .eq('id', activeCharacter.id!);

       if (error) throw error;

       persistCharacter(updatedChar);
       return updatedChar;
     } catch (error: any) {
       handleDbError(error, 'stat-allocate');
       throw new Error("Connection error - stat point not saved. Please check your internet connection.");
     }
  }, [activeCharacter, handleDbError, persistCharacter]);

  const saveStatAllocations = useCallback(async (allocations: Partial<Record<StatKey, number>>): Promise<Character | null> => {
    if (!activeCharacter?.id) return null;

    let updatedChar = activeCharacter;
    const entries = Object.entries(allocations) as [StatKey, number][];
    for (const [stat, count] of entries) {
      for (let i = 0; i < count; i++) {
        updatedChar = applyStatPoint(updatedChar, stat);
      }
    }

    updatedChar = normalizeCharacter(updatedChar);

    try {
      const { error } = await supabase
        .from('characters')
        .update({
          strength: updatedChar.strength,
          vitality: updatedChar.vitality,
          dexterity: updatedChar.dexterity,
          luck: updatedChar.luck,
          intelligence: updatedChar.intelligence,
          focus: updatedChar.focus,
          hp: updatedChar.hp,
          max_hp: updatedChar.maxHp,
          stat_points: updatedChar.statPoints,
        })
        .eq('id', activeCharacter.id!);

      if (error) throw error;

      persistCharacter(updatedChar);
      return updatedChar;
    } catch (error: any) {
      handleDbError(error, 'stat-allocate');
      throw new Error("Connection error - stat points not saved. Please check your internet connection.");
    }
  }, [activeCharacter, handleDbError, persistCharacter]);

  const saveEquipment = useCallback(async (char: Character): Promise<Character | null> => {
    if (!char.id) return null;

    const normalized = normalizeCharacter(char);

    try {
      const { error } = await supabase
        .from('characters')
        .update({
          inventory: normalized.inventory,
          equipped_items: normalized.equippedItems,
        })
        .eq('id', char.id);

      if (error) throw error;

      persistCharacter(normalized);
      return normalized;
    } catch (error: any) {
      handleDbError(error, 'save-equipment');
      throw new Error("Connection error - equipment not saved. Please check your internet connection.");
    }
  }, [handleDbError, persistCharacter]);

  // Sync idle gains before a game action.
  // Ensures offline time is processed even if the user hasn't reloaded the page.
  const syncIdleBeforeAction = useCallback(async (): Promise<void> => {
    if (!activeCharacter?.id) return
    const lastActive = toFiniteTimestamp(activeCharacter.lastActive)
    if (lastActive <= 0) return
    if (Date.now() - lastActive <= 30_000) return

    try {
      const res = await fetch('/api/idle-processor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ character_id: activeCharacter.id }),
      })
      if (!res.ok) return
      const data = await res.json()
      if ((data.fights > 0 || (data.daily_essence ?? 0) > 0) && data.updated) {
        const essenceDelta = Math.max(0, data.essence ?? 0)
        const updatedChar = normalizeCharacter({
          ...activeCharacter,
          ...data.updated,
          companion: mergeCompanionState(activeCharacter.companion, data.updated.companion) ?? activeCharacter.companion ?? data.updated.companion,
          lastIdleCheck: toFiniteTimestamp(data.updated.lastIdleCheck)
            || toFiniteTimestamp(activeCharacter.lastIdleCheck)
            || Date.now(),
          lastActive: Date.now(),
          essence: (activeCharacter.essence ?? 0) + essenceDelta,
        })
        charRef.current = updatedChar
        setActiveCharacter(updatedChar)
        saveLocalData(updatedChar)
      }
    } catch {
      // silent — idle processing will happen via cron
    }
  }, [activeCharacter, normalizeCharacter])

  const startMatchmakingForPlayer = useCallback(async (): Promise<MatchmakingResult | null> => {
    if (!activeCharacter?.id) return null;
    const baseFightsLeft = activeCharacter.fightsLeft || 0;
    if (getEffectiveFightsLeft(baseFightsLeft) <= 0) return null;
    const burstBonusAvailable = isBurstActive() && !isBurstBonusUsed();
    const middayBonusRemaining = getMiddayRefillRemaining();
    const bonusFightReserved = baseFightsLeft === 0 && (burstBonusAvailable || middayBonusRemaining > 0);
    const reservedBonusType: PendingFight['bonusFight'] | undefined = !bonusFightReserved
      ? undefined
      : burstBonusAvailable
        ? 'burst'
        : 'midday';
    if (activeCharacter.pendingFight) {
      throw new Error('Match already in progress.');
    }
    // Process idle gains before fight
    await syncIdleBeforeAction();
    initiatedMatchmakingRef.current = true;

    if (reservedBonusType === 'midday') {
      markMiddayRefillUsed();
    }

    const pending: PendingFight = {
      status: 'searching',
      startedAt: Date.now(),
      ...(reservedBonusType ? { bonusFight: reservedBonusType } : {})
    };

    const reservedChar = normalizeCharacter({
      ...activeCharacter,
      fightsLeft: Math.max(0, baseFightsLeft - 1),
      pendingFight: pending
    });

     try {
       await supabase
        .from('characters')
        .update({
          fights_left: reservedChar.fightsLeft,
          pending_fight: pending,
          focus: reservedChar.focus
        })
        .eq('id', activeCharacter.id!);
       persistCharacter(reservedChar);
     } catch (error: any) {
       if (reservedBonusType === 'midday') {
         unmarkMiddayRefillUsed();
       }
       handleDbError(error, 'matchmaking-start');
       initiatedMatchmakingRef.current = false;
       throw new Error('Connection error - matchmaking not saved.');
     }

    const match = await findOpponent(reservedChar);
    if (!match) {
      if (reservedBonusType === 'midday') {
        unmarkMiddayRefillUsed();
      }
      const refundedChar = normalizeCharacter({
        ...reservedChar,
        fightsLeft: bonusFightReserved
          ? reservedChar.fightsLeft
          : (reservedChar.fightsLeft || 0) + 1,
        pendingFight: undefined
      });

       try {
         await supabase
          .from('characters')
          .update({
            fights_left: refundedChar.fightsLeft,
            pending_fight: null,
            focus: refundedChar.focus
          })
          .eq('id', activeCharacter.id!);
       } catch (error: any) {
         handleDbError(error, 'matchmaking-refund');
       }

      persistCharacter(refundedChar);
      initiatedMatchmakingRef.current = false;
      return null;
    }

    const matchedPending: PendingFight = {
      status: 'matched',
      startedAt: pending.startedAt,
      opponent: buildPendingOpponent(match.opponent),
      matchType: match.matchType,
      ...(reservedBonusType ? { bonusFight: reservedBonusType } : {})
    };

    const matchedChar = normalizeCharacter({
      ...reservedChar,
      pendingFight: matchedPending
    });

     try {
       await supabase
        .from('characters')
        .update({
          pending_fight: matchedPending,
          focus: matchedChar.focus
        })
        .eq('id', activeCharacter.id!);
       persistCharacter(matchedChar);
     } catch (error: any) {
       handleDbError(error, 'matchmaking-lock');
       initiatedMatchmakingRef.current = false;
       throw new Error('Connection error - matchmaking not saved.');
     }

    return match;
  }, [activeCharacter, handleDbError, persistCharacter]);

  const resolvingPendingRef = useRef(false);

  const resolvePendingFight = useCallback(async (character: Character) => {
    if (!character.id) return;
    if (!character.pendingFight) return;
    if (resolvingPendingRef.current) return;
    if (!dbAvailable) return;

    resolvingPendingRef.current = true;
    try {
      const pending = character.pendingFight;

      if (pending.status === 'searching') {
        const match = await findOpponent(character);
        if (!match) {
          if (pending.bonusFight === 'midday') {
            unmarkMiddayRefillUsed();
          }
          const refundedChar = normalizeCharacter({
            ...character,
            fightsLeft: pending.bonusFight ? (character.fightsLeft || 0) : (character.fightsLeft || 0) + 1,
            pendingFight: undefined
          });
           await supabase
            .from('characters')
            .update({
              fights_left: refundedChar.fightsLeft,
              pending_fight: null,
              focus: refundedChar.focus
            })
            .eq('id', character.id);
          persistCharacter(refundedChar);
          return;
        }

        const matchedPending: PendingFight = {
          status: 'matched',
          startedAt: pending.startedAt,
          opponent: buildPendingOpponent(match.opponent),
          matchType: match.matchType,
          ...(pending.bonusFight ? { bonusFight: pending.bonusFight } : {})
        };

        const matchedChar = normalizeCharacter({
          ...character,
          pendingFight: matchedPending
        });

         await supabase
          .from('characters')
          .update({
            pending_fight: matchedPending,
            focus: matchedChar.focus
          })
          .eq('id', character.id);
         persistCharacter(matchedChar);

        const opponent = hydratePendingOpponent(matchedPending.opponent!);
        const combatResult = simulateCombat(matchedChar, opponent);
        const won = combatResult.winner === 'attacker';
        const activeXpMultiplier = getActiveWinXpMultiplier(matchedChar, won);
        const companionXpMultiplier = activeXpMultiplier > 1 ? 1 : getCompanionXpMultiplier(matchedChar.companion);
        const baseXpGained = Math.floor(calculateFightXp(won, matchedChar.level, opponent.level) * activeXpMultiplier * companionXpMultiplier);
        const dualGain = awardActiveFight(
          baseXpGained,
          buildFightOutcome({
            won,
            player: matchedChar,
            opponent,
            ...getCombatPerformance(combatResult, matchedChar.maxHp || matchedChar.hp),
          }),
          matchedChar.id ?? matchedChar.seed,
        );
        await useFight(won, dualGain.xpGained, opponent.name, opponent.id || '', {
          consumeEnergy: false,
          characterOverride: matchedChar,
          opponentLevel: opponent.level,
        });
        return;
      }

      if (pending.status === 'matched' && pending.opponent) {
        const opponent = hydratePendingOpponent(pending.opponent);
        const combatResult = simulateCombat(character, opponent);
        const won = combatResult.winner === 'attacker';
        const activeXpMultiplier = getActiveWinXpMultiplier(character, won);
        const companionXpMultiplier = activeXpMultiplier > 1 ? 1 : getCompanionXpMultiplier(character.companion);
        const baseXpGained = Math.floor(calculateFightXp(won, character.level, opponent.level) * activeXpMultiplier * companionXpMultiplier);
        const dualGain = awardActiveFight(
          baseXpGained,
          buildFightOutcome({
            won,
            player: character,
            opponent,
            ...getCombatPerformance(combatResult, character.maxHp || character.hp),
          }),
          character.id ?? character.seed,
        );
        await useFight(won, dualGain.xpGained, opponent.name, opponent.id || '', {
          consumeEnergy: false,
          characterOverride: character,
          opponentLevel: opponent.level,
        });
      }
    } catch (error: any) {
      handleDbError(error, 'pending-fight');
    } finally {
      resolvingPendingRef.current = false;
    }
  }, [dbAvailable, handleDbError, persistCharacter, useFight]);

  useEffect(() => {
    if (!activeCharacter?.pendingFight) return;
    if (initiatedMatchmakingRef.current) return;
    resolvePendingFight(activeCharacter);
  }, [activeCharacter, resolvePendingFight]);

  const rollLootboxForPlayer = useCallback(async () => {
    if (!activeCharacter?.id) return null;

    // Process idle gains before lootbox
    await syncIdleBeforeAction();

    // Re-read latest character after sync (sync may have updated it)
    const char = charRef.current ?? activeCharacter;
    if (!char?.id) return null;

    // Re-fetch from server to get the actual last_loot_roll (cross-tab guard)
    let serverLastRoll: number | null = null;
    let serverLootboxStreak: number | null = null;
    try {
      const { data, error } = await supabase
        .from('characters')
        .select('last_loot_roll, lootbox_streak')
        .eq('id', char.id)
        .single();
      if (!error && data) {
        if (typeof data.last_loot_roll === 'number') serverLastRoll = data.last_loot_roll;
        if (typeof data.lootbox_streak === 'number') serverLootboxStreak = data.lootbox_streak;
      }
    } catch {
      // Server unavailable — fall through to use local value
    }

    const effectiveLastRoll = serverLastRoll ?? char.lastLootRoll ?? null;
    const now = Date.now();
    if (!canRollLootbox(effectiveLastRoll, now)) {
      throw new Error('Daily lootbox already opened.');
    }

    const inventory = char.inventory || [];
    if (inventory.length >= INVENTORY_CAPACITY) {
      throw new Error('Inventory is full.');
    }

    const currentStreak = serverLootboxStreak ?? char.lootboxStreak ?? 0;
    const newStreak = computeNextStreak(effectiveLastRoll, currentStreak, now);
    const claimedMilestones = loadClaimedStreakMilestones(char.id);
    const newMilestones = getNewlyReachedMilestones(newStreak, claimedMilestones);
    const milestoneMinRarity = newMilestones.includes(30) ? 'rare' as const : null;
    const firstLootMinRarity = isFirstLootEligible(char.id) ? 'uncommon' as const : null;
    const minRarityOverride = milestoneMinRarity ?? firstLootMinRarity;

    const result = rollLootbox(ITEM_ASSETS, {
      excludeIds: inventory,
      level: char.level,
      streak: newStreak,
      pityCount: lootboxPityCount,
      epicPityCount: lootboxEpicPityCount,
      commonStreak: lootboxCommonStreak,
      minRarityOverride,
    });
    if (!result.item) {
      throw new Error('No new loot available.');
    }
    const nextEpicPity = result.epicPityCount ?? lootboxEpicPityCount;
    const nextCommonStreak = result.commonStreak ?? lootboxCommonStreak;
    setLootboxPityCount(result.pityCount);
    setLootboxEpicPityCount(nextEpicPity);
    setLootboxCommonStreak(nextCommonStreak);
    setLastPityTriggered(result.pityTriggered || (result.epicPityTriggered ?? false));
    if (char.id) {
      saveEpicPityState(char.id, { epicPityCount: nextEpicPity, commonStreak: nextCommonStreak });
    }

    let milestoneEssence = 0;
    if (newMilestones.includes(3)) milestoneEssence += 12;
    if (newMilestones.includes(14)) milestoneEssence += 50;
    if (milestoneEssence > 0 && consumeAllChallengesBonus(char.id)) milestoneEssence *= 2;
    let nextInventory = [...inventory, result.item.id];
    if (newMilestones.includes(7) && nextInventory.length < INVENTORY_CAPACITY) {
      const bonus = rollLootbox(ITEM_ASSETS, {
        excludeIds: nextInventory,
        level: char.level,
        streak: newStreak,
        pityCount: 0,
      });
      if (bonus.item) nextInventory = [...nextInventory, bonus.item.id];
    }
    if (newMilestones.length > 0) {
      saveClaimedStreakMilestones(char.id, [...new Set([...claimedMilestones, ...newMilestones])]);
    }

    let autopilotEssence = 0;
    const autopilotState = loadAutoSalvageState();
    if (autopilotState.rules.enabled) {
      const plan = planAutoSalvage(nextInventory, ITEM_ASSETS, autopilotState.rules, {
        protectedIds: autopilotState.lockedIds,
        equippedIds: Object.values(char.equippedItems ?? {}).filter((id): id is string => typeof id === 'string'),
        characterLevel: char.level,
      });
      if (plan.ids.length > 0) {
        const toRemove = new Map<string, number>();
        for (const id of plan.ids) toRemove.set(id, (toRemove.get(id) ?? 0) + 1);
        nextInventory = nextInventory.filter((id) => {
          const remaining = toRemove.get(id) ?? 0;
          if (remaining <= 0) return true;
          toRemove.set(id, remaining - 1);
          return false;
        });
        autopilotEssence = plan.essence;
      }
    }

    const updatedChar = normalizeCharacter({
      ...char,
      inventory: nextInventory,
      lastLootRoll: now,
      lootboxStreak: newStreak,
      lootboxPityCount: result.pityCount,
      lootboxEpicPityCount: nextEpicPity,
      lootboxCommonStreak: nextCommonStreak,
      essence: (char.essence ?? 0) + milestoneEssence + autopilotEssence,
      legendaryLooted: (char.legendaryLooted ?? 0) + (result.item.rarity === 'legendary' ? 1 : 0),
    });

    try {
      // Optimistic lock: only update if last_loot_roll hasn't changed server-side
      const { data: updatedRows, error } = await supabase
        .from('characters')
        .update({
          inventory: updatedChar.inventory,
          last_loot_roll: updatedChar.lastLootRoll,
          lootbox_streak: updatedChar.lootboxStreak,
          focus: updatedChar.focus,
          essence: updatedChar.essence,
        })
        .eq('id', char.id)
        .eq('last_loot_roll', effectiveLastRoll ?? 0)
        .select();

      if (error) {
        handleDbError(error, 'lootbox');
        throw new Error('Connection error - lootbox not saved.');
      }

      if (!updatedRows || updatedRows.length === 0) {
        throw new Error('Daily lootbox already opened in another tab.');
      }

      persistCharacter(updatedChar);
      if (firstLootMinRarity) {
        markFirstLootGranted(char.id);
      }
      recordMissionProgress('streak', getSeasonId(), updatedChar.id);
      trackEvent('lootbox_opened', { rarity: String(result.item.rarity ?? 'unknown') });

      // Best-effort pity persistence (lootbox_pity column, migration #692).
      // Emitted via the explicit fields param only — silently ignored while the
      // column doesn't exist yet (PGRST204), so it never breaks the lootbox roll.
      Promise.resolve(
        supabase
          .from('characters')
          .update(convertToSupabase(updatedChar, ['lootbox_pity']))
          .eq('id', char.id)
      ).then(({ error: pityError }) => {
        if (pityError) {
          // Column not migrated yet (or offline) — pity stays local until then
          console.warn('lootbox_pity sync skipped:', pityError.message);
        }
      }).catch(() => {});

      // Non-blocking medal/achievement check after lootbox
      const isFirstLootbox = (char.lastLootRoll ?? 0) === 0 && newStreak > 0;
      const isEpicOrLegendary = result.item.rarity === 'epic' || result.item.rarity === 'legendary';
      const lootboxCtx: SpecialMedalContext = {
        luckyDayRoll: isFirstLootbox && isEpicOrLegendary,
      };
      checkAndApplyMedals(updatedChar, lootboxCtx).then(charWithMedals => {
        persistCharacter(charWithMedals);
        if (hasMedalChanges(updatedChar, charWithMedals)) {
          syncCharacterToBackend(charWithMedals).catch(() => {});
        }
      }).catch(() => {});

      return result.item;
    } catch (error: any) {
      if (error instanceof Error && error.message !== 'Connection error - lootbox not saved.') {
        handleDbError(error, 'lootbox');
      }
      throw error;
    }
  }, [activeCharacter, handleDbError, lootboxPityCount, lootboxEpicPityCount, lootboxCommonStreak, persistCharacter]);

  const setAutoMode = useCallback(async (enabled: boolean) => {
    if (!activeCharacter?.id) return null;
    // Auto mode makes the character functionally a bot — keep both flags in sync
    const updatedChar = normalizeCharacter({
      ...activeCharacter,
      autoMode: enabled,
      isBot: enabled,
    });

    try {
      await supabase
       .from('characters')
       .update({
         auto_mode: enabled,
         is_bot: enabled,
       })
       .eq('id', activeCharacter.id);
      persistCharacter(updatedChar);
      return updatedChar;
    } catch (error: any) {
      handleDbError(error, 'auto-mode');
      throw new Error('Connection error - auto mode not saved.');
    }
  }, [activeCharacter, handleDbError, persistCharacter]);


  const setAscensionLevel = useCallback(async (level: number): Promise<Character | null> => {
    if (!activeCharacter?.id) return null;
    if (!isAscensionUnlocked(activeCharacter.level)) return null;
    const currentLevel = activeCharacter.ascensionLevel ?? 0;
    const nextLevel = clampAscensionLevel(level);
    if (nextLevel === currentLevel) return activeCharacter;
    trackEvent('ascension_attempted', { from: currentLevel, to: nextLevel });
    const updatedChar = normalizeCharacter({ ...activeCharacter, ascensionLevel: nextLevel });

    try {
      const { error } = await supabase
        .from('characters')
        .update({ ascension_level: nextLevel })
        .eq('id', activeCharacter.id);
      if (error) throw error;
      persistCharacter(updatedChar);
      return updatedChar;
    } catch (error: any) {
      handleDbError(error, 'ascension');
      throw new Error('Connection error - ascension level not saved.');
    }
  }, [activeCharacter, handleDbError, persistCharacter]);


  const performRebirth = useCallback(async (): Promise<boolean> => {
    const baseCharacter = charRef.current ?? activeCharacter;
    if (!baseCharacter?.id) return false;
    if (!canRebirth(baseCharacter)) return false;

    const now = Date.now();
    const reborn = applyRebirth(baseCharacter, now);
    if (reborn === baseCharacter) return false;

    pendingSyncCharRef.current = null;
    if (syncToBackendTimeoutRef.current !== null) {
      clearTimeout(syncToBackendTimeoutRef.current);
      syncToBackendTimeoutRef.current = null;
    }

    const next = persistCharacter({ ...reborn, lastIdleCheck: now });

    try {
      const { error } = await writeServerProgress(baseCharacter.id, convertToSupabase(next));
      if (error) throw error;
      return true;
    } catch (error: unknown) {
      handleDbError(error, 'rebirth');
      return false;
    }
  }, [activeCharacter, handleDbError, persistCharacter, writeServerProgress]);


  const deleteCharacter = useCallback(async () => {
    if (!activeCharacter?.id) return false;
    try {
      await supabase
       .from('characters')
       .delete()
       .eq('id', activeCharacter.id);
      await logout();
      return true;
    } catch (error: any) {
      handleDbError(error, 'delete-character');
      throw new Error('Connection error - character not deleted.');
    }
  }, [activeCharacter, handleDbError, logout]);

  // ─── Essence Management ─────────────────────────────────────────────────────

  const spendEssence = useCallback(async (amount: number): Promise<Character | null> => {
    if (!activeCharacter?.id) return null;
    if (amount <= 0) return null;

    const currentEssence = activeCharacter.essence ?? 0;
    if (currentEssence < amount) return null;

    const newEssence = currentEssence - amount;
    const updatedChar = normalizeCharacter({
      ...activeCharacter,
      essence: newEssence,
    });

    try {
      await supabase
        .from('characters')
        .update({ essence: newEssence })
        .eq('id', activeCharacter.id!);
      persistCharacter(updatedChar);
      return updatedChar;
    } catch (error: any) {
      handleDbError(error, 'spend-essence');
      throw new Error('Connection error - essence not saved.');
    }
  }, [activeCharacter, handleDbError, persistCharacter]);

  // ─── Forge System ──────────────────────────────────────────────────────────

  const commitSalvage = useCallback(async (
    current: Character,
    inventory: string[],
    equippedItems: Character['equippedItems'],
    essenceGain: number,
  ): Promise<Character | null> => {
    const normalized = normalizeCharacter({
      ...current,
      inventory,
      equippedItems,
      essence: (current.essence ?? 0) + essenceGain,
    });
    try {
      await supabase
        .from('characters')
        .update({
          inventory: normalized.inventory,
          essence: normalized.essence,
          equipped_items: normalized.equippedItems,
        })
        .eq('id', current.id!);
      persistCharacter(normalized);
      recordMissionProgress('salvage', getSeasonId(), normalized.id);
      if (activeCharacter?.id) {
        await awardDailyContracts(recordArtisanChallenge(activeCharacter.id));
      }
      checkAndApplyMedals(normalized, {}).then(charWithMedals => {
        persistCharacter(charWithMedals);
        if (hasMedalChanges(normalized, charWithMedals)) {
          syncCharacterToBackend(charWithMedals).catch(() => {});
        }
      }).catch(() => {});
      return normalized;
    } catch (error: any) {
      handleDbError(error, 'salvage');
      throw new Error('Connection error - salvage not saved.');
    }
  }, [activeCharacter, awardDailyContracts, handleDbError, persistCharacter]);

  const salvageItems = useCallback(async (itemId: string): Promise<Character | null> => {
    if (!activeCharacter?.id) return null;
    await syncIdleBeforeAction();
    const current = charRef.current ?? activeCharacter;
    const item = getItemById(itemId, ITEM_ASSETS);
    if (!item) return null;

    const inventory = [...(current.inventory ?? [])];
    const equipped = {
      ...(current.equippedItems ?? { weapon: null, armor: null, accessory: null }),
    };
    const invIdx = inventory.indexOf(itemId);
    const equippedSlot = (['weapon', 'armor', 'accessory'] as ItemSlot[])
      .find((s) => equipped[s] === itemId);

    if (invIdx !== -1) {
      const nextInventory = [...inventory];
      nextInventory.splice(invIdx, 1);
      return commitSalvage(current, nextInventory, equipped, getEssenceYield(item));
    }
    if (equippedSlot) {
      equipped[equippedSlot] = null;
      return commitSalvage(current, inventory, equipped, getEssenceYield(item));
    }
    return null;
  }, [activeCharacter, commitSalvage]);

  const salvageBatch = useCallback(async (itemIds: string[]): Promise<Character | null> => {
    if (!activeCharacter?.id || itemIds.length === 0) return null;
    await syncIdleBeforeAction();
    const current = charRef.current ?? activeCharacter;
    const inventory = [...(current.inventory ?? [])];
    const protectedCopies = new Map<string, number>();
    for (const id of Object.values(current.equippedItems ?? {})) {
      if (typeof id === 'string') protectedCopies.set(id, (protectedCopies.get(id) ?? 0) + 1);
    }
    const removed: PixelItemAsset[] = [];
    for (const id of itemIds) {
      const guarded = protectedCopies.get(id) ?? 0;
      if (inventory.filter((entry) => entry === id).length <= guarded) continue;
      const idx = inventory.indexOf(id);
      if (idx === -1) continue;
      inventory.splice(idx, 1);
      const item = getItemById(id, ITEM_ASSETS);
      if (item) removed.push(item);
    }
    if (removed.length === 0) return null;
    const essenceGain = removed.reduce((total, item) => total + getEssenceYield(item), 0);
    return commitSalvage(current, inventory, current.equippedItems, essenceGain);
  }, [activeCharacter, commitSalvage]);

  const fuseItems = useCallback(async (items: PixelItemAsset[]): Promise<{
    result: PixelItemAsset | null;
    updatedChar: Character | null;
  }> => {
    if (!activeCharacter?.id) return { result: null, updatedChar: null };

    // Process idle gains before fusion
    await syncIdleBeforeAction();

    // Re-read freshest character: idle sync may have changed state since render
    const baseChar = charRef.current ?? activeCharacter;

    const { result, updatedChar } = performFusion(items, baseChar, ITEM_ASSETS);
    if (updatedChar === baseChar) return { result: null, updatedChar: null };

    const normalized = normalizeCharacter(updatedChar);
    try {
      await supabase
        .from('characters')
        .update({
          inventory: normalized.inventory,
          essence: normalized.essence,
          item_upgrades: normalized.itemUpgrades,
        })
        .eq('id', baseChar.id!);
      persistCharacter(normalized);
      if (baseChar.id) {
        await awardDailyContracts(recordArtisanChallenge(baseChar.id));
      }

      // Non-blocking medal/achievement check after fusion
      checkAndApplyMedals(normalized, {}).then(charWithMedals => {
        persistCharacter(charWithMedals);
        if (hasMedalChanges(normalized, charWithMedals)) {
          syncCharacterToBackend(charWithMedals).catch(() => {});
        }
      }).catch(() => {});

      return { result, updatedChar: normalized };
    } catch (error: any) {
      handleDbError(error, 'fusion');
      throw new Error('Connection error - fusion not saved.');
    }
  }, [activeCharacter, awardDailyContracts, handleDbError, persistCharacter]);

  const upgradeItem = useCallback(async (itemId: string): Promise<Character | null> => {
    if (!activeCharacter?.id) return null;

    // Process idle gains before upgrade
    await syncIdleBeforeAction();

    // Re-read freshest character: idle sync may have changed state since render
    const baseChar = charRef.current ?? activeCharacter;

    const updatedChar = performUpgrade(itemId, baseChar);
    if (updatedChar === baseChar) return null; // nothing changed

    const normalized = normalizeCharacter(updatedChar);
    try {
      await supabase
        .from('characters')
        .update({
          essence: normalized.essence,
          item_upgrades: normalized.itemUpgrades,
        })
        .eq('id', baseChar.id!);
      persistCharacter(normalized);
      if (baseChar.id) {
        await awardDailyContracts(recordArtisanChallenge(baseChar.id));
      }

      // Non-blocking medal/achievement check after upgrade
      checkAndApplyMedals(normalized, {}).then(charWithMedals => {
        persistCharacter(charWithMedals);
        if (hasMedalChanges(normalized, charWithMedals)) {
          syncCharacterToBackend(charWithMedals).catch(() => {});
        }
      }).catch(() => {});

      return normalized;
    } catch (error: any) {
      handleDbError(error, 'upgrade');
      throw new Error('Connection error - upgrade not saved.');
    }
  }, [activeCharacter, awardDailyContracts, handleDbError, persistCharacter]);

  const buyShopOfferAction = useCallback(async (index: number): Promise<ShopPurchase | null> => {
    if (!activeCharacter?.id) return null;

    // Process idle gains before purchase
    await syncIdleBeforeAction();

    // Re-read freshest character: idle sync may have granted essence since render
    const baseChar = charRef.current ?? activeCharacter;

    const purchase = buyShopOfferUtil(index, baseChar, ITEM_ASSETS);
    if (!purchase) return null;

    const normalized = normalizeCharacter(purchase.character);

    try {
      await supabase
        .from('characters')
        .update({
          essence: normalized.essence,
          inventory: normalized.inventory,
        })
        .eq('id', baseChar.id!);
      persistCharacter(normalized);
      const purchasedOffer = getShopOfferPurchaseInfo(index);
      trackEvent('purchase', {
        offer: purchasedOffer?.label ?? `slot_${index}`,
        price: purchasedOffer?.price ?? 0,
      });
      // Mark sold-out ONLY after persistence succeeded — marking earlier showed
      // SOLD while a transient failure left essence/inventory untouched.
      markOfferPurchased(baseChar.id!, index, new Date().toISOString().slice(0, 10));
      if (getLockedOffer(baseChar.id!)?.index === index) {
        unlockShopSlot(baseChar.id!);
        setLockedShopOffer(null);
      }
      // Drop any stale queued snapshot (pre-purchase essence/inventory)
      pendingSyncCharRef.current = null;
      if (syncToBackendTimeoutRef.current !== null) {
        clearTimeout(syncToBackendTimeoutRef.current);
        syncToBackendTimeoutRef.current = null;
      }

      if (baseChar.id) {
        await awardDailyContracts(recordArtisanChallenge(baseChar.id));
      }

      // Non-blocking medal/achievement check
      checkAndApplyMedals(normalized, {}).then(charWithMedals => {
        persistCharacter(charWithMedals);
        if (hasMedalChanges(normalized, charWithMedals)) {
          syncCharacterToBackend(charWithMedals).catch(() => {});
        }
      }).catch(() => {});

      return { character: normalized, grantedItem: purchase.grantedItem };
    } catch (error: any) {
      handleDbError(error, 'shop-purchase');
      throw new Error('Connection error - purchase not saved.');
    }
  }, [activeCharacter, awardDailyContracts, handleDbError, persistCharacter]);

  const rerollShopOffersAction = useCallback(async (): Promise<ShopOffer[] | null> => {
    if (!activeCharacter?.id) return null;

    await syncIdleBeforeAction();

    // Re-read freshest character: idle sync may have granted essence since render
    const baseChar = charRef.current ?? activeCharacter;

    const result = rerollShopOffersUtil(baseChar, ITEM_ASSETS);
    if (!result) return null;

    const normalized = normalizeCharacter(result.character);

    try {
      await supabase
        .from('characters')
        .update({
          essence: normalized.essence,
        })
        .eq('id', baseChar.id!);
      persistCharacter(normalized);
      consumeShopRerollCredit(baseChar.id!, new Date().toISOString().slice(0, 10));
      markRerollUsed(baseChar.id!, new Date().toISOString().slice(0, 10));
      pendingSyncCharRef.current = null;
      if (syncToBackendTimeoutRef.current !== null) {
        clearTimeout(syncToBackendTimeoutRef.current);
        syncToBackendTimeoutRef.current = null;
      }

      checkAndApplyMedals(normalized, {}).then(charWithMedals => {
        persistCharacter(charWithMedals);
        if (hasMedalChanges(normalized, charWithMedals)) {
          syncCharacterToBackend(charWithMedals).catch(() => {});
        }
      }).catch(() => {});

      return result.offers;
    } catch (error: any) {
      handleDbError(error, 'shop-reroll');
      throw new Error('Connection error - reroll not saved.');
    }
  }, [activeCharacter, handleDbError, persistCharacter]);

  const lockShopOfferAction = useCallback((offer: ShopOffer): void => {
    const charId = activeCharacter?.id ?? activeCharacter?.seed;
    if (!charId) return;
    lockShopSlot(charId, offer);
    setLockedShopOffer(offer);
  }, [activeCharacter]);

  const unlockShopOfferAction = useCallback((): void => {
    const charId = activeCharacter?.id ?? activeCharacter?.seed;
    if (!charId) return;
    unlockShopSlot(charId);
    setLockedShopOffer(null);
  }, [activeCharacter]);

  const purchaseIdleBoostAction = useCallback(async (boostId: IdleBoostId): Promise<Character | null> => {
    if (!activeCharacter?.id) return null;

    await syncIdleBeforeAction();
    const baseChar = charRef.current ?? activeCharacter;
    const check = canPurchaseBoost(baseChar, boostId);
    if (!check.ok) return null;

    const updatedChar = purchaseBoost(baseChar, boostId);
    if (updatedChar === baseChar) return null;

    const normalized = normalizeCharacter(updatedChar);
    try {
      const { error } = await supabase
        .from('characters')
        .update({
          essence: normalized.essence,
          idle_boost_until: normalized.idleBoostUntil ?? null,
          idle_boost_mult: normalized.idleBoostMult ?? 1,
        })
        .eq('id', baseChar.id!);
      if (error) throw error;
      persistCharacter(normalized);
      trackEvent('purchase_idle_boost', {
        boostId,
        cost: (baseChar.essence ?? 0) - (normalized.essence ?? 0),
        level: normalized.level,
      });
      pendingSyncCharRef.current = null;
      if (syncToBackendTimeoutRef.current !== null) {
        clearTimeout(syncToBackendTimeoutRef.current);
        syncToBackendTimeoutRef.current = null;
      }
      return normalized;
    } catch (error: unknown) {
      handleDbError(error, 'idle-boost');
      throw new Error('Connection error - boost not saved.');
    }
  }, [activeCharacter, handleDbError, persistCharacter]);

  // Auto-retry DB connection when user returns to the page after being in background.
  // Prevents the app getting stuck in offline mode after transient network blips.
  // Android restores network a beat AFTER unlock: the first retry (and any
  // flush fired by resumed timers) can fail while radio is still connecting —
  // so we retry with backoff (2s, 6s) instead of a single immediate attempt,
  // and only clear the schedule once the healthcheck passes.
  useEffect(() => {
    if (dbAvailable) return
    const timers: ReturnType<typeof setTimeout>[] = []
    const attempt = () => {
      void retryConnection().then(ok => {
        if (!ok) return
        timers.forEach(clearTimeout)
      })
    }
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && !dbAvailable) {
        attempt()
        timers.push(setTimeout(attempt, 2000))
        timers.push(setTimeout(attempt, 6000))
      }
    }
    document.addEventListener('visibilitychange', handleVisibility)
    handleVisibility()
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility)
      timers.forEach(clearTimeout)
    }
  }, [dbAvailable, retryConnection])

  // Find opponent for matchmaking
  const findOpponentForPlayer = useCallback(async (): Promise<MatchmakingResult | null> => {
    if (!activeCharacter) return null;
    return await findOpponent(activeCharacter);
  }, [activeCharacter]);

  const value: GameContextType = {
    activeCharacter,
    loading,
    dbAvailable,
    lastXpGain,
    lastLevelUp,
    login,
    logout,
    setCharacter,
    updatePushSubscription,
    retryConnection,
    useFight,
    useBossFight,
    findOpponent: findOpponentForPlayer,
    startMatchmaking: startMatchmakingForPlayer,
    clearXpNotifications,
    allocateStatPoint,
    saveStatAllocations,
    saveEquipment,
    rollLootbox: rollLootboxForPlayer,
    setAutoMode,
    setAscensionLevel,
    performRebirth,
    deleteCharacter,
    syncCharacterToBackend,
    essence: activeCharacter?.essence ?? 0,
    addEssence,
    spendEssence,
    salvageItems,
    salvageBatch,
    fuseItems,
    upgradeItem,
    buyShopOffer: buyShopOfferAction,
    rerollShopOffers: rerollShopOffersAction,
    lockShopOffer: lockShopOfferAction,
    unlockShopOffer: unlockShopOfferAction,
    lockedShopOffer,
    purchaseIdleBoost: purchaseIdleBoostAction,
    lastUnlockedMedal,
    clearMedalNotification,
    pityCount: lootboxPityCount,
    epicPityCount: lootboxEpicPityCount,
    commonStreak: lootboxCommonStreak,
    pityTriggered: lastPityTriggered,
    crew,
  };

  return (
    <GameContext.Provider value={value}>
      {children}
    </GameContext.Provider>
  );
};

export const useGame = (): GameContextType => {
  const context = useContext(GameContext);
  if (context === undefined) {
    throw new Error('useGame must be used within a GameProvider');
  }
  return context;
};
