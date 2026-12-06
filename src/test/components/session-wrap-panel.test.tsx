import { describe, it, expect, vi } from 'vitest';
import type { ComponentProps } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { SessionWrapPanel } from '../../components/arena/SessionWrapPanel';
import type { SessionWrapSummary } from '../../utils/sessionWrapUtils';

const summary: SessionWrapSummary = {
  fightsPlayed: 5,
  xpGained: 240,
  levelsGained: 1,
  lootCount: 1,
  essenceDelta: 18,
  nextObjective: { kind: 'xp', label: 'Prochain niveau', value: '72% · niveau 26' },
};

const renderPanel = (overrides: Partial<ComponentProps<typeof SessionWrapPanel>> = {}) => {
  const onClose = vi.fn();
  const onToggleSessionWrapReminder = vi.fn();
  const view = render(
    <SessionWrapPanel
      summary={summary}
      countdown="3h 12m"
      open
      onClose={onClose}
      sessionWrapReminder={false}
      onToggleSessionWrapReminder={onToggleSessionWrapReminder}
      {...overrides}
    />,
  );
  return { ...view, onClose, onToggleSessionWrapReminder };
};

describe('SessionWrapPanel', () => {
  it('affiche le récap, le countdown et un seul objectif', () => {
    renderPanel();
    expect(screen.getByText('SESSION COMPLETE')).toBeInTheDocument();
    expect(screen.getByText(/0\/5/)).toHaveTextContent('3h 12m');
    expect(screen.getByText(/Prochain niveau/)).toBeInTheDocument();
    expect(screen.getAllByText(/^OBJECTIF/)).toHaveLength(1);
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(screen.getByText('+240 XP')).toBeInTheDocument();
    expect(screen.getByText('+18 💎')).toBeInTheDocument();
  });

  it('ne montre ni récompense ni nouveau combat', () => {
    renderPanel();
    expect(screen.queryByText(/CLAIM/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/FIGHT!/i)).not.toBeInTheDocument();
  });

  it('se ferme par le bouton et par clic sur l’overlay', () => {
    const { container, onClose } = renderPanel();
    fireEvent.click(screen.getByRole('button', { name: /DISMISS/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(container.querySelector('.session-wrap-overlay') as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('délègue le rappel au handler passé', () => {
    const { onToggleSessionWrapReminder } = renderPanel();
    const toggle = screen.getByRole('switch', { name: /Remind me when energy is full/i });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(toggle);
    expect(onToggleSessionWrapReminder).toHaveBeenCalledTimes(1);
  });

  it('ne rend rien quand il est fermé', () => {
    const { container } = renderPanel({ open: false });
    expect(container.firstChild).toBeNull();
  });
});
