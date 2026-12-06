import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SessionWrapPanel,
  type SessionWrapPanelProps,
} from '../../components/arena/SessionWrapPanel';
import { MODAL_EXIT_MS } from '../../hooks/useModalExitTransition';
import type { SessionWrapSummary } from '../../utils/sessionWrapUtils';

const makeSummary = (overrides: Partial<SessionWrapSummary> = {}): SessionWrapSummary => ({
  fightsPlayed: 5,
  xpGained: 240,
  levelsGained: 1,
  lootCount: 1,
  essenceDelta: 12,
  nextObjective: { kind: 'xp', label: 'Prochain niveau', value: '62% · niveau 7' },
  ...overrides,
});

const makeProps = (overrides: Partial<SessionWrapPanelProps> = {}): SessionWrapPanelProps => ({
  open: true,
  summary: makeSummary(),
  resetCountdown: '3h 12m',
  energyLeft: 0,
  energyMax: 5,
  sessionWrapReminder: false,
  onToggleSessionWrapReminder: vi.fn(),
  onClose: vi.fn(),
  ...overrides,
});

const setReducedMotion = (reduced: boolean) => {
  const matchMedia = window.matchMedia as unknown as {
    mockImplementation: (impl: (query: string) => MediaQueryList) => void;
  };
  matchMedia.mockImplementation(
    (query) =>
      ({
        matches: reduced && query.includes('prefers-reduced-motion'),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }) as unknown as MediaQueryList,
  );
};

afterEach(() => {
  vi.useRealTimers();
  setReducedMotion(false);
});

describe('SessionWrapPanel', () => {
  it('affiche le titre et le récapitulatif de la session', () => {
    render(<SessionWrapPanel {...makeProps()} />);

    expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByRole('heading', { name: 'SESSION COMPLETE' })).toBeInTheDocument();
    expect(screen.getByTestId('session-wrap-fights')).toHaveTextContent('5');
    expect(screen.getByTestId('session-wrap-xp')).toHaveTextContent('240');
    expect(screen.getByTestId('session-wrap-levels')).toHaveTextContent('+1');
    expect(screen.getByTestId('session-wrap-loot')).toHaveTextContent('1');
    expect(screen.getByTestId('session-wrap-essence')).toHaveTextContent('+12');
  });

  it('signe un delta d’essence négatif', () => {
    render(<SessionWrapPanel {...makeProps({ summary: makeSummary({ essenceDelta: -7 }) })} />);

    expect(screen.getByTestId('session-wrap-essence')).toHaveTextContent('-7');
  });

  it('affiche exactement la ligne d’énergie et le compte à rebours du reset', () => {
    render(
      <SessionWrapPanel
        {...makeProps({ energyLeft: 0, energyMax: 5, resetCountdown: '3h 12m' })}
      />,
    );

    expect(screen.getByTestId('session-wrap-energy')).toHaveTextContent(
      'Battle energy 0/5 — refill in 3h 12m',
    );
  });

  it('n’affiche qu’un seul objectif suivant', () => {
    render(
      <SessionWrapPanel
        {...makeProps({
          summary: makeSummary({
            nextObjective: { kind: 'boss', label: 'Boss', value: '90% PV boss · pitié 2' },
          }),
        })}
      />,
    );

    const objectives = screen.getAllByTestId('session-wrap-objective');
    expect(objectives).toHaveLength(1);
    expect(objectives[0]).toHaveTextContent('Boss');
    expect(objectives[0]).toHaveTextContent('90% PV boss · pitié 2');
  });

  it('ne propose ni récompense, ni réclamation, ni nouveau combat', () => {
    render(<SessionWrapPanel {...makeProps()} />);

    expect(screen.queryByText(/reward|récompense|réclamer|claim/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /fight|combat/i })).not.toBeInTheDocument();
  });

  it('se ferme au clic sur l’overlay, sur le bouton de fermeture et sur l’action de sortie', () => {
    const onClose = vi.fn();
    render(<SessionWrapPanel {...makeProps({ onClose })} />);

    fireEvent.click(screen.getByRole('dialog').parentElement as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Close session wrap' }));
    expect(onClose).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole('button', { name: 'CONTINUER' }));
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('se ferme à la touche Échap', () => {
    const onClose = vi.fn();
    render(<SessionWrapPanel {...makeProps({ onClose })} />);

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('reflète le rappel opt-in et bascule via le handler fourni', () => {
    const onToggleSessionWrapReminder = vi.fn();
    const { rerender } = render(
      <SessionWrapPanel
        {...makeProps({ sessionWrapReminder: false, onToggleSessionWrapReminder })}
      />,
    );

    const toggle = screen.getByRole('switch', { name: 'Remind me when energy is full' });
    expect(toggle).not.toBeChecked();

    fireEvent.click(toggle);
    expect(onToggleSessionWrapReminder).toHaveBeenCalledTimes(1);

    rerender(
      <SessionWrapPanel
        {...makeProps({ sessionWrapReminder: true, onToggleSessionWrapReminder })}
      />,
    );
    expect(screen.getByRole('switch', { name: 'Remind me when energy is full' })).toBeChecked();
  });

  it('joue la transition de sortie avant de démonter', () => {
    vi.useFakeTimers();
    const { rerender } = render(<SessionWrapPanel {...makeProps()} />);

    rerender(<SessionWrapPanel {...makeProps({ open: false })} />);
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(MODAL_EXIT_MS);
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('démonte immédiatement quand le mouvement est réduit', () => {
    setReducedMotion(true);
    const { rerender } = render(<SessionWrapPanel {...makeProps()} />);

    rerender(<SessionWrapPanel {...makeProps({ open: false })} />);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('ne rend rien quand il est fermé dès le départ', () => {
    render(<SessionWrapPanel {...makeProps({ open: false })} />);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
