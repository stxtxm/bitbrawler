import type { Element, ItemRarity } from '../types/Item';
import { ELEMENTS, ELEMENT_LABELS } from '../types/Item';
import { CODEX_ENTRIES } from './codex';

export interface CodexReward {
  essence: number;
  reroll?: number;
  cosmetic?: string;
}

export type CodexMilestoneKind = 'global' | 'rarity' | 'element';

export interface CodexMilestone {
  id: string;
  label: string;
  kind: CodexMilestoneKind;
  threshold: number;
  rarity?: ItemRarity;
  element?: Element;
  reward: CodexReward;
}

export const CODEX_GLOBAL_MILESTONES: CodexMilestone[] = [
  { id: 'global:10', label: 'Codex 10%', kind: 'global', threshold: 10, reward: { essence: 25 } },
  { id: 'global:25', label: 'Codex 25%', kind: 'global', threshold: 25, reward: { essence: 50 } },
  {
    id: 'global:50',
    label: 'Codex 50%',
    kind: 'global',
    threshold: 50,
    reward: { essence: 100, reroll: 1 },
  },
  {
    id: 'global:75',
    label: 'Codex 75%',
    kind: 'global',
    threshold: 75,
    reward: { essence: 200, reroll: 2 },
  },
  {
    id: 'global:100',
    label: 'Codex 100%',
    kind: 'global',
    threshold: 100,
    reward: { essence: 500, reroll: 3 },
  },
];

export const CODEX_RARITY_MILESTONES: CodexMilestone[] = [
  {
    id: 'rarity:rare:20',
    label: '20 rares',
    kind: 'rarity',
    rarity: 'rare',
    threshold: 20,
    reward: { essence: 20 },
  },
  {
    id: 'rarity:epic:10',
    label: '10 épiques',
    kind: 'rarity',
    rarity: 'epic',
    threshold: 10,
    reward: { essence: 25 },
  },
  {
    id: 'rarity:epic:25',
    label: '25 épiques',
    kind: 'rarity',
    rarity: 'epic',
    threshold: 25,
    reward: { essence: 50 },
  },
  {
    id: 'rarity:legendary:5',
    label: '5 légendaires',
    kind: 'rarity',
    rarity: 'legendary',
    threshold: 5,
    reward: { essence: 30 },
  },
  {
    id: 'rarity:legendary:20',
    label: '20 légendaires',
    kind: 'rarity',
    rarity: 'legendary',
    threshold: 20,
    reward: { essence: 75 },
  },
];

const ELEMENT_TOTALS = CODEX_ENTRIES.reduce<Partial<Record<Element, number>>>((totals, entry) => {
  if (!entry.element) return totals;
  totals[entry.element] = (totals[entry.element] ?? 0) + 1;
  return totals;
}, {});

export const CODEX_ELEMENT_MILESTONES: CodexMilestone[] = ELEMENTS.map((element) => ({
  id: `element:${element}`,
  label: `${ELEMENT_LABELS[element]} complété`,
  kind: 'element',
  element,
  threshold: ELEMENT_TOTALS[element] ?? 0,
  reward: { essence: 40, reroll: 1 },
}));

export const CODEX_MILESTONES: CodexMilestone[] = [
  ...CODEX_GLOBAL_MILESTONES,
  ...CODEX_RARITY_MILESTONES,
  ...CODEX_ELEMENT_MILESTONES,
];

export const CODEX_MILESTONE_BY_ID: Record<string, CodexMilestone> = Object.fromEntries(
  CODEX_MILESTONES.map((milestone) => [milestone.id, milestone]),
);

export function getCodexMilestone(id: string): CodexMilestone | undefined {
  return CODEX_MILESTONE_BY_ID[id];
}
