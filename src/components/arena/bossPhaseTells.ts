import type { BossHpPhase, BossPhaseChange } from './bossCombat';

export type BossPhaseTellTone = 'warn' | 'danger';

export function getBossPhaseBannerText(phase: BossHpPhase): string {
  if (phase === 2) return 'PHASE 2';
  if (phase === 3) return 'PHASE 3';
  return '';
}

export function getBossPhaseTellTone(phase: BossHpPhase): BossPhaseTellTone | null {
  if (phase === 2) return 'warn';
  if (phase === 3) return 'danger';
  return null;
}

export function getBossPhaseTellKey(change: BossPhaseChange): string {
  return `${change.fromPhase}-${change.toPhase}-${change.currentHp}-${change.maxHp}`;
}

export function shouldShowBossPhaseTell(
  change: BossPhaseChange | null | undefined,
): change is BossPhaseChange {
  return !!change && getBossPhaseBannerText(change.toPhase) !== '';
}

export function getBossPhaseAttackCue(phase: BossHpPhase): string {
  if (phase === 2) return 'HEAVY BLOWS INCOMING';
  if (phase === 3) return 'HEAVY BLOWS + REGEN';
  return '';
}
