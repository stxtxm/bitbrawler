import { Character } from '../types/Character';
import { CombatResult } from './combatUtils';
import { MatchType } from './matchmakingUtils';

export interface DefeatDebriefInput {
  result: CombatResult;
  player: Character;
  opponent: Character;
  matchType: MatchType;
}

interface DebriefMetrics {
  opponentHpPercent: number;
  playerMissRate: number;
  opponentDamage: number;
  playerDamage: number;
  incomingDamageRatio: number;
  opponentActionCount: number;
  playerAttackCount: number;
}

const GENERIC_DEBRIEF = 'Reviens avec 1 niveau de plus et réessaie.';

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function getLastSnapshot(result: CombatResult, player: Character, opponent: Character) {
  const fallback = {
    attackerHp: Math.max(0, player.hp ?? 0),
    defenderHp: Math.max(0, opponent.hp ?? 0),
  };
  const last = result.timeline[result.timeline.length - 1];
  if (!last) return fallback;
  return {
    attackerHp: Number.isFinite(last.attackerHp) ? Math.max(0, last.attackerHp) : fallback.attackerHp,
    defenderHp: Number.isFinite(last.defenderHp) ? Math.max(0, last.defenderHp) : fallback.defenderHp,
  };
}

function computeMetrics(input: DefeatDebriefInput): DebriefMetrics {
  const { result, player, opponent } = input;
  const events = Array.isArray(result.events) ? result.events : [];
  const last = getLastSnapshot(result, player, opponent);

  const playerEvents = events.filter((e) => e.side === 'attacker');
  const opponentEvents = events.filter((e) => e.side === 'defender');

  const playerMisses = playerEvents.filter((e) => e.kind === 'miss').length;
  const playerAttacks = playerEvents.filter((e) => e.kind !== 'miss').length;
  const playerAttackCount = playerMisses + playerAttacks;

  const playerDamage = playerEvents.reduce((sum, e) => sum + (Number.isFinite(e.damage) ? Math.max(0, e.damage) : 0), 0);
  const opponentDamage = opponentEvents.reduce((sum, e) => sum + (Number.isFinite(e.damage) ? Math.max(0, e.damage) : 0), 0);

  const opponentMaxHp = Math.max(1, opponent.maxHp || opponent.hp || 1);
  const opponentHpPercent = clampPercent((last.defenderHp / opponentMaxHp) * 100);
  const playerMissRate = playerAttackCount > 0 ? playerMisses / playerAttackCount : 0;
  const totalDamage = playerDamage + opponentDamage;
  const incomingDamageRatio = totalDamage > 0 ? opponentDamage / totalDamage : 0;

  return {
    opponentHpPercent,
    playerMissRate,
    opponentDamage,
    playerDamage,
    incomingDamageRatio,
    opponentActionCount: opponentEvents.length,
    playerAttackCount,
  };
}

function bossPoolDebrief(input: DefeatDebriefInput, metrics: DebriefMetrics): string | null {
  if (input.matchType !== 'boss') return null;
  if (metrics.opponentHpPercent <= 0) return null;
  return `${input.opponent.name} t'a survécu avec ${metrics.opponentHpPercent}% de son pool. Gagne 1 niveau ou un peu d'XP avant de retenter.`;
}

function incomingDamageDebrief(input: DefeatDebriefInput, metrics: DebriefMetrics): string | null {
  if (metrics.opponentActionCount < 2) return null;
  const dominant = metrics.incomingDamageRatio >= 0.65 && metrics.opponentDamage >= metrics.playerDamage * 1.5;
  const heavy = metrics.incomingDamageRatio >= 0.6 && metrics.opponentDamage >= Math.max(40, (input.player.maxHp || 100) * 0.6);
  if (!dominant && !heavy) return null;
  return `${input.opponent.name} a frappé beaucoup plus fort que ta défense. Mets +2 VIT pour encaisser ou gagne 1 niveau.`;
}

function missDebrief(metrics: DebriefMetrics): string | null {
  if (metrics.playerAttackCount < 3) return null;
  if (metrics.playerMissRate < 0.5) return null;
  const missPercent = clampPercent(metrics.playerMissRate * 100);
  return `${missPercent}% de tes attaques ont raté. Monte FOC ou DEX pour toucher plus souvent.`;
}

export function getDefeatDebrief(input: DefeatDebriefInput): string | null {
  const { result } = input;
  if (!result || result.winner !== 'defender') return null;

  const metrics = computeMetrics(input);

  const byPriority = [
    bossPoolDebrief(input, metrics),
    missDebrief(metrics),
    incomingDamageDebrief(input, metrics),
  ];

  for (const candidate of byPriority) {
    if (candidate) return candidate;
  }

  return GENERIC_DEBRIEF;
}
