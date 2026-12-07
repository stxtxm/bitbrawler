import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Character } from '../../types/Character';
import { GAME_RULES } from '../../config/gameRules';
import { KEEP_ON_REBIRTH, calcSoulEmbers, getRebirthXpMultiplier } from '../../data/rebirth';
import { ITEM_ASSETS } from '../../data/itemAssets';
import { getEssenceYield } from '../../utils/forgeUtils';
import { STAT_KEYS, getHpForVitality } from '../../utils/statUtils';
import { REBIRTH_LOST_FIELDS, applyRebirth, getRebirthPreview } from '../../utils/rebirthUtils';

const NOW = 1_800_000_000_000;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-09-08T12:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
});

const makeChar = (overrides: Partial<Character> = {}): Character => ({
  id: 'hero-1',
  seed: 'seed-1',
  name: 'Hero',
  gender: 'male',
  level: 40,
  experience: 250_000,
  strength: 30,
  vitality: 25,
  dexterity: 20,
  luck: 18,
  intelligence: 15,
  focus: 12,
  hp: 320,
  maxHp: 400,
  wins: 12,
  losses: 4,
  fightsLeft: 1,
  pveFightsLeft: 2,
  lastFightReset: NOW - 3_600_000,
  foughtToday: ['bot-a', 'bot-b'],
  pendingFight: { status: 'searching', startedAt: NOW - 1_000 },
  statPoints: 7,
  inventory: [],
  equippedItems: { weapon: null, armor: null, accessory: null },
  itemUpgrades: {},
  essence: 50,
  lastLootRoll: 0,
  lootboxStreak: 3,
  ...overrides,
});

const expectedEmbers = (character: Character): number =>
  calcSoulEmbers({
    level: character.level,
    bossKills: character.bossKills ?? 0,
    legendaryLooted: character.legendaryLooted ?? 0,
    lifetimeXp: character.experience,
  });

describe('applyRebirth', () => {
  it('refuse le reset au niveau 39 et renvoie le personnage inchangé', () => {
    const character = makeChar({ level: 39 });
    const snapshot = structuredClone(character);

    const result = applyRebirth(character, NOW);

    expect(result).toBe(character);
    expect(character).toEqual(snapshot);
  });

  it('reset complet au niveau 40', () => {
    const character = makeChar();

    const result = applyRebirth(character, NOW);

    expect(result.level).toBe(1);
    expect(result.experience).toBe(0);
    for (const key of STAT_KEYS) {
      expect(result[key]).toBe(GAME_RULES.STATS.BASE_VALUE);
    }
    expect(result.statPoints).toBe(0);
    expect(result.maxHp).toBe(getHpForVitality(GAME_RULES.STATS.BASE_VALUE, 1));
    expect(result.hp).toBe(result.maxHp);
    expect(result.fightsLeft).toBe(GAME_RULES.COMBAT.MAX_DAILY_FIGHTS);
    expect(result.pveFightsLeft).toBe(GAME_RULES.COMBAT.MAX_DAILY_PVE_FIGHTS);
    expect(result.lastFightReset).toBe(NOW);
    expect(result.foughtToday).toEqual([]);
    expect(result.pendingFight).toBeUndefined();
    expect(result.rebirthCount).toBe(1);
    expect(result.soulEmbers).toBe(expectedEmbers(character));
  });

  it('accumule rebirthCount et soulEmbers (pré-migration : ?? 0)', () => {
    const character = makeChar({ rebirthCount: 2, soulEmbers: 10 });

    const result = applyRebirth(character, NOW);

    expect(result.rebirthCount).toBe(3);
    expect(result.soulEmbers).toBe(10 + expectedEmbers(character));
  });

  it('conserve exhaustivement les champs de progression long-terme', () => {
    const keptSentinels = {
      id: 'kept-id',
      codex: ['slime'],
      codexPity: 4,
      shinyCodex: ['shiny-slime'],
      medalProgress: { first: { completed: true, progress: 10, unlockedAt: 1 } },
      medalXpBonus: 3,
      medalInventoryBonus: 2,
      medalTitle: 'Champion',
      medalAura: true,
      achievementProgress: { a1: { completed: false, progress: 2, target: 5 } },
      achievementTitle: 'Explorer',
      achievementXpBonus: 4,
      fightHistory: [{ date: 1, opponentName: 'Bot', won: true }],
      appearance: { headType: 'male_1', bodyType: 'body_1', build: 'slim' as const },
      passProgress: { xp: 120, claimed: [1, 2] },
      bossKills: 11,
      legendaryLooted: 5,
    } satisfies Partial<Character>;
    const character = makeChar(keptSentinels);

    const result = applyRebirth(character, NOW);

    for (const field of KEEP_ON_REBIRTH) {
      expect(result[field]).toEqual(keptSentinels[field]);
    }
  });

  it('vend équipement et inventaire en essence au taux salvage existant', () => {
    const weapon = ITEM_ASSETS.find((item) => item.slot === 'weapon')!;
    const armor = ITEM_ASSETS.find((item) => item.slot === 'armor')!;
    const accessory = ITEM_ASSETS.find((item) => item.slot === 'accessory')!;
    const character = makeChar({
      inventory: [armor.id, accessory.id, armor.id],
      equippedItems: { weapon: weapon.id, armor: null, accessory: null },
      itemUpgrades: { [weapon.id]: 2, [armor.id]: 1 },
      essence: 10,
    });
    const expectedEssence =
      10 + getEssenceYield(weapon) + getEssenceYield(armor) * 2 + getEssenceYield(accessory);

    const result = applyRebirth(character, NOW);

    expect(result.essence).toBe(expectedEssence);
    expect(result.inventory).toEqual([]);
    expect(result.equippedItems).toEqual({ weapon: null, armor: null, accessory: null });
    expect(result.itemUpgrades).toEqual({});
  });

  it('ne mute jamais le personnage d’entrée', () => {
    const character = makeChar({
      inventory: [ITEM_ASSETS[0]!.id],
      equippedItems: { weapon: ITEM_ASSETS[1]!.id, armor: null, accessory: null },
      itemUpgrades: { [ITEM_ASSETS[0]!.id]: 1 },
    });
    const snapshot = structuredClone(character);

    const result = applyRebirth(character, NOW);

    expect(character).toEqual(snapshot);
    expect(result).not.toBe(character);
  });
});

describe('getRebirthPreview', () => {
  it('annonce exactement ce que applyRebirth produit', () => {
    const character = makeChar({ soulEmbers: 10 });

    const preview = getRebirthPreview(character);
    const result = applyRebirth(character, NOW);

    expect(preview.embersToGain).toBe(expectedEmbers(character));
    expect(preview.multiplierBefore).toBe(getRebirthXpMultiplier(character.soulEmbers));
    expect(preview.multiplierAfter).toBe(getRebirthXpMultiplier(result.soulEmbers));
    expect(preview.kept).toEqual([...KEEP_ON_REBIRTH]);
    expect(preview.lost).toEqual([...REBIRTH_LOST_FIELDS]);
  });

  it('plafonne le multiplicateur après gain sans dépasser la config', () => {
    const preview = getRebirthPreview(makeChar({ soulEmbers: 20 }));

    expect(preview.multiplierBefore).toBe(3);
    expect(preview.multiplierAfter).toBe(3);
  });

  it('ne promet aucun gain sous le seuil de niveau', () => {
    const preview = getRebirthPreview(makeChar({ level: 39 }));

    expect(preview.embersToGain).toBe(0);
    expect(preview.multiplierAfter).toBe(preview.multiplierBefore);
  });

  it('garantit le prestige floor au niveau 40 même avec des valeurs non finies', () => {
    const preview = getRebirthPreview(
      makeChar({ experience: Number.NaN, bossKills: Number.POSITIVE_INFINITY })
    );

    expect(preview.embersToGain).toBeGreaterThan(0);
    expect(preview.multiplierAfter).toBeGreaterThanOrEqual(preview.multiplierBefore);
  });
});
