import { describe, it, expect } from 'vitest';
import { Character } from '../../types/Character';
import { PixelItemAsset } from '../../types/Item';
import {
  DUAL_XP_RULES,
  computeDualXp,
  formatXpCompact,
  getActiveWinStreak,
  getActiveXp,
  getElementalHarmony,
  getPassiveXp,
} from '../../utils/dualXpUtils';

const createCharacter = (overrides: Partial<Character> = {}): Character => ({
  seed: 'dual-seed',
  name: 'DualTester',
  gender: 'male',
  level: 12,
  experience: 2400,
  strength: 12,
  vitality: 12,
  dexterity: 12,
  luck: 12,
  intelligence: 12,
  focus: 12,
  hp: 120,
  maxHp: 120,
  wins: 8,
  losses: 2,
  fightsLeft: 5,
  lastFightReset: 0,
  ...overrides,
});

const item = (id: string, element?: PixelItemAsset['element']): PixelItemAsset => ({
  id,
  name: id,
  slot: 'weapon',
  rarity: 'rare',
  stats: {},
  pixels: [],
  requiredLevel: 1,
  element,
});

describe('dual XP utils', () => {
  describe('getActiveXp / getPassiveXp', () => {
    it('sums the XP earned in the recent direct fights', () => {
      const char = createCharacter({
        fightHistory: [
          { date: 3, opponentName: 'A', won: true, xpGained: 120 },
          { date: 2, opponentName: 'B', won: false, xpGained: 30 },
          { date: 1, opponentName: 'C', won: true, xpGained: 50 },
        ],
      });

      expect(getActiveXp(char)).toBe(200);
    });

    it('ignores missing or negative entries', () => {
      const char = createCharacter({
        fightHistory: [
          { date: 2, opponentName: 'A', won: true },
          { date: 1, opponentName: 'B', won: true, xpGained: -10 },
        ],
      });

      expect(getActiveXp(char)).toBe(0);
    });

    it('reads passive XP from the idle total', () => {
      expect(getPassiveXp(createCharacter({ idleTotalXp: 640 }))).toBe(640);
      expect(getPassiveXp(createCharacter())).toBe(0);
    });
  });

  describe('getActiveWinStreak', () => {
    it('counts consecutive wins from the most recent fight', () => {
      const char = createCharacter({
        fightHistory: [
          { date: 4, opponentName: 'A', won: true },
          { date: 3, opponentName: 'B', won: true },
          { date: 2, opponentName: 'C', won: false },
          { date: 1, opponentName: 'D', won: true },
        ],
      });

      expect(getActiveWinStreak(char)).toBe(2);
    });

    it('is zero after a loss or with no history', () => {
      expect(getActiveWinStreak(createCharacter())).toBe(0);
      expect(getActiveWinStreak(createCharacter({
        fightHistory: [{ date: 1, opponentName: 'A', won: false }],
      }))).toBe(0);
    });
  });

  describe('getElementalHarmony', () => {
    it('collects distinct equipped elements in canonical order', () => {
      const harmony = getElementalHarmony([
        item('a', 'fire'),
        item('b', 'water'),
        item('c', 'fire'),
      ]);

      expect(harmony.elements).toEqual(['fire', 'water']);
    });

    it('ignores items without an element', () => {
      expect(getElementalHarmony([item('a'), item('b')]).elements).toEqual([]);
    });

    it('grants one bonus step per extra element, capped', () => {
      expect(getElementalHarmony([item('a', 'fire')]).bonus).toBe(0);
      expect(getElementalHarmony([item('a', 'fire'), item('b', 'water')]).bonus).toBe(DUAL_XP_RULES.ELEMENT_HARMONY_BONUS);
      const full = getElementalHarmony([
        item('a', 'fire'), item('b', 'water'), item('c', 'wind'),
        item('d', 'earth'), item('e', 'light'), item('f', 'dark'),
      ]);
      expect(full.bonus).toBe(DUAL_XP_RULES.MAX_ELEMENT_HARMONY);
    });
  });

  describe('computeDualXp', () => {
    it('splits both XP pools into shares', () => {
      const snapshot = computeDualXp(createCharacter({
        fightHistory: [{ date: 1, opponentName: 'A', won: true, xpGained: 300 }],
        idleTotalXp: 100,
      }));

      expect(snapshot.activeXp).toBe(300);
      expect(snapshot.passiveXp).toBe(100);
      expect(snapshot.activeShare).toBeCloseTo(0.75, 5);
      expect(snapshot.passiveShare).toBeCloseTo(0.25, 5);
      expect(snapshot.passiveRatio).toBeCloseTo(1 / 3, 5);
      expect(snapshot.passiveAllowed).toBe(true);
    });

    it('flags passive XP when it exceeds twice the active XP', () => {
      const snapshot = computeDualXp(createCharacter({
        fightHistory: [{ date: 1, opponentName: 'A', won: true, xpGained: 100 }],
        idleTotalXp: 250,
      }));

      expect(snapshot.passiveRatio).toBeCloseTo(2.5, 5);
      expect(snapshot.passiveAllowed).toBe(false);
    });

    it('flags passive XP with no active contribution at all', () => {
      const snapshot = computeDualXp(createCharacter({ idleTotalXp: 400 }));

      expect(snapshot.passiveRatio).toBeNull();
      expect(snapshot.passiveAllowed).toBe(false);
    });

    it('stays neutral when both pools are empty', () => {
      const snapshot = computeDualXp(createCharacter());

      expect(snapshot.activeXp).toBe(0);
      expect(snapshot.passiveXp).toBe(0);
      expect(snapshot.activeShare).toBe(0);
      expect(snapshot.passiveShare).toBe(0);
      expect(snapshot.passiveAllowed).toBe(true);
      expect(snapshot.tier).toBe('locked');
      expect(snapshot.synergyMultiplier).toBe(1);
    });

    it('rewards a balanced flow with the combo synergy', () => {
      const balanced = computeDualXp(createCharacter({
        fightHistory: [{ date: 1, opponentName: 'A', won: true, xpGained: 100 }],
        idleTotalXp: 100,
      }));

      expect(balanced.comboBonus).toBeCloseTo(DUAL_XP_RULES.SYNERGY_BONUS, 5);
      expect(balanced.tier).toBe('building');
    });

    it('gives no combo when a single XP type feeds', () => {
      const snapshot = computeDualXp(createCharacter({
        fightHistory: [{ date: 1, opponentName: 'A', won: true, xpGained: 100 }],
      }));

      expect(snapshot.comboBonus).toBe(0);
    });

    it('adds the elemental harmony to the synergy multiplier', () => {
      const snapshot = computeDualXp(
        createCharacter({
          fightHistory: [{ date: 1, opponentName: 'A', won: true, xpGained: 100 }],
          idleTotalXp: 100,
        }),
        [item('a', 'fire'), item('b', 'water')],
      );

      expect(snapshot.harmony.elements).toEqual(['fire', 'water']);
      expect(snapshot.synergyMultiplier).toBeCloseTo(1 + DUAL_XP_RULES.SYNERGY_BONUS + DUAL_XP_RULES.ELEMENT_HARMONY_BONUS, 5);
      expect(snapshot.tier).toBe('harmonized');
    });

    it('grows the streak multiplier with consecutive active wins, capped', () => {
      const threeWins = computeDualXp(createCharacter({
        fightHistory: [
          { date: 3, opponentName: 'A', won: true },
          { date: 2, opponentName: 'B', won: true },
          { date: 1, opponentName: 'C', won: true },
        ],
      }));
      expect(threeWins.activeStreak).toBe(3);
      expect(threeWins.streakMultiplier).toBeCloseTo(1 + 3 * DUAL_XP_RULES.STREAK_STEP, 5);

      const manyWins = computeDualXp(createCharacter({
        fightHistory: Array.from({ length: 20 }, (_, i) => ({
          date: i + 1,
          opponentName: `B${i}`,
          won: true,
        })),
      }));
      expect(manyWins.streakMultiplier).toBeCloseTo(1 + DUAL_XP_RULES.MAX_STREAK_STEPS * DUAL_XP_RULES.STREAK_STEP, 5);
    });

    it('exposes the idle streak for the passive indicator', () => {
      const snapshot = computeDualXp(createCharacter({ idleStreak: 7 }));
      expect(snapshot.idleStreak).toBe(7);
    });
  });

  describe('formatXpCompact', () => {
    it('keeps small values readable', () => {
      expect(formatXpCompact(0)).toBe('0');
      expect(formatXpCompact(42)).toBe('42');
      expect(formatXpCompact(999)).toBe('999');
    });

    it('abbreviates thousands and millions', () => {
      expect(formatXpCompact(1234)).toBe('1.2K');
      expect(formatXpCompact(12345)).toBe('12.3K');
      expect(formatXpCompact(1_500_000)).toBe('1.5M');
    });
  });
});
