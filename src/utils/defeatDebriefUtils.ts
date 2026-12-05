import { Character } from '../types/Character';
import { CombatResult } from './combatUtils';
import { MatchType } from './matchmakingUtils';

interface DefeatDebriefParams {
  combatResult: CombatResult;
  player: Character;
  opponent: Character;
  matchType: MatchType;
}

function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function getBossPoolRemainingPct(combatResult: CombatResult, opponent: Character): number | null {
  const timeline = combatResult.timeline;
  if (timeline.length === 0) return null;
  const final = timeline[timeline.length - 1];
  const maxHp = opponent.maxHp || opponent.hp;
  if (maxHp <= 0) return null;
  return clampPercent((final.defenderHp / maxHp) * 100);
}

function getPlayerActionStats(combatResult: CombatResult, playerName: string) {
  const events = combatResult.events;
  if (events && events.length > 0) {
    const playerEvents = events.filter((e) => e.side === 'attacker' && e.kind !== 'opening');
    const misses = playerEvents.filter((e) => e.kind === 'miss').length;
    const hits = playerEvents.filter((e) => e.kind !== 'miss').length;
    return { misses, hits, total: misses + hits };
  }

  const lowerPlayer = playerName.toLowerCase();
  let misses = 0;
  let hits = 0;
  for (const detail of combatResult.details) {
    if (typeof detail !== 'string') continue;
    const lower = detail.toLowerCase();
    if (!lower.includes(lowerPlayer)) continue;
    if (lower.includes(' vs ') || lower.includes('gagne') || lower.includes('match') || lower.includes('limite')) continue;
    if (lower.includes('missed')) {
      misses += 1;
    } else if (lower.includes('hit') || lower.includes('crit') || lower.includes('magic surge') || lower.includes('counter')) {
      hits += 1;
    }
  }
  return { misses, hits, total: misses + hits };
}

function getDamageTaken(combatResult: CombatResult, player: Character) {
  const events = combatResult.events;
  if (events && events.length > 0) {
    let dealtToPlayer = 0;
    let dealtByPlayer = 0;
    for (const e of events) {
      if (e.kind === 'opening' || e.kind === 'miss') continue;
      if (e.side === 'defender') dealtToPlayer += e.damage;
      if (e.side === 'attacker') dealtByPlayer += e.damage;
    }
    return { dealtToPlayer, dealtByPlayer };
  }

  const timeline = combatResult.timeline;
  const playerMaxHp = player.maxHp || player.hp;
  if (timeline.length === 0) return { dealtToPlayer: 0, dealtByPlayer: 0 };
  const final = timeline[timeline.length - 1];
  const dealtToPlayer = Math.max(0, playerMaxHp - final.attackerHp);
  const opponentMaxHp = timeline[0]?.defenderHp ?? 0;
  const dealtByPlayer = Math.max(0, opponentMaxHp - final.defenderHp);
  return { dealtToPlayer, dealtByPlayer };
}

export function getDefeatDebrief({
  combatResult,
  player,
  opponent,
  matchType,
}: DefeatDebriefParams): string | null {
  if (combatResult.winner !== 'defender') return null;

  const isBoss = matchType === 'boss';
  const bossPoolPct = isBoss ? getBossPoolRemainingPct(combatResult, opponent) : null;
  if (isBoss && bossPoolPct !== null && bossPoolPct >= 50) {
    return `Le boss t'a survécu avec ${bossPoolPct}% de son pool. Gagne 1 niveau ou améliore ton équipement avant de réessayer.`;
  }

  const actionStats = getPlayerActionStats(combatResult, player.name);
  if (actionStats.total >= 3) {
    const missRate = actionStats.misses / actionStats.total;
    if (missRate >= 0.4) {
      const missPct = clampPercent(missRate * 100);
      return `${missPct}% de tes attaques ont raté. Monte ta DEX ou ton FOCUS pour toucher plus souvent.`;
    }
  }

  const { dealtToPlayer, dealtByPlayer } = getDamageTaken(combatResult, player);
  if (dealtToPlayer > 0) {
    const ratio = dealtByPlayer > 0 ? dealtToPlayer / dealtByPlayer : Number.POSITIVE_INFINITY;
    if (ratio >= 1.6 && dealtToPlayer >= 20) {
      return `${opponent.name} a frappé beaucoup plus fort que ta défense. Investis en VIT ou améliore ton armure.`;
    }
  }

  if (isBoss && bossPoolPct !== null) {
    return `Le boss t'a survécu avec ${bossPoolPct}% de son pool. Gagne 1 niveau ou améliore ton équipement avant de réessayer.`;
  }

  return 'Reviens avec 1 niveau de plus et réessaie.';
}
