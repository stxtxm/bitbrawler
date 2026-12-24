import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Character } from '../../types/Character';
import { coerceMonotonicProgress, loadLocalData, normalizeCharacter, saveLocalData } from '../../utils/persistenceUtils';

describe('LocalStorage Persistence', () => {
    const mockChar: Character = {
        name: 'Persistent Hero',
        gender: 'male',
        seed: 'abc',
        level: 1,
        hp: 100,
        maxHp: 100,
        strength: 10,
        vitality: 10,
        dexterity: 10,
        luck: 10,
        intelligence: 10,
        focus: 10,
        experience: 0,
        wins: 0,
        losses: 0,
        fightsLeft: 5,
        lastFightReset: 123456789
    };

    beforeEach(() => {
        localStorage.clear();
        vi.restoreAllMocks();
    });

    it('should save and load character from localStorage', () => {
        localStorage.setItem('bitbrawler_active_char', JSON.stringify(mockChar));

        const saved = localStorage.getItem('bitbrawler_active_char');
        expect(saved).toBeDefined();

        const parsed = JSON.parse(saved!);
        expect(parsed.name).toBe('Persistent Hero');
        expect(parsed.strength).toBe(10);
    });

    it('should handle corrupted storage gracefully', () => {
        localStorage.setItem('bitbrawler_active_char', 'invalid-json');

        const getData = () => {
            try {
                return JSON.parse(localStorage.getItem('bitbrawler_active_char')!);
            } catch {
                return null;
            }
        };

        expect(getData()).toBeNull();
    });
});

describe('normalizeCharacter', () => {
    it('defaults equippedItems to empty slots when missing', () => {
        const result = normalizeCharacter({} as Character);
        expect(result.equippedItems).toEqual({ weapon: null, armor: null, accessory: null });
    });

    it('preserves existing equippedItems', () => {
        const result = normalizeCharacter({ equippedItems: { weapon: 'rusty_sword', armor: null, accessory: 'mana_ring' } } as Character);
        expect(result.equippedItems).toEqual({ weapon: 'rusty_sword', armor: null, accessory: 'mana_ring' });
    });

    it('defaults inventory and other fields', () => {
        const result = normalizeCharacter({} as Character);
        expect(result.inventory).toEqual([]);
        expect(result.focus).toBe(10);
        expect(result.autoMode).toBe(false);
        expect(result.statPoints).toBe(0);
    });

    it('defaults companion to undefined when absent', () => {
        const result = normalizeCharacter({} as Character);
        expect(result.companion).toBeUndefined();
    });

    it('normalizes null or empty companion to undefined', () => {
        const nullResult = normalizeCharacter({ companion: null } as unknown as Character);
        const emptyResult = normalizeCharacter({ companion: {} } as Character);
        expect(nullResult.companion).toBeUndefined();
        expect(emptyResult.companion).toBeUndefined();
    });

    it('normalizes partial companion with defaults', () => {
        const result = normalizeCharacter({
            companion: { id: 'slime', xp: 12 }
        } as Character);
        expect(result.companion).toEqual({
            id: 'slime',
            xp: 12,
            level: 1,
            journal: [],
            pity: 0
        });
    });

    it('normalizes legacy companion fields and filters invalid journal entries', () => {
        const result = normalizeCharacter({
            companion: {
                id: 123,
                xp: undefined,
                level: 0,
                pity: undefined,
                journal: [
                    { day: '2026-12-03', kind: 'return', text: 'Back' },
                    { day: 1, kind: 'unknown', text: 'bad' },
                    null
                ]
            }
        } as unknown as Character);
        expect(result.companion).toEqual({
            xp: 0,
            level: 1,
            journal: [{ day: '2026-12-03', kind: 'return', text: 'Back' }],
            pity: 0
        });
    });

    it('does not regress other fields when normalizing companion', () => {
        const result = normalizeCharacter({
            essence: 42,
            monsterKills: { slime: 3 },
            idleTotalKills: 10,
            idleTotalXp: 99,
            idleStreak: 2,
            idleMaxStreak: 5,
            companion: { id: 'wolf', level: 2 }
        } as unknown as Character);
        expect(result.essence).toBe(42);
        expect(result.monsterKills).toEqual({ slime: 3 });
        expect(result.idleTotalKills).toBe(10);
        expect(result.idleTotalXp).toBe(99);
        expect(result.idleStreak).toBe(2);
        expect(result.idleMaxStreak).toBe(5);
        expect(result.companion?.id).toBe('wolf');
        expect(result.companion?.level).toBe(2);
    });
});

describe('build presets normalization', () => {
    const preset = {
        id: 'preset-0',
        name: 'PvP',
        equippedItems: { weapon: 'flint_knife', armor: null, accessory: null },
    };

    beforeEach(() => {
        localStorage.clear();
    });

    it('defaults buildPresets to an empty array when missing', () => {
        const result = normalizeCharacter({} as Character);
        expect(result.buildPresets).toEqual([]);
    });

    it('preserves existing build presets', () => {
        const result = normalizeCharacter({ buildPresets: [preset] } as Character);
        expect(result.buildPresets).toEqual([preset]);
    });

    it('survives a localStorage round-trip', () => {
        saveLocalData({ buildPresets: [preset] } as Character);

        const reloaded = normalizeCharacter(loadLocalData() as Character);

        expect(reloaded.buildPresets).toEqual([preset]);
    });
});

describe('activeXp normalization', () => {
    it('defaults activeXp to 0 when missing', () => {
        expect(normalizeCharacter({} as Character).activeXp).toBe(0);
    });

    it('preserves activeXp across localStorage round-trip', () => {
        saveLocalData({ activeXp: 24_000 } as Character);

        expect(normalizeCharacter(loadLocalData() as Character).activeXp).toBe(24_000);
    });

    it('never regresses activeXp when merging stale snapshots of the same character', () => {
        const current = { id: 'char-1', experience: 1000, activeXp: 50_000 };
        const stale = { id: 'char-1', experience: 500, activeXp: 10_000 };
        expect(coerceMonotonicProgress(stale, current).activeXp).toBe(50_000);

        const fresher = { id: 'char-1', experience: 1200, activeXp: 60_000 };
        expect(coerceMonotonicProgress(fresher, current).activeXp).toBe(60_000);
    });
});
