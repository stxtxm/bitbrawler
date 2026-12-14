import { useCallback, useMemo, useRef, useState } from 'react';
import { DUAL_XP_CONFIG } from '../config/dualXPConfig';
import {
  calculateActiveXp,
  calculateDualXp,
  calculatePassiveXp,
  getActiveXpMultiplier,
  getPassiveRatio,
  getPassiveXpMultiplier,
} from '../utils/dualXpUtils';

export const DUAL_XP_EVENT = 'dualxp:state';
export const DUAL_XP_STREAK_EVENT = 'dualxp:streak';
export const DUAL_XP_SYNERGY_EVENT = 'dualxp:synergy';

export interface DualXpState {
  activeXp: number;
  passiveXp: number;
  activeStreak: number;
  recentActiveFights: number;
}

export interface DualXpSnapshot extends DualXpState {
  totalXp: number;
  activeMultiplier: number;
  passiveMultiplier: number;
  synergyBonus: number;
  passiveRatio: number;
  passiveCapped: boolean;
}

export interface DualXpStreakEvent {
  activeStreak: number;
  previousStreak: number;
}

export interface DualXpSynergyEvent {
  synergyBonus: number;
  recentActiveFights: number;
}

export interface UseDualXPOptions {
  initialActiveXp?: number;
  initialPassiveXp?: number;
  initialActiveStreak?: number;
  initialRecentActiveFights?: number;
}

export interface UseDualXPResult extends DualXpSnapshot {
  recordActiveFight: (baseXp: number, won?: boolean) => number;
  recordPassiveGain: (baseXp: number) => number;
  preview: (activeBaseXp: number, passiveBaseXp: number) => DualXpSnapshot;
  reset: () => void;
}

function positiveOrZero(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

function emitDualXpEvent<T>(name: string, detail: T): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<T>(name, { detail }));
}

export function calculateSynergyBonus(recentActiveFights: number): number {
  if (!Number.isFinite(recentActiveFights) || recentActiveFights <= 0) return 0;
  const fights = Math.min(recentActiveFights, DUAL_XP_CONFIG.SYNERGY_FIGHTS_CAP);
  return Math.min(
    fights * DUAL_XP_CONFIG.SYNERGY_PER_ACTIVE_FIGHT,
    DUAL_XP_CONFIG.SYNERGY_BONUS,
  );
}

export function buildDualXpSnapshot(state: DualXpState): DualXpSnapshot {
  const synergyBonus = calculateSynergyBonus(state.recentActiveFights);
  const passiveRatio = getPassiveRatio(state.activeXp, state.passiveXp);
  return {
    ...state,
    totalXp: state.activeXp + state.passiveXp,
    activeMultiplier: getActiveXpMultiplier(state.activeStreak),
    passiveMultiplier: getPassiveXpMultiplier(state.recentActiveFights),
    synergyBonus,
    passiveRatio,
    passiveCapped: state.activeXp > 0 && passiveRatio >= DUAL_XP_CONFIG.MAX_PASSIVE_RATIO,
  };
}

export function useDualXP(options: UseDualXPOptions = {}): UseDualXPResult {
  const [state, setState] = useState<DualXpState>(() => ({
    activeXp: positiveOrZero(options.initialActiveXp),
    passiveXp: positiveOrZero(options.initialPassiveXp),
    activeStreak: positiveOrZero(options.initialActiveStreak),
    recentActiveFights: Math.min(
      positiveOrZero(options.initialRecentActiveFights),
      DUAL_XP_CONFIG.SYNERGY_FIGHTS_CAP,
    ),
  }));

  const stateRef = useRef(state);

  const commitState = useCallback((next: DualXpState): void => {
    stateRef.current = next;
    setState(next);
  }, []);

  const snapshot = useMemo(() => buildDualXpSnapshot(state), [state]);

  const preview = useCallback(
    (activeBaseXp: number, passiveBaseXp: number): DualXpSnapshot => {
      const gain = calculateDualXp({
        activeBaseXp,
        passiveBaseXp,
        activeStreak: state.activeStreak,
        recentActiveFights: state.recentActiveFights,
      });
      return buildDualXpSnapshot({
        activeXp: gain.activeXp,
        passiveXp: gain.passiveXp,
        activeStreak: state.activeStreak,
        recentActiveFights: state.recentActiveFights,
      });
    },
    [state.activeStreak, state.recentActiveFights],
  );

  const recordActiveFight = useCallback(
    (baseXp: number, won = true): number => {
      const current = stateRef.current;
      const previousStreak = current.activeStreak;
      const gain = won ? calculateActiveXp(baseXp, previousStreak) : 0;
      const activeStreak = won
        ? Math.min(previousStreak + 1, DUAL_XP_CONFIG.STREAK_CAP)
        : 0;
      const recentActiveFights = won
        ? Math.min(current.recentActiveFights + 1, DUAL_XP_CONFIG.SYNERGY_FIGHTS_CAP)
        : 0;
      const next: DualXpState = {
        activeXp: current.activeXp + gain,
        passiveXp: current.passiveXp,
        activeStreak,
        recentActiveFights,
      };
      commitState(next);
      const nextSnapshot = buildDualXpSnapshot(next);
      emitDualXpEvent(DUAL_XP_EVENT, nextSnapshot);
      emitDualXpEvent<DualXpStreakEvent>(DUAL_XP_STREAK_EVENT, {
        activeStreak,
        previousStreak,
      });
      emitDualXpEvent<DualXpSynergyEvent>(DUAL_XP_SYNERGY_EVENT, {
        synergyBonus: nextSnapshot.synergyBonus,
        recentActiveFights,
      });
      return gain;
    },
    [commitState],
  );

  const recordPassiveGain = useCallback(
    (baseXp: number): number => {
      const current = stateRef.current;
      const passiveXp = calculatePassiveXp(
        baseXp,
        current.recentActiveFights,
        current.activeXp,
      );
      const gain = Math.max(0, passiveXp - current.passiveXp);
      const next: DualXpState = { ...current, passiveXp };
      commitState(next);
      emitDualXpEvent(DUAL_XP_EVENT, buildDualXpSnapshot(next));
      return gain;
    },
    [commitState],
  );

  const reset = useCallback(() => {
    const empty: DualXpState = {
      activeXp: 0,
      passiveXp: 0,
      activeStreak: 0,
      recentActiveFights: 0,
    };
    commitState(empty);
    emitDualXpEvent(DUAL_XP_EVENT, buildDualXpSnapshot(empty));
  }, [commitState]);

  return {
    ...snapshot,
    recordActiveFight,
    recordPassiveGain,
    preview,
    reset,
  };
}
