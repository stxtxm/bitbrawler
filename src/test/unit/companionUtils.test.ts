import { describe, expect, it } from 'vitest';
import { getCompanionDef } from '../../data/companions';
import {
  applyCompanionIdleXp,
  getCompanionJournalLine,
  getCompanionLevel,
  getCompanionPassiveAtLevel,
  getCompanionXpForLevel,
  getCompanionXpMultiplier,
  isCompanionUnlocked,
} from '../../utils/companionUtils';

describe('companionUtils', () => {
  it('borne les niveaux entre 1 et 50', () => {
    expect(getCompanionLevel(-10)).toBe(1);
    expect(getCompanionLevel(0)).toBe(1);
    expect(getCompanionXpForLevel(1)).toBe(0);
    expect(getCompanionXpForLevel(0)).toBe(0);
    expect(getCompanionXpForLevel(51)).toBe(getCompanionXpForLevel(50));

    const maxXp = getCompanionXpForLevel(50);
    expect(getCompanionLevel(maxXp)).toBe(50);
    expect(getCompanionLevel(maxXp + 999999)).toBe(50);
  });

  it('progresse de façon monotone sur la courbe XP', () => {
    let previous = -1;
    for (let level = 1; level <= 50; level += 1) {
      const xp = getCompanionXpForLevel(level);
      expect(xp).toBeGreaterThanOrEqual(0);
      expect(xp).toBeGreaterThan(previous);
      previous = xp;
      expect(getCompanionLevel(xp)).toBe(level);
      if (xp > 0) {
        expect(getCompanionLevel(xp - 1)).toBe(level - 1);
      }
    }
  });

  it('plafonne le bonus XP et retourne 1 sans compagnon actif', () => {
    expect(getCompanionXpMultiplier(null)).toBe(1);
    expect(getCompanionXpMultiplier(undefined)).toBe(1);

    const voidTitan = getCompanionDef('void_titan');
    expect(voidTitan).toBeDefined();
    expect(getCompanionXpMultiplier(voidTitan!)).toBeLessThanOrEqual(1.15);
    expect(getCompanionXpMultiplier(voidTitan!)).toBeGreaterThan(1);

    const overcapped = {
      ...voidTitan!,
      passive: { type: 'xpPercent' as const, value: 0.5 },
    };
    expect(getCompanionXpMultiplier(overcapped)).toBe(1.15);
  });

  it('expose un seul passif actif par palier', () => {
    const goblin = getCompanionDef('goblin');
    expect(goblin).toBeDefined();

    expect(getCompanionPassiveAtLevel(goblin!, 1)).toBeNull();
    expect(getCompanionPassiveAtLevel(goblin!, 10)).toEqual({ type: 'xpPercent', value: 0.05 });
    expect(getCompanionPassiveAtLevel(goblin!, 25)).toEqual({ type: 'xpPercent', value: 0.05 });
    expect(getCompanionPassiveAtLevel(goblin!, 50)).toEqual({ type: 'xpPercent', value: 0.05 });

    const wolf = getCompanionDef('wolf');
    expect(getCompanionPassiveAtLevel(wolf!, 10)?.type).toBe('dodgeFirstHit');
    expect(getCompanionPassiveAtLevel(undefined, 10)).toBeNull();
  });

  it('normalise les clés bestiary legacy pour l éligibilité', () => {
    expect(isCompanionUnlocked('goblin', { monsterKills: { GOBLIN: 2 } })).toBe(true);
    expect(isCompanionUnlocked('ogre', { monsterEncounters: { OGRE: 1 } })).toBe(true);
    expect(isCompanionUnlocked('wraith', { monsterKills: { WRAITH: 0 }, monsterEncounters: { wraith: 3 } })).toBe(true);
    expect(isCompanionUnlocked('slime', { monsterKills: { goblin: 2 } })).toBe(false);
  });

  it('retourne un journal non bloquant pour absence et journée sans combat', () => {
    const slime = getCompanionDef('goblin');
    expect(getCompanionJournalLine(slime!, null, 0)).toEqual({
      kind: 'return',
      text: 'Goblin est ravi de te rejoindre.',
    });
    expect(getCompanionJournalLine(slime!, '2026-12-02', 0)).toEqual({
      kind: 'bored',
      text: "Goblin s'ennuie, aucun combat aujourd'hui.",
    });
    expect(getCompanionJournalLine(slime!, '2026-12-02', 3)).toEqual({
      kind: 'return',
      text: 'Goblin revient après ton absence.',
    });
  });

  it('applique l XP idle sans muter l entrée', () => {
    const companion = getCompanionDef('wolf');
    const frozen = Object.freeze({ ...companion! });
    const result = applyCompanionIdleXp(frozen, 100);
    expect(result.totalXp).toBe(100);
    expect(result.companionXp).toBeGreaterThan(0);
    expect(result.playerXp).toBe(75);
    expect(result.companionXp).toBe(25);
    expect(result.playerXp + result.companionXp).toBe(100);

    expect(applyCompanionIdleXp(null, 100)).toEqual({ playerXp: 100, companionXp: 0, totalXp: 100 });
    expect(applyCompanionIdleXp(companion!, 0)).toEqual({ playerXp: 0, companionXp: 0, totalXp: 0 });
  });
});
