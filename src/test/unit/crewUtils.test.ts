import { describe, it, expect } from 'vitest';
import {
  CREW_RULES,
  CREW_EMOTES,
  CREW_EMOTE_LIST,
} from '../../config/crewConfig';
import {
  generateInviteCode,
  isValidInviteCode,
  normalizeInviteCode,
  getContributionPercent,
  getContributionBreakdown,
  resolveCrewPoolAttack,
  isCrewInactive,
  canCrewAttack,
  resetMemberContribution,
  removeMemberFromCrew,
  calculateCrewRewards,
  createCrewPool,
} from '../../utils/crewUtils';
import type { CrewMember, CrewPool } from '../../utils/crewUtils';

const makeMember = (overrides: Partial<CrewMember> = {}): CrewMember => ({
  id: 'm1',
  name: 'Alice',
  contribution: 0,
  lastActiveAt: 1000,
  ...overrides,
});

const makePool = (overrides: Partial<CrewPool> = {}): CrewPool => ({
  bossId: 'void_titan',
  bossMaxHp: 1000,
  bossHp: 1000,
  totalKills: 0,
  lastActivityAt: 1000,
  ...overrides,
});

describe('crewConfig', () => {
  it('defines crew size limits', () => {
    expect(CREW_RULES.MIN_SIZE).toBe(3);
    expect(CREW_RULES.MAX_SIZE).toBe(8);
    expect(CREW_RULES.MIN_SIZE).toBeLessThan(CREW_RULES.MAX_SIZE);
  });

  it('defines invite code rules', () => {
    expect(CREW_RULES.INVITE_CODE_LENGTH).toBeGreaterThanOrEqual(4);
    expect(CREW_RULES.INVITE_CODE_ALPHABET.length).toBeGreaterThanOrEqual(20);
    const chars = CREW_RULES.INVITE_CODE_ALPHABET.split('');
    expect(new Set(chars).size).toBe(chars.length);
    expect(CREW_RULES.INVITE_CODE_ALPHABET).toBe(CREW_RULES.INVITE_CODE_ALPHABET.toUpperCase());
  });

  it('defines a closed emote list', () => {
    expect(CREW_EMOTE_LIST.length).toBeGreaterThan(0);
    expect(Object.values(CREW_EMOTES)).toEqual(CREW_EMOTE_LIST);
    expect(new Set(CREW_EMOTE_LIST).size).toBe(CREW_EMOTE_LIST.length);
  });

  it('defines inactivity and reward rules', () => {
    expect(CREW_RULES.INACTIVE_DAYS).toBeGreaterThan(0);
    expect(CREW_RULES.REWARD_ESSENCE_PER_KILL).toBeGreaterThan(0);
    expect(CREW_RULES.REWARD_BANNER_ID.length).toBeGreaterThan(0);
  });
});

describe('generateInviteCode', () => {
  it('generates a code with configured length', () => {
    const code = generateInviteCode(() => 0);
    expect(code).toHaveLength(CREW_RULES.INVITE_CODE_LENGTH);
  });

  it('uses only alphabet characters', () => {
    const seq = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.99];
    let i = 0;
    const rng = () => seq[i++ % seq.length];
    const code = generateInviteCode(rng);
    for (const ch of code) {
      expect(CREW_RULES.INVITE_CODE_ALPHABET).toContain(ch);
    }
  });

  it('is deterministic with same rng', () => {
    const makeRng = () => {
      let n = 0;
      return () => {
        n = (n + 0.13) % 1;
        return n;
      };
    };
    expect(generateInviteCode(makeRng())).toBe(generateInviteCode(makeRng()));
  });
});

describe('isValidInviteCode / normalizeInviteCode', () => {
  it('accepts a valid code', () => {
    const code = generateInviteCode(() => 0.42);
    expect(isValidInviteCode(code)).toBe(true);
  });

  it('normalizes to uppercase and trims', () => {
    const code = generateInviteCode(() => 0.42);
    expect(normalizeInviteCode(`  ${code.toLowerCase()}  `)).toBe(code);
  });

  it('rejects wrong length', () => {
    expect(isValidInviteCode('AB')).toBe(false);
    expect(isValidInviteCode('A'.repeat(CREW_RULES.INVITE_CODE_LENGTH + 1))).toBe(false);
  });

  it('rejects characters outside alphabet', () => {
    const bad = '0'.repeat(CREW_RULES.INVITE_CODE_LENGTH);
    expect(isValidInviteCode(bad)).toBe(false);
  });

  it('rejects empty and non-string-like values', () => {
    expect(isValidInviteCode('')).toBe(false);
    expect(isValidInviteCode('   ')).toBe(false);
  });
});

describe('getContributionPercent', () => {
  it('returns 0 when total contribution is 0', () => {
    const members = [makeMember({ id: 'a', contribution: 0 }), makeMember({ id: 'b', contribution: 0 })];
    expect(getContributionPercent(0, members)).toBe(0);
  });

  it('returns 100 for sole contributor', () => {
    const members = [makeMember({ id: 'a', contribution: 500 })];
    expect(getContributionPercent(500, members)).toBe(100);
  });

  it('splits proportionally', () => {
    const members = [
      makeMember({ id: 'a', contribution: 100 }),
      makeMember({ id: 'b', contribution: 300 }),
    ];
    expect(getContributionPercent(100, members)).toBe(25);
    expect(getContributionPercent(300, members)).toBe(75);
  });

  it('handles rounding safely', () => {
    const members = [
      makeMember({ id: 'a', contribution: 1 }),
      makeMember({ id: 'b', contribution: 2 }),
    ];
    const p = getContributionPercent(1, members);
    expect(p).toBeGreaterThan(33);
    expect(p).toBeLessThan(34);
  });
});

describe('getContributionBreakdown', () => {
  it('returns percent per member', () => {
    const members = [
      makeMember({ id: 'a', contribution: 50 }),
      makeMember({ id: 'b', contribution: 150 }),
    ];
    const breakdown = getContributionBreakdown(members);
    expect(breakdown).toEqual([
      { memberId: 'a', percent: 25 },
      { memberId: 'b', percent: 75 },
    ]);
  });

  it('returns zero percents for empty contributions', () => {
    const members = [makeMember({ id: 'a', contribution: 0 })];
    expect(getContributionBreakdown(members)).toEqual([{ memberId: 'a', percent: 0 }]);
  });
});

describe('resolveCrewPoolAttack', () => {
  it('reduces pool hp cumulatively without refilling', () => {
    const pool = makePool({ bossHp: 1000, bossMaxHp: 1000 });
    const result = resolveCrewPoolAttack(pool, 200, 2000);
    expect(result.killed).toBe(false);
    expect(result.damageDealt).toBe(200);
    expect(result.pool.bossHp).toBe(800);
    expect(result.pool.bossMaxHp).toBe(1000);
    expect(result.pool.lastActivityAt).toBe(2000);
  });

  it('keeps damage cumulative across multiple attacks', () => {
    const pool = makePool({ bossHp: 1000, bossMaxHp: 1000 });
    const first = resolveCrewPoolAttack(pool, 300, 2000);
    const second = resolveCrewPoolAttack(first.pool, 250, 3000);
    expect(second.pool.bossHp).toBe(450);
    expect(second.killed).toBe(false);
  });

  it('caps damage to remaining hp and marks kill', () => {
    const pool = makePool({ bossHp: 100, bossMaxHp: 1000, totalKills: 2 });
    const result = resolveCrewPoolAttack(pool, 999, 5000);
    expect(result.killed).toBe(true);
    expect(result.damageDealt).toBe(100);
    expect(result.pool.bossHp).toBe(0);
    expect(result.pool.totalKills).toBe(3);
    expect(result.pool.lastKillAt).toBe(5000);
  });

  it('does not go below zero', () => {
    const pool = makePool({ bossHp: 0, bossMaxHp: 1000 });
    const result = resolveCrewPoolAttack(pool, 50, 5000);
    expect(result.killed).toBe(false);
    expect(result.damageDealt).toBe(0);
    expect(result.pool.bossHp).toBe(0);
  });

  it('ignores negative damage', () => {
    const pool = makePool({ bossHp: 500, bossMaxHp: 1000 });
    const result = resolveCrewPoolAttack(pool, -50, 2000);
    expect(result.damageDealt).toBe(0);
    expect(result.pool.bossHp).toBe(500);
  });
});

describe('anti-ghost / inactivity', () => {
  it('marks crew inactive after configured days', () => {
    const now = CREW_RULES.INACTIVE_DAYS * 24 * 60 * 60 * 1000 + 10_000;
    expect(isCrewInactive(0, now)).toBe(true);
  });

  it('keeps crew active within window', () => {
    const now = CREW_RULES.INACTIVE_DAYS * 24 * 60 * 60 * 1000 - 10_000;
    expect(isCrewInactive(0, now)).toBe(false);
  });

  it('freezes pool attacks when inactive', () => {
    const now = 1000 + CREW_RULES.INACTIVE_DAYS * 24 * 60 * 60 * 1000 + 1;
    const pool = makePool({ lastActivityAt: 1000, bossHp: 800 });
    expect(canCrewAttack(pool, now)).toBe(false);
  });

  it('allows attacks when active', () => {
    const now = 2000;
    const pool = makePool({ lastActivityAt: 1000, bossHp: 800 });
    expect(canCrewAttack(pool, now)).toBe(true);
  });

  it('does not allow attack on empty pool', () => {
    const pool = makePool({ bossHp: 0, lastActivityAt: 1000 });
    expect(canCrewAttack(pool, 1500)).toBe(false);
  });
});

describe('resetMemberContribution / removeMemberFromCrew', () => {
  it('resets contribution to zero', () => {
    const member = makeMember({ id: 'a', contribution: 999 });
    const reset = resetMemberContribution(member);
    expect(reset.contribution).toBe(0);
    expect(reset.id).toBe('a');
    expect(member.contribution).toBe(999);
  });

  it('removes member and resets their contribution state from list', () => {
    const members = [
      makeMember({ id: 'a', contribution: 100 }),
      makeMember({ id: 'b', contribution: 200 }),
      makeMember({ id: 'c', contribution: 300 }),
    ];
    const next = removeMemberFromCrew(members, 'b');
    expect(next.map((m) => m.id)).toEqual(['a', 'c']);
    expect(next.find((m) => m.id === 'b')).toBeUndefined();
    expect(members).toHaveLength(3);
  });

  it('returns same-shape list when member missing', () => {
    const members = [makeMember({ id: 'a' })];
    expect(removeMemberFromCrew(members, 'zzz')).toEqual(members);
  });
});

describe('calculateCrewRewards', () => {
  it('returns shared essence and banner', () => {
    const pool = makePool({ totalKills: 1, bossMaxHp: 1000 });
    const members = [makeMember({ id: 'a' }), makeMember({ id: 'b' }), makeMember({ id: 'c' })];
    const reward = calculateCrewRewards(pool, members);
    expect(reward.totalEssence).toBe(CREW_RULES.REWARD_ESSENCE_PER_KILL);
    expect(reward.essencePerMember).toBe(Math.floor(CREW_RULES.REWARD_ESSENCE_PER_KILL / 3));
    expect(reward.bannerId).toBe(CREW_RULES.REWARD_BANNER_ID);
  });

  it('handles empty member list safely', () => {
    const reward = calculateCrewRewards(makePool(), []);
    expect(reward.essencePerMember).toBe(0);
    expect(reward.totalEssence).toBe(CREW_RULES.REWARD_ESSENCE_PER_KILL);
  });

  it('includes contribution breakdown for reward context', () => {
    const members = [
      makeMember({ id: 'a', contribution: 100 }),
      makeMember({ id: 'b', contribution: 100 }),
    ];
    const reward = calculateCrewRewards(makePool(), members);
    expect(reward.perMember).toHaveLength(2);
    expect(reward.perMember[0]).toMatchObject({ memberId: 'a' });
  });
});

describe('createCrewPool', () => {
  it('creates a fresh pool', () => {
    const pool = createCrewPool('void_titan', 5000, 1234);
    expect(pool).toEqual({
      bossId: 'void_titan',
      bossMaxHp: 5000,
      bossHp: 5000,
      totalKills: 0,
      lastActivityAt: 1234,
    });
  });
});
