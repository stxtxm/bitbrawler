import { GAME_RULES } from '../config/gameRules';
import type { Character } from '../types/Character';

export type ActiveXpMilestoneKind = 'title' | 'frame' | 'particles' | 'emote';

export interface ActiveXpMilestone {
  id: string;
  threshold: number;
  kind: ActiveXpMilestoneKind;
  label: string;
  reward: string;
}

export interface ActiveXpBreakdown {
  activeXp: number;
  idleXp: number;
  totalXp: number;
  activeSharePct: number;
  idleSharePct: number;
}

export interface ActiveXpMilestoneProgress {
  milestone: ActiveXpMilestone;
  remaining: number;
  percentage: number;
}

export interface ActiveXpViewModel extends ActiveXpBreakdown {
  synergyBonusPct: number;
  title: string | null;
  nextMilestone: ActiveXpMilestone | null;
  nextMilestoneRemaining: number;
  nextMilestonePercentage: number;
}

const ROMAN_TIERS = ['', ' II', ' III', ' IV', ' V', ' VI', ' VII', ' VIII', ' IX', ' X'];

export function sanitizeActiveXp(value: number | null | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return 0;
  return Math.min(Math.floor(value), Number.MAX_SAFE_INTEGER);
}

export function getActiveXpIdleSynergy(activeXp: number): number {
  const { SYNERGY_CAP, SYNERGY_PER_XP } = GAME_RULES.ACTIVE_XP;
  return Math.min(SYNERGY_CAP, sanitizeActiveXp(activeXp) * SYNERGY_PER_XP);
}

export function getActiveXpIdleBonusPct(activeXp: number): number {
  return Math.round(getActiveXpIdleSynergy(activeXp) * 1000) / 10;
}

export function getLifetimeXpBreakdown(
  character: Pick<Character, 'activeXp' | 'idleTotalXp'>,
): ActiveXpBreakdown {
  const activeXp = sanitizeActiveXp(character.activeXp);
  const idleXp = sanitizeActiveXp(character.idleTotalXp);
  const totalXp = activeXp + idleXp;
  if (totalXp === 0) {
    return { activeXp: 0, idleXp: 0, totalXp: 0, activeSharePct: 0, idleSharePct: 0 };
  }
  const activeSharePct = Math.round((activeXp / totalXp) * 1000) / 10;
  const idleSharePct = Math.round((1000 - activeSharePct * 10)) / 10;
  return { activeXp, idleXp, totalXp, activeSharePct, idleSharePct };
}

export function addActiveXp(character: Character, xpGained: number): Character {
  const gain = sanitizeActiveXp(xpGained);
  if (gain === 0) return character;
  return {
    ...character,
    activeXp: Math.min(sanitizeActiveXp(character.activeXp) + gain, Number.MAX_SAFE_INTEGER),
  };
}

function getTitleAtStep(step: number): string {
  const titles = GAME_RULES.ACTIVE_XP.TITLES;
  const base = titles[(step - 1) % titles.length];
  const tier = Math.floor((step - 1) / titles.length);
  const suffix = ROMAN_TIERS[Math.min(tier, ROMAN_TIERS.length - 1)];
  return `${base}${suffix}`;
}

let cachedMilestones: ActiveXpMilestone[] | null = null;

export function getActiveXpMilestones(): ActiveXpMilestone[] {
  if (cachedMilestones) return cachedMilestones;
  const config = GAME_RULES.ACTIVE_XP;
  const milestones: ActiveXpMilestone[] = [];
  for (
    let threshold = config.TITLE_STEP;
    threshold <= config.MAX_MILESTONE_XP;
    threshold += config.TITLE_STEP
  ) {
    const step = threshold / config.TITLE_STEP;
    const title = getTitleAtStep(step);
    milestones.push({
      id: `title-${threshold}`,
      threshold,
      kind: 'title',
      label: title,
      reward: title,
    });
    if (threshold % config.FRAME_STEP === 0) {
      milestones.push({
        id: `frame-${threshold}`,
        threshold,
        kind: 'frame',
        label: config.FRAME_REWARD,
        reward: config.FRAME_REWARD,
      });
    }
    if (threshold % config.PARTICLES_STEP === 0) {
      milestones.push({
        id: `particles-${threshold}`,
        threshold,
        kind: 'particles',
        label: config.PARTICLES_REWARD,
        reward: config.PARTICLES_REWARD,
      });
    }
    if (threshold % config.EMOTE_STEP === 0) {
      milestones.push({
        id: `emote-${threshold}`,
        threshold,
        kind: 'emote',
        label: config.EMOTE_REWARD,
        reward: config.EMOTE_REWARD,
      });
    }
  }
  cachedMilestones = milestones;
  return milestones;
}

export function getUnlockedActiveXpMilestones(activeXp: number): ActiveXpMilestone[] {
  const current = sanitizeActiveXp(activeXp);
  return getActiveXpMilestones().filter((milestone) => milestone.threshold <= current);
}

export function getNewlyUnlockedActiveXpMilestones(
  previousXp: number,
  nextXp: number,
): ActiveXpMilestone[] {
  const previous = sanitizeActiveXp(previousXp);
  const next = sanitizeActiveXp(nextXp);
  if (next <= previous) return [];
  return getActiveXpMilestones().filter(
    (milestone) => milestone.threshold > previous && milestone.threshold <= next,
  );
}

export function getNextActiveXpMilestone(activeXp: number): ActiveXpMilestoneProgress | null {
  const current = sanitizeActiveXp(activeXp);
  const milestones = getActiveXpMilestones();
  const next = milestones.find((milestone) => milestone.threshold > current);
  if (!next) return null;
  const previousThreshold =
    milestones.reduce(
      (best, milestone) => (milestone.threshold <= current ? Math.max(best, milestone.threshold) : best),
      0,
    );
  const span = next.threshold - previousThreshold;
  const percentage = span > 0 ? Math.round(((current - previousThreshold) / span) * 1000) / 10 : 0;
  return {
    milestone: next,
    remaining: next.threshold - current,
    percentage: Math.max(0, Math.min(100, percentage)),
  };
}

export function getActiveXpTitle(activeXp: number): string | null {
  const titles = getUnlockedActiveXpMilestones(activeXp).filter((m) => m.kind === 'title');
  return titles.length > 0 ? titles[titles.length - 1].label : null;
}

export function buildActiveXpViewModel(
  character: Pick<Character, 'activeXp' | 'idleTotalXp'>,
): ActiveXpViewModel {
  const breakdown = getLifetimeXpBreakdown(character);
  const progress = getNextActiveXpMilestone(breakdown.activeXp);
  return {
    ...breakdown,
    synergyBonusPct: getActiveXpIdleBonusPct(breakdown.activeXp),
    title: getActiveXpTitle(breakdown.activeXp),
    nextMilestone: progress?.milestone ?? null,
    nextMilestoneRemaining: progress?.remaining ?? 0,
    nextMilestonePercentage: progress?.percentage ?? 100,
  };
}
