import { describe, it, expect, beforeEach } from 'vitest';
import {
    JUICE_PRESETS,
    JUICE_STORAGE_KEY,
    MAX_HIT_STOP_MS,
    MAX_SHAKE_DURATION_MS,
    getJuiceConfig,
    readJuiceIntensity,
    setJuiceIntensity,
} from '../../utils/combatJuice';

describe('combatJuice presets', () => {
    it('uses 30 ms hit-stop for light and heavy, 50 ms for critical', () => {
        expect(JUICE_PRESETS.light.hitStopMs).toBe(30);
        expect(JUICE_PRESETS.heavy.hitStopMs).toBe(30);
        expect(JUICE_PRESETS.critical.hitStopMs).toBe(50);
    });

    it('never exceeds the 50 ms hit-stop ceiling', () => {
        for (const preset of Object.values(JUICE_PRESETS)) {
            expect(preset.hitStopMs).toBeLessThanOrEqual(MAX_HIT_STOP_MS);
        }
    });

    it('keeps shake strictly under 150 ms and escalating from light to critical', () => {
        expect(JUICE_PRESETS.light.shakeTrauma).toBe(0);
        expect(JUICE_PRESETS.heavy.shakeTrauma).toBeGreaterThan(0);
        expect(JUICE_PRESETS.critical.shakeTrauma).toBeGreaterThan(JUICE_PRESETS.heavy.shakeTrauma);
        for (const preset of Object.values(JUICE_PRESETS)) {
            expect(preset.shakeDurationMs).toBeLessThan(150);
        }
    });

    it('defines a 2-3 step ascending pitch ladder', () => {
        for (const preset of Object.values(JUICE_PRESETS)) {
            expect(preset.pitchSteps).toBeGreaterThanOrEqual(2);
            expect(preset.pitchSteps).toBeLessThanOrEqual(3);
        }
    });

    it('defines short impulse haptics only', () => {
        const haptics = JUICE_PRESETS.critical.haptics;
        expect(haptics.hit).toBe(10);
        expect(haptics.ko).toEqual([20]);
        expect(haptics.levelUp).toEqual([10, 30, 10]);
    });
});

describe('getJuiceConfig()', () => {
    it('returns nominal values for the default intensity', () => {
        const config = getJuiceConfig('critical', 'default');
        expect(config.hitStopMs).toBe(50);
        expect(config.shakeTrauma).toBe(JUICE_PRESETS.critical.shakeTrauma);
        expect(config.shakeDurationMs).toBe(JUICE_PRESETS.critical.shakeDurationMs);
        expect(config.soundEnabled).toBe(true);
        expect(config.hapticsEnabled).toBe(true);
    });

    it('disables every effect when intensity is off', () => {
        const config = getJuiceConfig('critical', 'off');
        expect(config.hitStopMs).toBe(0);
        expect(config.shakeTrauma).toBe(0);
        expect(config.shakeDurationMs).toBe(0);
        expect(config.soundEnabled).toBe(false);
        expect(config.hapticsEnabled).toBe(false);
    });

    it('boosts by at most 1.25x under strong, capping hit-stop and shake duration', () => {
        const light = getJuiceConfig('light', 'strong');
        const critical = getJuiceConfig('critical', 'strong');
        expect(light.hitStopMs).toBe(Math.round(30 * 1.25));
        expect(critical.hitStopMs).toBeLessThanOrEqual(MAX_HIT_STOP_MS);
        expect(critical.shakeDurationMs).toBeLessThan(150);
        expect(critical.shakeDurationMs).toBeLessThanOrEqual(MAX_SHAKE_DURATION_MS);
    });

    it('forces hit-stop and shake to zero when motion is disabled', () => {
        const config = getJuiceConfig('critical', 'default', true);
        expect(config.hitStopMs).toBe(0);
        expect(config.shakeTrauma).toBe(0);
        expect(config.shakeDurationMs).toBe(0);
    });
});

describe('juice intensity persistence', () => {
    beforeEach(() => {
        localStorage.clear();
    });

    it('defaults to default when nothing is stored', () => {
        expect(readJuiceIntensity()).toBe('default');
    });

    it('round-trips a stored intensity', () => {
        setJuiceIntensity('strong');
        expect(JSON.parse(localStorage.getItem(JUICE_STORAGE_KEY) ?? 'null')).toBe('strong');
        expect(readJuiceIntensity()).toBe('strong');
    });

    it('falls back to default when the stored value is corrupted', () => {
        localStorage.setItem(JUICE_STORAGE_KEY, '{not-json');
        expect(readJuiceIntensity()).toBe('default');
    });

    it('falls back to default for an unknown stored value', () => {
        localStorage.setItem(JUICE_STORAGE_KEY, 'ultra');
        expect(readJuiceIntensity()).toBe('default');
    });
});
