import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ComebackPanel } from '../../components/arena/ComebackPanel';
import type { RecoveryQuest } from '../../utils/comebackUtils';

const quest: RecoveryQuest = {
  lossesAtTrigger: 3,
  triggeredAt: Date.now() - 60_000,
  expiresAt: Date.now() + 23 * 60 * 60 * 1000,
  completed: false,
  claimed: false,
};

const renderPanel = (overrides: {
  quest?: RecoveryQuest | null;
  secondWindEssence?: number;
  comebackBadge?: 'comeback_rookie' | 'comeback_regular' | 'comeback_hero' | null;
} = {}) => {
  const { container } = render(
    <ComebackPanel
      secondWindEssence={overrides.secondWindEssence ?? 0}
      quest={overrides.quest === undefined ? quest : overrides.quest}
      comebackBadge={overrides.comebackBadge ?? null}
    />,
  );
  return { container };
};

describe('ComebackPanel', () => {
  it('affiche la quête en chip compacte, sans bouton', () => {
    renderPanel();

    expect(screen.getByText(/1 victoire → \+40/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByText('QUÊTE DE RETOUR')).not.toBeInTheDocument();
  });

  it('affiche second wind et badge profil en plus de la chip', () => {
    renderPanel({ secondWindEssence: 10, comebackBadge: 'comeback_rookie' });

    expect(screen.getByText('SECOND WIND +10 💎')).toBeInTheDocument();
    expect(screen.getByLabelText('Badge profil Rookie')).toBeInTheDocument();
    expect(screen.getByText(/1 victoire → \+40/)).toBeInTheDocument();
  });

  it('masque la chip quand la quête est complétée ou expirée', () => {
    const { rerender } = render(
      <ComebackPanel secondWindEssence={0} quest={{ ...quest, completed: true }} comebackBadge={null} />,
    );
    expect(screen.queryByText(/1 victoire/)).not.toBeInTheDocument();

    rerender(
      <ComebackPanel
        secondWindEssence={0}
        quest={{ ...quest, expiresAt: Date.now() - 1_000 }}
        comebackBadge={null}
      />,
    );
    expect(screen.queryByText(/1 victoire/)).not.toBeInTheDocument();
  });

  it('ne rend rien sans second wind, quête active ni badge', () => {
    const { container } = renderPanel({ quest: null, secondWindEssence: 0, comebackBadge: null });

    expect(container.firstChild).toBeNull();
  });
});
