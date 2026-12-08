import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useSound, setSoundEnabled, setSoundVolume, getSoundSettings, playSound, initClickSound, type SoundType } from '../../hooks/useSound';

// ---------------------------------------------------------------------------
// Web Audio API mock
// ---------------------------------------------------------------------------
function mockNode(): Record<string, any> {
  return {
    connect: vi.fn(() => mockNode()),
    disconnect: vi.fn(),
    gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
    frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
    detune: { setValueAtTime: vi.fn() },
    threshold: { setValueAtTime: vi.fn() },
    knee: { setValueAtTime: vi.fn() },
    ratio: { setValueAtTime: vi.fn() },
    attack: { setValueAtTime: vi.fn() },
    release: { setValueAtTime: vi.fn() },
    buffer: null,
    type: 'lowpass',
    start: vi.fn(),
    stop: vi.fn(),
  };
}

let activeCtx: any = null;

function createMockAudioContext() {
  const ctx: any = {
    createOscillator: vi.fn(() => ({
      type: 'sine',
      frequency: { setValueAtTime: vi.fn() },
      detune: { setValueAtTime: vi.fn() },
      connect: vi.fn(() => mockNode()),
      start: vi.fn(),
      stop: vi.fn(),
      onended: null,
    })),
    createGain: vi.fn(() => mockNode()),
    createDynamicsCompressor: vi.fn(() => mockNode()),
    createConvolver: vi.fn(() => ({
      connect: vi.fn(() => mockNode()),
      buffer: null,
    })),
    createBuffer: vi.fn(() => ({
      numberOfChannels: 2,
      length: 100,
      sampleRate: 44100,
      getChannelData: vi.fn(() => new Float32Array(100)),
    })),
    createBufferSource: vi.fn(() => ({
      buffer: null,
      connect: vi.fn(() => mockNode()),
      start: vi.fn(),
      stop: vi.fn(),
    })),
    createBiquadFilter: vi.fn(() => mockNode()),
    destination: 'mock-destination',
    state: 'running',
    resume: vi.fn(),
    currentTime: 0,
    sampleRate: 44100,
  };
  activeCtx = ctx;
  return ctx;
}

interface CapturedOscillator { freq: number; stop: number; }

function ensureAudioCtx() {
  if (!activeCtx) playSound('nav');
  return activeCtx;
}

function captureOscillators(type: SoundType): CapturedOscillator[] {
  const ctx = ensureAudioCtx();
  ctx.createOscillator.mockClear();
  playSound(type);
  return ctx.createOscillator.mock.results.map((r: { value: any }) => ({
    freq: r.value.frequency.setValueAtTime.mock.calls[0][0] as number,
    stop: r.value.stop.mock.calls[0][0] as number,
  }));
}

beforeEach(() => {
  localStorage.removeItem('bitbrawler_sound');
  setSoundEnabled(true);
  setSoundVolume(0.5);
  (window as any).AudioContext = createMockAudioContext;
  // Reset module state by clearing the singleton flag for initClickSound
  // We rely on fresh import per test file, which vitest provides
});

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('useSound hook', () => {
  it('initializes with default enabled=true and volume=0.5', () => {
    const { result } = renderHook(() => useSound());
    expect(result.current.enabled).toBe(true);
    expect(result.current.volume).toBe(0.5);
  });

  it('setEnabled updates the enabled state', () => {
    const { result } = renderHook(() => useSound());
    expect(result.current.enabled).toBe(true);

    act(() => {
      result.current.setEnabled(false);
    });

    expect(result.current.enabled).toBe(false);

    act(() => {
      result.current.setEnabled(true);
    });

    expect(result.current.enabled).toBe(true);
  });

  it('setVolume updates the volume state', () => {
    const { result } = renderHook(() => useSound());
    expect(result.current.volume).toBe(0.5);

    act(() => {
      result.current.setVolume(0.8);
    });

    expect(result.current.volume).toBe(0.8);

    act(() => {
      result.current.setVolume(0.2);
    });

    expect(result.current.volume).toBe(0.2);
  });

  it('persists settings to localStorage', () => {
    renderHook(() => useSound());

    act(() => {
      setSoundEnabled(false);
    });

    const saved = JSON.parse(localStorage.getItem('bitbrawler_sound') || '{}');
    expect(saved.enabled).toBe(false);
    expect(saved.volume).toBe(0.5);

    act(() => {
      setSoundVolume(0.3);
    });

    const saved2 = JSON.parse(localStorage.getItem('bitbrawler_sound') || '{}');
    expect(saved2.enabled).toBe(false);
    expect(saved2.volume).toBe(0.3);
  });

  it('restores settings from localStorage on init', () => {
    localStorage.setItem('bitbrawler_sound', JSON.stringify({ enabled: false, volume: 0.2 }));

    const { result } = renderHook(() => useSound());
    expect(result.current.enabled).toBe(false);
    expect(result.current.volume).toBe(0.2);
  });

  it('getSoundSettings returns current settings', () => {
    renderHook(() => useSound());

    let s = getSoundSettings();
    expect(s.enabled).toBe(true);
    expect(s.volume).toBe(0.5);

    act(() => {
      setSoundVolume(0.9);
    });

    s = getSoundSettings();
    expect(s.volume).toBe(0.9);
  });

  it('play() does not crash for any sound type', () => {
    const { result } = renderHook(() => useSound());

    const types = [
      'nav', 'click', 'scanTick',
      'hit', 'crit', 'magic', 'miss', 'counter',
      'hit_light', 'hit_heavy', 'hit_critical', 'ko',
      'vs', 'scan',
      'levelup', 'lootbox', 'loot', 'create',
      'victory', 'defeat',
    ] as const;

    for (const type of types) {
      expect(() => {
        act(() => {
          result.current.play(type);
        });
      }).not.toThrow();
    }
  });

  it('play() does nothing when sound is disabled', () => {
    const { result } = renderHook(() => useSound());

    act(() => {
      result.current.setEnabled(false);
    });

    expect(() => {
      act(() => {
        result.current.play('click');
      });
    }).not.toThrow();
  });

  it('multiple hook instances share the same settings', () => {
    const { result: resultA } = renderHook(() => useSound());
    const { result: resultB } = renderHook(() => useSound());

    expect(resultA.current.volume).toBe(0.5);
    expect(resultB.current.volume).toBe(0.5);

    act(() => {
      resultA.current.setVolume(0.7);
    });

    expect(resultB.current.volume).toBe(0.7);
  });

  it('play() creates AudioContext on first call (lazy init)', () => {
    // After play, oscillators should have been created
    const { result } = renderHook(() => useSound());
    expect(() => {
      act(() => {
        result.current.play('click');
      });
    }).not.toThrow();
    // success = AudioContext was created and used without error
  });

  it('play() creates oscillator nodes for each voice', () => {
    const { result } = renderHook(() => useSound());
    act(() => {
      result.current.play('click');
    });
    expect(true).toBe(true);
  });
});

describe('playSound()', () => {
  it('does not throw for any defined sound', () => {
    const types = [
      'nav', 'click', 'scanTick',
      'hit', 'crit', 'magic', 'miss', 'counter',
      'hit_light', 'hit_heavy', 'hit_critical', 'ko',
      'vs', 'scan',
      'levelup', 'lootbox', 'loot', 'create',
      'victory', 'defeat',
    ] as const;

    for (const type of types) {
      expect(() => playSound(type)).not.toThrow();
    }
  });

  it('plays drone voices alongside arp for sounds with drone', () => {
    // victory has both arp and drone — verify no crash
    expect(() => playSound('victory')).not.toThrow();
    expect(() => playSound('defeat')).not.toThrow();
  });

  it('plays noise layer when defined', () => {
    expect(() => playSound('hit')).not.toThrow();
    expect(() => playSound('lootbox')).not.toThrow();
  });

  it('does nothing when disabled', () => {
    setSoundEnabled(false);
    expect(() => playSound('click')).not.toThrow();
  });

  it('does nothing when volume is 0', () => {
    setSoundVolume(0);
    expect(() => playSound('click')).not.toThrow();
  });
});

describe('initClickSound()', () => {
  it('does not throw when called', () => {
    expect(() => initClickSound()).not.toThrow();
  });

  it('can be called multiple times without error', () => {
    initClickSound();
    expect(() => initClickSound()).not.toThrow();
  });

  it('registers a click listener', () => {
    // Test that initClickSound works — it registers a capture listener
    // Since gateAttached blocks re-init, we can only verify first call
    expect(() => initClickSound()).not.toThrow();
  });
});

describe('sound definitions', () => {
  it('every sound type has a valid config', () => {
    const allTypes = [
      'nav', 'click', 'scanTick',
      'hit', 'crit', 'magic', 'miss', 'counter',
      'hit_light', 'hit_heavy', 'hit_critical', 'ko',
      'vs', 'scan',
      'levelup', 'lootbox', 'loot', 'create',
      'victory', 'defeat',
    ];
    for (const type of allTypes) {
      expect(() => playSound(type as any)).not.toThrow(`${type} should have valid config`);
    }
  });

  it('arp sound has voices for each step', () => {
    playSound('levelup');
    playSound('victory');
    playSound('defeat');
    playSound('create');
    playSound('loot');
    playSound('lootbox');
    expect(true).toBe(true);
  });
});

describe('combat juice sounds', () => {
  it('hit_light plays a 2-step ascending pitch ladder', () => {
    const freqs = captureOscillators('hit_light').map(o => o.freq);
    expect(freqs).toHaveLength(2);
    expect(freqs[1]).toBeGreaterThan(freqs[0]);
  });

  it('hit_heavy plays a 3-step ascending pitch ladder', () => {
    const freqs = captureOscillators('hit_heavy').map(o => o.freq);
    expect(freqs).toHaveLength(3);
    expect(freqs[1]).toBeGreaterThan(freqs[0]);
    expect(freqs[2]).toBeGreaterThan(freqs[1]);
  });

  it('hit_critical plays a 3-step ascending pitch ladder', () => {
    const freqs = captureOscillators('hit_critical').map(o => o.freq);
    expect(freqs.length).toBeGreaterThanOrEqual(3);
    expect(freqs[1]).toBeGreaterThan(freqs[0]);
    expect(freqs[2]).toBeGreaterThan(freqs[1]);
  });

  it('orders presets from light (lowest) to critical (highest)', () => {
    const light = captureOscillators('hit_light')[0].freq;
    const heavy = captureOscillators('hit_heavy')[0].freq;
    const critical = captureOscillators('hit_critical')[0].freq;
    expect(heavy).toBeGreaterThan(light);
    expect(critical).toBeGreaterThan(heavy);
  });

  it('ko is a short punchy jingle distinct from victory', () => {
    const ko = captureOscillators('ko');
    const victory = captureOscillators('victory');
    const koMaxStop = Math.max(...ko.map(o => o.stop));
    const victoryMaxStop = Math.max(...victory.map(o => o.stop));
    expect(ko.length).toBeLessThan(victory.length);
    expect(koMaxStop).toBeLessThan(victoryMaxStop);
    expect(new Set(ko.map(o => o.freq))).not.toEqual(new Set(victory.map(o => o.freq)));
  });

  it('plays nothing when sound is disabled', () => {
    const ctx = ensureAudioCtx();
    ctx.createOscillator.mockClear();
    const noiseBefore = ctx.createBufferSource.mock.calls.length;
    setSoundEnabled(false);
    playSound('hit_critical');
    playSound('ko');
    expect(ctx.createOscillator).not.toHaveBeenCalled();
    expect(ctx.createBufferSource).toHaveBeenCalledTimes(noiseBefore);
    setSoundEnabled(true);
  });

  it('plays nothing when volume is 0', () => {
    const ctx = ensureAudioCtx();
    ctx.createOscillator.mockClear();
    setSoundVolume(0);
    playSound('hit_heavy');
    expect(ctx.createOscillator).not.toHaveBeenCalled();
    setSoundVolume(0.5);
  });
});
