import { GAME_RULES } from '../config/gameRules';
import { getRule } from '../config/remoteConfig';
import { getRebirthXpMultiplier } from '../data/rebirth';
import { Character } from '../types/Character';
import { getHpForVitality } from './statUtils';

// Configuration constants derived from central rules
const BASE_XP = 120;
const EXPONENT = 1.65;
const EARLY_SHIFT = 0;
const MAX_LEVEL = 99;
const LOSS_DIFF_BONUS_CAP = 0.15;
const DIFF_BONUS_FLOOR = -0.5;
const ACTIVE_XP_SYNERGY_DIVISOR = 200_000;
const ACTIVE_XP_SYNERGY_MAX_BONUS = 0.5;

export type ActiveXpSource = 'pvp' | 'pve' | 'boss';
export type ActiveXpCharacter = Character & { activeXp?: number };

export interface ActiveXpGainResult {
    updatedCharacter: ActiveXpCharacter;
    activeXpGained: number;
    totalActiveXp: number;
    source: ActiveXpSource;
}

export interface GainActiveXpResult {
    updatedCharacter: ActiveXpCharacter;
    leveledUp: boolean;
    levelsGained: number;
    newLevel: number;
    activeXpGained: number;
    totalActiveXp: number;
    source: ActiveXpSource;
}

export interface GainIdleXpResult {
    updatedCharacter: ActiveXpCharacter;
    leveledUp: boolean;
    levelsGained: number;
    newLevel: number;
    baseXp: number;
    xpGained: number;
    synergyBonus: number;
    efficiencyMultiplier: number;
}

export interface XpAccounting {
    activeXp: number;
    idleXp: number;
    totalXp: number;
    activeShare: number;
    idleShare: number;
    synergyBonus: number;
    efficiencyMultiplier: number;
}

function sanitizeXpValue(value: number): number {
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

export function getActiveXp(character: ActiveXpCharacter): number {
    const raw = character as unknown as Record<string, unknown>;
    const value = typeof raw.activeXp === 'number'
        ? raw.activeXp
        : typeof raw.active_xp === 'number'
            ? raw.active_xp
            : 0;
    return sanitizeXpValue(value);
}

export function getActiveXpSynergyBonus(activeXp: number): number {
    return Math.min(sanitizeXpValue(activeXp) / ACTIVE_XP_SYNERGY_DIVISOR, ACTIVE_XP_SYNERGY_MAX_BONUS);
}

export function getActiveXpEfficiencyMultiplier(activeXp: number): number {
    return 1 + getActiveXpSynergyBonus(activeXp);
}

/**
 * Calculate the total XP required to reach a specific level.
 */
export function getTotalXpForLevel(level: number): number {
    if (level <= 1) return 0;

    let totalXp = 0;
    for (let i = 1; i < level; i++) {
        totalXp += getXpRequiredForNextLevel(i);
    }
    return Math.floor(totalXp);
}

/**
 * Calculate the XP required to go from current level to next level.
 */
export function getXpRequiredForNextLevel(level: number): number {
    if (level >= MAX_LEVEL) return Infinity;
    const shifted = Math.max(1, level - EARLY_SHIFT);
    return Math.floor(BASE_XP * Math.pow(shifted, EXPONENT));
}

/**
 * Calculate current XP progress for display.
 */
export function getXpProgress(character: Character) {
    const { level, experience } = character;

    if (level >= MAX_LEVEL) {
        return {
            currentXpInLevel: experience,
            xpForNextLevel: 0,
            percentage: 100,
            isMaxLevel: true,
        };
    }

    const totalXpForCurrentLevel = getTotalXpForLevel(level);
    const xpForNextLevel = getXpRequiredForNextLevel(level);
    const currentXpInLevel = experience - totalXpForCurrentLevel;
    const percentage = Math.min(100, (currentXpInLevel / xpForNextLevel) * 100);

    return {
        currentXpInLevel: Math.max(0, currentXpInLevel),
        xpForNextLevel,
        percentage,
        isMaxLevel: false,
    };
}

/**
 * Calculate XP gained from a fight using centralized rules.
 * Combines player-level scaling, opponent level difference bonus, and small random variance.
 *
 * PvP wins (opponentLevel known) are intentionally more generous: beating a
 * real opponent is a meaningful achievement, and the reward scales strongly
 * with the opponent's level so high-risk fights feel worth it.
 */
export function calculateFightXp(
    won: boolean,
    playerLevel: number,
    opponentLevel?: number
): number {
    const baseXp = won
        ? getRule('COMBAT.XP_WIN', GAME_RULES.COMBAT.XP_WIN)
        : getRule('COMBAT.XP_LOSS', GAME_RULES.COMBAT.XP_LOSS);

    const levelScaling = 1 + (playerLevel - 1) * 0.06;

    // Opponent level difference bonus (capped to prevent exploitation).
    // PvP wins scale harder with opponent level: taking down a stronger foe is
    // a real accomplishment and should pay accordingly.
    let diffBonus = 0;
    if (opponentLevel !== undefined) {
        const coeff = won ? 0.18 : 0.1;
        diffBonus = (opponentLevel - playerLevel) * coeff;
        const diffBonusCap = won ? 1.5 : LOSS_DIFF_BONUS_CAP;
        diffBonus = Math.max(DIFF_BONUS_FLOOR, Math.min(diffBonusCap, diffBonus));
    }

    // PvP victory prestige: known-opponent wins get a flat generosity boost on
    // top of the level-diff scaling. No-opponent calls (idle/legacy) keep the
    // historical baseline.
    const pvpPrestige = won && opponentLevel !== undefined ? 1.2 : 1;

    // Small random variance (+/- 10%)
    const variance = 0.9 + Math.random() * 0.2;

    return Math.floor(baseXp * (levelScaling + diffBonus) * pvpPrestige * variance);
}

/**
 * Process XP gain and level up logic.
 */
export function gainXp(character: Character, xpGained: number): {
    updatedCharacter: Character;
    leveledUp: boolean;
    levelsGained: number;
    newLevel: number;
} {
    let { level, experience } = character;
    const startingLevel = level;

    // Add medal/achievement XP bonus (from permanent medal rewards like "Veteran")
    const medalBonus = character.medalXpBonus ?? 0;
    // Soul Embers multiply the whole gain once (PvP, boss and idle all funnel here)
    const rebirthMultiplier = getRebirthXpMultiplier(character.soulEmbers ?? 0);
    experience += Math.floor((xpGained + medalBonus) * rebirthMultiplier);

    // Check for level ups
    while (level < MAX_LEVEL) {
        const xpNeeded = getTotalXpForLevel(level + 1);
        if (experience >= xpNeeded) {
            level++;
        } else {
            break;
        }
    }

    const levelsGained = level - startingLevel;

    // Recalculate maxHp from canonical formula to ensure consistency
    // after level-ups, avoiding compounding errors from additive approach.
    const newMaxHp = levelsGained > 0
        ? getHpForVitality(character.vitality || 0, level)
        : (character.maxHp || 0);
    const hpBonus = newMaxHp - (character.maxHp || 0);

    const updatedCharacter: Character = {
        ...character,
        level,
        experience,
        maxHp: newMaxHp,
        hp: Math.min((character.hp || 0) + hpBonus, newMaxHp),
    };

    return {
        updatedCharacter,
        leveledUp: levelsGained > 0,
        levelsGained,
        newLevel: level,
    };
}

/**
 * Get a formatted string showing XP progress.
 */
export function formatXpDisplay(character: Character): string {
    const progress = getXpProgress(character);

    if (progress.isMaxLevel) {
        return 'MAX LEVEL';
    }

    return `${progress.currentXpInLevel} / ${progress.xpForNextLevel} XP`;
}

/**
 * Get the max level constant.
 */
export function getMaxLevel(): number {
    return MAX_LEVEL;
}

export function applyActiveXpGain(
    character: ActiveXpCharacter,
    xpGained: number,
    source: ActiveXpSource = 'pvp',
): ActiveXpGainResult {
    const activeXpGained = sanitizeXpValue(xpGained);
    const totalActiveXp = getActiveXp(character) + activeXpGained;
    return {
        updatedCharacter: { ...character, activeXp: totalActiveXp },
        activeXpGained,
        totalActiveXp,
        source,
    };
}

export function gainActiveXp(
    character: ActiveXpCharacter,
    xpGained: number,
    source: ActiveXpSource = 'pvp',
): GainActiveXpResult {
    const progression = gainXp(character, xpGained);
    const tracked = applyActiveXpGain(progression.updatedCharacter, xpGained, source);
    return {
        ...progression,
        updatedCharacter: tracked.updatedCharacter,
        activeXpGained: tracked.activeXpGained,
        totalActiveXp: tracked.totalActiveXp,
        source,
    };
}

export function gainIdleXp(
    character: ActiveXpCharacter,
    baseXp: number,
): GainIdleXpResult {
    const base = sanitizeXpValue(baseXp);
    const synergyBonus = getActiveXpSynergyBonus(getActiveXp(character));
    const efficiencyMultiplier = 1 + synergyBonus;
    const xpGained = Math.floor(base * efficiencyMultiplier);
    const progression = gainXp(character, xpGained);
    return {
        ...progression,
        baseXp: base,
        xpGained,
        synergyBonus,
        efficiencyMultiplier,
    };
}

export function getActiveXpShare(activeXp: number, totalXp: number): number {
    const total = sanitizeXpValue(totalXp);
    if (total === 0) return 0;
    return Math.min(1, sanitizeXpValue(activeXp) / total);
}

export function getXpAccounting(
    character: ActiveXpCharacter,
    options?: { idleXp?: number; totalXp?: number },
): XpAccounting {
    const storedActiveXp = getActiveXp(character);
    const explicitIdle = options?.idleXp === undefined ? null : sanitizeXpValue(options.idleXp);
    const explicitTotal = options?.totalXp === undefined ? null : sanitizeXpValue(options.totalXp);

    let activeXp = storedActiveXp;
    let idleXp = explicitIdle ?? Math.max(0, sanitizeXpValue(character.experience) - storedActiveXp);
    const totalXp = explicitTotal ?? activeXp + idleXp;

    if (explicitTotal !== null) {
        idleXp = Math.min(idleXp, totalXp);
        activeXp = Math.max(0, totalXp - idleXp);
    }

    const synergyBonus = getActiveXpSynergyBonus(storedActiveXp);
    return {
        activeXp,
        idleXp,
        totalXp,
        activeShare: getActiveXpShare(activeXp, totalXp),
        idleShare: totalXp > 0 ? idleXp / totalXp : 0,
        synergyBonus,
        efficiencyMultiplier: 1 + synergyBonus,
    };
}

// Alias de compatibilité (synergie Active XP, PR #2064) : délèguent à la
// source unique ci-dessus (diviseur 200_000 = 2_000 XP par point de %).
export function calculateActiveXpSynergyBonus(activeXp: number): number {
    return getActiveXpSynergyBonus(activeXp);
}

export function getActiveXpSynergyMultiplier(activeXp: number): number {
    return getActiveXpEfficiencyMultiplier(activeXp);
}

export function applyActiveXpSynergyToIdleXp(idleXp: number, activeXp: number): number {
    return Math.floor(sanitizeXpValue(idleXp) * getActiveXpSynergyMultiplier(activeXp));
}
