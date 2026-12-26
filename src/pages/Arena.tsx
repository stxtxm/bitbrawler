import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ActionPanel } from '../components/arena/ActionPanel';
import { ArenaHeader } from '../components/arena/ArenaHeader';
import { BossScreen } from '../components/arena/BossScreen';
import { CharacterDisplay } from '../components/arena/CharacterDisplay';
import { ComebackPanel } from '../components/arena/ComebackPanel';
import { CrewPanel } from '../components/arena/CrewPanel';
import { InventoryPanel } from '../components/arena/InventoryPanel';
import { LiveOpsHud } from '../components/arena/LiveOpsHud';
import { SessionWrapPanel } from '../components/arena/SessionWrapPanel';
import { SettingsPanel } from '../components/arena/SettingsPanel';
import ConnectionModal from '../components/ConnectionModal';
import { CombatView } from '../components/CombatView';
import { useGame } from '../context/GameContext';
import { useArenaCombat } from '../hooks/useArenaCombat';
import { useArenaLevelUp } from '../hooks/useArenaLevelUp';
import { useConnectionGate } from '../hooks/useConnectionGate';
import { useDualXpSession } from '../hooks/useDualXpSession';
import type { CombatPerformance } from '../dualXP/combat';
import { useIdleCombat } from '../hooks/useIdleCombat';
import { useInventory } from '../hooks/useInventory';
import { useInventoryAutopilot } from '../hooks/useInventoryAutopilot';
import { useModalExitTransition } from '../hooks/useModalExitTransition';
import { useNotification } from '../hooks/useNotification';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useSettings } from '../hooks/useSettings';
import { useSound } from '../hooks/useSound';
import { useActiveXpMilestones } from '../hooks/useActiveXpMilestones';
import { ActiveXpMilestoneToast } from '../components/ActiveXpMilestoneToast';
import { formatResetCountdown, getDailyResetKey, getNextDailyResetAt } from '../utils/dailyReset';
import { applyEquipmentToCharacter } from '../utils/equipmentUtils';
import { GAME_RULES } from '../config/gameRules';
import { isBiomeUnlocked } from '../data/biomes';
import { getWeekendSurgeState } from '../data/events';
import { getBurstState, getSurgeBiome } from '../data/liveOps';
import {
  getConsecutiveLosses,
  getSecondWindEssence,
  getRecoveryQuest,
  loadRecoveries,
  getComebackBadge,
} from '../utils/comebackUtils';
import { buildSessionWrapSummary } from '../utils/sessionWrapUtils';
import { getRebirthPreview } from '../utils/rebirthUtils';
import type { ArenaIdleViewModel, ArenaStatOption } from '../components/arena/arenaTypes';
import type { DualXpIndicatorProps } from '../components/arena/DualXpIndicator';

const connectionMessage = 'Connect to battle and sync your progress.';

const Arena = () => {
  const {
    activeCharacter,
    logout,
    useFight,
    useBossFight,
    startMatchmaking,
    findOpponent,
    lastXpGain,
    clearXpNotifications,
    dbAvailable,
    saveStatAllocations,
    saveEquipment,
    rollLootbox,
    setAutoMode,
    deleteCharacter,
    setCharacter,
    syncCharacterToBackend,
    pityCount,
    epicPityCount,
    commonStreak,
    pityTriggered,
    essence,
    salvageItems,
    salvageBatch,
    upgradeItem,
    purchaseIdleBoost,
    setAscensionLevel,
    performRebirth,
    crew,
  } = useGame();
  const [crewOpen, setCrewOpen] = useState(false);
  const [idleBoostPurchasing, setIdleBoostPurchasing] = useState(false);
  const [ascensionUpdating, setAscensionUpdating] = useState(false);
  const [rebirthPending, setRebirthPending] = useState(false);
  const { ensureConnection, openModal, closeModal, connectionModal } = useConnectionGate();
  const { play, enabled, setEnabled } = useSound();
  const { notify } = useNotification();
  const navigate = useNavigate();
  const isOnline = useOnlineStatus();
  const isOfflineMode = !isOnline || !dbAvailable;
  
  // Active XP milestones
  const { lastUnlockedMilestone, dismiss: dismissMilestone } = useActiveXpMilestones(
    activeCharacter?.id || activeCharacter?.seed,
    activeCharacter?.activeXp || 0
  );

  const levelUp = useArenaLevelUp({
    character: activeCharacter,
    lastXpGain,
    clearXpNotifications,
    setCharacter,
    saveStatAllocations,
    play,
  });

  const combat = useArenaCombat({
    character: activeCharacter,
    isOfflineMode,
    connectionMessage,
    ensureConnection,
    openModal,
    startMatchmaking,
    findPreviewOpponent: findOpponent,
    useFight,
    useBossFight,
    onLevelUp: levelUp.queueLevelUp,
    salvageItems,
  });

  const idle = useIdleCombat({
    character: activeCharacter,
    isPaused: combat.mode !== 'pve' || combat.combatData !== null,
    onCharacterUpdate: setCharacter,
    onSyncCharacter: syncCharacterToBackend,
    onLevelUp: levelUp.queueLevelUp,
  });

  const dualXp = useDualXpSession(activeCharacter?.id ?? activeCharacter?.seed, activeCharacter?.dualXp);
  const dualXpIndicator = useMemo<DualXpIndicatorProps>(() => ({
    activeXp: dualXp.activeXp,
    passiveXp: dualXp.passiveXp,
    passiveRatio: dualXp.passiveRatio,
    passiveCapped: dualXp.passiveCapped,
    winStreak: dualXp.synergy.winStreak,
    comboStacks: dualXp.synergy.comboStacks,
    synergyMultiplier: dualXp.synergy.total,
    harmonyElement: dualXp.synergy.harmonyElement,
    passiveShare: dualXp.passiveShare,
    streakMultiplier: dualXp.synergy.streak,
  }), [
    dualXp.activeXp,
    dualXp.passiveXp,
    dualXp.passiveRatio,
    dualXp.passiveCapped,
    dualXp.passiveShare,
    dualXp.synergy.comboStacks,
    dualXp.synergy.harmonyElement,
    dualXp.synergy.streak,
    dualXp.synergy.total,
    dualXp.synergy.winStreak,
  ]);

  const handleDeleted = useCallback(() => {
    setTimeout(() => navigate('/'), 0);
  }, [navigate]);

  const inventory = useInventory({
    character: activeCharacter,
    isOfflineMode,
    connectionMessage,
    ensureConnection,
    openModal,
    play,
    rollLootbox,
    setCharacter,
    saveEquipment,
  });

  const autopilot = useInventoryAutopilot();
  const handleApplyAutopilot = useCallback((ids: string[]) => salvageBatch(ids), [salvageBatch]);
  const handleToggleAutopilot = useCallback(() => {
    autopilot.setEnabled(!autopilot.rules.enabled);
  }, [autopilot]);

  const settings = useSettings({
    character: activeCharacter,
    isOfflineMode,
    connectionMessage,
    ensureConnection,
    openModal,
    setAutoMode,
    deleteCharacter,
    onDeleted: handleDeleted,
  });

  // Transitions de sortie des modales : le panneau reste monté 220ms avec la
  // classe `closing` le temps que l'animation CSS se joue.
  const inventoryTransition = useModalExitTransition(inventory.inventoryOpen);
  const settingsTransition = useModalExitTransition(settings.settingsOpen);

  const rebirthPreview = useMemo(
    () => (activeCharacter ? getRebirthPreview(activeCharacter) : null),
    [activeCharacter],
  );

  const handlePerformRebirth = useCallback(async () => {
    if (rebirthPending) return;
    setRebirthPending(true);
    try {
      const success = await performRebirth();
      if (success) settings.onReturnToMain();
    } finally {
      setRebirthPending(false);
    }
  }, [performRebirth, rebirthPending, settings.onReturnToMain]);

  const [sessionWrapOpen, setSessionWrapOpen] = useState(false);
  const sessionWrapStateRef = useRef({ shownDay: '', dismissed: false });
  const sessionWrapCountdownRef = useRef('');
  // Énergie affichée dans le panneau au moment de l'ouverture (0 après la
  // dernière action). Trois jauges distinctes : PvP = fightsLeft, Field Ops =
  // pveFightsLeft, boss = attaques restantes.
  const sessionWrapEnergyRef = useRef({ left: 0, max: 5 });
  const quotaRef = useRef({
    fightsLeft: combat.fightsLeft,
    pveFightsLeft: combat.pveFightsLeft ?? GAME_RULES.COMBAT.MAX_DAILY_PVE_FIGHTS,
    maxFights: combat.actionPanelProps.maxDailyFights ?? 5,
    attacksLeft: combat.bossAttacksLeft,
    boss: combat.combatData?.matchType === 'boss',
    fieldOps: combat.mode === 'pve' && combat.pveSubMode === 'field_ops',
  });
  quotaRef.current = {
    fightsLeft: combat.actionPanelProps.fightsLeft ?? combat.fightsLeft,
    pveFightsLeft: combat.pveFightsLeft ?? GAME_RULES.COMBAT.MAX_DAILY_PVE_FIGHTS,
    maxFights: combat.actionPanelProps.maxDailyFights ?? 5,
    attacksLeft: combat.bossScreenProps.attacksLeft ?? combat.bossAttacksLeft,
    boss: combat.combatData?.matchType === 'boss' || combat.mode === 'boss',
    fieldOps: combat.mode === 'pve' && combat.pveSubMode === 'field_ops',
  };

  const openSessionWrap = useCallback(() => {
    const state = sessionWrapStateRef.current;
    if (state.dismissed) return;
    const today = getDailyResetKey(Date.now());
    if (state.shownDay === today) return;
    const quota = quotaRef.current;
    const remaining = quota.boss
      ? quota.attacksLeft - 1
      : quota.fieldOps
        ? quota.pveFightsLeft - 1
        : quota.fightsLeft - 1;
    if (remaining > 0) return;
    state.shownDay = today;
    sessionWrapCountdownRef.current = formatResetCountdown(getNextDailyResetAt());
    sessionWrapEnergyRef.current = {
      left: Math.max(0, remaining),
      max: quota.boss
        ? GAME_RULES.BOSS.MAX_DAILY_ATTACKS
        : quota.fieldOps
          ? GAME_RULES.COMBAT.MAX_DAILY_PVE_FIGHTS
          : quota.maxFights,
    };
    setSessionWrapOpen(true);
  }, []);

  const closeSessionWrap = useCallback(() => {
    sessionWrapStateRef.current.dismissed = true;
    setSessionWrapOpen(false);
  }, []);

  const handleCombatComplete = useCallback(async (
    won: boolean,
    xpGained: number,
    bossHpLeft?: number,
    performance?: CombatPerformance,
  ) => {
    await combat.onCombatComplete(won, xpGained, bossHpLeft, performance);
    openSessionWrap();
  }, [combat.onCombatComplete, openSessionWrap]);

  const sessionWrapSummary = useMemo(() => activeCharacter
    ? buildSessionWrapSummary({
        character: activeCharacter,
        fightHistory: activeCharacter.fightHistory,
        lastXpGain,
        bossProgress: combat.bossProgress ?? undefined,
      })
    : null, [activeCharacter, lastXpGain, combat.bossProgress]);

  const effectiveCharacter = useMemo(
    () => activeCharacter ? applyEquipmentToCharacter(activeCharacter) : null,
    [activeCharacter],
  );

  const combatOpponent = useMemo(() => {
    if (!combat.combatData?.opponent) return null;
    return applyEquipmentToCharacter(combat.combatData.opponent);
  }, [combat.combatData?.opponent]);

  const statOptions: ArenaStatOption[] = useMemo(() => {
    if (!effectiveCharacter) return [];
    return [
      { key: 'strength', label: 'STR', value: effectiveCharacter.strength, hint: 'Damage', icon: 'strength' },
      { key: 'vitality', label: 'VIT', value: effectiveCharacter.vitality, hint: 'HP / Defense', icon: 'vitality' },
      { key: 'dexterity', label: 'DEX', value: effectiveCharacter.dexterity, hint: 'Speed', icon: 'dexterity' },
      { key: 'luck', label: 'LUK', value: effectiveCharacter.luck, hint: 'Crit Chance', icon: 'luck' },
      { key: 'intelligence', label: 'INT', value: effectiveCharacter.intelligence, hint: 'Magic Power', icon: 'intelligence' },
      { key: 'focus', label: 'FOC', value: effectiveCharacter.focus, hint: 'Accuracy / Control', icon: 'focus' },
    ];
  }, [effectiveCharacter]);

  const idleView: ArenaIdleViewModel = useMemo(() => ({
    currentMonster: idle.currentMonster,
    scenePhase: idle.scenePhase,
    lastCombatResult: idle.lastCombatResult,
    lastCombatXp: idle.lastCombatXp,
    offlineGains: idle.offlineGains,
    clearOfflineGains: idle.clearOfflineGains,
    doubleOfflineGains: idle.doubleOfflineGains,
    recentLevelUp: levelUp.recentLevelUp,
    currentStreak: idle.currentStreak,
    streakMilestone: idle.efficiencyData?.streakMilestone ?? null,
    efficiency: idle.efficiencyData?.efficiency ?? null,
    xpPerMinute: idle.efficiencyData?.xpPerMinute ?? null,
    essencePerMinute: idle.efficiencyData?.essencePerMinute ?? null,
    powerRatio: idle.efficiencyData?.powerRatio ?? null,
    idleFightsCount: idle.idleFightsCount,
    totalKills: idle.totalKills,
    efficiencyData: idle.efficiencyData,
    remainingSeconds: idle.remainingSeconds,
    packInfo: idle.packInfo ?? null,
    eliteName: idle.eliteName ?? null,
    eliteElement: idle.eliteElement ?? null,
    activeBiomeId: idle.activeBiomeId,
    selectedBiomeId: idle.selectedBiomeId,
    unlockedBiomeIds: idle.unlockedBiomeIds,
    biomeRewardMultiplier: idle.biomeRewardMultiplier,
    onSelectBiome: idle.selectBiome,
    returnRiteOffers: idle.returnRiteOffers,
    selectedReturnRiteId: idle.selectedReturnRiteId,
    onSelectReturnRite: idle.selectReturnRite,
    returnRiteBuffs: idle.returnRiteBuffs,
  }), [
    idle.activeBiomeId,
    idle.biomeRewardMultiplier,
    idle.clearOfflineGains,
    idle.doubleOfflineGains,
    idle.currentMonster,
    idle.currentStreak,
    idle.efficiencyData,
    idle.idleFightsCount,
    idle.lastCombatResult,
    idle.lastCombatXp,
    idle.offlineGains,
    idle.packInfo,
    idle.eliteName,
    idle.eliteElement,
    idle.remainingSeconds,
    idle.scenePhase,
    idle.selectBiome,
    idle.selectedBiomeId,
    idle.returnRiteOffers,
    idle.returnRiteBuffs,
    idle.selectedReturnRiteId,
    idle.selectReturnRite,
    idle.totalKills,
    idle.unlockedBiomeIds,
    levelUp.recentLevelUp,
  ]);

  const handleLogout = useCallback(async () => {
    await logout();
    setTimeout(() => navigate('/'), 0);
  }, [logout, navigate]);

  const handleToggleSound = useCallback(() => {
    setEnabled(!enabled);
  }, [enabled, setEnabled]);

  const openCrew = useCallback(() => setCrewOpen(true), []);
  const closeCrew = useCallback(() => setCrewOpen(false), []);

  const surgeBiome = useMemo(() => getSurgeBiome(new Date()), []);
  const burstEndsAt = getBurstState().endsAt.getTime();
  const weekendSurgeState = getWeekendSurgeState();
  const weekendSurge = weekendSurgeState.active && weekendSurgeState.eventId !== null
    ? { label: weekendSurgeState.label, endsAt: weekendSurgeState.endsAt.getTime() }
    : null;
  const idleBoostActive = useMemo(() => {
    if (!activeCharacter?.idleBoostUntil || !activeCharacter?.idleBoostMult || activeCharacter.idleBoostMult <= 1) return null;
    const until = new Date(activeCharacter.idleBoostUntil).getTime();
    if (!Number.isFinite(until) || until <= Date.now()) return null;
    return {
      id: (activeCharacter.idleBoostId ?? 'surge') as 'surge' | 'overdrive',
      xpMult: activeCharacter.idleBoostMult,
      until,
    };
  }, [activeCharacter?.idleBoostUntil, activeCharacter?.idleBoostMult, activeCharacter?.idleBoostId]);

  const handlePurchaseIdleBoost = useCallback(async (boostId: 'surge' | 'overdrive') => {
    if (idleBoostPurchasing) return;
    setIdleBoostPurchasing(true);
    try {
      const result = await purchaseIdleBoost(boostId);
      if (!result) {
        openModal('Not enough essence or boost already active.');
      } else {
        play('purchase');
      }
    } catch (error: unknown) {
      openModal(error instanceof Error ? error.message : connectionMessage);
    } finally {
      setIdleBoostPurchasing(false);
    }
  }, [idleBoostPurchasing, purchaseIdleBoost, openModal, play]);
  const handleAscensionChange = useCallback(async (level: number) => {
    if (ascensionUpdating) return;
    setAscensionUpdating(true);
    try {
      const updated = await setAscensionLevel(level);
      if (!updated) {
        openModal(connectionMessage);
        return;
      }
      play('levelup');
    } catch (error: unknown) {
      openModal(error instanceof Error ? error.message : connectionMessage);
    } finally {
      setAscensionUpdating(false);
    }
  }, [ascensionUpdating, setAscensionLevel, openModal, play]);
  const comebackCharacterId = activeCharacter?.id ?? activeCharacter?.seed ?? '';
  const consecutiveLosses = useMemo(
    () => getConsecutiveLosses(activeCharacter?.fightHistory),
    [activeCharacter?.fightHistory],
  );
  const secondWindEssence = useMemo(
    () => getSecondWindEssence(consecutiveLosses, false),
    [consecutiveLosses],
  );
  const recoveryQuest = useMemo(
    () => (comebackCharacterId ? getRecoveryQuest(comebackCharacterId) : null),
    [comebackCharacterId, activeCharacter?.fightHistory],
  );
  const comebackBadge = useMemo(() => {
    if (!comebackCharacterId) return null;
    const badge = getComebackBadge(loadRecoveries(comebackCharacterId));
    if (badge === 'comeback_rookie' || badge === 'comeback_regular' || badge === 'comeback_hero') {
      return badge;
    }
    return null;
  }, [comebackCharacterId, activeCharacter?.fightHistory]);

  const eclipseNotifiedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!activeCharacter || !isBiomeUnlocked(activeCharacter, 'eclipse')) return;
    const characterKey = activeCharacter.id ?? activeCharacter.seed ?? 'local';
    if (eclipseNotifiedRef.current === characterKey) return;
    eclipseNotifiedRef.current = characterKey;
    notify('Nouveau : Eclipse débloqué !', 'success', 3000);
  }, [activeCharacter, notify]);

  if (!activeCharacter || !effectiveCharacter) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="container retro-container arena-container">
      <ArenaHeader
        characterName={activeCharacter.name}
        level={activeCharacter.level}
        essence={essence}
        surgeBiome={surgeBiome}
        soulEmbers={activeCharacter.soulEmbers ?? 0}
        rebirthCount={activeCharacter.rebirthCount ?? 0}
        xpMultiplier={rebirthPreview?.multiplierBefore}
        idleStrip={combat.pveMode && idleView.efficiencyData ? {
          essencePerMinute: idleView.efficiencyData.essencePerMinute,
          xpPerMinute: idleView.efficiencyData.xpPerMinute ?? 0,
          nextLevelInSeconds: idleView.remainingSeconds,
          streak: idleView.currentStreak,
        } : null}
        onOpenCrew={crew ? openCrew : undefined}
        onOpenSettings={settings.openSettings}
        onOpenInventory={inventory.openInventory}
        onLogout={handleLogout}
      />

      <LiveOpsHud
        activeSurge={surgeBiome.id}
        burstActive={combat.burstActive}
        burstEndsAt={burstEndsAt}
        surgeModifier={GAME_RULES.PVE.SURGE_ESSENCE_MULTIPLIER}
        weekendSurge={weekendSurge}
      />

      <div className="arena-content" data-mode={combat.mode}>
        {combat.mode === 'boss' ? (
          <BossScreen
            character={activeCharacter}
            effectiveCharacter={effectiveCharacter}
            {...combat.bossScreenProps}
          />
        ) : (
          <>
            <CharacterDisplay
              character={activeCharacter}
              effectiveCharacter={effectiveCharacter}
              pveMode={combat.pveMode}
              xpBarAnimating={levelUp.xpBarAnimating}
              showXpGain={levelUp.showXpGain}
              lastXpGain={lastXpGain}
              statOptions={statOptions}
              idle={idleView}
              dualXp={dualXpIndicator}
            />
            <ComebackPanel
              secondWindEssence={secondWindEssence}
              quest={recoveryQuest}
              comebackBadge={comebackBadge}
              onFight={combat.actionPanelProps.onFight}
              canFight={combat.actionPanelProps.canFight}
              matchmaking={combat.actionPanelProps.matchmaking}
            />
            <ActionPanel
              {...combat.actionPanelProps}
              rivalHeadline={combat.rivalHeadline}
              onFightRival={combat.onFightRival}
              pvpHistory={settings.combinedHistory}
              onViewHallOfFame={() => navigate('/rankings')}
              essence={essence}
              idleBoostActive={idleBoostActive}
              idleBoostPurchasing={idleBoostPurchasing}
              onPurchaseIdleBoost={handlePurchaseIdleBoost}
              characterLevel={activeCharacter.level}
              ascensionLevel={activeCharacter.ascensionLevel ?? 0}
              ascensionUpdating={ascensionUpdating}
              onAscensionChange={handleAscensionChange}
            />
          </>
        )}
      </div>

      <ConnectionModal open={connectionModal.open} message={connectionModal.message} onClose={closeModal} />

      {crew && <CrewPanel open={crewOpen} crew={crew} onClose={closeCrew} />}

      {inventoryTransition.mounted && (
        <InventoryPanel
          {...inventory}
          closing={inventoryTransition.closing}
          pityCount={pityCount}
          epicPityCount={epicPityCount}
          commonStreak={commonStreak}
          pityTriggered={pityTriggered}
          itemUpgradeLevels={activeCharacter?.itemUpgrades ?? {}}
          characterId={activeCharacter.id || activeCharacter.seed}
          essence={essence}
          onSalvage={salvageItems}
          onUpgrade={upgradeItem}
          autopilot={autopilot}
          onApplyAutopilot={handleApplyAutopilot}
          characterLevel={activeCharacter.level}
          inventoryFilterElement={inventory.inventoryFilterElement}
          dualXp={dualXpIndicator}
        />
      )}

      {settingsTransition.mounted && (
        <SettingsPanel
          {...settings}
          closing={settingsTransition.closing}
          autopilotEnabled={autopilot.rules.enabled}
          onToggleAutopilot={handleToggleAutopilot}
          soundEnabled={enabled}
          onToggleSound={handleToggleSound}
          medalProgress={activeCharacter?.medalProgress}
          characterLevel={activeCharacter.level}
          rebirthPreview={rebirthPreview}
          rebirthPending={rebirthPending}
          onConfirmRebirth={handlePerformRebirth}
          onCancelRebirth={settings.onReturnToMain}
        />
      )}

      {sessionWrapSummary && (
        <SessionWrapPanel
          summary={sessionWrapSummary}
          resetCountdown={sessionWrapCountdownRef.current}
          energyLeft={sessionWrapEnergyRef.current.left}
          energyMax={sessionWrapEnergyRef.current.max}
          open={sessionWrapOpen}
          onClose={closeSessionWrap}
          sessionWrapReminder={!!settings.sessionWrapReminder}
          onToggleSessionWrapReminder={settings.onToggleSessionWrapReminder ?? (() => {})}
        />
      )}

      {combat.combatData && combatOpponent && (
        <CombatView
          player={effectiveCharacter}
          opponent={combatOpponent}
          matchType={combat.combatData.matchType}
          monsterId={combat.combatData.matchType === 'pve' || combat.combatData.matchType === 'boss'
            ? combat.pveMonster?.monsterId
            : undefined}
          candidates={combat.combatData.candidates}
          comboCount={combat.combatData.matchType === 'balanced' || combat.combatData.matchType === 'similar'
            ? 0
            : idle.currentStreak}
          onComplete={handleCombatComplete}
          onClose={combat.onCloseCombat}
          combatSpeed={settings.combatSpeed}
          onToggleCombatSpeed={settings.onToggleCombatSpeed}
          bossPatterns={combat.bossPatternsEnabled}
        />
      )}

      {/* Active XP Milestone Toast */}
      {lastUnlockedMilestone && (
        <ActiveXpMilestoneToast
          milestone={lastUnlockedMilestone}
          onDismiss={dismissMilestone}
          autoHideDuration={4000}
        />
      )}
    </div>
  );
};

export default Arena;
