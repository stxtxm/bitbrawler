import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useHaptics } from '../../hooks/useHaptics';

const vibrate = vi.fn((_pattern: number | number[]) => true);

function setVibrationSupport(supported: boolean): void {
  if (supported) {
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true,
      writable: true,
      value: vibrate,
    });
  } else {
    Reflect.deleteProperty(navigator, 'vibrate');
  }
}

function setReducedMotion(reduced: boolean): void {
  vi.mocked(window.matchMedia).mockImplementation((query: string) => ({
    matches: reduced && query.includes('prefers-reduced-motion'),
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

beforeEach(() => {
  vibrate.mockClear();
  setVibrationSupport(true);
  setReducedMotion(false);
});

afterEach(() => {
  Reflect.deleteProperty(navigator, 'vibrate');
});

describe('useHaptics', () => {
  it('vibre 10 ms sur un coup', () => {
    const { result } = renderHook(() => useHaptics('default'));

    act(() => {
      result.current.vibrateHit();
    });

    expect(vibrate).toHaveBeenCalledTimes(1);
    expect(vibrate).toHaveBeenCalledWith(10);
  });

  it('vibre [20] sur un KO', () => {
    const { result } = renderHook(() => useHaptics('default'));

    act(() => {
      result.current.vibrateKO();
    });

    expect(vibrate).toHaveBeenCalledTimes(1);
    expect(vibrate).toHaveBeenCalledWith([20]);
  });

  it('vibre la rampe courte [10, 30, 10] sur un level-up', () => {
    const { result } = renderHook(() => useHaptics('default'));

    act(() => {
      result.current.vibrateLevelUp();
    });

    expect(vibrate).toHaveBeenCalledTimes(1);
    expect(vibrate).toHaveBeenCalledWith([10, 30, 10]);
  });

  it('émet une seule vibration par événement', () => {
    const { result } = renderHook(() => useHaptics('default'));

    act(() => {
      result.current.vibrateHit();
      result.current.vibrateKO();
      result.current.vibrateLevelUp();
    });

    expect(vibrate).toHaveBeenCalledTimes(3);
    expect(vibrate.mock.calls).toEqual([[10], [[20]], [[10, 30, 10]]]);
  });

  it('ne dépasse jamais 20 ms par impulsion', () => {
    const { result } = renderHook(() => useHaptics('strong'));

    act(() => {
      result.current.vibrateHit();
      result.current.vibrateKO();
      result.current.vibrateLevelUp();
    });

    const patterns = vibrate.mock.calls.map(([pattern]) => pattern);
    for (const pattern of patterns) {
      const impulses = Array.isArray(pattern) ? pattern.filter((_, index) => index % 2 === 0) : [pattern];
      for (const impulse of impulses) {
        expect(impulse).toBeLessThanOrEqual(20);
      }
    }
  });

  it('ne vibre pas quand l intensité est off', () => {
    const { result } = renderHook(() => useHaptics('off'));

    act(() => {
      result.current.vibrateHit();
      result.current.vibrateKO();
      result.current.vibrateLevelUp();
    });

    expect(vibrate).not.toHaveBeenCalled();
  });

  it('ne vibre pas quand le navigateur ne supporte pas vibrate', () => {
    setVibrationSupport(false);
    const { result } = renderHook(() => useHaptics('default'));

    expect(() => {
      act(() => {
        result.current.vibrateHit();
        result.current.vibrateKO();
        result.current.vibrateLevelUp();
      });
    }).not.toThrow();
    expect(vibrate).not.toHaveBeenCalled();
  });

  it('ne vibre pas sous prefers-reduced-motion', () => {
    setReducedMotion(true);
    const { result } = renderHook(() => useHaptics('default'));

    act(() => {
      result.current.vibrateHit();
      result.current.vibrateKO();
      result.current.vibrateLevelUp();
    });

    expect(vibrate).not.toHaveBeenCalled();
  });

  it('garde les patterns nominaux à l intensité strong', () => {
    const { result } = renderHook(() => useHaptics('strong'));

    act(() => {
      result.current.vibrateHit();
      result.current.vibrateKO();
      result.current.vibrateLevelUp();
    });

    expect(vibrate.mock.calls).toEqual([[10], [[20]], [[10, 30, 10]]]);
  });

  it('ne propage pas une erreur du navigateur', () => {
    vibrate.mockImplementationOnce(() => {
      throw new Error('vibrate denied');
    });
    const { result } = renderHook(() => useHaptics('default'));

    expect(() => {
      act(() => {
        result.current.vibrateHit();
      });
    }).not.toThrow();
  });
});
