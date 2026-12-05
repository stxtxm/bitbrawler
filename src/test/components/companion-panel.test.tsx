import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CompanionPanel } from '../../components/companion/CompanionPanel';
import type { CompanionPanelCompanion, CompanionPanelId } from '../../components/companion/CompanionPanel';

const makeCompanion = (overrides: Partial<CompanionPanelCompanion> = {}): CompanionPanelCompanion => ({
  id: 'goblin',
  name: 'Goblin',
  level: 12,
  xp: 340,
  xpToNextLevel: 500,
  xpProgressPct: 68,
  badgeLabel: 'Scout',
  passiveLabel: '+8% XP idle',
  journal: { kind: 'return', text: 'Votre compagnon est content de vous revoir.' },
  ...overrides,
});

describe('CompanionPanel', () => {
  it('affiche un état vide quand aucun compagnon n’est actif', () => {
    render(
      <CompanionPanel
        companion={null}
        unlockedCompanions={[]}
        onSelect={vi.fn()}
        onFeed={vi.fn()}
      />,
    );

    expect(screen.getByText('Aucun compagnon actif')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('affiche le sprite, le niveau, la barre XP, le badge, le passif et le journal', () => {
    const companion = makeCompanion({ level: 24, xpProgressPct: 42, badgeLabel: 'Veteran' });
    const { container } = render(
      <CompanionPanel
        companion={companion}
        unlockedCompanions={['goblin', 'slime']}
        onSelect={vi.fn()}
        onFeed={vi.fn()}
      />,
    );

    const sprite = container.querySelector('.companion-sprite canvas[aria-label="Goblin"]');
    expect(sprite).toBeInTheDocument();
    expect(screen.getByText(/Niveau\s*24/i)).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '42');
    expect(screen.getByText('Veteran')).toBeInTheDocument();
    expect(screen.getByText('+8% XP idle')).toBeInTheDocument();
    expect(screen.getByText(/content de vous revoir/i)).toBeInTheDocument();
  });

  it('permet de sélectionner un compagnon débloqué', () => {
    const onSelect = vi.fn();
    const unlocked: CompanionPanelId[] = ['goblin', 'slime'];

    render(
      <CompanionPanel
        companion={makeCompanion()}
        unlockedCompanions={unlocked}
        onSelect={onSelect}
        onFeed={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Slime' }));

    expect(onSelect).toHaveBeenCalledWith('slime');
  });

  it('affiche le bouton feed désactivé', () => {
    render(
      <CompanionPanel
        companion={makeCompanion()}
        unlockedCompanions={['goblin']}
        onSelect={vi.fn()}
        onFeed={vi.fn()}
      />,
    );

    const feedButton = screen.getByRole('button', { name: /nourrir/i });
    expect(feedButton).toBeDisabled();
  });
});
