import { SHOP_OFFERS, getShopPrice } from '../data/shopConstants';
import { Character, FightHistory } from '../types/Character';
import { BossProgress, getBossPityStacks } from './bossUtils';
import { getDailyResetKey } from './dailyReset';
import { canRollLootbox } from './lootboxUtils';
import { getMaxLevel, getTotalXpForLevel, getXpProgress } from './xpUtils';

export const XP_OBJECTIVE_MIN_PERCENTAGE = 50;

export type SessionWrapObjectiveKind = 'xp' | 'boss' | 'lootbox' | 'shop' | 'rest';

export interface SessionWrapObjective {
  kind: SessionWrapObjectiveKind;
  label: string;
  value: string;
}

export interface SessionWrapSummary {
  fightsPlayed: number;
  xpGained: number;
  levelsGained: number;
  lootCount: number;
  essenceDelta: number;
  nextObjective: SessionWrapObjective;
}

export interface SessionWrapInput {
  character: Character;
  fightHistory?: FightHistory[];
  lastXpGain?: number | null;
  essenceAtSessionStart?: number;
  bossProgress?: BossProgress;
  now?: number;
}

interface ShopTarget {
  label: string;
  price: number;
  missing: number;
}

function getSessionFightHistory(input: SessionWrapInput, now: number): FightHistory[] {
  const source = input.fightHistory ?? input.character.fightHistory ?? [];
  const todayKey = getDailyResetKey(now);
  return source.filter((entry) => Number.isFinite(entry.date) && getDailyResetKey(entry.date) === todayKey);
}

function getSessionXpGained(history: FightHistory[], lastXpGain?: number | null): number {
  if (history.length === 0) {
    return typeof lastXpGain === 'number' && Number.isFinite(lastXpGain) ? Math.max(0, lastXpGain) : 0;
  }
  return history.reduce((sum, entry) => sum + (entry.xpGained ?? 0), 0);
}

function getLevelsGained(character: Character, xpGained: number): number {
  if (xpGained <= 0 || character.level >= getMaxLevel()) return 0;
  const previousExperience = Math.max(0, character.experience - xpGained);
  let previousLevel = 1;
  while (previousLevel < character.level && previousExperience >= getTotalXpForLevel(previousLevel + 1)) {
    previousLevel++;
  }
  return Math.max(0, character.level - previousLevel);
}

function getEssenceDelta(character: Character, history: FightHistory[], start?: number): number {
  const essence = character.essence;
  if (typeof start === 'number' && Number.isFinite(start) && typeof essence === 'number' && Number.isFinite(essence)) {
    return essence - start;
  }
  return history.reduce((sum, entry) => sum + (entry.essenceGained ?? 0), 0);
}

function getXpObjective(character: Character): SessionWrapObjective | null {
  const progress = getXpProgress(character);
  if (progress.isMaxLevel || progress.percentage < XP_OBJECTIVE_MIN_PERCENTAGE) return null;
  return {
    kind: 'xp',
    label: 'Prochain niveau',
    value: `${Math.floor(progress.percentage)}% · niveau ${character.level + 1}`,
  };
}

function getBossObjective(progress?: BossProgress): SessionWrapObjective | null {
  if (!progress) return null;
  const pityStacks = getBossPityStacks(progress);
  const hasHp = Number.isFinite(progress.bossHp) && Number.isFinite(progress.bossMaxHp) && progress.bossMaxHp > 0;
  const hpPercentage = hasHp
    ? Math.max(0, Math.min(100, Math.round((progress.bossHp / progress.bossMaxHp) * 100)))
    : null;
  const damaged = hasHp && progress.bossHp < progress.bossMaxHp;
  if (pityStacks <= 0 && !damaged) return null;
  const parts: string[] = [];
  if (hpPercentage !== null) parts.push(`${hpPercentage}% PV boss`);
  if (pityStacks > 0) parts.push(`pitié ${pityStacks}`);
  return { kind: 'boss', label: 'Boss', value: parts.join(' · ') };
}

function getClosestShopTarget(essence: number): ShopTarget | null {
  let best: ShopTarget | null = null;
  for (let index = 0; index < SHOP_OFFERS.length; index++) {
    const offer = SHOP_OFFERS[index];
    const price = getShopPrice(index);
    const candidate: ShopTarget = {
      label: offer.label,
      price,
      missing: Math.max(0, price - essence),
    };
    if (
      !best ||
      candidate.missing < best.missing ||
      (candidate.missing === best.missing && candidate.price > best.price)
    ) {
      best = candidate;
    }
  }
  return best;
}

function getShopObjective(essence?: number): SessionWrapObjective | null {
  if (typeof essence !== 'number' || !Number.isFinite(essence)) return null;
  const target = getClosestShopTarget(essence);
  if (!target) return null;
  return {
    kind: 'shop',
    label: 'Boutique',
    value: target.missing > 0
      ? `${Math.ceil(target.missing)} 💎 · ${target.label}`
      : `${target.label} · ${target.price} 💎`,
  };
}

function getRestObjective(character: Character): SessionWrapObjective {
  return {
    kind: 'rest',
    label: 'Repos',
    value: character.fightsLeft > 0
      ? `${character.fightsLeft} combats restants`
      : 'Énergie rechargée au prochain reset',
  };
}

export function pickNextObjective(input: SessionWrapInput): SessionWrapObjective {
  const now = input.now ?? Date.now();
  const character = input.character;

  const xpObjective = getXpObjective(character);
  if (xpObjective) return xpObjective;

  const bossObjective = getBossObjective(input.bossProgress ?? character.bossProgress);
  if (bossObjective) return bossObjective;

  if (!canRollLootbox(character.lastLootRoll, now)) {
    return { kind: 'lootbox', label: 'Lootbox de demain', value: 'Disponible au prochain reset' };
  }

  const shopObjective = getShopObjective(character.essence);
  if (shopObjective) return shopObjective;

  return getRestObjective(character);
}

export function buildSessionWrapSummary(input: SessionWrapInput): SessionWrapSummary {
  const now = input.now ?? Date.now();
  const character = input.character;
  const history = getSessionFightHistory(input, now);
  const xpGained = getSessionXpGained(history, input.lastXpGain);

  return {
    fightsPlayed: history.length,
    xpGained,
    levelsGained: getLevelsGained(character, xpGained),
    lootCount: canRollLootbox(character.lastLootRoll, now) ? 0 : 1,
    essenceDelta: getEssenceDelta(character, history, input.essenceAtSessionStart),
    nextObjective: pickNextObjective(input),
  };
}
