import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { GAME_RULES } from '../../config/gameRules';
import { IdleRunnerScene } from '../../components/IdleRunnerScene';

const particles = vi.hoisted(() => ({ emit: vi.fn() }));
const game = vi.hoisted(() => ({ addEssence: vi.fn() }));

vi.mock('../../utils/particleSystem', () => ({
  ParticleSystem: class {
    mount() {}
    destroy() {}
    emit(...args: unknown[]) {
      particles.emit(...args);
    }
  },
}));

vi.mock('../../context/GameContext', () => ({
  useGame: () => ({ addEssence: game.addEssence }),
}));

vi.mock('../../hooks/useLowPerformanceMode', () => ({
  useLowPerformanceMode: () => false,
}));

vi.mock('../../components/PixelMonster', () => ({
  PixelMonster: () => <div>MONSTER</div>,
}));

const { DAILY_CAP, ESSENCE_REWARD } = GAME_RULES.GOLDEN_WISP;
const NOW = Date.UTC(2026, 0, 15, 12, 0, 0);

function makeStorage(): Storage {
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

describe('IdleRunnerScene — Golden Wisp', () => {
  const character = {
    id: 'idle-wisp-scene',
    seed: 'wisp-seed',
    gender: 'male' as const,
    level: 5,
    name: 'Hero',
    experience: 120,
    strength: 8,
    vitality: 7,
    dexterity: 6,
    luck: 5,
    intelligence: 4,
    focus: 5,
    hp: 50,
    maxHp: 50,
    wins: 0,
    losses: 0,
    fightsLeft: 3,
    lastFightReset: NOW,
  };

  const props = {
    character,
    currentMonster: 'goblin' as const,
    lastCombatResult: null,
    lastCombatXp: 0,
    offlineGains: null,
    onClearOfflineGains: vi.fn(),
    recentLevelUp: null,
    currentStreak: 0,
    streakMilestone: null,
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    vi.stubGlobal('localStorage', makeStorage());
    vi.spyOn(Math, 'random').mockReturnValue(0);
    particles.emit.mockClear();
    game.addEssence.mockReset();
    game.addEssence.mockResolvedValue(null);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('affiche le wisp uniquement pendant le combat idle', () => {
    const ui = render(<IdleRunnerScene {...props} scenePhase="running" />);
    expect(screen.queryByTestId('golden-wisp')).not.toBeInTheDocument();

    ui.rerender(<IdleRunnerScene {...props} scenePhase="monster_appears" />);
    expect(screen.queryByTestId('golden-wisp')).not.toBeInTheDocument();

    ui.rerender(<IdleRunnerScene {...props} scenePhase="combat" />);
    expect(screen.getByTestId('golden-wisp')).toBeInTheDocument();

    ui.rerender(<IdleRunnerScene {...props} scenePhase="result" lastCombatResult="win" />);
    expect(screen.queryByTestId('golden-wisp')).not.toBeInTheDocument();
  });

  it('émet les particules et crédite l’essence lors du tap', () => {
    render(<IdleRunnerScene {...props} scenePhase="combat" />);

    fireEvent.click(screen.getByTestId('golden-wisp'));

    expect(particles.emit).toHaveBeenCalledWith(
      'xp_star',
      expect.any(Number),
      expect.any(Number),
      expect.any(Number),
    );
    expect(particles.emit).toHaveBeenCalledWith(
      'spark',
      expect.any(Number),
      expect.any(Number),
      expect.any(Number),
    );
    expect(game.addEssence).toHaveBeenCalledWith(ESSENCE_REWARD);
    expect(screen.queryByTestId('golden-wisp')).not.toBeInTheDocument();
  });

  it('ne ferme pas le level-up au clic sur le wisp', () => {
    const ui = render(<IdleRunnerScene {...props} scenePhase="combat" />);
    ui.rerender(
      <IdleRunnerScene {...props} scenePhase="combat" character={{ ...character, level: 6 }} />,
    );
    expect(screen.getByText('LVL 6')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('golden-wisp'));

    expect(screen.getByText('LVL 6')).toBeInTheDocument();
    expect(screen.queryByTestId('golden-wisp')).not.toBeInTheDocument();
  });

  it('ne ferme pas le level-up au pointerdown sur le wisp', () => {
    const ui = render(<IdleRunnerScene {...props} scenePhase="combat" />);
    ui.rerender(
      <IdleRunnerScene {...props} scenePhase="combat" character={{ ...character, level: 6 }} />,
    );
    expect(screen.getByText('LVL 6')).toBeInTheDocument();

    fireEvent.pointerDown(screen.getByTestId('golden-wisp'));

    expect(screen.getByText('LVL 6')).toBeInTheDocument();
  });

  it('respecte le cap journalier de récompenses', () => {
    for (let fight = 0; fight < DAILY_CAP; fight += 1) {
      const ui = render(<IdleRunnerScene {...props} scenePhase="combat" />);
      fireEvent.click(screen.getByTestId('golden-wisp'));
      ui.unmount();
    }

    const ui = render(<IdleRunnerScene {...props} scenePhase="combat" />);
    fireEvent.click(screen.getByTestId('golden-wisp'));

    expect(game.addEssence).toHaveBeenCalledTimes(DAILY_CAP);
    expect(screen.getByTestId('golden-wisp')).toBeInTheDocument();
    ui.unmount();
  });
});
