import { useCallback, useRef, useState } from 'react';
import {
  BOSS_HP_PHASE_THRESHOLDS,
  detectBossPhaseChanges,
  getBossHpPhase,
  type BossHpPhase,
  type BossPhaseChange,
} from '../components/arena/bossCombat';

export interface BossPhaseTrackingState {
  phase: BossHpPhase;
  lastPhaseChange: BossPhaseChange | null;
  phaseChanges: BossPhaseChange[];
}

export function createBossPhaseTrackingState(hp: number, maxHp: number): BossPhaseTrackingState {
  return {
    phase: getBossHpPhase(hp, maxHp),
    lastPhaseChange: null,
    phaseChanges: [],
  };
}

export function advanceBossPhaseTrackingState(
  state: BossPhaseTrackingState,
  hp: number,
  maxHp: number,
): BossPhaseTrackingState {
  const changes = detectBossPhaseChanges(
    state.lastPhaseChange?.currentHp ?? (maxHp > 0 ? maxHp : hp),
    hp,
    maxHp,
  );
  if (changes.length === 0 && state.phase === getBossHpPhase(hp, maxHp)) {
    return state;
  }
  const nextChanges = changes.length > 0 ? [...state.phaseChanges, ...changes] : state.phaseChanges;
  return {
    phase: getBossHpPhase(hp, maxHp),
    lastPhaseChange: changes.length > 0 ? changes[changes.length - 1] : state.lastPhaseChange,
    phaseChanges: nextChanges,
  };
}

export function useBossPhaseTracking(initialHp: number, initialMaxHp: number) {
  const [state, setState] = useState<BossPhaseTrackingState>(() =>
    createBossPhaseTrackingState(initialHp, initialMaxHp),
  );
  const previousHpRef = useRef(initialHp);

  const syncBossHp = useCallback((hp: number, maxHp: number) => {
    const previousHp = previousHpRef.current;
    const changes = detectBossPhaseChanges(previousHp, hp, maxHp);
    previousHpRef.current = hp;
    setState((current) => {
      const phase = getBossHpPhase(hp, maxHp);
      if (changes.length === 0 && current.phase === phase) return current;
      return {
        phase,
        lastPhaseChange: changes.length > 0 ? changes[changes.length - 1] : current.lastPhaseChange,
        phaseChanges: changes.length > 0 ? [...current.phaseChanges, ...changes] : current.phaseChanges,
      };
    });
    return changes;
  }, []);

  const resetBossPhaseTracking = useCallback((hp: number, maxHp: number) => {
    previousHpRef.current = hp;
    setState(createBossPhaseTrackingState(hp, maxHp));
  }, []);

  return {
    ...state,
    thresholds: BOSS_HP_PHASE_THRESHOLDS,
    syncBossHp,
    resetBossPhaseTracking,
  };
}
