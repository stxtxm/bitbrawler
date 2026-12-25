import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { TOMORROW_OBJECTIVE_GOAL, TomorrowCard } from '../../components/arena/TomorrowCard';

describe('TomorrowCard', () => {
  it('ne rend rien quand visible est false', () => {
    render(<TomorrowCard progress={1} onSeen={vi.fn()} visible={false} />);

    expect(screen.queryByTestId('tomorrow-card')).not.toBeInTheDocument();
  });

  it('affiche le titre DEMAIN, l objectif et la progression', () => {
    render(<TomorrowCard progress={2} goal={4} onSeen={vi.fn()} />);

    expect(screen.getByTestId('tomorrow-card')).toBeInTheDocument();
    expect(screen.getByText('DEMAIN')).toBeInTheDocument();
    expect(screen.getByTestId('tomorrow-card-goal')).toHaveTextContent('OBJECTIF 2/4');
    expect(screen.getByTestId('tomorrow-card-progress')).toHaveAttribute('aria-valuenow', '2');
    expect(screen.getByTestId('tomorrow-card-progress')).toHaveAttribute('aria-valuemax', '4');
  });

  it('plafonne la progression a l objectif et signale l objectif atteint', () => {
    render(<TomorrowCard progress={9} goal={3} onSeen={vi.fn()} />);

    expect(screen.getByTestId('tomorrow-card-goal')).toHaveTextContent('OBJECTIF ATTEINT');
    expect(screen.getByTestId('tomorrow-card-progress')).toHaveAttribute('aria-valuenow', '3');
  });

  it('utilise l objectif par defaut quand goal est absent', () => {
    render(<TomorrowCard progress={1} onSeen={vi.fn()} />);

    expect(screen.getByTestId('tomorrow-card-progress')).toHaveAttribute(
      'aria-valuemax',
      String(TOMORROW_OBJECTIVE_GOAL),
    );
  });

  it('appelle onSeen une seule fois au clic sur Vu', () => {
    const onSeen = vi.fn();
    render(<TomorrowCard progress={0} onSeen={onSeen} />);

    const button = screen.getByTestId('tomorrow-card-seen-btn');
    fireEvent.click(button);
    fireEvent.click(button);

    expect(onSeen).toHaveBeenCalledTimes(1);
  });
});
