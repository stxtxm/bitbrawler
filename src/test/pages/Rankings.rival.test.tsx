import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import Rankings from '../../pages/Rankings';
import { useGame } from '../../context/GameContext';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { useStreakLadder } from '../../hooks/useStreakLadder';
import { useWeekendSurgeLeaderboard } from '../../hooks/useWeekendSurgeLeaderboard';
import { RIVAL_MAX_AGE_MS, assignRival, clearRival, recordRivalFight } from '../../utils/rivalUtils';
import { createQueryBuilder } from '../utils/supabaseMock';
import { ROUTER_FUTURE_FLAGS } from '../utils/router';

const { fromMock } = vi.hoisted(() => ({ fromMock: vi.fn() }));

vi.mock('../../config/supabase', () => ({
  supabase: { from: fromMock },
}));

vi.mock('../../context/GameContext', () => ({
  useGame: vi.fn(),
}));

vi.mock('../../hooks/useOnlineStatus', () => ({
  useOnlineStatus: vi.fn(),
}));

vi.mock('../../hooks/useStreakLadder', () => ({
  useStreakLadder: vi.fn(),
}));

vi.mock('../../hooks/useWeekendSurgeLeaderboard', () => ({
  useWeekendSurgeLeaderboard: vi.fn(),
}));

const mockUseGame = useGame as unknown as ReturnType<typeof vi.fn>;
const mockUseOnlineStatus = useOnlineStatus as unknown as ReturnType<typeof vi.fn>;
const mockUseStreakLadder = useStreakLadder as unknown as ReturnType<typeof vi.fn>;
const mockUseWeekendSurgeLeaderboard =
  useWeekendSurgeLeaderboard as unknown as ReturnType<typeof vi.fn>;

const CANDIDATE = {
  id: 'bot-kael',
  name: 'Kael',
  seed: 'seed-kael',
  gender: 'male' as const,
  level: 12,
};

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
}

async function renderRankings() {
  render(
    <MemoryRouter future={ROUTER_FUTURE_FLAGS}>
      <Rankings />
      <LocationProbe />
    </MemoryRouter>,
  );
  await screen.findByText('NO FIGHTERS REGISTERED YET');
}

describe('Rankings - rival entry', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    clearRival();

    fromMock.mockReturnValue(createQueryBuilder({ data: [] }));
    mockUseGame.mockReturnValue({
      dbAvailable: true,
      retryConnection: vi.fn().mockResolvedValue(true),
      activeCharacter: { level: 12 },
    });
    mockUseOnlineStatus.mockReturnValue(true);
    mockUseStreakLadder.mockReturnValue({
      weekKey: '2026-W49',
      entries: [],
      ownEntry: null,
      badges: {},
      loading: false,
      available: true,
      refresh: vi.fn().mockResolvedValue(undefined),
    });
    mockUseWeekendSurgeLeaderboard.mockReturnValue({
      weekKey: '2026-W49',
      available: false,
      entries: [],
      ownEntry: null,
      ownRank: null,
      refresh: vi.fn(),
    });
  });

  it('affiche le rival courant avec son niveau et le H2H au-dessus du classement', async () => {
    const rival = recordRivalFight(recordRivalFight(assignRival(CANDIDATE), true), false);

    await renderRankings();

    expect(screen.getByText('YOUR RIVAL')).toBeInTheDocument();
    expect(screen.getByText('Kael')).toBeInTheDocument();
    expect(screen.getByText(/LVL 12/)).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`${rival.wins}-${rival.losses} CONTRE TOI`))).toBeInTheDocument();
  });

  it('masque la carte quand aucun rival n’est assigné', async () => {
    await renderRankings();

    expect(screen.queryByText('YOUR RIVAL')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'REVANCHE' })).not.toBeInTheDocument();
  });

  it('masque un rival périmé par son ancienneté', async () => {
    assignRival(CANDIDATE, Date.now() - RIVAL_MAX_AGE_MS - 1000);

    await renderRankings();

    expect(screen.queryByText('YOUR RIVAL')).not.toBeInTheDocument();
  });

  it('masque un rival trop éloigné du niveau du joueur', async () => {
    assignRival({ ...CANDIDATE, level: 40 });

    await renderRankings();

    expect(screen.queryByText('YOUR RIVAL')).not.toBeInTheDocument();
  });

  it('envoie le CTA vers l’arène PvP en mode revanche', async () => {
    assignRival(CANDIDATE);

    await renderRankings();
    fireEvent.click(screen.getByRole('button', { name: 'REVANCHE' }));

    expect(screen.getByTestId('location').textContent).toBe('/arena?mode=pvp&rival=1');
  });
});
