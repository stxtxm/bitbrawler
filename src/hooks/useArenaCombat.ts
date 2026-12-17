import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MonsterId } from '../data/monsterAssets';
import { ABYSSAL_BOSS_ID, BOSS_ID, STONE_BOSS_ID, BossId } from '../data/bossAssets';
import { getBiomeForCharacter, getUnlockedBiomes } from '../data/biomes';
import { GAME_RULES } from '../config/gameRules';
import { Character } from '../types/Character';
import { MatchmakingResult } from '../utils/matchmakingUtils';
import { generateMonster, getRandomMonsterId } from '../utils/monsterUtils';
import { getRushSpawnContext } from '../utils/biomeRushUtils';
import { getTacticalHint } from '../utils/tacticalLens';
import { getIntelAdvice, getIntelArchetype, suggestCounterItem } from '../utils/tacticalIntel';
import type { IntelCounterSuggestion } from '../utils/tacticalIntel';
import { getEquippedItems, getInventoryItems } from '../utils/equipmentUtils';
import { isBurstActive, getMaxDailyFights, isBurstBonusUsed, markBurstBonusUsed, getEffectiveFightsLeft, getMiddayRefillRemaining, getMiddayRefillBonus, markMiddayRefillUsed } from '../data/liveOps';
import { getDailyResetKey } from '../utils/dailyReset';
import { canWatchAd, consumeAd } from '../utils/rewardedAdUtils';
import { BURST_MUTATORS, getStoredBurstMutator, setStoredBurstMutator } from '../utils/burstMutator';
import type { BurstMutatorId } from '../utils/burstMutator';
import type { ArenaMode } from '../components/arena/arenaTypes';
import {
  buildBossCharacter,
  createBossProgress,
  ensureBossDailyReset,
  getBossAttacksLeft,
  getBossPityReductionPct,
  getBossProgressForId,
  isBossUnlocked,
  isBossUnlockedForCharacter,
} from '../utils/bossUtils';
import {
  detectBossPhaseChanges,
  getBossHpPhase,
  type BossHpPhase,
  type BossPhaseChange,
} from '../components/arena/bossCombat';
import {
  assignRival,
  getRival,
  getRivalHeadline,
  isRivalStale,
  recordRivalFight,
  selectRivalCandidate,
  type RivalState,
} from '../utils/rivalUtils';
import { getSeasonId } from '../utils/passMissionEvents';
import { recordMissionProgress } from '../utils/passMissionRewards';
import { getHpForVitality } from '../utils/statUtils';
import {
  isTrainingEligible,
  markTrainingCompleted,
  recordFirstSessionFight,
} from '../utils/firstSessionGuarantee';
import { buildFightOutcome, type CombatPerformance } from '../dualXP/combat';
import { commitActiveFight } from '../dualXP/store';

interface FightResult {
  xpGained: number;
  leveledUp: boolean;
  levelsGained: number;
  newLevel: number;
}

export type PveSubMode = 'field_ops' | 'raid_boss';

const FIELD_OPS_MIN_LEVEL = 5;
const FIELD_OPS_MAX_LEVEL = 29;

const TRAINING_OPPONENT_NAME = 'TRAINING BOT';
const TRAINING_POWER_RATIO = 0.6;
const TRAINING_DAMAGE_RATIO = 0.25;
const TRAINING_HP_RATIO = 0.1;
const TRAINING_MIN_HP = 10;

const buildTrainingOpponent = (player: Character): Character => {
  const scalePower = (value: number): number => Math.max(1, Math.round(value * TRAINING_POWER_RATIO));
  const scaleDamage = (value: number): number =>
    Math.max(1, Math.round(value * TRAINING_POWER_RATIO * TRAINING_DAMAGE_RATIO));
  const vitality = scalePower(player.vitality);
  const baseHp = player.maxHp || getHpForVitality(vitality, player.level);
  const hp = Math.max(TRAINING_MIN_HP, Math.round(baseHp * TRAINING_HP_RATIO));
  return {
    id: `training-${player.id ?? player.seed}`,
    seed: `training-${player.seed}`,
    name: TRAINING_OPPONENT_NAME,
    gender: player.gender,
    level: player.level,
    experience: 0,
    strength: scaleDamage(player.strength),
    vitality,
    dexterity: scalePower(player.dexterity),
    luck: scaleDamage(player.luck),
    intelligence: scaleDamage(player.intelligence),
    focus: scalePower(player.focus),
    hp,
    maxHp: hp,
    wins: 0,
    losses: 0,
    fightsLeft: 0,
    lastFightReset: Date.now(),
    isBot: true,
    equippedItems: { weapon: null, armor: null, accessory: null },
  };
};

type RewardedFightStatus = 'none' | 'available' | 'spent';

const REWARDED_FIGHT_STORAGE_PREFIX = 'bitbrawler_rewarded_fight_';

const getRewardedFightKey = (characterId: string, dayKey: string): string =>
  `${REWARDED_FIGHT_STORAGE_PREFIX}${characterId}_${dayKey}`;

const readRewardedFightStatus = (characterId: string, dayKey: string): RewardedFightStatus => {
  try {
    const raw = localStorage.getItem(getRewardedFightKey(characterId, dayKey));
    return raw === '1' ? 'available' : raw === '2' ? 'spent' : 'none';
  } catch {
    return 'none';
  }
};

const writeRewardedFightStatus = (characterId: string, dayKey: string, status: RewardedFightStatus): void => {
  try {
    const key = getRewardedFightKey(characterId, dayKey);
    if (status === 'none') localStorage.removeItem(key);
    else localStorage.setItem(key, status === 'available' ? '1' : '2');
  } catch {
    return;
  }
};

type UseFight = (
  won: boolean,
  xpGained: number,
  opponentName: string,
  opponentId: string,
  options?: { opponentLevel?: number; consumeEnergy?: boolean; pveMonsterId?: string },
) => Promise<FightResult | null>;

type UseBossFight = (
  won: boolean,
  xpGained: number,
  bossName: string,
  options?: { consumeEnergy?: boolean; characterOverride?: Character; bossHpLeft?: number; bossId?: BossId },
) => Promise<FightResult | null>;

interface UseArenaCombatOptions {
  character: Character | null;
  isOfflineMode: boolean;
  connectionMessage: string;
  ensureConnection: (message: string) => Promise<boolean>;
  openModal: (message: string) => void;
  startMatchmaking: () => Promise<MatchmakingResult | null>;
  findPreviewOpponent?: () => Promise<MatchmakingResult | null>;
  useFight: UseFight;
  useBossFight: UseBossFight;
  onLevelUp: (levelsGained: number, newLevel: number) => void;
  /** Salvage d'un id d'objet — utilisé par le salvage auto des équipements
   *  inutilisés en mode auto ([1387]). */
  salvageItems?: (itemId: string) => Promise<Character | null>;
}

const getErrorMessage = (error: unknown, fallback: string): string => {
  return error instanceof Error && error.message ? error.message : fallback;
};

const matchesRival = (opponent: Character | null | undefined, rival: RivalState | null): boolean => {
  if (!opponent || !rival) return false;
  return (opponent.id ?? opponent.seed) === rival.id;
};

const findRivalCharacter = (match: MatchmakingResult | null, rival: RivalState | null): Character | null => {
  if (!match || !rival) return null;
  const pool = [match.opponent, ...match.candidates];
  return pool.find((candidate) => (candidate.id ?? candidate.seed) === rival.id) ?? null;
};

export const useArenaCombat = ({
  character,
  isOfflineMode,
  connectionMessage,
  ensureConnection,
  openModal,
  salvageItems,
  startMatchmaking,
  findPreviewOpponent,
  useFight,
  useBossFight,
  onLevelUp,
}: UseArenaCombatOptions) => {
  const [mode, setMode] = useState<ArenaMode>('pve');
  const [pveSubMode, setPveSubMode] = useState<PveSubMode>('field_ops');
  const [matchmaking, setMatchmaking] = useState(false);
  const [combatData, setCombatData] = useState<MatchmakingResult | null>(null);
  const [pveMonster, setPveMonster] = useState<{ monsterId: MonsterId | BossId } | null>(null);
  const [previewMatch, setPreviewMatch] = useState<MatchmakingResult | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [rival, setRival] = useState<RivalState | null>(() => getRival());
  const [bossPhase, setBossPhase] = useState<BossHpPhase>(1);
  const [bossPhaseChanges, setBossPhaseChanges] = useState<BossPhaseChange[]>([]);
  const [lastBossPhaseChange, setLastBossPhaseChange] = useState<BossPhaseChange | null>(null);
  const bossPhaseHpRef = useRef<number | null>(null);
  const trainingFightRef = useRef(false);

  const previewOpponent = previewMatch?.opponent ?? null;
  const [suggestedCounter, setSuggestedCounter] = useState<IntelCounterSuggestion | null>(null);
  const lastIntelOpponentRef = useRef<string | null>(null);

  const playerLevel = character?.level ?? 1;
  const playerSeed = character?.seed ?? '';
  const isRivalMatch = matchesRival(previewOpponent, rival) || matchesRival(combatData?.opponent, rival);
  const rivalHeadline = useMemo(() => (rival ? getRivalHeadline(rival) : null), [rival]);

  const syncRivalFromMatch = useCallback((match: MatchmakingResult | null) => {
    if (!character || !match) return;
    const current = getRival();
    if (!isRivalStale(current, playerLevel)) return;
    const picked = selectRivalCandidate([match.opponent, ...match.candidates], playerLevel, playerSeed);
    if (picked) setRival(assignRival(picked));
  }, [character, playerLevel, playerSeed]);

  useEffect(() => {
    if (mode !== 'pvp') return;
    syncRivalFromMatch(previewMatch);
  }, [mode, previewMatch, syncRivalFromMatch]);

  const rewardedCharacterId = character?.id ?? character?.seed ?? 'default';
  const missionCharacterId = character?.id ?? character?.seed ?? 'default';
  const todayKey = getDailyResetKey(Date.now());
  const hasCharacter = !!character;
  const [rewardedFightStatus, setRewardedFightStatus] = useState<RewardedFightStatus>(() =>
    hasCharacter ? readRewardedFightStatus(rewardedCharacterId, todayKey) : 'none');
  useEffect(() => {
    setRewardedFightStatus(hasCharacter ? readRewardedFightStatus(rewardedCharacterId, todayKey) : 'none');
  }, [rewardedCharacterId, todayKey, hasCharacter]);

  const burstActive = isBurstActive();
  const maxDailyFights = getMaxDailyFights();
  const baseFightsLeft = character?.fightsLeft ?? 0;
  const middayRefillRemaining = getMiddayRefillRemaining();
  const middayRefillActive = getMiddayRefillBonus() > 0;
  const rewardedFightsLeft = rewardedFightStatus === 'available' ? 1 : 0;
  const effectiveFightsLeft = getEffectiveFightsLeft(baseFightsLeft) + rewardedFightsLeft;
  const fightsLeft = effectiveFightsLeft;
  const [burstMutator, setBurstMutator] = useState<BurstMutatorId | null>(() => getStoredBurstMutator());
  const [draftChoices, setDraftChoices] = useState<BurstMutatorId[] | null>(null);
  const canPickMutator = burstActive && !!character && draftChoices !== null;
  const bossProgress = character?.bossProgress
    ? ensureBossDailyReset(character.bossProgress)
    : null;
  const bossAttacksLeft = getBossAttacksLeft(character?.bossProgress);
  const bossUnlocked = !!character && isBossUnlocked(character.level);

  const stoneRaw = character ? getBossProgressForId(character, STONE_BOSS_ID) : undefined;
  const stoneProgress = stoneRaw ? ensureBossDailyReset(stoneRaw) : null;
  const stoneAttacksLeft = getBossAttacksLeft(stoneRaw as any);
  const stoneUnlocked = !!character && isBossUnlockedForCharacter(character, STONE_BOSS_ID);
  const stoneKills = stoneProgress?.totalKills ?? 0;

  const abyssalRaw = character ? (getBossProgressForId(character, ABYSSAL_BOSS_ID) ?? (character as any).abyssalBossProgress) : undefined;
  const abyssalProgress = abyssalRaw ? ensureBossDailyReset(abyssalRaw) : null;
  const abyssalAttacksLeft = getBossAttacksLeft(abyssalRaw as any);
  const abyssalUnlocked = !!character && isBossUnlockedForCharacter(character, ABYSSAL_BOSS_ID);
  const voidTitanKills = bossProgress?.totalKills ?? character?.bossProgress?.totalKills ?? 0;

  const stoneBossVisible = voidTitanKills > 0;
  const abyssalBossVisible = stoneKills > 0;
  const nextBossVisible = stoneBossVisible; // compat prop: au moins un boss suivant visible

  const [selectedBossId, setSelectedBossId] = useState<BossId>(BOSS_ID);
  const bossSelectInitRef = useRef<string | null>(null);
  useEffect(() => {
    if (!character) return;
    const key = `${character.id ?? character.seed}:${stoneBossVisible}:${abyssalBossVisible}:${stoneUnlocked}:${abyssalUnlocked}`;
    if (bossSelectInitRef.current === key) return;
    bossSelectInitRef.current = key;
    if (abyssalUnlocked) setSelectedBossId(ABYSSAL_BOSS_ID);
    else if (stoneUnlocked || stoneBossVisible) setSelectedBossId(STONE_BOSS_ID);
    else setSelectedBossId(BOSS_ID);
  }, [character?.id, character?.seed, stoneBossVisible, abyssalBossVisible, stoneUnlocked, abyssalUnlocked]);

  const effectiveBossId: BossId =
    selectedBossId === ABYSSAL_BOSS_ID && nextBossVisible ? ABYSSAL_BOSS_ID
    : selectedBossId === STONE_BOSS_ID && stoneBossVisible ? STONE_BOSS_ID
    : BOSS_ID;
  const effectiveBossProgress = effectiveBossId === ABYSSAL_BOSS_ID ? abyssalProgress
    : effectiveBossId === STONE_BOSS_ID ? stoneProgress
    : bossProgress;
  const effectiveAttacksLeft = effectiveBossId === ABYSSAL_BOSS_ID ? abyssalAttacksLeft
    : effectiveBossId === STONE_BOSS_ID ? stoneAttacksLeft
    : bossAttacksLeft;
  const effectiveUnlocked = effectiveBossId === ABYSSAL_BOSS_ID ? abyssalUnlocked
    : effectiveBossId === STONE_BOSS_ID ? stoneUnlocked
    : bossUnlocked;
  const effectivePityReduction = getBossPityReductionPct(effectiveBossProgress ?? undefined, effectiveBossId);
  const effectivePityStacks = effectiveBossProgress?.pityStacks ?? 0;

  const hasPendingFight = !!character?.pendingFight;
  const autoMode = !!character?.autoMode;
  const canClaimRewardedFight = hasCharacter
    && !isOfflineMode
    && !hasPendingFight
    && !autoMode
    && fightsLeft === 0
    && rewardedFightStatus === 'none'
    && canWatchAd('fight_bonus', rewardedCharacterId);

  const pveMode = mode === 'pve' || mode === 'boss';
  const bossMode = mode === 'boss';
  const bossPatternsEnabled = combatData?.matchType === 'boss';
  const pveFightsLeft = character?.pveFightsLeft ?? GAME_RULES.COMBAT.MAX_DAILY_PVE_FIGHTS;
  const fieldOpsUnlocked = !!character
    && character.level >= FIELD_OPS_MIN_LEVEL
    && character.level <= FIELD_OPS_MAX_LEVEL;
  const fieldOpsMode = mode === 'pve' && pveSubMode === 'field_ops' && fieldOpsUnlocked;

  const canFight = !!character
    && !isOfflineMode
    && !hasPendingFight
    && !autoMode
    && (bossMode
      ? effectiveUnlocked && effectiveAttacksLeft > 0
      : mode === 'pve'
        ? fieldOpsMode && pveFightsLeft > 0
        : mode === 'pvp' && fightsLeft > 0);

  const resetBossPhaseTracking = useCallback((hp: number, maxHp: number) => {
    bossPhaseHpRef.current = hp;
    setBossPhase(getBossHpPhase(hp, maxHp));
    setBossPhaseChanges([]);
    setLastBossPhaseChange(null);
  }, []);

  const syncBossPhaseFromHp = useCallback((hp: number, maxHp: number) => {
    const previousHp = bossPhaseHpRef.current ?? maxHp;
    const changes = detectBossPhaseChanges(previousHp, hp, maxHp);
    bossPhaseHpRef.current = hp;
    setBossPhase(getBossHpPhase(hp, maxHp));
    if (changes.length > 0) {
      setBossPhaseChanges((current) => [...current, ...changes]);
      setLastBossPhaseChange(changes[changes.length - 1]);
    }
    return changes;
  }, []);

  const onModeChange = useCallback((next: ArenaMode) => {
    setMode(next);
    setPreviewMatch(null);
    setPreviewLoading(false);
  }, []);

  const onPveSubModeChange = useCallback((next: PveSubMode) => {
    setPveSubMode(next);
  }, []);

  const onSelectBoss = useCallback((bossId: BossId) => {
    if (bossId === STONE_BOSS_ID && !stoneBossVisible) return;
    if (bossId === ABYSSAL_BOSS_ID && !nextBossVisible) return;
    setSelectedBossId(bossId);
  }, [stoneBossVisible, nextBossVisible]);

  const claimRewardedFight = useCallback((): boolean => {
    if (!character || rewardedFightStatus !== 'none') return false;
    if (!consumeAd('fight_bonus', rewardedCharacterId)) return false;
    writeRewardedFightStatus(rewardedCharacterId, todayKey, 'available');
    setRewardedFightStatus('available');
    return true;
  }, [character, rewardedCharacterId, rewardedFightStatus, todayKey]);

  const consumeRewardedFight = useCallback(() => {
    if (rewardedFightStatus !== 'available') return;
    writeRewardedFightStatus(rewardedCharacterId, todayKey, 'spent');
    setRewardedFightStatus('spent');
  }, [rewardedCharacterId, rewardedFightStatus, todayKey]);

  const onFight = useCallback(async () => {
    if (!character || matchmaking || hasPendingFight || character.autoMode) return;
    if (mode === 'pve' && (!fieldOpsMode || pveFightsLeft <= 0)) return;
    const canProceed = await ensureConnection(connectionMessage);
    if (!canProceed) return;

    if (window.navigator.vibrate) window.navigator.vibrate(80);

    if (bossMode) {
      try {
        const bossId = effectiveBossId;
        const existing = bossId === ABYSSAL_BOSS_ID
          ? (getBossProgressForId(character, ABYSSAL_BOSS_ID) ?? (character as any).abyssalBossProgress)
          : bossId === STONE_BOSS_ID
            ? getBossProgressForId(character, STONE_BOSS_ID)
            : character.bossProgress;
        const progress = existing
          ? ensureBossDailyReset(existing)
          : createBossProgress(character, Date.now(), bossId);
        resetBossPhaseTracking(progress.bossHp, progress.bossMaxHp);
        const boss = buildBossCharacter(character, progress.bossHp, bossId, progress.pityStacks ?? 0);
        setPveMonster({ monsterId: bossId as any });
        setCombatData({ opponent: boss, matchType: 'boss', candidates: [] });
      } catch (error: unknown) {
        console.error('Boss generation failed:', error);
        openModal(connectionMessage);
      }
      return;
    }

    if (mode === 'pve') {
      try {
        const biomeId = getBiomeForCharacter(character).id;
        const rush = getRushSpawnContext(getUnlockedBiomes(character).map((biome) => biome.id));
        const monsterId = getRandomMonsterId(character.level, biomeId, undefined, rush);
        const monster = generateMonster(monsterId, character.level, character.ascensionLevel ?? 0);
        setPveMonster({ monsterId });
        setCombatData({ opponent: monster, matchType: 'pve', candidates: [] });
      } catch (error: unknown) {
        console.error('Field ops monster generation failed:', error);
        openModal(connectionMessage);
      }
      return;
    }

    if (mode === 'pvp' && isTrainingEligible(character.id ?? '')) {
      trainingFightRef.current = true;
      setCombatData({ opponent: buildTrainingOpponent(character), matchType: 'balanced', candidates: [] });
      setPreviewMatch(null);
      setPreviewLoading(false);
      return;
    }

    if (previewMatch) {
      setCombatData(previewMatch);
      consumeRewardedFight();
      setPreviewMatch(null);
      setPreviewLoading(false);
      return;
    }

    if (mode === 'pvp' && baseFightsLeft <= 0 && rewardedFightsLeft > 0 && typeof findPreviewOpponent === 'function') {
      try {
        const match = await findPreviewOpponent();
        if (match?.opponent) {
          setCombatData(match);
          consumeRewardedFight();
          setPreviewMatch(null);
          setPreviewLoading(false);
          return;
        }
      } catch (error: unknown) {
        console.error('Rewarded fight matchmaking failed:', error);
        openModal(connectionMessage);
        return;
      }
    }

    setMatchmaking(true);
    setPreviewMatch(null);
    try {
      const match = await startMatchmaking();
      if (!match) {
        openModal('No opponents found! Try again later.');
        return;
      }
      syncRivalFromMatch(match);
      setCombatData(match);
      consumeRewardedFight();
    } catch (error: unknown) {
      console.error('Matchmaking failed:', error);
      openModal(connectionMessage);
    } finally {
      setMatchmaking(false);
    }
  }, [
    baseFightsLeft,
    character,
    connectionMessage,
    consumeRewardedFight,
    ensureConnection,
    findPreviewOpponent,
    hasPendingFight,
    matchmaking,
    openModal,
    previewMatch,
    bossMode,
    effectiveBossId,
    fieldOpsMode,
    mode,
    pveFightsLeft,
    rewardedFightsLeft,
    startMatchmaking,
    syncRivalFromMatch,
  ]);

  const pickRivalOpponent = useCallback((match: MatchmakingResult): Character | null => {
    const current = getRival();
    const found = findRivalCharacter(match, current);
    if (found) return found;
    const picked = selectRivalCandidate([match.opponent, ...match.candidates], playerLevel, playerSeed);
    if (!picked) return null;
    setRival(assignRival(picked));
    return picked;
  }, [playerLevel, playerSeed]);

  const onFightRival = useCallback(async () => {
    if (!character || matchmaking || hasPendingFight || character.autoMode) return;
    if (mode !== 'pvp' || fightsLeft <= 0) return;
    const canProceed = await ensureConnection(connectionMessage);
    if (!canProceed) return;

    if (window.navigator.vibrate) window.navigator.vibrate(80);

    let match = previewMatch;
    if (!match) {
      setMatchmaking(true);
      try {
        match = await startMatchmaking();
      } catch (error: unknown) {
        console.error('Rival matchmaking failed:', error);
        openModal(connectionMessage);
        return;
      } finally {
        setMatchmaking(false);
      }
    }
    if (!match) {
      openModal('No opponents found! Try again later.');
      return;
    }
    const opponent = pickRivalOpponent(match) ?? match.opponent;
    const matchType = match.matchType === 'pve' || match.matchType === 'boss' ? 'balanced' : match.matchType;
    setCombatData({ opponent, matchType, candidates: match.candidates });
    consumeRewardedFight();
    setPreviewMatch(null);
    setPreviewLoading(false);
  }, [
    character,
    connectionMessage,
    consumeRewardedFight,
    ensureConnection,
    fightsLeft,
    hasPendingFight,
    matchmaking,
    mode,
    openModal,
    pickRivalOpponent,
    previewMatch,
    startMatchmaking,
  ]);

  const pickBurstMutator = useCallback((id: BurstMutatorId) => {
    setStoredBurstMutator(id);
    setBurstMutator(id);
    setDraftChoices(null);
  }, []);

  const openBurstDraft = useCallback(() => {
    if (!burstActive) return;
    const ids = BURST_MUTATORS.map(m => m.id);
    const shuffled = [...ids].sort(() => Math.random() - 0.5).slice(0, 3);
    setDraftChoices(shuffled.length === 3 ? shuffled : ids);
  }, [burstActive]);

  const onCombatComplete = useCallback(async (
    won: boolean,
    xpGained: number,
    bossHpLeft?: number,
    performance?: CombatPerformance,
  ) => {
    try {
      const isTrainingFight = trainingFightRef.current;
      const resolvedWon = isTrainingFight ? true : won;
      const isPveFight = combatData?.matchType === 'pve';
      const wasBurstBonusFight = !isTrainingFight && !isPveFight && burstActive && baseFightsLeft === 0 && !isBurstBonusUsed();
      const wasMiddayBonusFight = !isTrainingFight
        && !wasBurstBonusFight
        && !isPveFight
        && combatData?.matchType !== 'boss'
        && baseFightsLeft === 0
        && getMiddayRefillRemaining() > 0
        && character?.pendingFight?.bonusFight !== 'midday';
      const opponentName = combatData?.opponent.name ?? 'UNKNOWN';
      const bossIdForFight = (pveMonster?.monsterId as BossId) ?? effectiveBossId;
      const resolvedBossHpLeft = bossHpLeft ?? combatData?.opponent.hp;
      if (combatData?.matchType === 'boss' && typeof resolvedBossHpLeft === 'number') {
        syncBossPhaseFromHp(resolvedBossHpLeft, combatData.opponent.maxHp);
      }
      if (resolvedWon) {
        recordMissionProgress('fight', getSeasonId(), missionCharacterId);
      }
      /* eslint-disable react-hooks/rules-of-hooks -- callbacks, not hooks */
      const result = combatData?.matchType === 'boss'
        ? await useBossFight(resolvedWon, xpGained, opponentName, {
            bossHpLeft: resolvedBossHpLeft ?? combatData.opponent.hp,
            bossId: bossIdForFight,
          })
        : await useFight(resolvedWon, xpGained, opponentName, combatData?.opponent.id ?? '', isPveFight
            ? { consumeEnergy: false, pveMonsterId: pveMonster?.monsterId }
            : { opponentLevel: combatData?.opponent.level });
      /* eslint-enable react-hooks/rules-of-hooks */
      if (result) {
        commitActiveFight(
          result.xpGained,
          buildFightOutcome({
            won,
            player: character,
            opponent: combatData?.opponent,
            ...performance,
          }),
          character?.id ?? character?.seed,
        );
      }
      const currentRival = getRival();
      const isPvpFight = !isPveFight && combatData?.matchType !== 'boss';
      if (isPvpFight && currentRival && matchesRival(combatData?.opponent, currentRival)) {
        setRival(recordRivalFight(currentRival, resolvedWon));
      }
      if (wasBurstBonusFight) markBurstBonusUsed();
      if (wasMiddayBonusFight) markMiddayRefillUsed();
      if (burstActive && combatData?.matchType !== 'boss') {
        const ids = BURST_MUTATORS.map(m => m.id);
        const shuffled = [...ids].sort(() => Math.random() - 0.5).slice(0, 3);
        setDraftChoices(shuffled.length === 3 ? shuffled : ids);
      }
      if (result?.leveledUp) {
        onLevelUp(result.levelsGained, result.newLevel);
      }
      if (isTrainingFight) {
        trainingFightRef.current = false;
        const trainingCharacterId = character?.id;
        if (trainingCharacterId) {
          markTrainingCompleted(trainingCharacterId);
          recordFirstSessionFight(trainingCharacterId);
        }
      }
    } catch (error: unknown) {
      console.error('Fight result save failed:', error);
      openModal(getErrorMessage(error, connectionMessage));
    }
  }, [burstActive, baseFightsLeft, character?.id, character?.pendingFight?.bonusFight, combatData, connectionMessage, missionCharacterId, onLevelUp, openModal, useBossFight, useFight, pveMonster, effectiveBossId, mode, bossMode, onModeChange, syncBossPhaseFromHp]);

  const onCloseCombat = useCallback(() => {
    trainingFightRef.current = false;
    setCombatData(null);
    setPveMonster(null);
    setPreviewMatch(null);
    setPreviewLoading(false);
  }, []);

  const tacticalHint = useMemo(() => {
    if (!character || !previewOpponent) return null;
    return getTacticalHint(character, previewOpponent);
  }, [character, previewOpponent]);

  const tacticalIntel = useMemo(() => {
    if (!character || !previewOpponent) return null;
    const archetype = getIntelArchetype(previewOpponent);
    const advice = getIntelAdvice(archetype);
    return { archetype: advice.label, advice: advice.tip };
  }, [character, previewOpponent]);

  useEffect(() => {
    const opponentKey = previewOpponent
      ? `${previewOpponent.id ?? ''}:${previewOpponent.name ?? ''}:${previewOpponent.level ?? ''}`
      : null;
    if (lastIntelOpponentRef.current === opponentKey) return;
    lastIntelOpponentRef.current = opponentKey;
    setSuggestedCounter(null);
  }, [previewOpponent]);

  const onSuggestCounter = useCallback(() => {
    if (!character || !previewOpponent) return;
    const suggestion = suggestCounterItem(character, previewOpponent);
    setSuggestedCounter(suggestion);
  }, [character, previewOpponent]);

  const previewInFlightRef = useRef(false);
  useEffect(() => {
    if (mode !== 'pvp' || isOfflineMode || !character || hasPendingFight || autoMode || combatData || previewMatch) return;
    if (fightsLeft <= 0) return;
    if (isTrainingEligible(character.id ?? '')) return;
    if (typeof findPreviewOpponent !== 'function') return;
    if (previewInFlightRef.current) return;
    previewInFlightRef.current = true;
    setPreviewLoading(true);
    try {
      const maybePromise = findPreviewOpponent();
      if (!maybePromise || typeof (maybePromise as Promise<unknown>).then !== 'function') {
        previewInFlightRef.current = false;
        setPreviewLoading(false);
        return;
      }
      (maybePromise as Promise<MatchmakingResult | null>)
        .then((match) => {
          if (match?.opponent) setPreviewMatch(match);
        })
        .catch(() => {})
        .finally(() => {
          previewInFlightRef.current = false;
          setPreviewLoading(false);
        });
    } catch {
      previewInFlightRef.current = false;
      setPreviewLoading(false);
    }
  }, [mode, isOfflineMode, character, hasPendingFight, autoMode, combatData, previewMatch, fightsLeft, findPreviewOpponent]);

  // Auto mode — salvage l'équipement que le personnage n'utilise plus (#1387).
  // GARDE-FOU ANTI-FREEZE : le timer ne redémarre PAS à chaque changement du
  // personnage (un salvage le modifie → effet rejoué → salvage infini). Le
  // personnage est lu via une ref, l'effet ne dépend que de l'auto-mode.
  const salvageCharRef = useRef(character);
  useEffect(() => { salvageCharRef.current = character; }, [character]);
  useEffect(() => {
    if (!autoMode || isOfflineMode || !salvageItems) return;
    const tick = async () => {
      const char = salvageCharRef.current;
      if (!char || char.autoMode !== true) return;
      try {
        const equippedIds = new Set(getEquippedItems(char).map((item) => item.id));
        const bag = getInventoryItems(char)
          .filter((item) => !equippedIds.has(item.id))
          .slice(0, 2);
        for (const item of bag) await salvageItems(item.id);
      } catch { /* best-effort — l'auto-salvage ne doit jamais bloquer */ }
    };
    const timer = setInterval(tick, 20000);
    return () => clearInterval(timer);
  }, [autoMode, isOfflineMode, salvageItems]);

  const actionPanelProps = useMemo(() => ({
    mode,
    pveMode: mode === 'pve',
    pveSubMode,
    onPveSubModeChange,
    canFight,
    matchmaking,
    hasPendingFight,
    autoMode,
    isOfflineMode,
    fightsLeft,
    maxDailyFights,
    middayRefillActive,
    middayRefillRemaining,
    canClaimRewardedFight,
    onClaimRewardedFight: claimRewardedFight,
    onFight,
    onModeChange,
    tacticalOpponent: previewOpponent,
    tacticalHint,
    tacticalIntel,
    suggestedCounter,
    onSuggestCounter,
  }), [
    autoMode,
    canClaimRewardedFight,
    canFight,
    claimRewardedFight,
    fightsLeft,
    hasPendingFight,
    isOfflineMode,
    matchmaking,
    maxDailyFights,
    middayRefillActive,
    middayRefillRemaining,
    mode,
    onFight,
    onModeChange,
    onPveSubModeChange,
    onSuggestCounter,
    previewOpponent,
    pveSubMode,
    suggestedCounter,
    tacticalHint,
    tacticalIntel,
  ]);

  const bossScreenProps = useMemo(() => ({
    mode,
    onModeChange,
    bossId: effectiveBossId,
    bossProgress: effectiveBossProgress,
    bossUnlocked: effectiveUnlocked,
    attacksLeft: effectiveAttacksLeft,
    canFight,
    onFight,
    matchmaking,
    hasPendingFight,
    autoMode,
    isOfflineMode,
    nextBossVisible,
    stoneBossVisible,
    abyssalBossVisible,
    stoneUnlocked,
    abyssalUnlocked,
    voidTitanKills,
    stoneKills,
    abyssalKills: abyssalProgress?.totalKills ?? 0,
    selectedBossId: effectiveBossId,
    onSelectBoss,
    bossPhase,
    lastBossPhaseChange,
  }), [
    abyssalBossVisible,
    abyssalUnlocked,
    autoMode,
    canFight,
    effectiveAttacksLeft,
    effectiveBossId,
    effectiveBossProgress,
    effectiveUnlocked,
    hasPendingFight,
    isOfflineMode,
    matchmaking,
    mode,
    nextBossVisible,
    onFight,
    onModeChange,
    onSelectBoss,
    stoneBossVisible,
    stoneKills,
    stoneUnlocked,
    voidTitanKills,
    abyssalProgress?.totalKills,
    bossPhase,
    lastBossPhaseChange,
  ]);

  return {
    mode,
    pveMode,
    pveSubMode,
    onPveSubModeChange,
    matchmaking,
    combatData,
    pveMonster,
    fightsLeft,
    pveFightsLeft,
    maxDailyFights,
    burstActive,
    burstMutator,
    draftChoices,
    canPickMutator,
    pickBurstMutator,
    openBurstDraft,
    hasPendingFight,
    autoMode,
    canFight,
    bossUnlocked,
    bossAttacksLeft: effectiveAttacksLeft,
    bossProgress: effectiveBossProgress,
    bossPityStacks: effectivePityStacks,
    bossPityReduction: effectivePityReduction,
    previewOpponent,
    tacticalHint,
    tacticalIntel,
    suggestedCounter,
    onSuggestCounter,
    previewLoading,
    rival,
    rivalHeadline,
    isRivalMatch,
    onFightRival,
    canClaimRewardedFight,
    claimRewardedFight,
    onFight,
    onCombatComplete,
    onCloseCombat,
    actionPanelProps,
    bossScreenProps,
    bossPhase,
    bossPhaseChanges,
    lastBossPhaseChange,
    bossPatternsEnabled,
  };
};
