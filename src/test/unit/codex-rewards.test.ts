import { beforeEach, describe, expect, it } from 'vitest';
import { CODEX_ENTRIES } from '../../data/codex';
import {
  CODEX_ELEMENT_MILESTONES,
  CODEX_GLOBAL_MILESTONES,
  CODEX_RARITY_MILESTONES,
} from '../../data/codexRewards';
import {
  claimCodexReward,
  getClaimableCodexRewards,
  getCodexCollectionStats,
  getCodexRewardState,
  isCodexRewardAlreadyClaimed,
} from '../../utils/codexRewardUtils';
import {
  claimCodexRewardId,
  clearCodexRewardClaims,
  isCodexRewardClaimed,
  loadCodexRewardClaims,
  saveCodexRewardClaims,
} from '../../utils/codexRewardStorage';
import { ELEMENTS } from '../../types/Item';
import type { Character } from '../../types/Character';

const makeCharacter = (overrides: Partial<Character> = {}): Character => ({
  id: 'char-1',
  seed: 'seed-1',
  name: 'Hero',
  gender: 'male',
  level: 10,
  experience: 0,
  strength: 10,
  vitality: 10,
  dexterity: 10,
  luck: 10,
  intelligence: 10,
  focus: 10,
  hp: 100,
  maxHp: 100,
  wins: 0,
  losses: 0,
  fightsLeft: 5,
  lastFightReset: Date.now(),
  inventory: [],
  essence: 0,
  itemUpgrades: {},
  monsterKills: {},
  codex: [],
  ...overrides,
});

const idsOfRarity = (rarity: (typeof CODEX_ENTRIES)[number]['rarity'], count: number): string[] =>
  CODEX_ENTRIES.filter((entry) => entry.rarity === rarity)
    .slice(0, count)
    .map((entry) => entry.id);

const idsOfElement = (element: (typeof ELEMENTS)[number]): string[] =>
  CODEX_ENTRIES.filter((entry) => entry.element === element).map((entry) => entry.id);

describe('codexRewards data', () => {
  it('defines global completion tiers at 10, 25, 50, 75 and 100 percent', () => {
    expect(CODEX_GLOBAL_MILESTONES.map((m) => m.threshold)).toEqual([10, 25, 50, 75, 100]);
    expect(CODEX_GLOBAL_MILESTONES.every((m) => m.kind === 'global')).toBe(true);
  });

  it('defines rarity tiers including 10 epic and 5 legendary discoveries', () => {
    const has = (rarity: string, threshold: number) =>
      CODEX_RARITY_MILESTONES.some((m) => m.rarity === rarity && m.threshold === threshold);
    expect(has('epic', 10)).toBe(true);
    expect(has('legendary', 5)).toBe(true);
    expect(CODEX_RARITY_MILESTONES.every((m) => m.kind === 'rarity' && m.rarity !== undefined)).toBe(
      true,
    );
  });

  it('defines one element milestone per element with a positive threshold', () => {
    expect(CODEX_ELEMENT_MILESTONES.map((m) => m.element)).toEqual(ELEMENTS);
    expect(CODEX_ELEMENT_MILESTONES.every((m) => m.threshold > 0)).toBe(true);
  });

  it('gives every milestone an id, a label and an essence reward', () => {
    const all = [...CODEX_GLOBAL_MILESTONES, ...CODEX_RARITY_MILESTONES, ...CODEX_ELEMENT_MILESTONES];
    expect(new Set(all.map((m) => m.id)).size).toBe(all.length);
    expect(all.every((m) => m.label.length > 0 && m.reward.essence > 0)).toBe(true);
  });
});

describe('codexRewardStorage', () => {
  beforeEach(() => {
    clearCodexRewardClaims();
  });

  it('loads empty claims by default', () => {
    expect(loadCodexRewardClaims('char-1')).toEqual([]);
  });

  it('saves and loads claims', () => {
    saveCodexRewardClaims('char-1', ['global:10']);
    expect(loadCodexRewardClaims('char-1')).toEqual(['global:10']);
  });

  it('claims a reward id idempotently', () => {
    expect(claimCodexRewardId('char-1', 'global:10')).toBe(true);
    expect(claimCodexRewardId('char-1', 'global:10')).toBe(false);
    expect(loadCodexRewardClaims('char-1')).toEqual(['global:10']);
  });

  it('checks claimed state', () => {
    claimCodexRewardId('char-1', 'global:10');
    expect(isCodexRewardClaimed('char-1', 'global:10')).toBe(true);
    expect(isCodexRewardClaimed('char-1', 'global:25')).toBe(false);
  });

  it('keeps claims per character', () => {
    claimCodexRewardId('char-1', 'global:10');
    claimCodexRewardId('char-2', 'global:25');
    expect(loadCodexRewardClaims('char-1')).toEqual(['global:10']);
    expect(loadCodexRewardClaims('char-2')).toEqual(['global:25']);
  });
});

describe('codexRewardUtils', () => {
  beforeEach(() => {
    clearCodexRewardClaims();
  });

  it('reports an empty collection for a fresh character', () => {
    const stats = getCodexCollectionStats(makeCharacter());
    expect(stats.completionPct).toBe(0);
    expect(stats.seen).toBe(0);
    expect(getClaimableCodexRewards(makeCharacter())).toEqual([]);
  });

  it('reaches the first global tier at 10 percent completion', () => {
    const ids = CODEX_ENTRIES.slice(0, Math.ceil(CODEX_ENTRIES.length * 0.1)).map((e) => e.id);
    const char = makeCharacter({ codex: ids });
    expect(getCodexCollectionStats(char).completionPct).toBe(10);
    expect(getClaimableCodexRewards(char).some((m) => m.id === 'global:10')).toBe(true);
    expect(getClaimableCodexRewards(char).some((m) => m.id === 'global:25')).toBe(false);
  });

  it('reaches the 100 percent tier with a full codex', () => {
    const char = makeCharacter({ codex: CODEX_ENTRIES.map((e) => e.id) });
    const claimable = getClaimableCodexRewards(char);
    expect(claimable.some((m) => m.id === 'global:100')).toBe(true);
    expect(claimable.some((m) => m.id === 'element:earth')).toBe(true);
  });

  it('reaches a rarity tier only at its threshold', () => {
    const nine = makeCharacter({ codex: idsOfRarity('epic', 9) });
    expect(getClaimableCodexRewards(nine).some((m) => m.id === 'rarity:epic:10')).toBe(false);

    const ten = makeCharacter({ codex: idsOfRarity('epic', 10) });
    expect(getClaimableCodexRewards(ten).some((m) => m.id === 'rarity:epic:10')).toBe(true);
  });

  it('reaches an element tier when the element is fully collected', () => {
    const earthIds = idsOfElement('earth');
    const partial = makeCharacter({ codex: earthIds.slice(0, -1) });
    expect(getClaimableCodexRewards(partial).some((m) => m.id === 'element:earth')).toBe(false);

    const complete = makeCharacter({ codex: earthIds });
    expect(getClaimableCodexRewards(complete).some((m) => m.id === 'element:earth')).toBe(true);
  });

  it('claims a reward once and removes it from the claimable list', () => {
    const ids = CODEX_ENTRIES.slice(0, Math.ceil(CODEX_ENTRIES.length * 0.1)).map((e) => e.id);
    const char = makeCharacter({ codex: ids });

    expect(claimCodexReward(char, 'global:10')).toBe(true);
    expect(claimCodexReward(char, 'global:10')).toBe(false);
    expect(isCodexRewardAlreadyClaimed(char, 'global:10')).toBe(true);

    const state = getCodexRewardState(char);
    expect(state.claimedIds).toContain('global:10');
    expect(state.claimable.some((m) => m.id === 'global:10')).toBe(false);
  });
});
