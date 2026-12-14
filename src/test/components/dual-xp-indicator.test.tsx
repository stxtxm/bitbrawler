import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DualXpIndicator } from '../../components/arena/DualXpIndicator';
import { computeDualXp } from '../../utils/dualXpUtils';
import { Character } from '../../types/Character';
import { PixelItemAsset } from '../../types/Item';

const base: Character = {
  seed: 'indicator-seed',
  name: 'IndicatorTester',
  gender: 'male',
  level: 15,
  experience: 1500,
  strength: 15,
  vitality: 15,
  dexterity: 15,
  luck: 15,
  intelligence: 15,
  focus: 15,
  hp: 150,
  maxHp: 150,
  wins: 6,
  losses: 2,
  fightsLeft: 5,
  lastFightReset: 0,
};

const elemental = (id: string, element: PixelItemAsset['element']): PixelItemAsset => ({
  id,
  name: id,
  slot: 'accessory',
  rarity: 'epic',
  stats: {},
  pixels: [],
  requiredLevel: 1,
  element,
});

describe('DualXpIndicator', () => {
  it('shows the locked state when no XP flowed yet', () => {
    const { container } = render(<DualXpIndicator dual={computeDualXp(base)} />);

    expect(screen.getByText('DUAL XP')).toBeInTheDocument();
    expect(screen.getByText('NO DATA')).toBeInTheDocument();
    expect(container.querySelector('.dual-xp-indicator.locked')).not.toBeNull();
  });

  it('shows the win streak and the synergy multiplier', () => {
    const dual = computeDualXp({
      ...base,
      fightHistory: [
        { date: 3, opponentName: 'A', won: true, xpGained: 40 },
        { date: 2, opponentName: 'B', won: true, xpGained: 40 },
        { date: 1, opponentName: 'C', won: true, xpGained: 40 },
      ],
      idleTotalXp: 60,
    });
    render(<DualXpIndicator dual={dual} />);

    expect(screen.getByText('WIN x3')).toBeInTheDocument();
    expect(screen.getByText('x1.20')).toBeInTheDocument();
    expect(screen.getByText('COMBO')).toBeInTheDocument();
  });

  it('renders one chip per harmonized element', () => {
    const dual = computeDualXp(base, [elemental('a', 'fire'), elemental('b', 'water'), elemental('c', 'dark')]);
    const { container } = render(<DualXpIndicator dual={dual} />);

    expect(container.querySelectorAll('.dual-xp-element')).toHaveLength(3);
    expect(screen.getByLabelText('Fire')).toBeInTheDocument();
    expect(screen.getByLabelText('Water')).toBeInTheDocument();
    expect(screen.getByLabelText('Dark')).toBeInTheDocument();
    expect(screen.getByText('HARMONY')).toBeInTheDocument();
  });

  it('warns when the passive flow is capped', () => {
    const dual = computeDualXp({
      ...base,
      fightHistory: [{ date: 1, opponentName: 'A', won: true, xpGained: 10 }],
      idleTotalXp: 500,
    });
    render(<DualXpIndicator dual={dual} />);

    expect(screen.getByText('PASSIVE CAPPED')).toBeInTheDocument();
  });

  it('shows the idle streak for the passive side', () => {
    const dual = computeDualXp({ ...base, idleStreak: 9, idleTotalXp: 20 });
    render(<DualXpIndicator dual={dual} />);

    expect(screen.getByText('IDLE x9')).toBeInTheDocument();
  });
});
