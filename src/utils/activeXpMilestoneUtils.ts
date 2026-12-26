import { ACTIVE_XP_MILESTONES } from '../data/activeXpMilestones';
import type { ActiveXpMilestone } from '../data/activeXpMilestones';
import { getCosmeticById } from '../data/cosmeticCatalog';
import { equipCosmetic, grantCosmetic } from './cosmeticStorage';

export { ACTIVE_XP_MILESTONES } from '../data/activeXpMilestones';
export type { ActiveXpMilestone, ActiveXpRewardType } from '../data/activeXpMilestones';

const STORAGE_PREFIX = 'bitbrawler_active_xp_milestones';

interface MilestoneUnlockEntry {
  id: string;
  unlockedAt: number;
}

interface MilestoneState {
  unlocked: MilestoneUnlockEntry[];
}

const memoryStore = new Map<string, MilestoneState>();

function isLocalStorageAvailable(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem !== undefined;
  } catch {
    return false;
  }
}

function sanitizeXp(value: number): number {
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

function emptyState(): MilestoneState {
  return { unlocked: [] };
}

function normalizeState(raw: unknown): MilestoneState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return emptyState();
  const record = raw as Record<string, unknown>;
  const rawUnlocked = Array.isArray(record.unlocked) ? record.unlocked : [];
  const validIds = new Set(ACTIVE_XP_MILESTONES.map((m) => m.id));
  const seen = new Set<string>();
  const unlocked: MilestoneUnlockEntry[] = [];

  for (const entry of rawUnlocked) {
    const record: Record<string, unknown> | null = entry && typeof entry === 'object'
      ? entry as Record<string, unknown>
      : null;
    const id: string | null = typeof entry === 'string'
      ? entry
      : record && typeof record.id === 'string'
        ? record.id
        : null;
    if (!id || !validIds.has(id) || seen.has(id)) continue;
    const unlockedAt = record && typeof record.unlockedAt === 'number' ? record.unlockedAt : 0;
    seen.add(id);
    unlocked.push({ id, unlockedAt });
  }

  return { unlocked };
}

function loadState(characterId: string): MilestoneState {
  const key = getActiveXpMilestoneStorageKey(characterId);
  if (!isLocalStorageAvailable()) {
    return memoryStore.get(key) ?? emptyState();
  }
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return emptyState();
    return normalizeState(JSON.parse(raw));
  } catch {
    return emptyState();
  }
}

function saveState(characterId: string, state: MilestoneState): void {
  const key = getActiveXpMilestoneStorageKey(characterId);
  memoryStore.set(key, state);
  if (!isLocalStorageAvailable()) return;
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    return;
  }
}

export function getActiveXpMilestoneStorageKey(characterId: string): string {
  return `${STORAGE_PREFIX}_${characterId}`;
}

export function getActiveXpMilestoneProgress(activeXp: number) {
  const clean = sanitizeXp(activeXp);
  const thresholds = ACTIVE_XP_MILESTONES.map((m) => m.threshold);
  const reached = thresholds.filter((threshold) => clean >= threshold);
  const next = thresholds.find((threshold) => clean < threshold) ?? null;
  const floor = reached.length > 0 ? reached[reached.length - 1] : 0;
  const percentage = next === null
    ? 100
    : Math.min(100, Math.max(0, ((clean - floor) / (next - floor)) * 100));

  return {
    activeXp: clean,
    reachedCount: reached.length,
    next,
    percentage,
    remaining: next === null ? 0 : next - clean,
  };
}

export function getNewlyReachedActiveXpMilestones(
  activeXp: number,
  alreadyUnlockedIds: readonly string[],
): ActiveXpMilestone[] {
  const clean = sanitizeXp(activeXp);
  const unlocked = new Set(alreadyUnlockedIds);
  return ACTIVE_XP_MILESTONES.filter((m) => clean >= m.threshold && !unlocked.has(m.id));
}

export interface ActiveXpRewardSummary {
  activeXp: number;
  unlockedMilestones: ActiveXpMilestone[];
  lockedMilestones: ActiveXpMilestone[];
  title: string | null;
  emote: string | null;
  victoryParticles: boolean;
  frameCosmeticId: string | null;
  trailCosmeticId: string | null;
}

export function getActiveXpRewards(activeXp: number): ActiveXpRewardSummary {
  const clean = sanitizeXp(activeXp);
  const unlockedMilestones = ACTIVE_XP_MILESTONES.filter((milestone) => clean >= milestone.threshold);
  const lockedMilestones = ACTIVE_XP_MILESTONES.filter((milestone) => clean < milestone.threshold);
  const lastWithEmote = [...unlockedMilestones].reverse().find((milestone) => milestone.rewardEmote);
  const lastFrame = [...unlockedMilestones]
    .reverse()
    .find((milestone) => milestone.cosmeticId && getCosmeticById(milestone.cosmeticId)?.family === 'frame');
  const lastTrail = [...unlockedMilestones]
    .reverse()
    .find((milestone) => milestone.cosmeticId && getCosmeticById(milestone.cosmeticId)?.family === 'trail');

  return {
    activeXp: clean,
    unlockedMilestones,
    lockedMilestones,
    title: unlockedMilestones.length > 0 ? unlockedMilestones[unlockedMilestones.length - 1].title : null,
    emote: lastWithEmote?.rewardEmote ?? null,
    victoryParticles: unlockedMilestones.some((milestone) => milestone.rewardType === 'particles'),
    frameCosmeticId: lastFrame?.cosmeticId ?? null,
    trailCosmeticId: lastTrail?.cosmeticId ?? null,
  };
}

export function getActiveXpVictoryParticleCount(activeXp: number, lowPerf: boolean): number {
  return getActiveXpRewards(activeXp).victoryParticles ? (lowPerf ? 3 : 12) : 0;
}

export function getUnlockedMilestoneIds(characterId: string): string[] {
  return loadState(characterId).unlocked.map((entry) => entry.id);
}

export function getActiveXpTitle(characterId: string): string | null {
  const unlockedIds = getUnlockedMilestoneIds(characterId);
  const unlocked = ACTIVE_XP_MILESTONES.filter((m) => unlockedIds.includes(m.id));
  if (unlocked.length === 0) return null;
  return unlocked[unlocked.length - 1].title;
}

export function resolveMilestoneUnlocks(characterId: string, activeXp: number): ActiveXpMilestone[] {
  if (!characterId) return [];
  const state = loadState(characterId);
  const newlyReached = getNewlyReachedActiveXpMilestones(
    activeXp,
    state.unlocked.map((entry) => entry.id),
  );
  if (newlyReached.length === 0) return [];

  const now = Date.now();
  const nextState: MilestoneState = {
    unlocked: [
      ...state.unlocked,
      ...newlyReached.map((milestone) => ({ id: milestone.id, unlockedAt: now })),
    ],
  };
  saveState(characterId, nextState);

  for (const milestone of newlyReached) {
    if (!milestone.cosmeticId) continue;
    grantCosmetic(characterId, milestone.cosmeticId);
    const family = getCosmeticById(milestone.cosmeticId)?.family;
    if (family === 'frame' || family === 'trail') {
      equipCosmetic(characterId, milestone.cosmeticId);
    }
  }

  return newlyReached;
}

export function clearActiveXpMilestones(characterId?: string): void {
  if (characterId) {
    const key = getActiveXpMilestoneStorageKey(characterId);
    memoryStore.delete(key);
    if (!isLocalStorageAvailable()) return;
    try {
      localStorage.removeItem(key);
    } catch {
      return;
    }
    return;
  }
  memoryStore.clear();
  if (!isLocalStorageAvailable()) return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(STORAGE_PREFIX)) keys.push(key);
    }
    keys.forEach((key) => localStorage.removeItem(key));
  } catch {
    return;
  }
}
