import { supabase } from '../config/supabase';
import { Character } from '../types/Character';
import { getBreathingPhase } from './breathingWallUtils';
import { calculateCombatStats } from './combatUtils';
import { getSeedFromText, mulberry32 } from './randomUtils';
import { convertFromMatchmakingRow, MATCHMAKING_SELECT_COLUMNS } from './supabaseUtils';

export type MatchType = 'balanced' | 'similar' | 'pve' | 'boss';

export interface MatchmakingResult {
    opponent: Character;
    matchType: MatchType;
    candidates: Character[];
}

/**
 * Find an opponent for the given character using stat-based matchmaking.
 * Searches within a level range and picks the closest total power.
 */
export async function findOpponent(player: Character): Promise<MatchmakingResult | null> {
    try {
        const rangeMatch = await findOpponentByPowerRange(player);
        if (rangeMatch) {
            return rangeMatch;
        }

        return null;
    } catch (error) {
        console.error('Matchmaking error:', error);
        return null;
    }
}

/**
 * Calculate combat power using shared combat math so matchmaking stays aligned
 * with actual fight outcomes.
 */
function calculateTotalPower(character: Character): number {
    return calculateCombatStats(character).totalPower;
}

interface RankedCandidate {
    character: Character;
    power: number;
    powerDiff: number;
}

function getWeakestCandidates(candidates: RankedCandidate[]): RankedCandidate[] {
    const weakestPower = Math.min(...candidates.map(entry => entry.power));
    return candidates.filter(entry => entry.power === weakestPower);
}

function selectBreatheCandidate(
    topCandidates: RankedCandidate[],
    playerPower: number,
    level: number,
): RankedCandidate {
    const weakerCandidates = topCandidates.filter(entry => entry.power <= playerPower);
    const pool = weakerCandidates.length > 0 ? weakerCandidates : getWeakestCandidates(topCandidates);
    const random = mulberry32(getSeedFromText(`breathe-${Math.floor(level)}`));
    return pool[Math.floor(random() * pool.length)];
}

/**
 * Find an opponent within a nearby level range, ordered by power proximity.
 */
async function findOpponentByPowerRange(player: Character): Promise<MatchmakingResult | null> {
    try {
        const levelRange = 3;
        const { data, error } = await supabase
            .from('characters')
            .select(MATCHMAKING_SELECT_COLUMNS)
            .gte('level', Math.max(1, player.level - levelRange))
            .lte('level', player.level + levelRange)
            .limit(100);

        if (error || !data || data.length === 0) {
            return null;
        }

        const candidates = data
            .map(convertFromMatchmakingRow)
            .filter(char => {
                if (!char.id) return false;
                if (char.id === player.id) return false;
                if (player.foughtToday && player.foughtToday.includes(char.id)) return false;
                return true;
            });

        if (candidates.length === 0) {
            return null;
        }

        const playerPower = calculateTotalPower(player);

        const sortedCandidates = candidates
            .map(candidate => {
                const power = calculateTotalPower(candidate);
                return { character: candidate, power, powerDiff: Math.abs(power - playerPower) };
            })
            .sort((a, b) => a.powerDiff - b.powerDiff);

        const topCandidates = sortedCandidates.slice(0, Math.min(5, sortedCandidates.length));
        const { phase } = getBreathingPhase(player.level);
        const selectedCandidate = phase === 'breathe'
            ? selectBreatheCandidate(topCandidates, playerPower, player.level)
            : topCandidates[Math.floor(Math.random() * topCandidates.length)];

        const matchType = selectedCandidate.powerDiff <= 5 ? 'balanced' : 'similar';
        const candidateList = sortedCandidates.map(entry => entry.character);

        return {
            opponent: selectedCandidate.character,
            matchType,
            candidates: candidateList,
        };
    } catch (error) {
        console.error('Power range query error:', error);
        return null;
    }
}

/**
 * Get match difficulty label
 */
export function getMatchDifficultyLabel(matchType: MatchType): string {
    switch (matchType) {
        case 'balanced':
            return 'BALANCED MATCH';
        case 'similar':
            return 'FAIR MATCH';
        case 'pve':
            return 'MONSTER BATTLE';
        case 'boss':
            return 'RAID BOSS';
        default:
            return 'MATCH';
    }
}