import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useHaptics } from '../../hooks/useHaptics';

describe('useHaptics', () => {
    const vibrate = vi.fn((_pattern: number | number[]) => true);

    beforeEach(() => {
        vibrate.mockClear();
        Object.defineProperty(navigator, 'vibrate', {
            value: vibrate,
            configurable: true,
            writable: true,
        });
        window.matchMedia = vi.fn(() => ({
            matches: false,
            media: '',
            onchange: null,
            addListener: vi.fn(),
            removeListener: vi.fn(),
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            dispatchEvent: vi.fn(),
        })) as unknown as typeof window.matchMedia;
    });

    afterEach(() => {
        delete (navigator as { vibrate?: unknown }).vibrate;
        vi.restoreAllMocks();
    });

    it('fires a single 10 ms impulse on hit', () => {
        const { result } = renderHook(() => useHaptics('default'));
        result.current.vibrateHit();
        expect(vibrate).toHaveBeenCalledTimes(1);
        expect(vibrate).toHaveBeenCalledWith(10);
    });

    it('fires a single 20 ms impulse on KO', () => {
        const { result } = renderHook(() => useHaptics('default'));
        result.current.vibrateKO();
        expect(vibrate).toHaveBeenCalledTimes(1);
        expect(vibrate).toHaveBeenCalledWith([20]);
    });

    it('fires a short ramp on level-up', () => {
        const { result } = renderHook(() => useHaptics('default'));
        result.current.vibrateLevelUp();
        expect(vibrate).toHaveBeenCalledTimes(1);
        expect(vibrate).toHaveBeenCalledWith([10, 30, 10]);
    });

    it('never goes above 20 ms per impulse', () => {
        const { result } = renderHook(() => useHaptics('strong'));
        result.current.vibrateHit();
        result.current.vibrateKO();
        result.current.vibrateLevelUp();
        for (const call of vibrate.mock.calls) {
            const pattern = call[0];
            const impulses = Array.isArray(pattern) ? pattern.filter((_, i) => i % 2 === 0) : [pattern];
            for (const impulse of impulses) {
                expect(impulse).toBeLessThanOrEqual(20);
            }
        }
    });

    it('is a no-op when intensity is off', () => {
        const { result } = renderHook(() => useHaptics('off'));
        result.current.vibrateHit();
        result.current.vibrateKO();
        result.current.vibrateLevelUp();
        expect(vibrate).not.toHaveBeenCalled();
    });

    it('is a no-op when the device has no vibration support', () => {
        delete (navigator as { vibrate?: unknown }).vibrate;
        const { result } = renderHook(() => useHaptics('default'));
        expect(() => result.current.vibrateHit()).not.toThrow();
    });

    it('is a no-op when reduced motion is requested', () => {
        window.matchMedia = vi.fn(() => ({
            matches: true,
            media: '(prefers-reduced-motion: reduce)',
            onchange: null,
            addListener: vi.fn(),
            removeListener: vi.fn(),
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            dispatchEvent: vi.fn(),
        })) as unknown as typeof window.matchMedia;
        const { result } = renderHook(() => useHaptics('default'));
        result.current.vibrateHit();
        result.current.vibrateKO();
        expect(vibrate).not.toHaveBeenCalled();
    });
});
