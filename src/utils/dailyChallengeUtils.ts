import { DAILY_CONTRACTS, getDailyContract } from '../data/dailyContracts';
import type { DailyContractId } from '../data/dailyContracts';
import { getDailyResetKey } from './dailyReset';

export type DailyChallengeId = DailyContractId;

export interface DailyChallenge {
  id: DailyChallengeId;
  label: string;
  description: string;
  target: number;
  progress: number;
  completed: boolean;
  monsters?: string[];
}

export interface DailyChallengeState {
  dayKey: string;
  challenges: Record<DailyChallengeId, DailyChallenge>;
  allCompletedBonusClaimed: boolean;
}

export interface DailyChallengeUpdate {
  state: DailyChallengeState;
  completedContracts: DailyChallengeId[];
}

export const DAILY_CONTRACTS_EVENT = 'bitbrawler:daily-contracts';

const STORAGE_PREFIX = 'bitbrawler_daily_challenges_';

function defaultChallenges(): Record<DailyChallengeId, DailyChallenge> {
  return Object.values(DAILY_CONTRACTS).reduce(
    (challenges, contract) => {
      challenges[contract.id] = {
        id: contract.id,
        label: contract.label,
        description: contract.description,
        target: contract.target,
        progress: 0,
        completed: false,
        ...(contract.bucket === 'COLLECTION' ? { monsters: [] } : {}),
      };
      return challenges;
    },
    {} as Record<DailyChallengeId, DailyChallenge>
  );
}

function keyFor(characterId: string): string {
  return `${STORAGE_PREFIX}${characterId}`;
}

export function getContractEssenceReward(id: DailyChallengeId): number {
  return getDailyContract(id)?.essenceReward ?? 0;
}

export function loadDailyChallenges(characterId: string, now = Date.now()): DailyChallengeState {
  const dayKey = getDailyResetKey(now);
  try {
    const raw = localStorage.getItem(keyFor(characterId));
    if (!raw) return { dayKey, challenges: defaultChallenges(), allCompletedBonusClaimed: false };
    const parsed = JSON.parse(raw) as Partial<DailyChallengeState> | null;
    if (!parsed || parsed.dayKey !== dayKey || !parsed.challenges) {
      return { dayKey, challenges: defaultChallenges(), allCompletedBonusClaimed: false };
    }
    const base = defaultChallenges();
    const merged: Record<DailyChallengeId, DailyChallenge> = { ...base };
    (Object.keys(base) as DailyChallengeId[]).forEach((id) => {
      const saved = parsed.challenges?.[id];
      if (saved && typeof saved === 'object') {
        const progress = Math.max(0, Math.min(base[id].target, Number(saved.progress) || 0));
        merged[id] = { ...base[id], progress, completed: progress >= base[id].target };
        if (base[id].monsters) {
          merged[id].monsters = Array.isArray(saved.monsters)
            ? [...new Set(saved.monsters.filter((monster): monster is string => typeof monster === 'string'))]
            : [];
        }
      }
    });
    return {
      dayKey,
      challenges: merged,
      allCompletedBonusClaimed: !!parsed.allCompletedBonusClaimed,
    };
  } catch {
    return { dayKey, challenges: defaultChallenges(), allCompletedBonusClaimed: false };
  }
}

export function saveDailyChallenges(characterId: string, state: DailyChallengeState): void {
  try {
    localStorage.setItem(keyFor(characterId), JSON.stringify(state));
  } catch {
    return;
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<DailyChallengeState>(DAILY_CONTRACTS_EVENT, { detail: state }));
  }
}

function withProgress(state: DailyChallengeState): DailyChallengeState {
  const challenges = { ...state.challenges };
  (Object.keys(challenges) as DailyChallengeId[]).forEach((id) => {
    const c = { ...challenges[id] };
    c.progress = Math.max(0, Math.min(c.target, c.progress));
    c.completed = c.progress >= c.target;
    challenges[id] = c;
  });
  return { ...state, challenges };
}

function completedSet(state: DailyChallengeState): Set<DailyChallengeId> {
  return new Set(
    (Object.keys(state.challenges) as DailyChallengeId[]).filter((id) => state.challenges[id].completed)
  );
}

function buildUpdate(before: Set<DailyChallengeId>, state: DailyChallengeState): DailyChallengeUpdate {
  const completedContracts = (Object.keys(state.challenges) as DailyChallengeId[]).filter(
    (id) => state.challenges[id].completed && !before.has(id)
  );
  return { state, completedContracts };
}

export function areAllDailyChallengesCompleted(state: DailyChallengeState): boolean {
  return (Object.values(state.challenges) as DailyChallenge[]).every((c) => c.completed);
}

export function recordCombatChallenge(characterId: string, now = Date.now()): DailyChallengeUpdate {
  const state = loadDailyChallenges(characterId, now);
  const before = completedSet(state);
  state.challenges.combattant = {
    ...state.challenges.combattant,
    progress: state.challenges.combattant.progress + 1,
  };
  const next = withProgress(state);
  saveDailyChallenges(characterId, next);
  return buildUpdate(before, next);
}

export function recordArtisanChallenge(characterId: string, now = Date.now()): DailyChallengeUpdate {
  const state = loadDailyChallenges(characterId, now);
  const before = completedSet(state);
  state.challenges.artisan = {
    ...state.challenges.artisan,
    progress: state.challenges.artisan.progress + 1,
  };
  const next = withProgress(state);
  saveDailyChallenges(characterId, next);
  return buildUpdate(before, next);
}

export function recordChasseurChallenge(
  characterId: string,
  monsterId: string,
  now = Date.now()
): DailyChallengeUpdate {
  const state = loadDailyChallenges(characterId, now);
  const before = completedSet(state);
  const ch = state.challenges.chasseur;
  const monsters = Array.isArray(ch.monsters) ? [...ch.monsters] : [];
  if (monsterId && !monsters.includes(monsterId)) monsters.push(monsterId);
  state.challenges.chasseur = {
    ...ch,
    monsters,
    progress: monsters.length,
  };
  const next = withProgress(state);
  saveDailyChallenges(characterId, next);
  return buildUpdate(before, next);
}

export function consumeAllChallengesBonus(characterId: string, now = Date.now()): boolean {
  const state = loadDailyChallenges(characterId, now);
  if (!areAllDailyChallengesCompleted(state) || state.allCompletedBonusClaimed) return false;
  state.allCompletedBonusClaimed = true;
  saveDailyChallenges(characterId, state);
  return true;
}

export function isAllChallengesBonusAvailable(characterId: string, now = Date.now()): boolean {
  const state = loadDailyChallenges(characterId, now);
  return areAllDailyChallengesCompleted(state) && !state.allCompletedBonusClaimed;
}
