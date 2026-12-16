import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { TomorrowCard } from '../../components/arena/TomorrowCard';

describe('TomorrowCard', () => {
  it('ne rend rien quand visible est false', () => {
    const { container } = render(
      <TomorrowCard progress={1} onSeen={vi.fn()} visible={false} />,
    );

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByTestId('tomorrow-card')).not.toBeInTheDocument();
  });

  it('affiche la progression et l objectif', () => {
    render(<TomorrowCard progress={2} goal={4} onSeen={vi.fn()} />);

    expect(screen.getByText('DEMAIN')).toBeInTheDocument();
    expect(screen.getByText('2/4 combats')).toBeInTheDocument();
    expect(screen.getByText('50% de l objectif')).toBeInTheDocument();
  });

  it('borne la progression à l objectif', () => {
    render(<TomorrowCard progress={9} goal={3} onSeen={vi.fn()} />);

    expect(screen.getByText('3/3 combats')).toBeInTheDocument();
    expect(screen.getByText('100% de l objectif')).toBeInTheDocument();
  });

  it('appelle onSeen une seule fois au clic sur VU', () => {
    const onSeen = vi.fn();
    render(<TomorrowCard progress={1} onSeen={onSeen} />);

    fireEvent.click(screen.getByTestId('tomorrow-card-seen'));

    expect(onSeen).toHaveBeenCalledTimes(1);
  });
});
