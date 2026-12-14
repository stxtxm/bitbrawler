import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DUAL_XP_CONFIG } from '../../config/dualXPConfig';
import {
  DUAL_XP_EVENT,
  DUAL_XP_STREAK_EVENT,
  DUAL_XP_SYNERGY_EVENT,
  buildDualXpSnapshot,
  calculateSynergyBonus,
  useDualXP,
  type DualXpSnapshot,
  type DualXpStreakEvent,
  type DualXpSynergyEvent,
} from '../../hooks/useDualXP';

const collectEvents = <T,>(eventName: string): T[] => {
  const events: T[] = [];
  window.addEventListener(eventName, (event) => {
    events.push((event as CustomEvent<T>).detail);
  });
  return events;
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('calculateSynergyBonus', () => {
  it('vaut 0 sans combat actif récent', () => {
    expect(calculateSynergyBonus(0)).toBe(0);
  });

  it('augmente avec chaque combat actif récent', () => {
    expect(calculateSynergyBonus(1)).toBeCloseTo(DUAL_XP_CONFIG.SYNERGY_PER_ACTIVE_FIGHT);
    expect(calculateSynergyBonus(2)).toBeCloseTo(DUAL_XP_CONFIG.SYNERGY_PER_ACTIVE_FIGHT * 2);
  });

  it('plafonne au bonus de synergie maximal', () => {
    expect(calculateSynergyBonus(DUAL_XP_CONFIG.SYNERGY_FIGHTS_CAP)).toBeCloseTo(
      DUAL_XP_CONFIG.SYNERGY_BONUS,
    );
    expect(calculateSynergyBonus(999)).toBeCloseTo(DUAL_XP_CONFIG.SYNERGY_BONUS);
  });

  it('ignore les valeurs invalides', () => {
    expect(calculateSynergyBonus(-3)).toBe(0);
    expect(calculateSynergyBonus(Number.NaN)).toBe(0);
    expect(calculateSynergyBonus(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe('buildDualXpSnapshot', () => {
  it('expose les multiplicateurs de base sans série ni synergie', () => {
    const snapshot = buildDualXpSnapshot({
      activeXp: 0,
      passiveXp: 0,
      activeStreak: 0,
      recentActiveFights: 0,
    });

    expect(snapshot.activeMultiplier).toBe(DUAL_XP_CONFIG.ACTIVE_XP_MULTIPLIER);
    expect(snapshot.passiveMultiplier).toBe(DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER);
    expect(snapshot.synergyBonus).toBe(0);
    expect(snapshot.passiveRatio).toBe(0);
    expect(snapshot.passiveCapped).toBe(false);
  });

  it('signale le plafond passif atteint', () => {
    const activeXp = 100;
    const snapshot = buildDualXpSnapshot({
      activeXp,
      passiveXp: activeXp * DUAL_XP_CONFIG.MAX_PASSIVE_RATIO,
      activeStreak: 0,
      recentActiveFights: 0,
    });

    expect(snapshot.passiveRatio).toBe(DUAL_XP_CONFIG.MAX_PASSIVE_RATIO);
    expect(snapshot.passiveCapped).toBe(true);
  });
});

describe('useDualXP', () => {
  it('démarre sur un état vide par défaut', () => {
    const { result } = renderHook(() => useDualXP());

    expect(result.current.activeXp).toBe(0);
    expect(result.current.passiveXp).toBe(0);
    expect(result.current.activeStreak).toBe(0);
    expect(result.current.recentActiveFights).toBe(0);
    expect(result.current.totalXp).toBe(0);
  });

  it('accepte un état initial injecté par l’UI', () => {
    const { result } = renderHook(() =>
      useDualXP({
        initialActiveXp: 40,
        initialPassiveXp: 12,
        initialActiveStreak: 2,
        initialRecentActiveFights: 1,
      }),
    );

    expect(result.current.activeXp).toBe(40);
    expect(result.current.passiveXp).toBe(12);
    expect(result.current.activeStreak).toBe(2);
    expect(result.current.recentActiveFights).toBe(1);
    expect(result.current.synergyBonus).toBeCloseTo(DUAL_XP_CONFIG.SYNERGY_PER_ACTIVE_FIGHT);
  });

  it('cumule l’XP active et la série à chaque victoire', () => {
    const { result } = renderHook(() => useDualXP());

    let firstGain = 0;
    act(() => {
      firstGain = result.current.recordActiveFight(100);
    });

    expect(firstGain).toBe(Math.floor(100 * DUAL_XP_CONFIG.ACTIVE_XP_MULTIPLIER));
    expect(result.current.activeXp).toBe(firstGain);
    expect(result.current.activeStreak).toBe(1);
    expect(result.current.recentActiveFights).toBe(1);

    let secondGain = 0;
    act(() => {
      secondGain = result.current.recordActiveFight(100);
    });

    expect(secondGain).toBeGreaterThan(firstGain);
    expect(result.current.activeStreak).toBe(2);
    expect(result.current.recentActiveFights).toBe(2);
  });

  it('réinitialise la série et la synergie après une défaite', () => {
    const { result } = renderHook(() => useDualXP());

    act(() => {
      result.current.recordActiveFight(100);
      result.current.recordActiveFight(100);
    });
    expect(result.current.activeStreak).toBe(2);

    act(() => {
      result.current.recordActiveFight(100, false);
    });

    expect(result.current.activeStreak).toBe(0);
    expect(result.current.recentActiveFights).toBe(0);
    expect(result.current.synergyBonus).toBe(0);
  });

  it('plafonne la fenêtre de combats actifs récents', () => {
    const { result } = renderHook(() => useDualXP());

    act(() => {
      for (let index = 0; index < DUAL_XP_CONFIG.SYNERGY_FIGHTS_CAP + 5; index += 1) {
        result.current.recordActiveFight(10);
      }
    });

    expect(result.current.recentActiveFights).toBe(DUAL_XP_CONFIG.SYNERGY_FIGHTS_CAP);
    expect(result.current.synergyBonus).toBeCloseTo(DUAL_XP_CONFIG.SYNERGY_BONUS);
  });

  it('applique le multiplicateur passif au gain passif', () => {
    const { result } = renderHook(() =>
      useDualXP({ initialActiveXp: 10_000, initialRecentActiveFights: 2 }),
    );

    const expectedMultiplier =
      DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER *
      (1 + DUAL_XP_CONFIG.SYNERGY_PER_ACTIVE_FIGHT * 2);

    let gain = 0;
    act(() => {
      gain = result.current.recordPassiveGain(100);
    });

    expect(gain).toBe(Math.floor(100 * expectedMultiplier));
    expect(result.current.passiveXp).toBe(gain);
  });

  it('borne l’XP passive à 2x l’XP active et le signale', () => {
    const { result } = renderHook(() =>
      useDualXP({ initialActiveXp: 100, initialPassiveXp: 190 }),
    );

    act(() => {
      result.current.recordPassiveGain(10_000);
    });

    expect(result.current.passiveXp).toBe(100 * DUAL_XP_CONFIG.MAX_PASSIVE_RATIO);
    expect(result.current.passiveCapped).toBe(true);

    let overflowGain = -1;
    act(() => {
      overflowGain = result.current.recordPassiveGain(10_000);
    });
    expect(overflowGain).toBe(0);
  });

  it('ne borne pas l’XP passive sans XP active de référence', () => {
    const { result } = renderHook(() => useDualXP());

    act(() => {
      result.current.recordPassiveGain(1000);
    });

    expect(result.current.passiveXp).toBe(
      Math.floor(1000 * DUAL_XP_CONFIG.PASSIVE_XP_MULTIPLIER),
    );
    expect(result.current.passiveCapped).toBe(false);
  });

  it('émet les événements de série, de synergie et d’état', () => {
    const stateEvents = collectEvents<DualXpSnapshot>(DUAL_XP_EVENT);
    const streakEvents = collectEvents<DualXpStreakEvent>(DUAL_XP_STREAK_EVENT);
    const synergyEvents = collectEvents<DualXpSynergyEvent>(DUAL_XP_SYNERGY_EVENT);

    const { result } = renderHook(() => useDualXP());

    expect(stateEvents).toHaveLength(0);
    expect(streakEvents).toHaveLength(0);
    expect(synergyEvents).toHaveLength(0);

    act(() => {
      result.current.recordActiveFight(100);
    });

    expect(stateEvents).toHaveLength(1);
    expect(stateEvents[0].activeStreak).toBe(1);
    expect(streakEvents).toHaveLength(1);
    expect(streakEvents[0]).toEqual({ activeStreak: 1, previousStreak: 0 });
    expect(synergyEvents).toHaveLength(1);
    expect(synergyEvents[0].synergyBonus).toBeCloseTo(DUAL_XP_CONFIG.SYNERGY_PER_ACTIVE_FIGHT);

    act(() => {
      result.current.recordPassiveGain(100);
    });

    expect(stateEvents).toHaveLength(2);
    expect(streakEvents).toHaveLength(1);
    expect(synergyEvents).toHaveLength(1);
  });

  it('prévisualise un gain sans modifier l’état', () => {
    const { result } = renderHook(() => useDualXP({ initialActiveStreak: 1 }));

    const preview = result.current.preview(100, 100);

    expect(preview.activeXp).toBeGreaterThan(0);
    expect(preview.passiveXp).toBeGreaterThan(0);
    expect(preview.passiveRatio).toBeGreaterThan(0);
    expect(result.current.activeXp).toBe(0);
    expect(result.current.passiveXp).toBe(0);
  });

  it('réinitialise l’état et émet un événement', () => {
    const stateEvents = collectEvents<DualXpSnapshot>(DUAL_XP_EVENT);
    const { result } = renderHook(() => useDualXP());

    act(() => {
      result.current.recordActiveFight(100);
      result.current.recordPassiveGain(100);
    });

    act(() => {
      result.current.reset();
    });

    expect(result.current.activeXp).toBe(0);
    expect(result.current.passiveXp).toBe(0);
    expect(result.current.activeStreak).toBe(0);
    expect(result.current.recentActiveFights).toBe(0);
    expect(stateEvents[stateEvents.length - 1]?.activeXp).toBe(0);
  });
});
