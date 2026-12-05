import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CompanionPanel } from '../../components/companion/CompanionPanel';
import { COMPANION_DEFS } from '../../data/companions';

describe('CompanionPanel', () => {
  it('renders empty state when no companion', () => {
    render(
      <CompanionPanel
        companion={undefined}
        essence={100}
        unlockedCompanions={[]}
        defs={COMPANION_DEFS}
        onSelect={vi.fn()}
        onFeed={vi.fn()}
        canFeed={false}
      />,
    );
    expect(screen.getByTestId('companion-empty')).toBeInTheDocument();
  });

  it('renders active companion with level and xp bar', () => {
    render(
      <CompanionPanel
        companion={{ id: 'goblin', xp: 120, level: 3, pity: 2 }}
        essence={100}
        unlockedCompanions={['goblin']}
        defs={COMPANION_DEFS}
        onSelect={vi.fn()}
        onFeed={vi.fn()}
        canFeed={true}
        feedCost={24}
        pity={2}
      />,
    );
    expect(screen.getByTestId('companion-active')).toBeInTheDocument();
    expect(screen.getByText(/Lv 3\/50/)).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.getByTestId('companion-passive')).toBeInTheDocument();
  });

  it('disables feed button when canFeed is false', () => {
    render(
      <CompanionPanel
        companion={{ id: 'goblin', xp: 0, level: 1, pity: 0 }}
        essence={0}
        unlockedCompanions={['goblin']}
        defs={COMPANION_DEFS}
        onSelect={vi.fn()}
        onFeed={vi.fn()}
        canFeed={false}
      />,
    );
    expect(screen.getByRole('button', { name: /feed companion/i })).toBeDisabled();
  });

  it('calls onFeed when feed button is clicked', () => {
    const onFeed = vi.fn();
    render(
      <CompanionPanel
        companion={{ id: 'goblin', xp: 0, level: 1, pity: 1 }}
        essence={100}
        unlockedCompanions={['goblin']}
        defs={COMPANION_DEFS}
        onSelect={vi.fn()}
        onFeed={onFeed}
        canFeed={true}
        feedCost={20}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /feed companion/i }));
    expect(onFeed).toHaveBeenCalledTimes(1);
  });

  it('displays the feed cost from the hook', () => {
    render(
      <CompanionPanel
        companion={{ id: 'goblin', xp: 0, level: 8, pity: 0 }}
        essence={100}
        unlockedCompanions={['goblin']}
        defs={COMPANION_DEFS}
        onSelect={vi.fn()}
        onFeed={vi.fn()}
        canFeed={true}
        feedCost={34}
      />,
    );
    expect(screen.getByRole('button', { name: /feed companion/i })).toHaveTextContent('FEED (34 Essence)');
  });

  it('shows pity counter', () => {
    render(
      <CompanionPanel
        companion={{ id: 'goblin', xp: 0, level: 1, pity: 3 }}
        essence={100}
        unlockedCompanions={['goblin']}
        defs={COMPANION_DEFS}
        onSelect={vi.fn()}
        onFeed={vi.fn()}
        canFeed={true}
        pity={3}
      />,
    );
    expect(screen.getByTestId('companion-pity')).toHaveTextContent('Pity: 3 / 10');
  });

  it('shows the evolution badge at max level', () => {
    render(
      <CompanionPanel
        companion={{ id: 'goblin', xp: 100000, level: 50, pity: 0 }}
        essence={100}
        unlockedCompanions={['goblin']}
        defs={COMPANION_DEFS}
        onSelect={vi.fn()}
        onFeed={vi.fn()}
        canFeed={false}
      />,
    );
    expect(screen.getByTestId('companion-active')).toHaveTextContent('EVOLVED');
    expect(screen.getByRole('button', { name: /feed companion/i })).toBeDisabled();
  });

  it('normalizes an invalid pity value in the panel', () => {
    render(
      <CompanionPanel
        companion={{ id: 'goblin', xp: 0, level: 1, pity: Number.NaN }}
        essence={100}
        unlockedCompanions={['goblin']}
        defs={COMPANION_DEFS}
        onSelect={vi.fn()}
        onFeed={vi.fn()}
        canFeed={true}
      />,
    );
    expect(screen.getByTestId('companion-pity')).toHaveTextContent('Pity: 0 / 10');
  });

  it('allows selecting an unlocked companion', () => {
    const onSelect = vi.fn();
    render(
      <CompanionPanel
        companion={{ id: 'goblin', xp: 0, level: 1, pity: 0 }}
        essence={100}
        unlockedCompanions={['goblin', 'wolf']}
        defs={COMPANION_DEFS}
        onSelect={onSelect}
        onFeed={vi.fn()}
        canFeed={false}
      />,
    );
    fireEvent.click(screen.getByTestId('companion-option-wolf'));
    expect(onSelect).toHaveBeenCalledWith('wolf');
  });

  it('shows locked companions as disabled', () => {
    render(
      <CompanionPanel
        companion={undefined}
        essence={0}
        unlockedCompanions={['goblin']}
        defs={COMPANION_DEFS}
        onSelect={vi.fn()}
        onFeed={vi.fn()}
        canFeed={false}
      />,
    );
    const wolf = screen.getByTestId('companion-option-wolf');
    expect(wolf).toBeDisabled();
    expect(wolf).toHaveTextContent('???');
  });

  it('renders all 6 companions', () => {
    render(
      <CompanionPanel
        companion={undefined}
        essence={0}
        unlockedCompanions={[]}
        defs={COMPANION_DEFS}
        onSelect={vi.fn()}
        onFeed={vi.fn()}
        canFeed={false}
      />,
    );
    for (const def of COMPANION_DEFS) {
      expect(screen.getByTestId(`companion-option-${def.id}`)).toBeInTheDocument();
    }
  });
});
