import { useCallback, useEffect, useMemo, useState } from 'react';
import { Character } from '../types/Character';
import { SettingsLogEntry } from '../utils/arenaUtils';
import { GAME_RULES, type CombatSpeed } from '../config/gameRules';
import {
  readJuiceIntensity,
  setJuiceIntensity,
  type JuiceIntensity,
} from '../utils/combatJuice';
import {
  getTelemetryPreference,
  setTelemetryEnabled as applyTelemetryPreference,
} from '../utils/telemetry';

type SettingsView =
  | 'main'
  | 'logs'
  | 'medals'
  | 'compendium'
  | 'pass'
  | 'companion'
  | 'notes'
  | 'rebirth';
type DeleteStep = 'idle' | 'confirm';

const COMBAT_SPEED_STORAGE_KEY = 'bitbrawler_combat_speed';
const SESSION_WRAP_REMINDER_STORAGE_KEY = 'bitbrawler_session_wrap_reminder';
const COMBAT_COACH_STORAGE_KEY = 'bitbrawler_combat_coach';

const isCombatSpeed = (value: unknown): value is CombatSpeed =>
  typeof value === 'number' &&
  (GAME_RULES.COMBAT.SPEED_OPTIONS as readonly number[]).includes(value);

const readStoredCombatSpeed = (): CombatSpeed => {
  try {
    const raw = localStorage.getItem(COMBAT_SPEED_STORAGE_KEY);
    if (!raw) return GAME_RULES.COMBAT.SPEED_OPTIONS[0];
    const parsed: unknown = JSON.parse(raw);
    if (isCombatSpeed(parsed)) return parsed;
  } catch {
    return GAME_RULES.COMBAT.SPEED_OPTIONS[0];
  }
  return GAME_RULES.COMBAT.SPEED_OPTIONS[0];
};

const readStoredSessionWrapReminder = (): boolean => {
  try {
    const raw = localStorage.getItem(SESSION_WRAP_REMINDER_STORAGE_KEY);
    if (!raw) return false;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === 'boolean') return parsed;
  } catch {
    return false;
  }
  return false;
};

const readStoredCombatCoach = (): boolean => {
  try {
    const raw = localStorage.getItem(COMBAT_COACH_STORAGE_KEY);
    if (!raw) return true;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === 'boolean') return parsed;
  } catch {
    return true;
  }
  return true;
};

const getErrorMessage = (error: unknown, fallback: string): string => {
  return error instanceof Error && error.message ? error.message : fallback;
};

interface UseSettingsOptions {
  character: Character | null;
  isOfflineMode: boolean;
  connectionMessage: string;
  ensureConnection: (message: string) => Promise<boolean>;
  openModal: (message: string) => void;
  setAutoMode: (enabled: boolean) => Promise<Character | null>;
  deleteCharacter: () => Promise<boolean>;
  onDeleted: () => void;
}

export const useSettings = ({
  character,
  isOfflineMode,
  connectionMessage,
  ensureConnection,
  openModal,
  setAutoMode,
  deleteCharacter,
  onDeleted,
}: UseSettingsOptions) => {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsView, setSettingsView] = useState<SettingsView>('main');
  const [autoModeUpdating, setAutoModeUpdating] = useState(false);
  const [deleteStep, setDeleteStep] = useState<DeleteStep>('idle');
  const [deletePending, setDeletePending] = useState(false);
  const [combatSpeed, setCombatSpeed] = useState<CombatSpeed>(readStoredCombatSpeed);
  const [juiceIntensity, setJuiceIntensityState] = useState<JuiceIntensity>(readJuiceIntensity);
  const [telemetryEnabled, setTelemetryEnabledState] = useState<boolean>(getTelemetryPreference);
  const [sessionWrapReminder, setSessionWrapReminder] = useState<boolean>(
    readStoredSessionWrapReminder
  );
  const [combatCoachEnabled, setCombatCoachEnabled] = useState<boolean>(readStoredCombatCoach);

  const autoModeEnabled = !!character?.autoMode;

  const combinedHistory: SettingsLogEntry[] = useMemo(
    () => [
      ...(character?.fightHistory ?? []).map((fight) => ({
        date: fight.date,
        won: fight.won,
        direction: 'outgoing' as const,
        displayName: fight.opponentName,
        xpGained: fight.xpGained,
        essenceGained: fight.essenceGained,
      })),
      ...(character?.incomingFightHistory ?? []).map((fight) => ({
        date: fight.date,
        won: fight.won,
        direction: 'incoming' as const,
        displayName: fight.attackerName,
        xpGained: fight.xpGained,
        essenceGained: fight.essenceGained,
      })),
    ]
      .sort((a, b) => b.date - a.date)
      .slice(0, 20),
    [character?.fightHistory, character?.incomingFightHistory],
  );

  const openSettings = useCallback(() => setSettingsOpen(true), []);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const handleOpenHistoryFromSettings = useCallback(() => setSettingsView('logs'), []);
  const handleOpenMedals = useCallback(() => setSettingsView('medals'), []);
  const handleOpenCompendium = useCallback(() => setSettingsView('compendium'), []);
  const handleOpenPass = useCallback(() => setSettingsView('pass'), []);
  const handleOpenCompanion = useCallback(() => setSettingsView('companion'), []);
  const handleOpenNotes = useCallback(() => setSettingsView('notes'), []);
  const handleOpenRebirth = useCallback(() => setSettingsView('rebirth'), []);
  const handleReturnToSettings = useCallback(() => setSettingsView('main'), []);

  const handleToggleAutoMode = useCallback(async () => {
    if (autoModeUpdating) return;
    if (isOfflineMode) {
      openModal(connectionMessage);
      return;
    }

    const canProceed = await ensureConnection(connectionMessage);
    if (!canProceed) return;

    setAutoModeUpdating(true);
    try {
      await setAutoMode(!autoModeEnabled);
    } catch (error: unknown) {
      openModal(getErrorMessage(error, connectionMessage));
    } finally {
      setAutoModeUpdating(false);
    }
  }, [
    autoModeEnabled,
    autoModeUpdating,
    connectionMessage,
    ensureConnection,
    isOfflineMode,
    openModal,
    setAutoMode,
  ]);

  const handleSelectCombatSpeed = useCallback((speed: CombatSpeed) => {
    if (!isCombatSpeed(speed)) return;
    try {
      localStorage.setItem(COMBAT_SPEED_STORAGE_KEY, JSON.stringify(speed));
    } catch {
      return;
    }
    setCombatSpeed(speed);
  }, []);

  const handleToggleCombatSpeed = useCallback(() => {
    setCombatSpeed((prev) => {
      const options = GAME_RULES.COMBAT.SPEED_OPTIONS;
      const next = options[(options.indexOf(prev) + 1) % options.length];
      try {
        localStorage.setItem(COMBAT_SPEED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        return prev;
      }
      return next;
    });
  }, []);

  const handleSelectJuiceIntensity = useCallback((intensity: JuiceIntensity) => {
    setJuiceIntensityState(setJuiceIntensity(intensity));
  }, []);

  const handleToggleTelemetry = useCallback(() => {
    setTelemetryEnabledState((prev) => {
      const next = !prev;
      applyTelemetryPreference(next);
      return next;
    });
  }, []);

  const handleToggleSessionWrapReminder = useCallback(() => {
    setSessionWrapReminder((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SESSION_WRAP_REMINDER_STORAGE_KEY, JSON.stringify(next));
      } catch {
        return prev;
      }
      return next;
    });
  }, []);

  const handleToggleCombatCoach = useCallback(() => {
    setCombatCoachEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(COMBAT_COACH_STORAGE_KEY, JSON.stringify(next));
      } catch {
        return prev;
      }
      return next;
    });
  }, []);

  const handleDeleteCharacter = useCallback(async () => {
    if (deletePending) return;
    if (deleteStep === 'idle') {
      setDeleteStep('confirm');
      return;
    }
    if (isOfflineMode) {
      openModal(connectionMessage);
      return;
    }

    const canProceed = await ensureConnection(connectionMessage);
    if (!canProceed) return;

    setDeletePending(true);
    try {
      await deleteCharacter();
      closeSettings();
      onDeleted();
    } catch (error: unknown) {
      openModal(getErrorMessage(error, connectionMessage));
    } finally {
      setDeletePending(false);
    }
  }, [
    closeSettings,
    connectionMessage,
    deleteCharacter,
    deletePending,
    deleteStep,
    ensureConnection,
    isOfflineMode,
    onDeleted,
    openModal,
  ]);

  useEffect(() => {
    if (!settingsOpen) {
      setSettingsView('main');
      setDeleteStep('idle');
      setDeletePending(false);
    }
  }, [settingsOpen]);

  return {
    settingsOpen,
    openSettings,
    closeSettings,
    settingsView,
    autoModeEnabled,
    autoModeUpdating,
    deleteStep,
    deletePending,
    combinedHistory,
    isOfflineMode,
    setDeleteStep,
    handleToggleAutoMode,
    handleDeleteCharacter,
    handleOpenHistoryFromSettings,
    handleOpenMedals,
    handleOpenCompendium,
    handleOpenPass,
    handleOpenCompanion,
    handleReturnToSettings,
    onClose: closeSettings,
    onToggleAutoMode: handleToggleAutoMode,
    onDeleteCharacter: handleDeleteCharacter,
    onOpenLogs: handleOpenHistoryFromSettings,
    onOpenMedals: handleOpenMedals,
    onOpenCompendium: handleOpenCompendium,
    onOpenPass: handleOpenPass,
    onOpenCompanion: handleOpenCompanion,
    onOpenNotes: handleOpenNotes,
    onOpenRebirth: handleOpenRebirth,
    onReturnToMain: handleReturnToSettings,
    onSetDeleteStep: setDeleteStep,
    combatSpeed,
    handleSelectCombatSpeed,
    handleToggleCombatSpeed,
    onSelectCombatSpeed: handleSelectCombatSpeed,
    onToggleCombatSpeed: handleToggleCombatSpeed,
    juiceIntensity,
    handleSelectJuiceIntensity,
    onSelectJuiceIntensity: handleSelectJuiceIntensity,
    telemetryEnabled,
    handleToggleTelemetry,
    onToggleTelemetry: handleToggleTelemetry,
    sessionWrapReminder,
    handleToggleSessionWrapReminder,
    onToggleSessionWrapReminder: handleToggleSessionWrapReminder,
    combatCoachEnabled,
    handleToggleCombatCoach,
    onToggleCombatCoach: handleToggleCombatCoach,
  };
};
