import { CREW_RULES } from '../config/crewConfig';

export interface CrewMember {
  id: string;
  name: string;
  contribution: number;
  lastActiveAt: number;
}

export interface CrewPool {
  bossId: string;
  bossMaxHp: number;
  bossHp: number;
  totalKills: number;
  lastActivityAt: number;
  lastKillAt?: number;
}

export interface Crew {
  id: string;
  name: string;
  inviteCode: string;
  members: CrewMember[];
  pool: CrewPool;
  createdAt: number;
}

export interface CrewPoolAttackResult {
  pool: CrewPool;
  killed: boolean;
  damageDealt: number;
}

export interface CrewReward {
  totalEssence: number;
  essencePerMember: number;
  bannerId: string;
  perMember: Array<{ memberId: string; percent: number; essence: number }>;
}

export function generateInviteCode(rng: () => number = Math.random): string {
  const alphabet = CREW_RULES.INVITE_CODE_ALPHABET;
  let code = '';
  for (let i = 0; i < CREW_RULES.INVITE_CODE_LENGTH; i += 1) {
    const raw = rng();
    const safe = Number.isFinite(raw) ? Math.min(0.999999999, Math.max(0, raw)) : 0;
    const index = Math.floor(safe * alphabet.length);
    code += alphabet[index] ?? alphabet[0];
  }
  return code;
}

export function normalizeInviteCode(code: string): string {
  return code.trim().toUpperCase();
}

export function isValidInviteCode(code: string): boolean {
  const normalized = normalizeInviteCode(code);
  if (normalized.length !== CREW_RULES.INVITE_CODE_LENGTH) return false;
  for (const ch of normalized) {
    if (!CREW_RULES.INVITE_CODE_ALPHABET.includes(ch)) return false;
  }
  return true;
}

function totalContribution(members: CrewMember[]): number {
  return members.reduce((sum, member) => sum + Math.max(0, member.contribution), 0);
}

export function getContributionPercent(memberContribution: number, members: CrewMember[]): number {
  const total = totalContribution(members);
  if (total <= 0) return 0;
  return (Math.max(0, memberContribution) / total) * 100;
}

export function getContributionBreakdown(members: CrewMember[]): Array<{ memberId: string; percent: number }> {
  return members.map((member) => ({
    memberId: member.id,
    percent: getContributionPercent(member.contribution, members),
  }));
}

export function createCrewPool(bossId: string, bossMaxHp: number, now = Date.now()): CrewPool {
  const safeMaxHp = Math.max(1, Math.round(bossMaxHp));
  return {
    bossId,
    bossMaxHp: safeMaxHp,
    bossHp: safeMaxHp,
    totalKills: 0,
    lastActivityAt: now,
  };
}

export function resolveCrewPoolAttack(pool: CrewPool, damage: number, now = Date.now()): CrewPoolAttackResult {
  const safeDamage = Math.max(0, Math.floor(damage));
  const remaining = Math.max(0, pool.bossHp);
  const damageDealt = Math.min(remaining, safeDamage);
  const nextHp = remaining - damageDealt;
  const killed = remaining > 0 && nextHp === 0;

  const nextPool: CrewPool = {
    ...pool,
    bossHp: nextHp,
    lastActivityAt: now,
    totalKills: pool.totalKills + (killed ? 1 : 0),
    lastKillAt: killed ? now : pool.lastKillAt,
  };

  return {
    pool: nextPool,
    killed,
    damageDealt,
  };
}

export function isCrewInactive(lastActivityAt: number, now = Date.now()): boolean {
  const inactiveMs = CREW_RULES.INACTIVE_DAYS * 24 * 60 * 60 * 1000;
  return now - lastActivityAt >= inactiveMs;
}

export function canCrewAttack(pool: CrewPool, now = Date.now()): boolean {
  if (pool.bossHp <= 0) return false;
  return !isCrewInactive(pool.lastActivityAt, now);
}

export function resetMemberContribution(member: CrewMember): CrewMember {
  return {
    ...member,
    contribution: 0,
  };
}

export function removeMemberFromCrew(members: CrewMember[], memberId: string): CrewMember[] {
  const index = members.findIndex((member) => member.id === memberId);
  if (index === -1) return members;
  return members.filter((member) => member.id !== memberId);
}

export function calculateCrewRewards(pool: CrewPool, members: CrewMember[]): CrewReward {
  const totalEssence = pool.bossMaxHp > 0 ? CREW_RULES.REWARD_ESSENCE_PER_KILL : 0;
  const memberCount = members.length;
  const essencePerMember = memberCount > 0 ? Math.floor(totalEssence / memberCount) : 0;
  const perMember = members.map((member) => ({
    memberId: member.id,
    percent: getContributionPercent(member.contribution, members),
    essence: essencePerMember,
  }));

  return {
    totalEssence,
    essencePerMember,
    bannerId: CREW_RULES.REWARD_BANNER_ID,
    perMember,
  };
}
