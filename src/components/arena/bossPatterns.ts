import type { BossHpPhase } from './bossCombat';

export type BossAttackKind = 'standard' | 'heavy';

export interface BossPhasePattern {
  phase: BossHpPhase;
  rhythmMultiplier: number;
  damageMultiplier: number;
  regenerationRatio: number;
}

export interface BossAttackRoll {
  kind: BossAttackKind;
  windUp: boolean;
}

export interface BossPatternState {
  regenerated: boolean;
}

export const BOSS_PHASE_PATTERNS: Record<BossHpPhase, BossPhasePattern> = {
  1: { phase: 1, rhythmMultiplier: 1, damageMultiplier: 1, regenerationRatio: 0 },
  2: { phase: 2, rhythmMultiplier: 1.5, damageMultiplier: 1.5, regenerationRatio: 0 },
  3: { phase: 3, rhythmMultiplier: 1.25, damageMultiplier: 1.25, regenerationRatio: 0.08 },
};

const HEAVY_WEIGHT: Record<BossHpPhase, number> = {
  1: 0,
  2: 1,
  3: 0.375,
};

export function getBossPhasePattern(phase: BossHpPhase): BossPhasePattern {
  return BOSS_PHASE_PATTERNS[phase] ?? BOSS_PHASE_PATTERNS[1];
}

function getWindUpChance(phase: BossHpPhase): number {
  const rhythm = getBossPhasePattern(phase).rhythmMultiplier;
  if (!Number.isFinite(rhythm) || rhythm <= 1) return 0;
  return 1 - 1 / rhythm;
}

export function rollBossAttack(phase: BossHpPhase, roll: number): BossAttackRoll {
  const safeRoll = Number.isFinite(roll) ? Math.max(0, Math.min(0.999999, roll)) : 0;
  const windUpChance = getWindUpChance(phase);
  if (safeRoll < windUpChance) return { kind: 'standard', windUp: true };
  const heavy = (safeRoll - windUpChance) < (1 - windUpChance) * HEAVY_WEIGHT[phase];
  return { kind: heavy ? 'heavy' : 'standard', windUp: false };
}

export function getBossAttackDamageMultiplier(phase: BossHpPhase, kind: BossAttackKind): number {
  if (kind !== 'heavy') return 1;
  return getBossPhasePattern(phase).damageMultiplier;
}

export function createBossPatternState(): BossPatternState {
  return { regenerated: false };
}

export function resolveBossRegeneration(
  state: BossPatternState,
  phase: BossHpPhase,
  hp: number,
  maxHp: number,
): { state: BossPatternState; hp: number; regenerated: number } {
  const pattern = getBossPhasePattern(phase);
  if (state.regenerated || phase !== 3 || pattern.regenerationRatio <= 0 || maxHp <= 0) {
    return { state, hp, regenerated: 0 };
  }
  const missingHp = Math.max(0, maxHp - hp);
  const healed = Math.min(missingHp, Math.round(maxHp * pattern.regenerationRatio));
  if (healed <= 0) return { state, hp, regenerated: 0 };
  return { state: { regenerated: true }, hp: hp + healed, regenerated: healed };
}
