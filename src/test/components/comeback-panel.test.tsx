import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ComebackPanel } from '../../components/arena/ComebackPanel';

const renderPanel = (overrides: {
  secondWindEssence?: number;
  comebackBadge?: 'comeback_rookie' | 'comeback_regular' | 'comeback_hero' | null;
} = {}) => {
  const { container } = render(
    <ComebackPanel
      secondWindEssence={overrides.secondWindEssence ?? 0}
      comebackBadge={overrides.comebackBadge ?? null}
    />,
  );
  return { container };
};

describe('ComebackPanel', () => {
  it('affiche le second wind et le badge profil', () => {
    renderPanel({ secondWindEssence: 10, comebackBadge: 'comeback_rookie' });

    expect(screen.getByText('SECOND WIND +10 💎')).toBeInTheDocument();
    expect(screen.getByLabelText('Badge profil Rookie')).toBeInTheDocument();
  });

  it('ne rend jamais la carte de quête de retour (retirée de l’UI, décision mainteneur)', () => {
    renderPanel({ secondWindEssence: 10, comebackBadge: 'comeback_rookie' });

    expect(screen.queryByText('QUÊTE DE RETOUR')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /quête de retour/i })).not.toBeInTheDocument();
  });

  it('ne rend rien sans second wind ni badge', () => {
    const { container } = renderPanel({ secondWindEssence: 0, comebackBadge: null });

    expect(container.firstChild).toBeNull();
  });
});
