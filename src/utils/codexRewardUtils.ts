import type { Character } from '../types/Character';
import type { Element, ItemRarity } from '../types/Item';
import { CODEX_BY_ID } from '../data/codex';
import { CODEX_MILESTONES, type CodexMilestone } from '../data/codexRewards';
import { getCodexIds, getCodexProgress } from './codexUtils';
import {
  claimCodexRewardId,
  isCodexRewardClaimed,
  loadCodexRewardClaims,
} from './codexRewardStorage';

export interface CodexCollectionStats {
  seen: number;
  total: number;
  completionPct: number;
  rarityCounts: Partial<Record<ItemRarity, number>>;
  elementCounts: Partial<Record<Element, number>>;
}

export interface CodexRewardState {
  claimedIds: string[];
  claimable: CodexMilestone[];
}

function characterKey(character: Character): string {
  return character.id ?? character.seed ?? 'unknown';
}

export function getCodexCollectionStats(character: Character): CodexCollectionStats {
  const progress = getCodexProgress(character);
  const rarityCounts: Partial<Record<ItemRarity, number>> = {};
  const elementCounts: Partial<Record<Element, number>> = {};
  const seen = new Set<string>();

  for (const id of getCodexIds(character)) {
    const entry = CODEX_BY_ID[id];
    if (!entry || seen.has(id)) continue;
    seen.add(id);
    rarityCounts[entry.rarity] = (rarityCounts[entry.rarity] ?? 0) + 1;
    if (entry.element) {
      elementCounts[entry.element] = (elementCounts[entry.element] ?? 0) + 1;
    }
  }

  return {
    seen: progress.seen,
    total: progress.total,
    completionPct: progress.completionPct,
    rarityCounts,
    elementCounts,
  };
}

export function isCodexMilestoneReached(
  milestone: CodexMilestone,
  stats: CodexCollectionStats,
): boolean {
  switch (milestone.kind) {
    case 'global':
      return stats.completionPct >= milestone.threshold;
    case 'rarity':
      return (
        milestone.rarity !== undefined &&
        (stats.rarityCounts[milestone.rarity] ?? 0) >= milestone.threshold
      );
    case 'element':
      return (
        milestone.element !== undefined &&
        (stats.elementCounts[milestone.element] ?? 0) >= milestone.threshold
      );
  }
}

export function getReachedCodexMilestones(character: Character): CodexMilestone[] {
  const stats = getCodexCollectionStats(character);
  return CODEX_MILESTONES.filter((milestone) => isCodexMilestoneReached(milestone, stats));
}

export function getClaimableCodexRewards(character: Character): CodexMilestone[] {
  const claimed = new Set(loadCodexRewardClaims(characterKey(character)));
  return getReachedCodexMilestones(character).filter((milestone) => !claimed.has(milestone.id));
}

export function getCodexRewardState(character: Character): CodexRewardState {
  return {
    claimedIds: loadCodexRewardClaims(characterKey(character)),
    claimable: getClaimableCodexRewards(character),
  };
}

export function claimCodexReward(character: Character, rewardId: string): boolean {
  return claimCodexRewardId(characterKey(character), rewardId);
}

export function isCodexRewardAlreadyClaimed(character: Character, rewardId: string): boolean {
  return isCodexRewardClaimed(characterKey(character), rewardId);
}
