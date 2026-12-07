import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { GAME_RULES } from '../../config/gameRules';
import {
  claimWispReward,
  loadWispState,
  recordWispFight,
} from '../../utils/goldenWispUtils';
import { useGoldenWisp } from '../../hooks/useGoldenWisp';

const mocks = vi.hoisted(() => ({ useGame: vi.fn() }));

vi.mock('../../context/GameContext', () => ({ useGame: mocks.useGame }));

const CHARACTER_ID = 'wisp-hook-char';
const NOW = Date.UTC(2026, 0, 15, 12, 0, 0);
const { PITY_THRESHOLD, DAILY_CAP, ESSENCE_REWARD, VISIBLE_MS } = GAME_RULES.GOLDEN_WISP;

const addEssence = vi.fn();

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
  };
}

function fillPity(): void {
  for (let i = 0; i < PITY_THRESHOLD; i += 1) {
    recordWispFight(CHARACTER_ID, NOW, false);
  }
}

describe('useGoldenWisp', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    vi.clearAllMocks();
    addEssence.mockResolvedValue(null);
    mocks.useGame.mockReturnValue({ addEssence });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('démarre avec le wisp masqué', () => {
    const { result } = renderHook(() => useGoldenWisp(CHARACTER_ID));
    expect(result.current.wispVisible).toBe(false);
  });

  it('fait apparaître le wisp au seuil de pity et remet le compteur à zéro', () => {
    fillPity();
    const { result } = renderHook(() => useGoldenWisp(CHARACTER_ID));

    act(() => result.current.onFightStart());

    expect(result.current.wispVisible).toBe(true);
    expect(loadWispState(CHARACTER_ID, NOW).fightsSinceWisp).toBe(0);
  });

  it('incrémente le pity quand le wisp n’apparaît pas', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.999);
    const { result } = renderHook(() => useGoldenWisp(CHARACTER_ID));

    act(() => result.current.onFightStart());

    expect(result.current.wispVisible).toBe(false);
    expect(loadWispState(CHARACTER_ID, NOW).fightsSinceWisp).toBe(1);
  });

  it('fait apparaître le wisp par chance avant le seuil de pity', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const { result } = renderHook(() => useGoldenWisp(CHARACTER_ID));

    act(() => result.current.onFightStart());

    expect(result.current.wispVisible).toBe(true);
  });

  it('masque le wisp après VISIBLE_MS', () => {
    fillPity();
    const { result } = renderHook(() => useGoldenWisp(CHARACTER_ID));
    act(() => result.current.onFightStart());

    act(() => vi.advanceTimersByTime(VISIBLE_MS - 1));
    expect(result.current.wispVisible).toBe(true);

    act(() => vi.advanceTimersByTime(1));
    expect(result.current.wispVisible).toBe(false);
  });

  it('réclame la récompense et crédite l’essence au tap', () => {
    fillPity();
    const { result } = renderHook(() => useGoldenWisp(CHARACTER_ID));
    act(() => result.current.onFightStart());

    let tapped = false;
    act(() => {
      tapped = result.current.onWispTap();
    });

    expect(tapped).toBe(true);
    expect(addEssence).toHaveBeenCalledWith(ESSENCE_REWARD);
    expect(loadWispState(CHARACTER_ID, NOW).claimedToday).toBe(1);
    expect(result.current.wispVisible).toBe(false);
  });

  it('respecte le cap journalier de récompenses', () => {
    for (let i = 0; i < DAILY_CAP; i += 1) {
      claimWispReward(CHARACTER_ID, NOW);
    }
    fillPity();
    const { result } = renderHook(() => useGoldenWisp(CHARACTER_ID));
    act(() => result.current.onFightStart());

    let tapped = true;
    act(() => {
      tapped = result.current.onWispTap();
    });

    expect(tapped).toBe(false);
    expect(addEssence).not.toHaveBeenCalled();
  });

  it('ne fait rien au tap sans personnage', () => {
    fillPity();
    const { result } = renderHook(() => useGoldenWisp());
    act(() => result.current.onFightStart());

    let tapped = true;
    act(() => {
      tapped = result.current.onWispTap();
    });

    expect(result.current.wispVisible).toBe(false);
    expect(tapped).toBe(false);
    expect(addEssence).not.toHaveBeenCalled();
  });

  it('tolère un useGame non chargé sans consommer de récompense', () => {
    mocks.useGame.mockReturnValue({});
    fillPity();
    const { result } = renderHook(() => useGoldenWisp(CHARACTER_ID));
    act(() => result.current.onFightStart());

    let tapped = true;
    act(() => {
      tapped = result.current.onWispTap();
    });

    expect(tapped).toBe(false);
    expect(loadWispState(CHARACTER_ID, NOW).claimedToday).toBe(0);
  });

  it('ne retire aucune récompense si le wisp est raté', () => {
    fillPity();
    const { result } = renderHook(() => useGoldenWisp(CHARACTER_ID));
    act(() => result.current.onFightStart());

    act(() => vi.advanceTimersByTime(VISIBLE_MS));

    expect(result.current.wispVisible).toBe(false);
    expect(addEssence).not.toHaveBeenCalled();
    expect(loadWispState(CHARACTER_ID, NOW).fightsSinceWisp).toBe(0);
  });

  it('nettoie le timer à la fin du combat', () => {
    fillPity();
    const { result } = renderHook(() => useGoldenWisp(CHARACTER_ID));
    act(() => result.current.onFightStart());
    expect(vi.getTimerCount()).toBe(1);

    act(() => result.current.onFightEnd());

    expect(result.current.wispVisible).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('nettoie le timer au démontage', () => {
    fillPity();
    const { result, unmount } = renderHook(() => useGoldenWisp(CHARACTER_ID));
    act(() => result.current.onFightStart());
    expect(vi.getTimerCount()).toBe(1);

    unmount();

    expect(vi.getTimerCount()).toBe(0);
  });
});
