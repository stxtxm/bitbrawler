import { beforeEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useActiveXpMilestones } from '../../hooks/useActiveXpMilestones';
import { clearActiveXpMilestones } from '../../utils/activeXpMilestoneUtils';
import { clearCosmetics } from '../../utils/cosmeticStorage';

const CHAR = 'char-hook-2058';

describe('useActiveXpMilestones', () => {
  beforeEach(() => {
    clearActiveXpMilestones();
    clearCosmetics();
    localStorage.clear();
  });

  it('exposes no milestone when active XP is below the first threshold', () => {
    const { result } = renderHook(() => useActiveXpMilestones(CHAR, 5_000));
    expect(result.current.lastUnlockedMilestone).toBeNull();
  });

  it('emits a toast when a milestone threshold is crossed', () => {
    const { result } = renderHook(() => useActiveXpMilestones(CHAR, 10_000));
    expect(result.current.lastUnlockedMilestone?.id).toBe('active_xp_10k');
  });

  it('does not emit again for the same unlocked milestone on rerender', () => {
    const { result, rerender } = renderHook(
      ({ activeXp }) => useActiveXpMilestones(CHAR, activeXp),
      { initialProps: { activeXp: 10_000 } },
    );
    const first = result.current.lastUnlockedMilestone;
    rerender({ activeXp: 10_000 });
    expect(result.current.lastUnlockedMilestone).toBe(first);
  });

  it('emits the latest milestone when multiple thresholds are crossed at once', () => {
    const { result } = renderHook(() => useActiveXpMilestones(CHAR, 60_000));
    expect(result.current.lastUnlockedMilestone?.id).toBe('active_xp_50k');
  });

  it('dismisses the toast on demand', () => {
    const { result } = renderHook(() => useActiveXpMilestones(CHAR, 10_000));
    expect(result.current.lastUnlockedMilestone).not.toBeNull();
    act(() => {
      result.current.dismiss();
    });
    expect(result.current.lastUnlockedMilestone).toBeNull();
  });

  it('does nothing without a character id', () => {
    const { result } = renderHook(() => useActiveXpMilestones(undefined, 100_000));
    expect(result.current.lastUnlockedMilestone).toBeNull();
  });
});
