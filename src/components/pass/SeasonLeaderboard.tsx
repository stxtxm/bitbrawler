import { useEffect, useState } from 'react';
import { supabase } from '../../config/supabase';

export interface SeasonLeaderboardEntry {
  characterId: string;
  name: string;
  xp: number;
  premium: boolean;
}

export interface SeasonLeaderboardViewProps {
  seasonId: string;
  entries: SeasonLeaderboardEntry[];
  loading: boolean;
  available: boolean;
  migrationPending?: boolean;
}

export interface SeasonLeaderboardProps {
  seasonId: string;
}

interface SeasonProgressRow {
  character_id?: string | null;
  xp?: number | null;
  premium?: boolean | null;
  characters?: { name?: string | null } | Array<{ name?: string | null }> | null;
}

interface DbErrorLike {
  code?: string;
  message?: string;
}

const TABLE = 'season_progress';
const TOP_LIMIT = 10;

function isMissingSeasonProgressTable(error: DbErrorLike | null | undefined): boolean {
  if (!error) return false;
  if (error.code === '42P01' || error.code === 'PGRST205') return true;
  const message = error.message ?? '';
  return /season_progress/i.test(message) && /(does not exist|schema cache|could not find)/i.test(message);
}

function readCharacterName(embed: SeasonProgressRow['characters']): string {
  const row = Array.isArray(embed) ? embed[0] : embed;
  const name = row?.name;
  return typeof name === 'string' && name.trim() ? name.trim() : 'UNKNOWN';
}

function buildSeasonLeaderboard(rows: SeasonProgressRow[]): SeasonLeaderboardEntry[] {
  const entries: SeasonLeaderboardEntry[] = [];
  for (const row of rows) {
    if (typeof row.character_id !== 'string' || !row.character_id) continue;
    const xp = typeof row.xp === 'number' && Number.isFinite(row.xp) ? Math.max(0, Math.floor(row.xp)) : 0;
    entries.push({
      characterId: row.character_id,
      name: readCharacterName(row.characters),
      xp,
      premium: row.premium === true,
    });
  }
  return entries
    .sort((a, b) => b.xp - a.xp || a.name.localeCompare(b.name))
    .slice(0, TOP_LIMIT);
}

interface SeasonLeaderboardData {
  entries: SeasonLeaderboardEntry[];
  available: boolean;
  migrationPending: boolean;
}

async function fetchSeasonLeaderboard(seasonId: string): Promise<SeasonLeaderboardData> {
  if (!seasonId) return { entries: [], available: false, migrationPending: false };

  const { data, error } = await supabase
    .from(TABLE)
    .select('character_id,xp,premium,characters(name)')
    .eq('season_id', seasonId)
    .order('xp', { ascending: false })
    .limit(TOP_LIMIT);

  if (error) {
    return {
      entries: [],
      available: false,
      migrationPending: isMissingSeasonProgressTable(error),
    };
  }

  return {
    entries: buildSeasonLeaderboard((data ?? []) as SeasonProgressRow[]),
    available: true,
    migrationPending: false,
  };
}

export function SeasonLeaderboardView({
  seasonId,
  entries,
  loading,
  available,
  migrationPending = false,
}: SeasonLeaderboardViewProps) {
  return (
    <section className="season-leaderboard" aria-label={`Classement saison ${seasonId}`}>
      <div className="season-leaderboard-header">
        <span className="season-leaderboard-title">SAISON LEADERBOARD</span>
        <span className="season-leaderboard-season">{seasonId}</span>
      </div>

      {!available ? (
        <p className="season-leaderboard-offline">
          {migrationPending ? 'LEADERBOARD OFFLINE — MIGRATION EN ATTENTE' : 'LEADERBOARD INDISPONIBLE'}
        </p>
      ) : loading ? (
        <p className="season-leaderboard-loading blink">LOADING BRAWLERS...</p>
      ) : entries.length === 0 ? (
        <p className="season-leaderboard-empty">AUCUN BRAWLER CETTE SAISON</p>
      ) : (
        <ol className="season-leaderboard-list">
          {entries.map((entry, index) => (
            <li key={entry.characterId} className={`season-leaderboard-row rank-${index + 1}`}>
              <span className="season-leaderboard-rank">{index + 1}</span>
              <span className="season-leaderboard-name">{entry.name}</span>
              {entry.premium && (
                <span
                  className="season-leaderboard-premium"
                  role="img"
                  aria-label="Premium"
                  title="Premium"
                >
                  ★
                </span>
              )}
              <span className="season-leaderboard-xp">{entry.xp} XP</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function SeasonLeaderboard({ seasonId }: SeasonLeaderboardProps) {
  const [entries, setEntries] = useState<SeasonLeaderboardEntry[]>([]);
  const [available, setAvailable] = useState(true);
  const [migrationPending, setMigrationPending] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);

    void fetchSeasonLeaderboard(seasonId)
      .then((result) => {
        if (!active) return;
        setEntries(result.entries);
        setAvailable(result.available);
        setMigrationPending(result.migrationPending);
      })
      .catch(() => {
        if (!active) return;
        setEntries([]);
        setAvailable(false);
        setMigrationPending(false);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [seasonId]);

  return (
    <SeasonLeaderboardView
      seasonId={seasonId}
      entries={entries}
      loading={loading}
      available={available}
      migrationPending={migrationPending}
    />
  );
}
