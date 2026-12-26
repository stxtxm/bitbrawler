import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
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
  showQuest?: boolean;
  canSwitchToPvp?: boolean;
  matchmaking?: boolean;
  secondWindEssence?: number;
  comebackBadge?: 'comeback_rookie' | 'comeback_regular' | 'comeback_hero' | null;
} = {}) => {
  const onModeChange = vi.fn();
  const { container } = render(
    <ComebackPanel
      secondWindEssence={overrides.secondWindEssence ?? 0}
      quest={overrides.quest === undefined ? quest : overrides.quest}
      showQuest={overrides.showQuest}
      comebackBadge={overrides.comebackBadge ?? null}
      onModeChange={onModeChange}
      canSwitchToPvp={overrides.canSwitchToPvp}
      matchmaking={overrides.matchmaking ?? false}
    />,
  );
  return { onModeChange, container };
};

beforeEach(() => {
  vi.useRealTimers();
});

describe('ComebackPanel', () => {
  it('bascule en mode PvP via onModeChange au clic sur le CTA de la quête', () => {
    const { onModeChange } = renderPanel();

    const cta = screen.getByRole('button', { name: /PvP pour accomplir la quête de retour/i });
    expect(cta).toHaveTextContent('PASSER EN PVP');
    fireEvent.click(cta);
    expect(onModeChange).toHaveBeenCalledTimes(1);
    expect(onModeChange).toHaveBeenCalledWith('pvp');
  });

  it('masque la carte de quête quand showQuest est faux tout en gardant second wind et badge', () => {
    const { onModeChange } = renderPanel({
      showQuest: false,
      secondWindEssence: 10,
      comebackBadge: 'comeback_rookie',
    });

    expect(screen.queryByText('QUÊTE DE RETOUR')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /quête de retour/i })).not.toBeInTheDocument();
    expect(screen.getByText('SECOND WIND +10 💎')).toBeInTheDocument();
    expect(screen.getByLabelText('Badge profil Rookie')).toBeInTheDocument();
    expect(onModeChange).not.toHaveBeenCalled();
  });

  it('désactive le CTA quand le joueur ne peut pas passer en PvP', () => {
    renderPanel({ canSwitchToPvp: false });

    expect(screen.getByRole('button', { name: /PvP pour accomplir la quête de retour/i })).toBeDisabled();
  });

  it('affiche SEARCHING... pendant le matchmaking', () => {
    const { onModeChange } = renderPanel({ matchmaking: true });

    const cta = screen.getByRole('button', { name: /PvP pour accomplir la quête de retour/i });
    expect(cta).toHaveTextContent('SEARCHING...');
    fireEvent.click(cta);
    expect(onModeChange).not.toHaveBeenCalled();
  });

  it('ne rend rien sans second wind, quête active ou badge', () => {
    const { container } = renderPanel({ quest: null, secondWindEssence: 0, comebackBadge: null });

    expect(container.firstChild).toBeNull();
  });
});
