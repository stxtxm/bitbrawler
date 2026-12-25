import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ReturnRitualModal } from '../../components/arena/ReturnRitualModal';
import { ParticleSystem } from '../../utils/particleSystem';
import type { ReturnRitualSummary } from '../../utils/returnRitualUtils';
import { getReturnRiteDefinition } from '../../utils/returnRites';

const summary = (overrides: Partial<ReturnRitualSummary> = {}): ReturnRitualSummary => ({
  fights: 12,
  xp: 480,
  levels: 2,
  essence: 7.5,
  timeAway: 3 * 3_600_000,
  cappedHours: 3,
  wasCapped: false,
  ...overrides,
});

const withoutGains = (): ReturnRitualSummary =>
  summary({ fights: 0, xp: 0, levels: 0, essence: 0, timeAway: 0, cappedHours: 0 });

const finishCountUp = () => {
  act(() => {
    vi.advanceTimersByTime(1_500);
  });
};

describe('ReturnRitualModal', () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'],
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('affiche le titre, la fenêtre et les stats du retour', () => {
    render(<ReturnRitualModal summary={summary()} onClaim={vi.fn()} />);

    expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText('Pendant ton absence')).toBeInTheDocument();
    expect(screen.getByText('Tu étais absent 3 h')).toBeInTheDocument();
    expect(screen.queryByText('8h max prises en compte')).not.toBeInTheDocument();

    expect(screen.getByText('Combats')).toBeInTheDocument();
    expect(screen.getByText('XP')).toBeInTheDocument();
    expect(screen.getByText('Essence')).toBeInTheDocument();
    expect(screen.getByText('Niveaux')).toBeInTheDocument();
    expect(screen.getByTestId('return-ritual-fights')).toHaveTextContent('12');
    expect(screen.getByTestId('return-ritual-levels')).toHaveTextContent('+2');

    finishCountUp();
    expect(screen.getByTestId('return-ritual-xp')).toHaveTextContent('480');
    expect(screen.getByTestId('return-ritual-essence')).toHaveTextContent('7.5');
  });

  it('appelle onClaim au clic sur Réclamer', () => {
    const onClaim = vi.fn();
    render(<ReturnRitualModal summary={summary()} onClaim={onClaim} />);

    fireEvent.click(screen.getByRole('button', { name: /réclamer/i }));

    expect(onClaim).toHaveBeenCalledTimes(1);
  });

  it('garde le framing jackpot quand les gains sont nuls', () => {
    render(<ReturnRitualModal summary={withoutGains()} onClaim={vi.fn()} />);

    finishCountUp();

    expect(screen.getByText('Pendant ton absence')).toBeInTheDocument();
    expect(screen.getByTestId('return-ritual-fights')).toHaveTextContent('0');
    expect(screen.getByTestId('return-ritual-xp')).toHaveTextContent('0');
    expect(screen.getByTestId('return-ritual-essence')).toHaveTextContent('0');
    expect(screen.getByTestId('return-ritual-levels')).toHaveTextContent('0');
    expect(screen.getByText(/même le repos forge un brawler/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /réclamer/i })).toBeEnabled();
    expect(screen.queryByRole('button', { name: /doubler/i })).not.toBeInTheDocument();
  });

  it('annonce la fenêtre plafonnée à huit heures', () => {
    render(
      <ReturnRitualModal
        summary={summary({
          timeAway: 9 * 3_600_000,
          cappedHours: 8,
          wasCapped: true,
        })}
        onClaim={vi.fn()}
      />,
    );

    expect(screen.getByText('Tu étais absent 8 h')).toBeInTheDocument();
    expect(screen.getByText('8h max prises en compte')).toBeInTheDocument();
  });

  it('garde une fenêtre fractionnaire lisible', () => {
    render(
      <ReturnRitualModal
        summary={summary({ timeAway: 90 * 60_000, cappedHours: 1.5 })}
        onClaim={vi.fn()}
      />,
    );

    expect(screen.getByText('Tu étais absent 1 h 30 min')).toBeInTheDocument();
  });

  it('émet les particules de célébration même sans gains', () => {
    const emit = vi.spyOn(ParticleSystem.prototype, 'emit');

    render(<ReturnRitualModal summary={withoutGains()} onClaim={vi.fn()} />);

    const types = emit.mock.calls.map(([type]) => type);
    expect(types).toContain('confetti');
    expect(types).toContain('spark_burst');
  });

  it('rend le dialogue dans un portail body (hors scène overflow:hidden)', () => {
    const { container } = render(<ReturnRitualModal summary={summary()} onClaim={vi.fn()} />);

    // La scène idle est un `container-type` + `overflow:hidden` : un overlay
    // `position:fixed` monté dedans peut être rogné à la hauteur de la scène
    // sur Pixel 9a. Le portail garantit un vrai dialog viewport.
    expect(container).toBeEmptyDOMElement();
    expect(document.body).toContainElement(screen.getByRole('dialog'));
  });

  it('nettoie les particules et les animations au unmount', () => {
    const destroy = vi.spyOn(ParticleSystem.prototype, 'destroy');
    const cancelFrame = vi.spyOn(window, 'cancelAnimationFrame');
    const clearTimer = vi.spyOn(window, 'clearTimeout');

    const { unmount } = render(<ReturnRitualModal summary={summary()} onClaim={vi.fn()} />);

    expect(destroy).not.toHaveBeenCalled();

    unmount();

    expect(destroy).toHaveBeenCalledTimes(1);
    expect(cancelFrame).toHaveBeenCalled();
    expect(clearTimer).toHaveBeenCalled();
  });

  it('affiche les rites proposés et remonte la sélection', () => {
    const onSelectRite = vi.fn();
    render(
      <ReturnRitualModal
        summary={summary()}
        onClaim={vi.fn()}
        riteOffers={[
          getReturnRiteDefinition('fervor'),
          getReturnRiteDefinition('spoils'),
          getReturnRiteDefinition('momentum'),
        ]}
        selectedRiteId="fervor"
        onSelectRite={onSelectRite}
      />,
    );

    expect(screen.getByText('CHOISIS UN RITE')).toBeInTheDocument();
    expect(screen.getByTestId('return-rite-fervor')).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByTestId('return-rite-spoils'));

    expect(onSelectRite).toHaveBeenCalledWith('spoils');
  });

  it('garde le rite non choisi hors du flux de réclamation', () => {
    const onClaim = vi.fn();
    render(
      <ReturnRitualModal
        summary={summary()}
        onClaim={onClaim}
        riteOffers={[getReturnRiteDefinition('fervor'), getReturnRiteDefinition('spoils'), getReturnRiteDefinition('momentum')]}
        selectedRiteId={null}
        onSelectRite={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /réclamer/i }));

    expect(onClaim).toHaveBeenCalledTimes(1);
  });

  it('n affiche aucun rite quand le hook n en fournit pas', () => {
    render(<ReturnRitualModal summary={summary()} onClaim={vi.fn()} />);

    expect(screen.queryByText('CHOISIS UN RITE')).not.toBeInTheDocument();
  });
});
