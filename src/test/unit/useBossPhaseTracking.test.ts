import { describe, expect, it } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useBossPhaseTracking } from '../../hooks/useBossPhaseTracking';

describe('useBossPhaseTracking', () => {
  it('initializes phase from current boss HP', () => {
    const { result } = renderHook(() => useBossPhaseTracking(700, 1000));
    expect(result.current.phase).toBe(1);
    expect(result.current.phaseChanges).toEqual([]);
    expect(result.current.lastPhaseChange).toBeNull();
  });

  it('emits a phase change when crossing a threshold', () => {
    const { result } = renderHook(() => useBossPhaseTracking(700, 1000));

    act(() => {
      result.current.syncBossHp(660, 1000);
    });

    expect(result.current.phase).toBe(2);
    expect(result.current.phaseChanges).toHaveLength(1);
    expect(result.current.lastPhaseChange?.fromPhase).toBe(1);
    expect(result.current.lastPhaseChange?.toPhase).toBe(2);
  });

  it('emits multiple phase changes for a large HP drop', () => {
    const { result } = renderHook(() => useBossPhaseTracking(1000, 1000));

    act(() => {
      result.current.syncBossHp(100, 1000);
    });

    expect(result.current.phase).toBe(3);
    expect(result.current.phaseChanges).toHaveLength(2);
    expect(result.current.phaseChanges[0].toPhase).toBe(2);
    expect(result.current.phaseChanges[1].toPhase).toBe(3);
  });

  it('can reset tracking for a new boss attempt', () => {
    const { result } = renderHook(() => useBossPhaseTracking(1000, 1000));

    act(() => {
      result.current.syncBossHp(100, 1000);
    });
    act(() => {
      result.current.resetBossPhaseTracking(1000, 1000);
    });

    expect(result.current.phase).toBe(1);
    expect(result.current.phaseChanges).toEqual([]);
    expect(result.current.lastPhaseChange).toBeNull();
  });
});
