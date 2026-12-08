import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { fromMock } = vi.hoisted(() => ({ fromMock: vi.fn() }));

vi.mock('../../config/supabase', () => ({
  supabase: { from: (table: string) => fromMock(table) },
}));

import {
  SeasonLeaderboard,
  SeasonLeaderboardView,
} from '../../components/pass/SeasonLeaderboard';

interface SeasonRow {
  character_id: string;
  xp: number | null;
  premium: boolean | null;
  characters: { name: string | null } | Array<{ name: string | null }> | null;
}

function mockSeasonSelect(data: SeasonRow[] | null, error: unknown = null) {
  const limit = vi.fn().mockResolvedValue({ data, error });
  const order = vi.fn().mockReturnValue({ limit });
  const eq = vi.fn().mockReturnValue({ order });
  const select = vi.fn().mockReturnValue({ eq });
  fromMock.mockReturnValue({ select });
  return { select, eq, order, limit };
}

const row = (overrides: Partial<SeasonRow> & Pick<SeasonRow, 'character_id'>): SeasonRow => ({
  xp: 0,
  premium: false,
  characters: { name: overrides.character_id.toUpperCase() },
  ...overrides,
});

describe('SeasonLeaderboardView', () => {
  it("affiche l'état offline quand la migration manque", () => {
    render(
      <SeasonLeaderboardView
        seasonId="2026-S01"
        entries={[]}
        loading={false}
        available={false}
        migrationPending
      />,
    );

    expect(screen.getByText('LEADERBOARD OFFLINE — MIGRATION EN ATTENTE')).toBeInTheDocument();
  });

  it('affiche l état vide sans entrée', () => {
    render(
      <SeasonLeaderboardView seasonId="2026-S01" entries={[]} loading={false} available />,
    );

    expect(screen.getByText('AUCUN BRAWLER CETTE SAISON')).toBeInTheDocument();
  });

  it('affiche le badge premium cosmétique', () => {
    render(
      <SeasonLeaderboardView
        seasonId="2026-S01"
        loading={false}
        available
        entries={[{ characterId: 'a', name: 'Alpha', xp: 120, premium: true }]}
      />,
    );

    expect(screen.getByLabelText('Premium')).toBeInTheDocument();
    expect(screen.getByText('120 XP')).toBeInTheDocument();
  });
});

describe('SeasonLeaderboard', () => {
  beforeEach(() => {
    fromMock.mockReset();
  });

  it.each(['42P01', 'PGRST205'])(
    'affiche offline quand la table season_progress manque (%s)',
    async (code) => {
      mockSeasonSelect(null, { code, message: 'relation season_progress does not exist' });

      render(<SeasonLeaderboard seasonId="2026-S01" />);

      expect(
        await screen.findByText('LEADERBOARD OFFLINE — MIGRATION EN ATTENTE'),
      ).toBeInTheDocument();
    },
  );

  it('lit season_progress pour la saison courante, triée par xp décroissant', async () => {
    const chain = mockSeasonSelect([
      row({ character_id: 'c', xp: 40 }),
      row({ character_id: 'a', xp: 120, premium: true }),
      row({ character_id: 'b', xp: 40, characters: [{ name: 'BRAVO' }] }),
      row({ character_id: 'd', xp: 40, characters: null }),
    ]);

    const { container } = render(<SeasonLeaderboard seasonId="2026-S01" />);

    await screen.findByText('120 XP');
    expect(fromMock).toHaveBeenCalledWith('season_progress');
    expect(chain.eq).toHaveBeenCalledWith('season_id', '2026-S01');
    expect(chain.order).toHaveBeenCalledWith('xp', { ascending: false });
    expect(chain.limit).toHaveBeenCalledWith(10);

    const names = Array.from(container.querySelectorAll('.season-leaderboard-name')).map(
      (node) => node.textContent,
    );
    expect(names).toEqual(['A', 'BRAVO', 'C', 'UNKNOWN']);
  });

  it('plafonne le classement au top 10', async () => {
    const rows = Array.from({ length: 12 }, (_, index) =>
      row({ character_id: `c${index}`, xp: index + 1 }),
    );
    mockSeasonSelect(rows);

    const { container } = render(<SeasonLeaderboard seasonId="2026-S01" />);

    await screen.findByText('C11');
    expect(container.querySelectorAll('.season-leaderboard-row')).toHaveLength(10);
    expect(screen.queryByText('C0')).not.toBeInTheDocument();
    expect(screen.queryByText('C1')).not.toBeInTheDocument();
  });

  it('reste vide sans erreur bloquante quand la saison est inconnue du serveur', async () => {
    mockSeasonSelect([]);

    render(<SeasonLeaderboard seasonId="2026-S01" />);

    expect(await screen.findByText('AUCUN BRAWLER CETTE SAISON')).toBeInTheDocument();
  });
});
