import { afterEach, beforeEach, describe, it, expect } from 'vitest';
import {
  getJuiceConfig,
  JUICE_PRESETS,
  readJuiceIntensity,
  setJuiceIntensity,
} from '../../utils/combatJuice';

describe('JUICE_PRESETS', () => {
  it('définit les valeurs nominales des trois presets', () => {
    expect(JUICE_PRESETS.light.hitStopMs).toBe(30);
    expect(JUICE_PRESETS.heavy.hitStopMs).toBe(30);
    expect(JUICE_PRESETS.critical.hitStopMs).toBe(50);

    expect(JUICE_PRESETS.light.shakeTrauma).toBe(0);
    expect(JUICE_PRESETS.heavy.shakeTrauma).toBe(0.35);
    expect(JUICE_PRESETS.critical.shakeTrauma).toBe(0.8);

    for (const preset of Object.values(JUICE_PRESETS)) {
      expect(preset.shakeDurationMs).toBeLessThanOrEqual(150);
      expect(preset.pitchSteps).toBeGreaterThanOrEqual(2);
      expect(preset.pitchSteps).toBeLessThanOrEqual(3);
    }

    expect(JUICE_PRESETS.light.pitchSteps).toBe(2);
    expect(JUICE_PRESETS.critical.pitchSteps).toBe(3);

    for (const preset of Object.values(JUICE_PRESETS)) {
      expect(preset.haptics.hit).toBe(10);
      expect(preset.haptics.ko).toEqual([20]);
      expect(preset.haptics.levelUp).toEqual([10, 20, 30]);
    }
  });
});

describe('getJuiceConfig', () => {
  it('renvoie les valeurs nominales en intensité default', () => {
    const config = getJuiceConfig('critical', 'default');
    expect(config).toEqual(JUICE_PRESETS.critical);
    expect(config).not.toBe(JUICE_PRESETS.critical);
  });

  it('désactive tout en intensité off', () => {
    for (const preset of ['light', 'heavy', 'critical'] as const) {
      const config = getJuiceConfig(preset, 'off');
      expect(config).toEqual({
        hitStopMs: 0,
        shakeTrauma: 0,
        shakeDurationMs: 0,
        pitchSteps: 0,
        haptics: { hit: 0, ko: [], levelUp: [] },
      });
    }
  });

  it('applique un facteur 1.25 en strong sans dépasser les plafonds', () => {
    const light = getJuiceConfig('light', 'strong');
    expect(light.hitStopMs).toBe(38);
    expect(light.shakeTrauma).toBe(0);
    expect(light.shakeDurationMs).toBe(113);
    expect(light.pitchSteps).toBe(3);
    expect(light.haptics).toEqual({ hit: 13, ko: [25], levelUp: [13, 25, 38] });

    const heavy = getJuiceConfig('heavy', 'strong');
    expect(heavy.hitStopMs).toBe(38);
    expect(heavy.shakeTrauma).toBeCloseTo(0.4375);
    expect(heavy.shakeDurationMs).toBe(149);

    const critical = getJuiceConfig('critical', 'strong');
    expect(critical.hitStopMs).toBe(50);
    expect(critical.shakeTrauma).toBe(1);
    expect(critical.shakeDurationMs).toBe(149);
    expect(critical.pitchSteps).toBe(3);
  });

  it('ne modifie pas les presets lors du calcul strong', () => {
    getJuiceConfig('critical', 'strong');
    expect(JUICE_PRESETS.critical).toEqual({
      hitStopMs: 50,
      shakeTrauma: 0.8,
      shakeDurationMs: 150,
      pitchSteps: 3,
      haptics: { hit: 10, ko: [20], levelUp: [10, 20, 30] },
    });
  });

  it('force le hit-stop et le shake à zéro en reduced-motion', () => {
    for (const intensity of ['default', 'strong'] as const) {
      const config = getJuiceConfig('critical', intensity, true);
      expect(config.hitStopMs).toBe(0);
      expect(config.shakeTrauma).toBe(0);
      expect(config.shakeDurationMs).toBe(0);
      expect(config.pitchSteps).toBe(3);
      expect(config.haptics.hit).toBe(intensity === 'strong' ? 13 : 10);
    }

    expect(getJuiceConfig('critical', 'off', true)).toEqual({
      hitStopMs: 0,
      shakeTrauma: 0,
      shakeDurationMs: 0,
      pitchSteps: 0,
      haptics: { hit: 0, ko: [], levelUp: [] },
    });
  });
});

describe('persistance de l’intensité juice', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it('renvoie default quand aucune valeur n’est stockée', () => {
    expect(readJuiceIntensity()).toBe('default');
  });

  it('lit une intensité valide stockée', () => {
    for (const intensity of ['off', 'default', 'strong'] as const) {
      window.localStorage.setItem('bitbrawler_juice_intensity', JSON.stringify(intensity));
      expect(readJuiceIntensity()).toBe(intensity);
    }
  });

  it('retombe sur default pour une valeur corrompue ou inconnue', () => {
    window.localStorage.setItem('bitbrawler_juice_intensity', 'extreme');
    expect(readJuiceIntensity()).toBe('default');

    window.localStorage.setItem('bitbrawler_juice_intensity', '');
    expect(readJuiceIntensity()).toBe('default');

    window.localStorage.setItem('bitbrawler_juice_intensity', '{invalid json');
    expect(readJuiceIntensity()).toBe('default');
  });

  it('écrit l’intensité choisie dans localStorage', () => {
    setJuiceIntensity('strong');
    expect(JSON.parse(window.localStorage.getItem('bitbrawler_juice_intensity') ?? 'null')).toBe('strong');
    expect(readJuiceIntensity()).toBe('strong');

    setJuiceIntensity('off');
    expect(readJuiceIntensity()).toBe('off');
  });

  it('reste fonctionnel quand localStorage est indisponible', () => {
    const original = window.localStorage;
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: {
        getItem: () => {
          throw new Error('blocked');
        },
        setItem: () => {
          throw new Error('blocked');
        },
      },
    });
    try {
      expect(readJuiceIntensity()).toBe('default');
      expect(setJuiceIntensity('strong')).toBe('default');
      expect(readJuiceIntensity()).toBe('default');
    } finally {
      Object.defineProperty(window, 'localStorage', {
        configurable: true,
        value: original,
      });
    }
  });
});
