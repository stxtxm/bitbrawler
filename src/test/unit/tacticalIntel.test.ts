import { describe, expect, it } from 'vitest';
import { Character } from '../../types/Character';
import { getIntelAdvice, getIntelArchetype, suggestCounterItem } from '../../utils/tacticalIntel';

function makeCharacter(overrides: Partial<Character> = {}): Character {
  return {
    seed: 'seed',
    name: 'Hero',
    gender: 'male',
    level: 10,
    experience: 0,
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
    lastFightReset: 0,
    inventory: [],
    equippedItems: { weapon: null, armor: null, accessory: null },
    ...overrides,
  };
}

describe('getIntelArchetype', () => {
  it('detecte une brute quand STR/VIT dominent', () => {
    expect(getIntelArchetype({ strength: 30, vitality: 20, dexterity: 8, luck: 5, focus: 5, maxHp: 100 })).toBe('brute');
  });

  it('detecte un profil rapide quand DEX/FOC dominent', () => {
    expect(getIntelArchetype({ strength: 8, vitality: 8, dexterity: 25, luck: 5, focus: 20, maxHp: 100 })).toBe('rapide');
  });

  it('detecte un profil critique quand LUK domine', () => {
    expect(getIntelArchetype({ strength: 8, vitality: 8, dexterity: 8, luck: 30, focus: 8, maxHp: 100 })).toBe('critique');
  });

  it('detecte un tank quand le pool HP domine', () => {
    expect(getIntelArchetype({ strength: 5, vitality: 5, dexterity: 5, luck: 5, focus: 5, maxHp: 500, hp: 500 })).toBe('tank');
  });

  it('utilise hp si maxHp est absent', () => {
    expect(getIntelArchetype({ strength: 1, vitality: 1, dexterity: 1, luck: 1, focus: 1, hp: 400 })).toBe('tank');
  });

  it('applique un departage deterministe en cas d egalite', () => {
    expect(getIntelArchetype({ strength: 10, vitality: 10, dexterity: 10, luck: 10, focus: 10, maxHp: 100 })).toBe('brute');
  });

  it('gere les stats manquantes sans erreur', () => {
    expect(getIntelArchetype({})).toBe('brute');
  });
});

describe('getIntelAdvice', () => {
  it('retourne un conseil lisible pour chaque archetype', () => {
    expect(getIntelAdvice('brute')).toEqual({
      archetype: 'brute',
      label: 'BRUTE',
      tip: 'LES BRUTES CRAIGNENT LES BURSTS DEX',
    });
    expect(getIntelAdvice('rapide').tip).toBe('LES RAPIDES CRAIGNENT LES COUPS LOURDS STR');
    expect(getIntelAdvice('critique').tip).toBe('LES CRITIQUES CRAIGNENT LES MURS VIT/HP');
    expect(getIntelAdvice('tank').tip).toBe('LES TANKS CRAIGNENT LES CRITIQUES LUK');
  });
});

describe('suggestCounterItem', () => {
  it('retourne null si le sac est vide', () => {
    const player = makeCharacter({ inventory: [], equippedItems: { weapon: null, armor: null, accessory: null } });
    const opponent = { strength: 30, vitality: 20, dexterity: 5, luck: 5, focus: 5, maxHp: 100 };
    expect(suggestCounterItem(player, opponent)).toBeNull();
  });

  it('retourne null si aucun item pertinent pour le contre', () => {
    const player = makeCharacter({
      inventory: ['iron_helm'],
      equippedItems: { weapon: null, armor: null, accessory: null },
    });
    const opponent = { strength: 30, vitality: 20, dexterity: 5, luck: 5, focus: 5, maxHp: 100 };
    expect(suggestCounterItem(player, opponent)).toBeNull();
  });

  it('suggere le meilleur item possede selon l archetype brute', () => {
    const player = makeCharacter({
      inventory: ['iron_helm', 'bone_dagger'],
      equippedItems: { weapon: null, armor: null, accessory: null },
    });
    const opponent = { strength: 30, vitality: 20, dexterity: 5, luck: 5, focus: 5, maxHp: 100 };
    const suggestion = suggestCounterItem(player, opponent);
    expect(suggestion).not.toBeNull();
    expect(suggestion?.itemId).toBe('bone_dagger');
    expect(suggestion?.reason).toContain('DEXTERITY');
  });

  it('suggere un item contre un profil rapide', () => {
    const player = makeCharacter({
      inventory: ['stone_cleaver', 'worn_bracers'],
      equippedItems: { weapon: null, armor: null, accessory: null },
    });
    const opponent = { strength: 5, vitality: 5, dexterity: 30, luck: 5, focus: 20, maxHp: 100 };
    const suggestion = suggestCounterItem(player, opponent);
    expect(suggestion?.itemId).toBe('stone_cleaver');
    expect(suggestion?.reason).toContain('STRENGTH');
  });

  it('suggere un item contre un profil critique', () => {
    const player = makeCharacter({
      inventory: ['iron_helm', 'bone_dagger'],
      equippedItems: { weapon: null, armor: null, accessory: null },
    });
    const opponent = { strength: 5, vitality: 5, dexterity: 5, luck: 30, focus: 5, maxHp: 100 };
    const suggestion = suggestCounterItem(player, opponent);
    expect(suggestion?.itemId).toBe('iron_helm');
    expect(suggestion?.reason).toContain('VITALITY');
  });

  it('prend en compte les items equipes et l inventaire', () => {
    const player = makeCharacter({
      inventory: ['iron_helm'],
      equippedItems: { weapon: 'bone_dagger', armor: null, accessory: null },
    });
    const opponent = { strength: 30, vitality: 20, dexterity: 5, luck: 5, focus: 5, maxHp: 100 };
    const suggestion = suggestCounterItem(player, opponent);
    expect(suggestion?.itemId).toBe('bone_dagger');
  });

  it('applique un departage deterministe', () => {
    const playerA = makeCharacter({
      inventory: ['lucky_charm', 'bone_dagger'],
      equippedItems: { weapon: null, armor: null, accessory: null },
    });
    const playerB = makeCharacter({
      inventory: ['bone_dagger', 'lucky_charm'],
      equippedItems: { weapon: null, armor: null, accessory: null },
    });
    const opponent = { strength: 5, vitality: 5, dexterity: 5, luck: 5, focus: 5, maxHp: 500 };
    const first = suggestCounterItem(playerA, opponent);
    const second = suggestCounterItem(playerB, opponent);
    expect(first).toEqual(second);
    expect(first?.itemId).toBe('bone_dagger');
  });

  it('ne modifie pas le personnage', () => {
    const player = makeCharacter({
      inventory: ['bone_dagger', 'iron_helm'],
      equippedItems: { weapon: null, armor: null, accessory: 'wooden_talisman' },
      hp: 77,
    });
    const snapshot = structuredClone(player);
    const opponent = { strength: 30, vitality: 20, dexterity: 5, luck: 5, focus: 5, maxHp: 100 };

    suggestCounterItem(player, opponent);

    expect(player).toEqual(snapshot);
  });

  it('ne depend pas des donnees elementaires', () => {
    const player = makeCharacter({
      inventory: ['flame_dagger', 'stone_cleaver'],
      equippedItems: { weapon: null, armor: null, accessory: null },
    });
    const opponent = { strength: 30, vitality: 20, dexterity: 5, luck: 5, focus: 5, maxHp: 100 };
    const suggestion = suggestCounterItem(player, opponent);
    expect(suggestion?.itemId).toBe('flame_dagger');
  });
});
