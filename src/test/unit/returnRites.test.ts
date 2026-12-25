import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  RETURN_RITES_CONFIG,
  RETURN_RITE_POOL,
  chooseReturnRite,
  clearReturnRiteState,
  consumeReturnRiteFight,
  drawReturnRites,
  ensureReturnRiteOffers,
  getEligibleReturnRites,
  getReturnRiteBuffs,
  getReturnRiteState,
} from '../../utils/returnRites';
import type { ReturnRiteDrawContext } from '../../utils/returnRites';
import { simulateCombat } from '../../utils/combatUtils';
import type { Character } from '../../types/Character';

const CHAR_ID = 'hero-rites';

const context = (overrides: Partial<ReturnRiteDrawContext> = {}): ReturnRiteDrawContext => ({
  characterId: CHAR_ID,
  day: '2026-12-18',
  streak: 3,
  biomeId: 'plains',
  ...overrides,
});

const makeCharacter = (overrides: Partial<Character> = {}): Character => ({
  id: CHAR_ID,
  name: 'Rite Hero',
  gender: 'male',
  seed: 'seed-rites',
  level: 10,
  experience: 0,
  hp: 200,
  maxHp: 200,
  strength: 20,
  vitality: 20,
  dexterity: 20,
  luck: 10,
  intelligence: 10,
  focus: 10,
  wins: 0,
  losses: 0,
  fightsLeft: 10,
  lastFightReset: 0,
  inventory: [],
  equippedItems: { weapon: null, armor: null, accessory: null },
  essence: 0,
  ...overrides,
} as Character);

describe('RETURN_RITES_CONFIG', () => {
  it('expose les effets bornés du rite', () => {
    expect(RETURN_RITES_CONFIG.OFFER_COUNT).toBe(3);
    expect(RETURN_RITES_CONFIG.XP_BOOST_MULTIPLIER).toBe(1.5);
    expect(RETURN_RITES_CONFIG.XP_BOOST_FIGHTS).toBe(3);
    expect(RETURN_RITES_CONFIG.FREE_REROLLS).toBe(1);
    expect(RETURN_RITES_CONFIG.BONUS_ESSENCE).toBe(10);
    expect(RETURN_RITES_CONFIG.IDLE_SPEED_MULTIPLIER).toBe(1.25);
    expect(RETURN_RITES_CONFIG.IDLE_SPEED_DURATION_MS).toBe(30 * 60_000);
    expect(RETURN_RITES_CONFIG.RIPOSTE_DAMAGE_MULTIPLIER).toBe(1.1);
    expect(RETURN_RITES_CONFIG.RIPOSTE_FIGHTS).toBe(3);
    expect(RETURN_RITES_CONFIG.RIPOSTE_MIN_STREAK).toBe(2);
  });
});

describe('RETURN_RITE_POOL', () => {
  it('contient les quatre rites avec des identifiants uniques', () => {
    expect(RETURN_RITE_POOL).toHaveLength(4);
    expect(new Set(RETURN_RITE_POOL.map((rite) => rite.id)).size).toBe(4);
    expect(RETURN_RITE_POOL.map((rite) => rite.id).sort()).toEqual([
      'fervor',
      'momentum',
      'riposte',
      'spoils',
    ]);
  });

  it('fournit un nom, une icône, une description et une rareté pour chaque rite', () => {
    for (const rite of RETURN_RITE_POOL) {
      expect(rite.name.length).toBeGreaterThan(0);
      expect(rite.icon.length).toBeGreaterThan(0);
      expect(rite.description.length).toBeGreaterThan(0);
      expect(['uncommon', 'rare', 'epic', 'legendary']).toContain(rite.rarity);
    }
  });
});

describe('getEligibleReturnRites', () => {
  it('exclut Riposte sous deux victoires de streak', () => {
    const eligible = getEligibleReturnRites(1);
    expect(eligible.map((rite) => rite.id)).not.toContain('riposte');
    expect(eligible).toHaveLength(3);
  });

  it('inclut Riposte à partir de deux victoires de streak', () => {
    const eligible = getEligibleReturnRites(2);
    expect(eligible.map((rite) => rite.id)).toContain('riposte');
    expect(eligible).toHaveLength(4);
  });

  it('normalise une streak absente ou invalide', () => {
    expect(getEligibleReturnRites(Number.NaN)).toHaveLength(3);
    expect(getEligibleReturnRites(-4)).toHaveLength(3);
  });
});

describe('drawReturnRites', () => {
  it('tire exactement trois rites distincts', () => {
    const offers = drawReturnRites(context());
    expect(offers).toHaveLength(3);
    expect(new Set(offers.map((rite) => rite.id)).size).toBe(3);
  });

  it('est déterministe pour un même contexte', () => {
    const first = drawReturnRites(context()).map((rite) => rite.id);
    const second = drawReturnRites(context()).map((rite) => rite.id);
    expect(second).toEqual(first);
  });

  it('varie selon le jour, la streak, le biome ou le personnage', () => {
    const base = drawReturnRites(context()).map((rite) => rite.id).join(',');
    const variants = [
      drawReturnRites(context({ day: '2026-12-19' })),
      drawReturnRites(context({ streak: 9 })),
      drawReturnRites(context({ biomeId: 'volcano' })),
      drawReturnRites(context({ characterId: 'other-hero' })),
    ].map((offers) => offers.map((rite) => rite.id).join(','));
    expect(variants.some((variant) => variant !== base)).toBe(true);
  });

  it('ne propose jamais Riposte sous deux victoires de streak', () => {
    for (let day = 1; day <= 28; day++) {
      const offers = drawReturnRites(context({ day: `2026-02-${String(day).padStart(2, '0')}`, streak: 0 }));
      expect(offers.map((rite) => rite.id)).not.toContain('riposte');
      expect(offers).toHaveLength(3);
    }
  });

  it('absorbe un contexte vide sans planter', () => {
    const offers = drawReturnRites({ characterId: '', day: '', streak: 0, biomeId: '' });
    expect(offers).toHaveLength(3);
  });
});

describe('persistance du rite', () => {
  beforeEach(() => {
    clearReturnRiteState();
  });

  afterEach(() => {
    clearReturnRiteState();
  });

  it('part d un état vide par personnage', () => {
    const state = getReturnRiteState(CHAR_ID);
    expect(state.chosen).toBeNull();
    expect(state.offers).toEqual([]);
    expect(state.xpFightsRemaining).toBe(0);
    expect(state.damageFightsRemaining).toBe(0);
    expect(state.idleSpeedUntil).toBe(0);
  });

  it('garde les mêmes offres pour un même jour et les renouvelle au jour suivant', () => {
    const first = ensureReturnRiteOffers(CHAR_ID, { day: '2026-12-18', streak: 3, biomeId: 'plains' });
    const again = ensureReturnRiteOffers(CHAR_ID, { day: '2026-12-18', streak: 8, biomeId: 'volcano' });
    expect(again.offers).toEqual(first.offers);

    const nextDay = ensureReturnRiteOffers(CHAR_ID, { day: '2026-12-19', streak: 3, biomeId: 'plains' });
    expect(nextDay.day).toBe('2026-12-19');
    expect(nextDay.chosen).toBeNull();
  });

  it('isole les états par personnage', () => {
    ensureReturnRiteOffers(CHAR_ID, { day: '2026-12-18', streak: 3, biomeId: 'plains' });
    expect(getReturnRiteState('other-hero').offers).toEqual([]);
  });

  it('accorde Butin : un reroll gratuit et dix essence, une seule fois', () => {
    ensureReturnRiteOffers(CHAR_ID, { day: '2026-12-18', streak: 3, biomeId: 'plains' });
    const result = chooseReturnRite(CHAR_ID, 'spoils', 1_000_000);
    expect(result).not.toBeNull();
    expect(result?.essenceGranted).toBe(10);
    expect(result?.freeRerollsGranted).toBe(1);
    expect(result?.state.chosen).toBe('spoils');

    const duplicate = chooseReturnRite(CHAR_ID, 'fervor', 1_000_001);
    expect(duplicate).toBeNull();
  });

  it('refuse un rite absent des offres du jour', () => {
    ensureReturnRiteOffers(CHAR_ID, { day: '2026-12-18', streak: 3, biomeId: 'plains' });
    const offers = getReturnRiteState(CHAR_ID).offers;
    const notOffered = RETURN_RITE_POOL.find((rite) => !offers.includes(rite.id));
    expect(notOffered).toBeDefined();
    expect(chooseReturnRite(CHAR_ID, notOffered!.id, 1_000_000)).toBeNull();
  });

  it('refuse Riposte quand la streak est trop basse', () => {
    ensureReturnRiteOffers(CHAR_ID, { day: '2026-12-18', streak: 0, biomeId: 'plains' });
    expect(chooseReturnRite(CHAR_ID, 'riposte', 1_000_000)).toBeNull();
  });

  it('plafonne les effets : trois combats et trente minutes', () => {
    ensureReturnRiteOffers(CHAR_ID, { day: '2026-12-18', streak: 3, biomeId: 'plains' });
    chooseReturnRite(CHAR_ID, 'fervor', 5_000);
    const state = getReturnRiteState(CHAR_ID);
    expect(state.xpFightsRemaining).toBe(3);
    expect(state.idleSpeedUntil).toBe(0);
  });

  it('expose les buffs actifs puis les expire', () => {
    ensureReturnRiteOffers(CHAR_ID, { day: '2026-12-18', streak: 3, biomeId: 'plains' });
    chooseReturnRite(CHAR_ID, 'fervor', 5_000);
    const buffs = getReturnRiteBuffs(CHAR_ID, 5_001);
    expect(buffs.xpMultiplier).toBe(1.5);
    expect(buffs.xpFightsRemaining).toBe(3);
    expect(buffs.damageMultiplier).toBe(1);
    expect(buffs.idleSpeedMultiplier).toBe(1);
  });

  it('consomme un combat de buff par combat, sans passer sous zéro', () => {
    ensureReturnRiteOffers(CHAR_ID, { day: '2026-12-18', streak: 3, biomeId: 'plains' });
    chooseReturnRite(CHAR_ID, 'fervor', 5_000);
    for (let i = 0; i < 5; i++) {
      consumeReturnRiteFight(CHAR_ID, 'xp', 5_001 + i);
    }
    const buffs = getReturnRiteBuffs(CHAR_ID, 6_000);
    expect(buffs.xpMultiplier).toBe(1);
    expect(buffs.xpFightsRemaining).toBe(0);
  });

  it('expire la vitesse idle après trente minutes', () => {
    ensureReturnRiteOffers(CHAR_ID, { day: '2026-12-18', streak: 3, biomeId: 'plains' });
    chooseReturnRite(CHAR_ID, 'momentum', 5_000);
    expect(getReturnRiteBuffs(CHAR_ID, 5_000).idleSpeedMultiplier).toBe(1.25);
    expect(getReturnRiteBuffs(CHAR_ID, 5_000).idleSpeedRemainingMs).toBe(30 * 60_000);
    expect(getReturnRiteBuffs(CHAR_ID, 5_000 + 30 * 60_000).idleSpeedMultiplier).toBe(1);
  });

  it('absorbe un état corrompu dans le stockage', () => {
    localStorage.setItem('bitbrawler_return_rites_corrupt', '{not-json');
    expect(() => getReturnRiteState('corrupt')).not.toThrow();
    expect(getReturnRiteState('corrupt').chosen).toBeNull();
    localStorage.removeItem('bitbrawler_return_rites_corrupt');
  });
});

describe('compteur QA return_rites', () => {
  const source = readFileSync(resolve(process.cwd(), 'qa/qa-bot.mjs'), 'utf8');

  it('enregistre les rites proposés et choisis dans le runRecord', () => {
    expect(source).toContain('return_rites: null');
    expect(source).toContain('runRecord.return_rites = lastReturnRites');
    expect(source).toContain('.return-rite-card');
  });
});

describe('simulateCombat attackerDamageMultiplier', () => {
  const defenderCharacter = () =>
    makeCharacter({ id: 'defender', name: 'Rite Defender', seed: 'seed-def', hp: 400, maxHp: 400 });

  const damageLines = (details: string[], actorName: string): number[] =>
    details
      .filter((line) => line.includes(actorName) && line.includes('DMG'))
      .map((line) => Number(line.match(/(\d+) DMG/)?.[1] ?? 0));

  it('laisse le combat inchangé par défaut', () => {
    const attacker = makeCharacter();
    const control = simulateCombat(attacker, defenderCharacter(), { seed: 'rite-damage' });
    const explicit = simulateCombat(attacker, defenderCharacter(), {
      seed: 'rite-damage',
      attackerDamageMultiplier: 1,
    });
    expect(explicit.details).toEqual(control.details);
  });

  it('augmente les dégâts de l attaquant sans toucher à ceux du défenseur', () => {
    const attacker = makeCharacter();
    const control = simulateCombat(attacker, defenderCharacter(), { seed: 'rite-damage' });
    const boosted = simulateCombat(attacker, defenderCharacter(), {
      seed: 'rite-damage',
      attackerDamageMultiplier: 1.1,
    });

    const attackerControl = damageLines(control.details, 'Rite Hero');
    const attackerBoosted = damageLines(boosted.details, 'Rite Hero');
    expect(attackerControl.length).toBeGreaterThan(0);
    expect(attackerBoosted[0]).toBeGreaterThan(attackerControl[0]);

    const defenderControl = damageLines(control.details, 'Rite Defender');
    const defenderBoosted = damageLines(boosted.details, 'Rite Defender');
    expect(defenderControl.length).toBeGreaterThan(0);
    expect(defenderBoosted[0]).toBe(defenderControl[0]);
  });
});
