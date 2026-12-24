import { describe, it, expect, vi, afterEach } from 'vitest';
import {
    getXpRequiredForNextLevel,
    getTotalXpForLevel,
    getXpProgress,
    gainXp,
    calculateFightXp,
    formatXpDisplay,
    getMaxLevel,
    calculateActiveXpSynergyBonus,
    getActiveXpSynergyMultiplier,
    applyActiveXpSynergyToIdleXp
} from '../../utils/xpUtils';
import { GAME_RULES } from '../../config/gameRules';
import { Character } from '../../types/Character';

// Helper to create a test character
const createTestCharacter = (
    level: number,
    experience: number,
    overrides: Partial<Character> = {}
): Character => ({
    seed: 'test-seed',
    name: 'TestFighter',
    gender: 'male',
    level,
    experience,
    strength: 10,
    vitality: 10,
    dexterity: 10,
    luck: 10,
    intelligence: 10,
    focus: 10,
    hp: 100,
    maxHp: 100,
    wins: 0,
    losses: 0,
    fightsLeft: 5,
    lastFightReset: Date.now(),
    ...overrides,
});

describe('XP Utils', () => {
    describe('getXpRequiredForNextLevel', () => {
        it('should return 120 XP for level 1 to 2', () => {
            const xp = getXpRequiredForNextLevel(1);
            expect(xp).toBe(120);
        });

        it('should increase exponentially as level increases', () => {
            const xpLevel1 = getXpRequiredForNextLevel(1);
            const xpLevel5 = getXpRequiredForNextLevel(5);
            const xpLevel10 = getXpRequiredForNextLevel(10);

            expect(xpLevel5).toBeGreaterThan(xpLevel1);
            expect(xpLevel10).toBeGreaterThan(xpLevel5);
        });

        it('should return Infinity for max level', () => {
            const maxLevel = getMaxLevel();
            const xp = getXpRequiredForNextLevel(maxLevel);
            expect(xp).toBe(Infinity);
        });
    });

    describe('getTotalXpForLevel', () => {
        it('should return 0 for level 1', () => {
            expect(getTotalXpForLevel(1)).toBe(0);
        });

        it('should return 120 for level 2', () => {
            expect(getTotalXpForLevel(2)).toBe(120);
        });

        it('should be cumulative', () => {
            const totalForLevel3 = getTotalXpForLevel(3);
            const xpLevel1 = getXpRequiredForNextLevel(1);
            const xpLevel2 = getXpRequiredForNextLevel(2);

            expect(totalForLevel3).toBe(xpLevel1 + xpLevel2);
        });
    });

    describe('getXpProgress', () => {
        it('should calculate correct progress at start of level', () => {
            const char = createTestCharacter(1, 0);
            const progress = getXpProgress(char);

            expect(progress.currentXpInLevel).toBe(0);
            expect(progress.percentage).toBe(0);
            expect(progress.isMaxLevel).toBe(false);
        });

        it('should calculate 50% progress correctly', () => {
            const xpForLevel1 = getXpRequiredForNextLevel(1);
            const char = createTestCharacter(1, xpForLevel1 / 2);
            const progress = getXpProgress(char);

            expect(progress.percentage).toBeCloseTo(50, 0);
        });

        it('should detect max level', () => {
            const maxLevel = getMaxLevel();
            const char = createTestCharacter(maxLevel, 999999);
            const progress = getXpProgress(char);

            expect(progress.isMaxLevel).toBe(true);
            expect(progress.percentage).toBe(100);
        });
    });

    describe('gainXp', () => {
        it('should add XP to character', () => {
            const char = createTestCharacter(1, 0);
            const result = gainXp(char, 50);

            expect(result.updatedCharacter.experience).toBe(50);
            expect(result.leveledUp).toBe(false);
        });

        it('should level up when reaching XP threshold', () => {
            const xpForLevel1 = getXpRequiredForNextLevel(1);
            const char = createTestCharacter(1, xpForLevel1 - 10);
            const result = gainXp(char, 20);

            expect(result.leveledUp).toBe(true);
            expect(result.newLevel).toBe(2);
            expect(result.levelsGained).toBe(1);
        });

        it('should handle multiple level ups', () => {
            const char = createTestCharacter(1, 0);
            // Give enough XP to gain multiple levels
            const xpLevel1 = getXpRequiredForNextLevel(1);
            const xpLevel2 = getXpRequiredForNextLevel(2);
            const totalXp = xpLevel1 + xpLevel2 + 100;

            const result = gainXp(char, totalXp);

            expect(result.leveledUp).toBe(true);
            expect(result.levelsGained).toBeGreaterThanOrEqual(2);
        });

        it('should not exceed max level', () => {
            const maxLevel = getMaxLevel();
            const char = createTestCharacter(maxLevel, 0);
            const result = gainXp(char, 999999);

            expect(result.updatedCharacter.level).toBe(maxLevel);
            expect(result.leveledUp).toBe(false);
        });
    });

    describe('gainXp — Soul Embers multiplier', () => {
        it('multiplies PvP, boss and idle gains by 10% per Ember', () => {
            const char = () => createTestCharacter(1, 0, { soulEmbers: 5 });

            expect(gainXp(char(), 100).updatedCharacter.experience).toBe(150);
            expect(gainXp(char(), 200).updatedCharacter.experience).toBe(300);
            expect(gainXp(char(), 40).updatedCharacter.experience).toBe(60);
        });

        it('caps the multiplier at 3x however many Embers are held', () => {
            const huge = gainXp(createTestCharacter(1, 0, { soulEmbers: 10_000 }), 100);
            const capped = gainXp(createTestCharacter(1, 0, { soulEmbers: 20 }), 100);

            expect(huge.updatedCharacter.experience).toBe(300);
            expect(capped.updatedCharacter.experience).toBe(300);
        });

        it('keeps the historical gain when soulEmbers is absent, NaN or negative', () => {
            const gains = [
                gainXp(createTestCharacter(1, 0), 50),
                gainXp(createTestCharacter(1, 0, { soulEmbers: Number.NaN }), 50),
                gainXp(createTestCharacter(1, 0, { soulEmbers: -5 }), 50),
            ];

            for (const gain of gains) {
                expect(gain.updatedCharacter.experience).toBe(50);
            }
        });

        it('applies the multiplier once to the medal bonus, not twice', () => {
            const result = gainXp(
                createTestCharacter(1, 0, { soulEmbers: 1, medalXpBonus: 20 }),
                100
            );

            expect(result.updatedCharacter.experience).toBe(132);
        });

        it('levels up faster after rebirth', () => {
            const xpNeeded = getXpRequiredForNextLevel(1);
            const mortal = gainXp(createTestCharacter(1, xpNeeded - 60), 50);
            const reborn = gainXp(createTestCharacter(1, xpNeeded - 60, { soulEmbers: 2 }), 50);

            expect(mortal.leveledUp).toBe(false);
            expect(reborn.leveledUp).toBe(true);
        });

        it('keeps the level curve unchanged', () => {
            expect(getXpRequiredForNextLevel(1)).toBe(120);
        });
    });

    describe('calculateFightXp', () => {
        it('should return positive XP', () => {
            const xp = calculateFightXp(true, 1);
            expect(xp).toBeGreaterThan(0);
        });

        it('should give more XP for winning', () => {
            // Run multiple times to account for randomness
            let totalWin = 0;
            let totalLose = 0;

            for (let i = 0; i < 100; i++) {
                totalWin += calculateFightXp(true, 1);
                totalLose += calculateFightXp(false, 1);
            }

            expect(totalWin / 100).toBeGreaterThan(totalLose / 100);
        });

        it('should scale with player level', () => {
            // Average over multiple runs
            let avgLevel1 = 0;
            let avgLevel10 = 0;

            for (let i = 0; i < 100; i++) {
                avgLevel1 += calculateFightXp(true, 1);
                avgLevel10 += calculateFightXp(true, 10);
            }

            expect(avgLevel10 / 100).toBeGreaterThan(avgLevel1 / 100);
        });
    });

    describe('XP tuning — WIN rewards', () => {
        it('XP_WIN should be 90', () => {
            expect(GAME_RULES.COMBAT.XP_WIN).toBe(90);
        });

        it('should yield ~90 XP average per win at level 1', () => {
            let total = 0;
            const trials = 200;
            for (let i = 0; i < trials; i++) {
                total += calculateFightXp(true, 1);
            }
            const avg = total / trials;
            // With base 90 + variance ±10%: range [81, 99]
            expect(avg).toBeGreaterThan(76);
            expect(avg).toBeLessThan(104);
        });

        it('should require ~4 daily runs to reach level 2 with 46.7% win rate', () => {
            // Simulate a full daily run (5 fights) with realistic win rate
            const winsPerRun = Math.round(5 * 0.467); // ~2 wins
            const lossesPerRun = 5 - winsPerRun;       // ~3 losses
            const runs = 4;

            let totalXp = 0;
            // Simulate multiple runs for statistical stability
            const simulations = 100;
            for (let sim = 0; sim < simulations; sim++) {
                let xp = 0;
                for (let r = 0; r < runs; r++) {
                    for (let w = 0; w < winsPerRun; w++) {
                        xp += calculateFightXp(true, 1);
                    }
                    for (let l = 0; l < lossesPerRun; l++) {
                        xp += calculateFightXp(false, 1);
                    }
                }
                totalXp += xp;
            }
            const avgXp = totalXp / simulations;

            // XP needed for level 2 = 120 (5.5.2: no early shift, steeper start)
            const xpNeededForLevel2 = getTotalXpForLevel(2);
            expect(xpNeededForLevel2).toBe(120);

            // A day of runs reaches level 3 comfortably...
            expect(avgXp).toBeGreaterThanOrEqual(getTotalXpForLevel(3));
            // ...but NOT level 5 (~2436 XP) — pacing fix for per-kill FX spam
            expect(avgXp).toBeLessThan(getTotalXpForLevel(5));
        });
    });

    describe('XP tuning — Loss rewards', () => {
        it('XP_LOSS should be 30', () => {
            expect(GAME_RULES.COMBAT.XP_LOSS).toBe(30);
        });

        it('should yield ~30 XP average per loss at level 1', () => {
            let total = 0;
            const trials = 200;
            for (let i = 0; i < trials; i++) {
                total += calculateFightXp(false, 1);
            }
            const avg = total / trials;
            // With base 30 + variance ±10%: range [27, 33]
            expect(avg).toBeGreaterThan(24);
            expect(avg).toBeLessThan(36);
        });

        it('should make loss XP feel meaningful — at least 30% of win XP', () => {
            // XP_LOSS=30 should be 33% of XP_WIN=90 (ratio 3:1)
            expect(GAME_RULES.COMBAT.XP_LOSS / GAME_RULES.COMBAT.XP_WIN).toBeGreaterThanOrEqual(0.30);
        });
    });

    describe('XP tuning — asymmetrical opponent bonus', () => {
        afterEach(() => {
            vi.restoreAllMocks();
        });

        const fixVariance = () => {
            vi.spyOn(Math, 'random').mockReturnValue(0.5);
        };

        it('caps win level-diff bonus for much stronger opponents (generous PvP cap)', () => {
            fixVariance();
            // levelScaling 1.54 + diff cap 1.5, * 1.2 PvP prestige * 1.0 variance
            expect(calculateFightXp(true, 10, 99)).toBe(328);
        });

        it('caps the loss bonus at +15% against a much stronger opponent', () => {
            fixVariance();
            expect(calculateFightXp(false, 10, 99)).toBe(50);
        });

        it('saturates the loss bonus above +1.5 level gap', () => {
            fixVariance();
            const atTwoLevels = calculateFightXp(false, 10, 12);
            const atTwentyLevels = calculateFightXp(false, 10, 30);

            expect(atTwoLevels).toBe(50);
            expect(atTwentyLevels).toBe(50);
        });

        it('keeps the -50% penalty on losses against a much weaker opponent', () => {
            fixVariance();
            expect(calculateFightXp(false, 10, 1)).toBe(31);
        });

        it('keeps a generous win/loss ratio at equal levels', () => {
            fixVariance();
            const winXp = calculateFightXp(true, 10, 10);
            const lossXp = calculateFightXp(false, 10, 10);

            expect(winXp / lossXp).toBeGreaterThanOrEqual(3.4);
            expect(winXp / lossXp).toBeLessThanOrEqual(3.8);
        });

        it('keeps the win/loss ratio above 2.5x when losses face stronger opponents', () => {
            fixVariance();
            const winXp = calculateFightXp(true, 10, 10);
            const lossXp = calculateFightXp(false, 10, 30);

            expect(winXp / lossXp).toBeGreaterThanOrEqual(2.5);
        });
    });

    describe('formatXpDisplay', () => {
        it('should format XP as "current / needed XP"', () => {
            const char = createTestCharacter(1, 50);
            const display = formatXpDisplay(char);

            expect(display).toContain('/');
            expect(display).toContain('XP');
        });

        it('should show MAX LEVEL for max level characters', () => {
            const maxLevel = getMaxLevel();
            const char = createTestCharacter(maxLevel, 999999);
            const display = formatXpDisplay(char);

            expect(display).toBe('MAX LEVEL');
        });
    });

    describe('XP curve progression', () => {
        it('should have a reasonable early game progression', () => {
            const xpLevel1 = getXpRequiredForNextLevel(1);
            const xpLevel5 = getXpRequiredForNextLevel(5);

            expect(xpLevel1).toBeLessThan(200);
            expect(xpLevel5).toBeLessThan(3000);
        });

        it('should have challenging late game progression', () => {
            const xpLevel50 = getXpRequiredForNextLevel(50);
            const xpLevel90 = getXpRequiredForNextLevel(90);

            expect(xpLevel50).toBeGreaterThan(10000);
            expect(xpLevel90).toBeGreaterThan(100000);
        });

        it('should require 2 wins for level 2 (not instant)', () => {
            const xpNeeded = getXpRequiredForNextLevel(1);
            const winXp = calculateFightXp(true, 1);
            const fights = Math.ceil(xpNeeded / winXp);
            expect(fights).toBe(2);
        });

        it('should require 60+ wins per level at level 20 (mid-game grind)', () => {
            const xpNeeded = getXpRequiredForNextLevel(20);
            const winXp = calculateFightXp(true, 20);
            const fights = Math.ceil(xpNeeded / winXp);
            expect(fights).toBeGreaterThanOrEqual(60);
        });

        it('should keep level 50 requirement < 250 fights per level', () => {
            const xpNeeded = getXpRequiredForNextLevel(50);
            const winXp = calculateFightXp(true, 50);
            const fights = Math.ceil(xpNeeded / winXp);
            expect(fights).toBeLessThan(250);
        });
    });

    describe('Active XP synergy', () => {
        it('should expose a +50% cap at 100k active XP', () => {
            expect(GAME_RULES.ACTIVE_XP_SYNERGY.MAX_BONUS).toBe(0.5);
            expect(GAME_RULES.ACTIVE_XP_SYNERGY.XP_PER_1_PERCENT).toBe(2000);
        });

        it('should grant no bonus without active XP', () => {
            expect(calculateActiveXpSynergyBonus(0)).toBe(0);
            expect(getActiveXpSynergyMultiplier(0)).toBe(1);
        });

        it('should grant +1% per 2000 active XP', () => {
            expect(calculateActiveXpSynergyBonus(2000)).toBeCloseTo(0.01);
            expect(getActiveXpSynergyMultiplier(2000)).toBeCloseTo(1.01);
        });

        it('should grant +25% at 50,000 active XP', () => {
            expect(calculateActiveXpSynergyBonus(50000)).toBeCloseTo(0.25);
            expect(getActiveXpSynergyMultiplier(50000)).toBeCloseTo(1.25);
        });

        it('should cap bonus at +50% even beyond 100,000 active XP', () => {
            expect(calculateActiveXpSynergyBonus(100000)).toBe(0.5);
            expect(calculateActiveXpSynergyBonus(250000)).toBe(0.5);
            expect(getActiveXpSynergyMultiplier(250000)).toBe(1.5);
        });

        it('should ignore invalid active XP values', () => {
            expect(calculateActiveXpSynergyBonus(-500)).toBe(0);
            expect(calculateActiveXpSynergyBonus(Number.NaN)).toBe(0);
            expect(calculateActiveXpSynergyBonus(Number.POSITIVE_INFINITY)).toBe(0);
        });

        it('should apply the synergy bonus to idle XP gains', () => {
            expect(applyActiveXpSynergyToIdleXp(1000, 0)).toBe(1000);
            expect(applyActiveXpSynergyToIdleXp(1000, 50000)).toBe(1250);
            expect(applyActiveXpSynergyToIdleXp(1000, 100000)).toBe(1500);
            expect(applyActiveXpSynergyToIdleXp(1000, 250000)).toBe(1500);
        });

        it('should floor idle XP gains and ignore invalid values', () => {
            expect(applyActiveXpSynergyToIdleXp(1000.5, 50000)).toBe(1250);
            expect(applyActiveXpSynergyToIdleXp(0, 50000)).toBe(0);
            expect(applyActiveXpSynergyToIdleXp(-100, 50000)).toBe(0);
            expect(applyActiveXpSynergyToIdleXp(Number.NaN, 50000)).toBe(0);
            expect(applyActiveXpSynergyToIdleXp(1000, Number.NaN)).toBe(1000);
        });
    });
});
