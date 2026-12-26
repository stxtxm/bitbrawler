import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { CombatView } from '../../components/CombatView';
import type { Character } from '../../types/Character';
import * as combatUtils from '../../utils/combatUtils';
import { ParticleSystem, type ParticleType } from '../../utils/particleSystem';

const player: Character = {
  name: 'Hero',
  level: 5,
  hp: 100, maxHp: 100,
  strength: 10, vitality: 10, dexterity: 10, luck: 10, intelligence: 10, focus: 10,
  experience: 0, wins: 0, losses: 0, fightsLeft: 5, lastFightReset: 0,
  gender: 'male', seed: 'abc',
};

const opponent: Character = {
  ...player,
  name: 'Villain',
  seed: 'def',
};

function advanceToResult() {
  act(() => { vi.advanceTimersByTime(2000); });
  act(() => { vi.advanceTimersByTime(900); });
  act(() => { vi.advanceTimersByTime(500); });
  act(() => { vi.advanceTimersByTime(600); });
  act(() => { vi.advanceTimersByTime(2000); });
}

describe('CombatView — Active XP milestone victory rewards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.spyOn(ParticleSystem.prototype, 'mount').mockImplementation(() => undefined);
    vi.spyOn(ParticleSystem.prototype, 'emit').mockImplementation(
      (_type: ParticleType, _x: number, _y: number, _count?: number) => undefined,
    );
    vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue({
      winner: 'attacker',
      rounds: 0,
      details: [],
      timeline: [{ attackerHp: 100, defenderHp: 0 }],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('shows the unlocked emote in the victory badge at the Legend milestone', () => {
    render(
      <CombatView
        player={{ ...player, activeXp: 250_000 }}
        opponent={opponent}
        matchType="balanced"
        onComplete={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    advanceToResult();

    const emote = screen.getByLabelText('Active XP emote');
    expect(emote).toHaveTextContent('🏆');
  });

  it('omits the victory emote below the emote milestone', () => {
    render(
      <CombatView
        player={{ ...player, activeXp: 100_000 }}
        opponent={opponent}
        matchType="balanced"
        onComplete={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    advanceToResult();

    expect(screen.queryByLabelText('Active XP emote')).toBeNull();
  });

  it('emits bonus confetti victory particles after the particles milestone', () => {
    render(
      <CombatView
        player={{ ...player, activeXp: 100_000 }}
        opponent={opponent}
        matchType="balanced"
        onComplete={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    advanceToResult();

    expect(vi.mocked(ParticleSystem.prototype.emit)).toHaveBeenCalledWith(
      'confetti',
      expect.any(Number),
      expect.any(Number),
      expect.any(Number),
    );
  });

  it('does not emit bonus confetti victory particles before the particles milestone', () => {
    render(
      <CombatView
        player={{ ...player, activeXp: 50_000 }}
        opponent={opponent}
        matchType="balanced"
        onComplete={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    advanceToResult();

    const confettiCalls = vi.mocked(ParticleSystem.prototype.emit).mock.calls
      .filter((call) => call[0] === 'confetti');
    expect(confettiCalls).toHaveLength(0);
  });
});
