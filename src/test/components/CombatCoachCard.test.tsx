import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CombatCoachCard } from '../../components/arena/CombatCoachCard';
import type { CoachAdvice } from '../../utils/combatCoach';

const statAdvice: CoachAdvice = {
  kind: 'stat',
  priority: 9,
  title: 'MONTE TA VITALITÉ',
  detail: 'TON ADVERSAIRE TANK PLUS QUE TOI',
};

describe('CombatCoachCard', () => {
  it('ne rend rien quand le guide est désactivé', () => {
    render(<CombatCoachCard advice={statAdvice} enabled={false} onApply={vi.fn()} />);

    expect(screen.queryByTestId('combat-coach-card')).not.toBeInTheDocument();
  });

  it('ne rend rien sans conseil', () => {
    render(<CombatCoachCard advice={null} enabled onApply={vi.fn()} />);

    expect(screen.queryByTestId('combat-coach-card')).not.toBeInTheDocument();
  });

  it('affiche un seul conseil avec tous les libellés de la carte', () => {
    render(<CombatCoachCard advice={statAdvice} enabled onApply={vi.fn()} />);

    expect(screen.getAllByTestId('combat-coach-card')).toHaveLength(1);
    expect(screen.getByText('GUIDE DE COMBAT')).toBeInTheDocument();
    expect(screen.getByText('MONTE TA VITALITÉ')).toBeInTheDocument();
    expect(screen.getByText('TON ADVERSAIRE TANK PLUS QUE TOI')).toBeInTheDocument();
    expect(screen.getByText('OPTIONNEL')).toBeInTheDocument();
    expect(screen.getByText('AUCUN MALUS SI IGNORÉ')).toBeInTheDocument();
    expect(screen.getByTestId('combat-coach-apply')).toHaveTextContent('APPLIQUER');
  });

  it('appelle onApply avec le type du conseil affiché', () => {
    const onApply = vi.fn();
    render(<CombatCoachCard advice={statAdvice} enabled onApply={onApply} />);

    fireEvent.click(screen.getByTestId('combat-coach-apply'));

    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onApply).toHaveBeenCalledWith('stat');
  });

  it.each([
    ['stat', 'STAT', '#ff4d4d'],
    ['item', 'ÉQUIPEMENT', '#ffcc00'],
    ['element', 'ÉLÉMENT', '#63b3ff'],
  ] as const)('rend le conseil %s avec son icône, son libellé et sa couleur', (kind, label, color) => {
    const { container } = render(
      <CombatCoachCard advice={{ ...statAdvice, kind }} enabled onApply={vi.fn()} />,
    );

    const card = screen.getByTestId('combat-coach-card');
    expect(card).toHaveAttribute('data-kind', kind);
    expect(card.style.getPropertyValue('--combat-coach-accent')).toBe(color);
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(container.querySelector('.combat-coach-icon svg')).not.toBeNull();
  });

  it('ne relaie que le clic du bouton APPLIQUER, sans effet de bord propre', () => {
    const onApply = vi.fn();
    const { rerender } = render(
      <CombatCoachCard advice={statAdvice} enabled onApply={onApply} />,
    );

    rerender(
      <CombatCoachCard advice={{ ...statAdvice, kind: 'element' }} enabled onApply={onApply} />,
    );
    fireEvent.click(screen.getByTestId('combat-coach-apply'));

    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onApply).toHaveBeenCalledWith('element');
  });
});
