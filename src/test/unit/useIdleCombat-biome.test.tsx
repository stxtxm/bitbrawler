import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { getIdleRushRewardMultiplier, useIdleCombat } from '../../hooks/useIdleCombat';
import { Character } from '../../types/Character';
import { MONSTER_ASSETS } from '../../data/monsterAssets';
import { IDLE_CONFIG } from '../../config/idleConfig';
import { getBiomeRewardMultiplier, type BiomeId } from '../../data/biomes';
import { BIOME_RUSH_BONUS, getRushBiomeId, isRushActive } from '../../utils/biomeRushUtils';
import { isBurstActive } from '../../data/liveOps';

const { generateMonsterForPlayerMock, getSurgeEssenceMultiplierMock } = vi.hoisted(() => ({
  generateMonsterForPlayerMock: vi.fn(),
  getSurgeEssenceMultiplierMock: vi.fn(() => 1.25),
}));

vi.mock('../../utils/biomeSurge', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../utils/biomeSurge')>();
  return { ...actual, getSurgeEssenceMultiplier: getSurgeEssenceMultiplierMock };
});

vi.mock('../../utils/monsterUtils', () => ({
  generateMonsterForPlayer: (...args: unknown[]) => generateMonsterForPlayerMock(...args),
  getReferenceMonster: vi.fn(() => ({
    level: 5,
    seed: 'reference',
    name: 'Reference',
    gender: 'male',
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
    fightsLeft: 0,
    lastFightReset: 0,
    equippedItems: { weapon: null, armor: null, accessory: null },
  })),
}));

const makeCharacter = (overrides: Partial<Character> = {}): Character => ({
  id: 'hero-id',
  seed: 'hero-seed',
  name: 'Test Hero',
  gender: 'male',
  level: 5,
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
  lastActive: 0,
  equippedItems: { weapon: null, armor: null, accessory: null },
  ...overrides,
});

const makeBossProgress = (totalKills: number) => ({
  bossId: 'void_titan',
  attacksLeft: 5,
  lastAttackReset: 0,
  bossHp: 1000,
  bossMaxHp: 1000,
  bossLevel: 10,
  totalKills,
  firstEncounterAt: 0,
});

const monsterDef = MONSTER_ASSETS.find((m) => m.id === 'goblin')!;

const mockMonster = () => {
  generateMonsterForPlayerMock.mockReturnValue({
    character: makeCharacter({ seed: 'monster_goblin', name: 'Goblin', isBot: true }),
    def: monsterDef,
  });
};

describe('useIdleCombat — biome propagation', () => {
  beforeEach(() => {
    generateMonsterForPlayerMock.mockClear();
    mockMonster();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-09-14T10:00:00Z'))
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    vi.stubGlobal('ResizeObserver', vi.fn(() => ({ observe: vi.fn(), disconnect: vi.fn() })));
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const mountHook = (character: Character) => {
    const onCharacterUpdate = vi.fn();
    const onSyncCharacter = vi.fn();
    const onLevelUp = vi.fn();
    return renderHook(() =>
      useIdleCombat({
        character,
        isPaused: false,
        onCharacterUpdate,
        onSyncCharacter,
        onLevelUp,
      }),
    );
  };

  it('runs the combat tick in the volcanic biome once the first boss is slain', () => {
    const character = makeCharacter({ bossProgress: makeBossProgress(1) });
    mountHook(character);

    act(() => {
      vi.advanceTimersByTime(1500);
    });

    expect(generateMonsterForPlayerMock).toHaveBeenCalledWith(5, 'volcanic', 0, IDLE_CONFIG.COMBAT.MONSTER_POWER_MULT, undefined);
  });

  it('forwards the rush spawn context during the Biome Rush window', () => {
    vi.setSystemTime(new Date('2026-12-12T12:00:00Z'));
    const character = makeCharacter({ bossProgress: makeBossProgress(1) });
    mountHook(character);

    act(() => {
      vi.advanceTimersByTime(1500);
    });

    expect(generateMonsterForPlayerMock).toHaveBeenCalledWith(
      5,
      'volcanic',
      0,
      IDLE_CONFIG.COMBAT.MONSTER_POWER_MULT,
      { biomeId: getRushBiomeId(new Date()), unlockedBiomeIds: ['plains', 'volcanic'] },
    );
  });

  it('runs the combat tick in the plains biome before the first boss kill', () => {
    const character = makeCharacter({ bossProgress: makeBossProgress(0) });
    mountHook(character);

    act(() => {
      vi.advanceTimersByTime(1500);
    });

    expect(generateMonsterForPlayerMock).toHaveBeenCalledWith(5, 'plains', 0, IDLE_CONFIG.COMBAT.MONSTER_POWER_MULT, undefined);
  });

  it('uses the current character biome during background catch-up fights', () => {
    const character = makeCharacter({ bossProgress: makeBossProgress(1) });
    mountHook(character);

    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    act(() => {
      vi.advanceTimersByTime(13000);
    });

    generateMonsterForPlayerMock.mockClear();

    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    const calls = generateMonsterForPlayerMock.mock.calls;
    expect(calls.length).toBeGreaterThan(0);
    calls.forEach((call) => {
      expect(call[1]).toBe('volcanic');
    });
  });

  it('uses the volcanic biome for offline catch-up once the first boss is slain', async () => {
    const character = makeCharacter({
      bossProgress: makeBossProgress(1),
      lastActive: Date.now() - 15 * 60_000,
    });
    mountHook(character);

    await act(async () => {
      // Let the rejected fetch settle, then the local fallback runs synchronously.
      for (let i = 0; i < 10; i++) {
        await Promise.resolve();
      }
    });

    const calls = generateMonsterForPlayerMock.mock.calls;
    expect(calls.length).toBeGreaterThan(0);
    calls.forEach((call) => {
      expect(call[1]).toBe('volcanic');
    });
  });
});

function findRushSunday(matching: (biomeId: BiomeId) => boolean): Date {
  for (let week = 0; week < 10; week++) {
    const date = new Date(Date.UTC(2026, 11, 13 + week * 7, 20, 0, 0));
    if (isRushActive(date) && !isBurstActive(date) && matching(getRushBiomeId(date))) return date;
  }
  throw new Error('No matching Rush Sunday found');
}

const plainsRushSunday = findRushSunday((biomeId) => biomeId === 'plains');
const lockedRushSunday = findRushSunday((biomeId) => biomeId !== 'plains');
const outsideRushMonday = new Date('2026-12-14T12:00:00Z');

function runTickGains(date: Date, character: Character, surgeMultiplier = 1.25) {
  vi.setSystemTime(date);
  getSurgeEssenceMultiplierMock.mockReturnValue(surgeMultiplier);
  let essence = 0;
  const onCharacterUpdate = vi.fn((updated: Character) => {
    essence = Math.max(essence, updated.essence ?? 0);
  });
  const { result, unmount } = renderHook(() =>
    useIdleCombat({
      character,
      isPaused: false,
      onCharacterUpdate,
      onSyncCharacter: vi.fn(),
      onLevelUp: vi.fn(),
    }),
  );
  act(() => {
    vi.advanceTimersByTime(1500 + IDLE_CONFIG.MONSTER_APPEAR_DURATION + 50);
  });
  const gains = {
    essence: essence - (character.essence ?? 0),
    xp: result.current.lastCombatXp,
    multiplier: result.current.biomeRewardMultiplier,
  };
  unmount();
  return gains;
}

describe('useIdleCombat — bonus Biome Rush sur les gains idle', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.42);
    generateMonsterForPlayerMock.mockClear();
    mockMonster();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('ajoute +0,5 au multiplicateur du biome planifié pendant la fenêtre Rush', () => {
    expect(getIdleRushRewardMultiplier('plains', ['plains'], plainsRushSunday)).toBe(
      getBiomeRewardMultiplier('plains') + BIOME_RUSH_BONUS,
    );
  });

  it('conserve le multiplicateur permanent hors de la fenêtre samedi→dimanche', () => {
    expect(getIdleRushRewardMultiplier('volcanic', ['plains', 'volcanic'], outsideRushMonday)).toBe(
      getBiomeRewardMultiplier('volcanic'),
    );
  });

  it('pas de bonus sur un biome actif différent du biome rushé effectif', () => {
    // Le biome planifié est verrouillé → biome effectif = plains (fallback).
    // Le joueur chasse en volcanic : base volcanic, sans le +0,5 (sémantique
    // alignée sur le miroir serveur #1874).
    expect(getIdleRushRewardMultiplier('volcanic', ['plains', 'volcanic'], lockedRushSunday)).toBe(
      getBiomeRewardMultiplier('volcanic'),
    );
    // Et en plains (biome effectif), le bonus s'applique sur la base plains.
    expect(getIdleRushRewardMultiplier('plains', ['plains', 'volcanic'], lockedRushSunday)).toBe(
      getBiomeRewardMultiplier('plains') + BIOME_RUSH_BONUS,
    );
  });

  it('n’applique le bonus Rush qu’une seule fois', () => {
    const multiplier = getIdleRushRewardMultiplier('plains', ['plains'], plainsRushSunday);
    expect(multiplier).toBe(1.5);
    expect(multiplier).not.toBe(getBiomeRewardMultiplier('plains') + 2 * BIOME_RUSH_BONUS);
  });

  it('booste l’XP et l’essence idle pendant la fenêtre Rush', () => {
    const character = makeCharacter();
    const normal = runTickGains(outsideRushMonday, character);
    const rush = runTickGains(plainsRushSunday, character);

    expect(rush.multiplier).toBe(1.5);
    expect(rush.essence).toBeCloseTo(normal.essence * 1.5, 6);
    expect(rush.xp).toBeGreaterThan(normal.xp);
    expect(Math.abs(rush.xp - normal.xp * 1.5)).toBeLessThanOrEqual(1);
  });

  it('applique le Rush de plains au joueur qui n’a pas débloqué le biome planifié', () => {
    const character = makeCharacter();
    const normal = runTickGains(outsideRushMonday, character);
    const rush = runTickGains(lockedRushSunday, character);

    expect(rush.multiplier).toBe(1.5);
    expect(rush.essence).toBeCloseTo(normal.essence * 1.5, 6);
    generateMonsterForPlayerMock.mock.calls.forEach((call) => {
      expect(call[1]).toBe('plains');
    });
  });

  it('n’ajoute pas le bonus Rush au surge d’essence existant', () => {
    const character = makeCharacter();
    const rushWithSurge = runTickGains(plainsRushSunday, character, 1.25);
    const rushWithoutSurge = runTickGains(plainsRushSunday, character, 1);

    expect(getSurgeEssenceMultiplierMock).toHaveBeenCalled();
    expect(rushWithSurge.essence).toBeCloseTo(rushWithoutSurge.essence * 1.25, 6);
    expect(rushWithSurge.essence).toBeCloseTo(rushWithoutSurge.essence + rushWithoutSurge.essence * 0.25, 6);
  });
});
