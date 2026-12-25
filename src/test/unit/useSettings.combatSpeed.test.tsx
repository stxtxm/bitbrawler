import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useSettings } from '../../hooks/useSettings';
import { GAME_RULES } from '../../config/gameRules';
import { Character } from '../../types/Character';

const STORAGE_KEY = 'bitbrawler_combat_speed';
const JUICE_STORAGE_KEY = 'bitbrawler_juice_intensity';

const baseCharacter: Character = {
  seed: 'speed-seed',
  name: 'Speed Hero',
  gender: 'male',
  level: 3,
  experience: 0,
  strength: 10,
  vitality: 10,
  dexterity: 10,
  luck: 10,
  intelligence: 10,
  focus: 10,
  hp: 40,
  maxHp: 40,
  wins: 0,
  losses: 0,
  fightsLeft: 5,
  lastFightReset: 0,
};

const renderSettings = () =>
  renderHook(() =>
    useSettings({
      character: baseCharacter,
      isOfflineMode: false,
      connectionMessage: 'offline',
      ensureConnection: vi.fn().mockResolvedValue(true),
      openModal: vi.fn(),
      setAutoMode: vi.fn().mockResolvedValue(baseCharacter),
      deleteCharacter: vi.fn().mockResolvedValue(true),
      onDeleted: vi.fn(),
    }),
  );

const SESSION_WRAP_STORAGE_KEY = 'bitbrawler_session_wrap_reminder';

describe('useSettings sessionWrapReminder', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('defaults to false when nothing is stored', () => {
    const { result } = renderSettings();
    expect(result.current.sessionWrapReminder).toBe(false);
  });

  it('toggles the flag and persists it across remounts', () => {
    const first = renderSettings();

    act(() => {
      first.result.current.onToggleSessionWrapReminder();
    });
    expect(first.result.current.sessionWrapReminder).toBe(true);
    expect(JSON.parse(localStorage.getItem(SESSION_WRAP_STORAGE_KEY) ?? '')).toBe(true);

    first.unmount();

    const second = renderSettings();
    expect(second.result.current.sessionWrapReminder).toBe(true);

    act(() => {
      second.result.current.onToggleSessionWrapReminder();
    });
    expect(second.result.current.sessionWrapReminder).toBe(false);
    expect(JSON.parse(localStorage.getItem(SESSION_WRAP_STORAGE_KEY) ?? '')).toBe(false);
  });

  it('ignores corrupted stored values and falls back to false', () => {
    localStorage.setItem(SESSION_WRAP_STORAGE_KEY, 'not-json');
    const { result } = renderSettings();
    expect(result.current.sessionWrapReminder).toBe(false);
  });

  it('does not touch the combat speed preference', () => {
    const { result } = renderSettings();
    act(() => {
      result.current.onToggleSessionWrapReminder();
    });
    expect(result.current.combatSpeed).toBe(1);
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});

describe('useSettings combatSpeed', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('exposes the supported speed options [1, 2, 4]', () => {
    expect(GAME_RULES.COMBAT.SPEED_OPTIONS).toEqual([1, 2, 4]);
  });

  it('defaults to x1 when nothing is stored', () => {
    const { result } = renderSettings();
    expect(result.current.combatSpeed).toBe(1);
  });

  it('cycles through x1 -> x2 -> x4 -> x1 and persists each choice', () => {
    const { result } = renderSettings();

    act(() => {
      result.current.onToggleCombatSpeed();
    });
    expect(result.current.combatSpeed).toBe(2);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '')).toBe(2);

    act(() => {
      result.current.onToggleCombatSpeed();
    });
    expect(result.current.combatSpeed).toBe(4);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '')).toBe(4);

    act(() => {
      result.current.onToggleCombatSpeed();
    });
    expect(result.current.combatSpeed).toBe(1);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '')).toBe(1);
  });

  it('selects an exact speed from the dial and persists it', () => {
    const { result } = renderSettings();

    act(() => {
      result.current.onSelectCombatSpeed(4);
    });
    expect(result.current.combatSpeed).toBe(4);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '')).toBe(4);

    act(() => {
      result.current.onSelectCombatSpeed(1);
    });
    expect(result.current.combatSpeed).toBe(1);
  });

  it('starts from a persisted x4 value', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(4));
    const { result } = renderSettings();
    expect(result.current.combatSpeed).toBe(4);
  });

  it('ignores unsupported stored speeds and falls back to x1', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(3));
    const { result } = renderSettings();
    expect(result.current.combatSpeed).toBe(1);
  });

  it('ignores corrupted storage payloads and falls back to x1', () => {
    localStorage.setItem(STORAGE_KEY, 'not-json');
    const { result } = renderSettings();
    expect(result.current.combatSpeed).toBe(1);
  });

  it('does not persist anything while staying on default speed', () => {
    renderSettings();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});

const COMBAT_COACH_STORAGE_KEY = 'bitbrawler_combat_coach';

describe('useSettings combatCoach', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('defaults to true when nothing is stored', () => {
    const { result } = renderSettings();
    expect(result.current.combatCoachEnabled).toBe(true);
  });

  it('toggles the flag and persists it across remounts', () => {
    const first = renderSettings();

    act(() => {
      first.result.current.onToggleCombatCoach();
    });
    expect(first.result.current.combatCoachEnabled).toBe(false);
    expect(JSON.parse(localStorage.getItem(COMBAT_COACH_STORAGE_KEY) ?? '')).toBe(false);

    first.unmount();

    const second = renderSettings();
    expect(second.result.current.combatCoachEnabled).toBe(false);

    act(() => {
      second.result.current.onToggleCombatCoach();
    });
    expect(second.result.current.combatCoachEnabled).toBe(true);
    expect(JSON.parse(localStorage.getItem(COMBAT_COACH_STORAGE_KEY) ?? '')).toBe(true);
  });

  it('starts from a persisted disabled value', () => {
    localStorage.setItem(COMBAT_COACH_STORAGE_KEY, JSON.stringify(false));
    const { result } = renderSettings();
    expect(result.current.combatCoachEnabled).toBe(false);
  });

  it('ignores corrupted stored values and falls back to true', () => {
    localStorage.setItem(COMBAT_COACH_STORAGE_KEY, 'not-json');
    const { result } = renderSettings();
    expect(result.current.combatCoachEnabled).toBe(true);
  });

  it('exposes the toggle under both aliases', () => {
    const { result } = renderSettings();
    expect(result.current.onToggleCombatCoach).toBe(result.current.handleToggleCombatCoach);
  });

  it('does not touch the combat speed preference', () => {
    const { result } = renderSettings();
    act(() => {
      result.current.onToggleCombatCoach();
    });
    expect(result.current.combatSpeed).toBe(1);
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});

describe('useSettings juiceIntensity', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('defaults to the default intensity when nothing is stored', () => {
    const { result } = renderSettings();
    expect(result.current.juiceIntensity).toBe('default');
  });

  it('selects an exact intensity from the dial and persists it', () => {
    const { result } = renderSettings();

    act(() => {
      result.current.onSelectJuiceIntensity('off');
    });
    expect(result.current.juiceIntensity).toBe('off');
    expect(JSON.parse(localStorage.getItem(JUICE_STORAGE_KEY) ?? '')).toBe('off');

    act(() => {
      result.current.onSelectJuiceIntensity('strong');
    });
    expect(result.current.juiceIntensity).toBe('strong');
    expect(JSON.parse(localStorage.getItem(JUICE_STORAGE_KEY) ?? '')).toBe('strong');
  });

  it('starts from a persisted intensity', () => {
    localStorage.setItem(JUICE_STORAGE_KEY, JSON.stringify('strong'));
    const { result } = renderSettings();
    expect(result.current.juiceIntensity).toBe('strong');
  });

  it('ignores unsupported stored intensities and falls back to default', () => {
    localStorage.setItem(JUICE_STORAGE_KEY, JSON.stringify('max'));
    const { result } = renderSettings();
    expect(result.current.juiceIntensity).toBe('default');
  });

  it('ignores corrupted storage payloads and falls back to default', () => {
    localStorage.setItem(JUICE_STORAGE_KEY, 'not-json');
    const { result } = renderSettings();
    expect(result.current.juiceIntensity).toBe('default');
  });

  it('does not touch the combat speed preference', () => {
    const { result } = renderSettings();
    act(() => {
      result.current.onSelectJuiceIntensity('off');
    });
    expect(result.current.combatSpeed).toBe(1);
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});
