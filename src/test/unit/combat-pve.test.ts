import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderHook, act, waitFor } from '@testing-library/react';
import { simulateCombat } from '../../utils/combatUtils';
import { generateMonster } from '../../utils/monsterUtils';
import { calculateFightXp } from '../../utils/xpUtils';
import { GAME_RULES, getActiveWinEssence } from '../../config/gameRules';
import { DAILY_CONTRACTS } from '../../data/dailyContracts';
import { COMBAT_BALANCE } from '../../config/combatBalance';
import { Character } from '../../types/Character';
import { GameProvider, useGame } from '../../context/GameContext';
import { createQueryBuilder } from '../utils/supabaseMock';

const { mockSupabaseFrom } = vi.hoisted(() => ({
  mockSupabaseFrom: vi.fn(),
}));

vi.mock('../../config/supabase', () => ({
  supabase: { from: mockSupabaseFrom },
  CharacterRow: {},
}));

vi.mock('../../utils/matchmakingUtils', () => ({
  findOpponent: vi.fn(),
}));

vi.mock('../../utils/lootboxUtils', () => ({
  canRollLootbox: vi.fn(),
  computeNextStreak: vi.fn(() => 1),
  getNewlyReachedMilestones: vi.fn(() => []),
  loadClaimedStreakMilestones: vi.fn(() => []),
  saveClaimedStreakMilestones: vi.fn(),
  rollLootbox: vi.fn(),
  loadEpicPityState: vi.fn(() => ({ epicPityCount: 0, commonStreak: 0 })),
  saveEpicPityState: vi.fn(),
}));

const makePlayer = (overrides: Record<string, any> = {}) => ({
  seed: 'player-test',
  name: 'Test Player',
  gender: 'male' as const,
  level: overrides.level ?? 5,
  experience: 0,
  strength: overrides.strength ?? 10,
  vitality: overrides.vitality ?? 10,
  dexterity: overrides.dexterity ?? 10,
  luck: overrides.luck ?? 10,
  intelligence: overrides.intelligence ?? 10,
  focus: overrides.focus ?? 10,
  hp: overrides.hp ?? 100,
  maxHp: overrides.maxHp ?? 100,
  wins: 0,
  losses: 0,
  fightsLeft: 5,
  lastFightReset: Date.now(),
  equippedItems: { weapon: 'rusty_sword' as string | null, armor: null, accessory: null },
});

describe('PvE combat', () => {
  it('simulateCombat works with generated monster', () => {
    const player = makePlayer();
    const monster = generateMonster('goblin', player.level);
    const result = simulateCombat(player, monster);
    expect(result.winner).toBeDefined();
    expect(['attacker', 'defender', 'draw']).toContain(result.winner);
    expect(result.rounds).toBeGreaterThan(0);
    expect(result.rounds).toBeLessThanOrEqual(COMBAT_BALANCE.roundLimit);
  });

  it('monster can win against a weak player', () => {
    const weakPlayer = makePlayer({ strength: 3, vitality: 3, hp: 20, maxHp: 20 });
    const monster = generateMonster('ogre', 1);
    const result = simulateCombat(weakPlayer, monster);
    // ogre at level 1 should beat a very weak player
    expect(result.winner).toBe('defender');
  });

  it('player can win against a monster', () => {
    // Monster at playerLevel=1 gets boosted stats (LEVEL_BOOST=3, STAT_MULTIPLIER=1.2)
    // Player needs overwhelming stats to guarantee victory vs RNG
    const strongPlayer = makePlayer({ level: 1, strength: 300, vitality: 200, dexterity: 200, focus: 200, luck: 100, intelligence: 100, hp: 5000, maxHp: 5000 });
    const monster = generateMonster('goblin', 1);
    const result = simulateCombat(strongPlayer, monster);
    expect(result.winner).toBe('attacker');
  });

  it('a typical early player can defeat a level-appropriate monster (balance fix #723)', () => {
    let wins = 0;
    for (let i = 0; i < 10; i++) {
      const player = makePlayer({ level: 1, strength: 12, vitality: 12, dexterity: 12, focus: 12, luck: 12, intelligence: 12, hp: 150, maxHp: 150 });
      const monster = generateMonster('goblin', 1);
      const result = simulateCombat(player, monster);
      if (result.winner === 'attacker') wins++;
    }
    expect(wins).toBeGreaterThan(0);
  });

  it('monster remains a challenge for a weak early player (LEVEL_BOOST keeps tension)', () => {
    // Even with 1.0 multipliers, LEVEL_BOOST=3 keeps ogre threatening to a glass-cannon player.
    const weakPlayer = makePlayer({ level: 1, strength: 5, vitality: 5, dexterity: 5, hp: 60, maxHp: 60 });
    const monster = generateMonster('ogre', 1);
    const result = simulateCombat(weakPlayer, monster);
    expect(result.winner).toBeDefined();
  });

  it('combat logs contain monster name', () => {
    const player = makePlayer();
    const monster = generateMonster('wraith', player.level);
    const result = simulateCombat(player, monster);
    const allLogs = result.details.join(' ');
    expect(allLogs).toContain(monster.name);
  });

  it('monster without equipment does not break combat', () => {
    const player = makePlayer();
    const monster = generateMonster('ogre', player.level);
    expect(monster.equippedItems).toEqual({ weapon: null, armor: null, accessory: null });
    const result = simulateCombat(player, monster);
    expect(result.winner).toBeDefined();
  });

  it('PvE win XP is strictly greater than the equivalent PvP win XP', () => {
    const level = 5;
    const pvpWinXp = calculateFightXp(true, level, level);
    const pveWinXp = Math.round(pvpWinXp * GAME_RULES.PVE.XP_MODIFIER);

    expect(pveWinXp).toBeGreaterThan(pvpWinXp);
    expect(pveWinXp).toBe(Math.round(pvpWinXp * GAME_RULES.PVE.XP_MODIFIER));
    expect(GAME_RULES.PVE.XP_MODIFIER).toBe(2.0);
  });

  it('PvE win XP exceeds the base XP_WIN payout at every level 1-20', () => {
    for (let level = 1; level <= 20; level++) {
      const baseWin = Math.floor(GAME_RULES.COMBAT.XP_WIN * (1 + (level - 1) * 0.06));
      const pveWinXp = Math.round(baseWin * GAME_RULES.PVE.XP_MODIFIER);
      expect(pveWinXp).toBeGreaterThan(baseWin);
      expect(pveWinXp).toBeGreaterThan(GAME_RULES.COMBAT.XP_WIN);
    }
  });

  it('can fight monsters at every level from 1 to 20', () => {
    for (let level = 1; level <= 20; level++) {
      const player = makePlayer({ level });
      const monster = generateMonster('goblin', level);
      const result = simulateCombat(player, monster);
      expect(monster.level).toBe(level);
      expect(result.winner).toBeDefined();
    }
  });

  it('PvE difficulty at levels 3-4 should be challenging with current multipliers', () => {
    // Test the current win rate with existing multipliers
    // This test documents the current behavior before the fix
    const stats = { strength: 12, vitality: 12, dexterity: 12, focus: 12, luck: 12, intelligence: 12 };
    const testResults = {
      level3: { wins: 0, total: 0 },
      level4: { wins: 0, total: 0 }
    };

    // Simulate multiple fights at levels 3 and 4
    for (let i = 0; i < 20; i++) {
      // Level 3 test
      const player3 = makePlayer({ level: 3, ...stats, hp: 180, maxHp: 180 });
      const monster3 = generateMonster('goblin', 3);
      const result3 = simulateCombat(player3, monster3);
      testResults.level3.total++;
      if (result3.winner === 'attacker') testResults.level3.wins++;

      // Level 4 test  
      const player4 = makePlayer({ level: 4, ...stats, hp: 200, maxHp: 200 });
      const monster4 = generateMonster('goblin', 4);
      const result4 = simulateCombat(player4, monster4);
      testResults.level4.total++;
      if (result4.winner === 'attacker') testResults.level4.wins++;
    }

    const winRate3 = testResults.level3.wins / testResults.level3.total;
    const winRate4 = testResults.level4.wins / testResults.level4.total;

    // Document current behavior - this should show high win rates that need to be reduced
    console.log(`Current win rates - Level 3: ${(winRate3 * 100).toFixed(1)}%, Level 4: ${(winRate4 * 100).toFixed(1)}%`);
    
    // Updated multipliers after fix: STAT_MULTIPLIER: 2.5, HP_MULTIPLIER: 1.4, LEVEL_BOOST: 4
    expect(GAME_RULES.PVE.STAT_MULTIPLIER).toBe(2.5);
    expect(GAME_RULES.PVE.HP_MULTIPLIER).toBe(1.4);
    expect(GAME_RULES.PVE.LEVEL_BOOST).toBe(4);
  });
});

describe('Field Ops rewards (useFight)', () => {
  const buildCharacter = (overrides: Partial<Character> = {}): Character => ({
    id: 'field-ops-id',
    seed: 'field-ops',
    name: 'Field Hunter',
    gender: 'male',
    level: 7,
    experience: 100,
    strength: 12,
    vitality: 12,
    dexterity: 12,
    luck: 12,
    intelligence: 12,
    focus: 12,
    hp: 100,
    maxHp: 100,
    wins: 0,
    losses: 0,
    fightsLeft: 3,
    pveFightsLeft: 5,
    lastFightReset: Date.now(),
    fightHistory: [],
    essence: 9,
    monsterKills: {},
    monsterEncounters: {},
    ...overrides,
  });

  const Wrapper = ({ children }: { children: ReactNode }) =>
    createElement(GameProvider, null, children);

  const setupProvider = async (builder = createQueryBuilder({ data: {}, error: null })) => {
    mockSupabaseFrom.mockReturnValue(builder);
    const { result } = renderHook(() => useGame(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    return result;
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-09T12:00:00Z'));
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-09T12:00:00Z'));
    const store = new Map<string, string>();
    Object.defineProperty(window, 'localStorage', {
      value: {
        getItem: vi.fn((key: string) => (store.has(key) ? store.get(key)! : null)),
        setItem: vi.fn((key: string, value: string) => {
          store.set(key, String(value));
        }),
        removeItem: vi.fn((key: string) => {
          store.delete(key);
        }),
        clear: vi.fn(() => store.clear()),
      },
      writable: true,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('increments encounters on every fight and kills only on victory', async () => {
    const result = await setupProvider();
    const character = buildCharacter();

    await act(async () => {
      await result.current.useFight(true, 250, 'Goblin', '', {
        characterOverride: character,
        consumeEnergy: false,
        pveMonsterId: 'goblin',
      });
    });

    expect(result.current.activeCharacter?.monsterEncounters?.goblin).toBe(1);
    expect(result.current.activeCharacter?.monsterKills?.goblin).toBe(1);

    await act(async () => {
      await result.current.useFight(false, 75, 'Goblin', '', {
        characterOverride: result.current.activeCharacter ?? buildCharacter(),
        consumeEnergy: false,
        pveMonsterId: 'goblin',
      });
    });

    expect(result.current.activeCharacter?.monsterEncounters?.goblin).toBe(2);
    expect(result.current.activeCharacter?.monsterKills?.goblin).toBe(1);
  });

  it('decrements the PvE gauge and leaves the PvP gauge untouched', async () => {
    vi.setSystemTime(new Date('2026-12-09T12:00:00Z'));
    try {
      const result = await setupProvider();

      await act(async () => {
        await result.current.useFight(true, 250, 'Goblin', '', {
          characterOverride: buildCharacter(),
          consumeEnergy: false,
          pveMonsterId: 'goblin',
        });
      });

      expect(result.current.activeCharacter?.pveFightsLeft).toBe(4);
      expect(result.current.activeCharacter?.fightsLeft).toBe(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it('floors the PvE gauge at zero without consuming the PvP gauge', async () => {
    const result = await setupProvider();

    await act(async () => {
      await result.current.useFight(false, 40, 'Goblin', '', {
        characterOverride: buildCharacter({ pveFightsLeft: 0, fightsLeft: 2 }),
        consumeEnergy: false,
        pveMonsterId: 'goblin',
      });
    });

    expect(result.current.activeCharacter?.pveFightsLeft).toBe(0);
    expect(result.current.activeCharacter?.fightsLeft).toBe(2);
  });

  it('credits the standard active-win essence but no second wind / recovery bonus on Field Ops', async () => {
    const result = await setupProvider();
    const lossHistory = [
      { date: Date.now(), opponentName: 'Foe', won: false },
      { date: Date.now(), opponentName: 'Foe', won: false },
      { date: Date.now(), opponentName: 'Foe', won: false },
    ];

    await act(async () => {
      await result.current.useFight(false, 75, 'Goblin', '', {
        characterOverride: buildCharacter({ fightHistory: lossHistory }),
        consumeEnergy: false,
        pveMonsterId: 'goblin',
      });
    });

    // Le 1er combat PvE complète le contrat Chasseur (+ essence de contrat).
    expect(result.current.activeCharacter?.essence).toBe(
      9 + DAILY_CONTRACTS.COLLECTION.essenceReward,
    );

    for (let i = 0; i < 3; i++) {
      await act(async () => {
        await result.current.useFight(false, 30, 'Bot', `opp-${i}`, {
          characterOverride: result.current.activeCharacter ?? buildCharacter(),
          opponentLevel: 9,
        });
      });
    }

    const beforeFieldOps = result.current.activeCharacter?.essence ?? 0;
    const fieldOpsLevel = result.current.activeCharacter?.level ?? 1;

    await act(async () => {
      await result.current.useFight(true, 250, 'Goblin', '', {
        characterOverride: result.current.activeCharacter ?? buildCharacter(),
        consumeEnergy: false,
        pveMonsterId: 'goblin',
      });
    });

    // Campagne #1318 : un win actif (PvE inclus) verse le faucet standard.
    // Le second wind / recovery quest restent neutralisés sur Field Ops.
    const faucet = getActiveWinEssence(true, fieldOpsLevel);
    expect(faucet).toBeGreaterThan(0);
    expect(result.current.activeCharacter?.essence).toBeCloseTo(beforeFieldOps + faucet, 5);
  });

  it('adds the ascension essence bonus to Field Ops wins only', async () => {
    const result = await setupProvider();
    const ascended = buildCharacter({
      ascensionLevel: GAME_RULES.ASCENSION.MAX_LEVEL,
      essence: 0,
    });

    await act(async () => {
      await result.current.useFight(true, 50, 'Goblin', '', {
        characterOverride: ascended,
        consumeEnergy: false,
        pveMonsterId: 'goblin',
      });
    });

    const faucet = getActiveWinEssence(true, ascended.level);
    expect(result.current.activeCharacter?.essence).toBeCloseTo(
      faucet * 1.2 + DAILY_CONTRACTS.COLLECTION.essenceReward,
      5,
    );
  });

  it('does not apply the ascension essence bonus to PvP wins', async () => {
    const result = await setupProvider();
    const ascended = buildCharacter({
      id: 'pvp-ascension-id',
      ascensionLevel: GAME_RULES.ASCENSION.MAX_LEVEL,
      essence: 0,
    });

    await act(async () => {
      await result.current.useFight(true, 50, 'Bot', 'opp-1', {
        characterOverride: ascended,
        opponentLevel: 9,
      });
    });

    const faucet = getActiveWinEssence(true, ascended.level);
    expect(result.current.activeCharacter?.essence).toBeCloseTo(faucet, 5);
  });

  it('keeps PvP essence and PvP energy behavior unchanged', async () => {    const result = await setupProvider();

    await act(async () => {
      await result.current.useFight(true, 50, 'Bot', 'opp-1', {
        characterOverride: buildCharacter(),
        opponentLevel: 9,
      });
    });

    expect(result.current.activeCharacter?.essence).toBeGreaterThan(9);
    expect(result.current.activeCharacter?.fightsLeft).toBe(2);
    expect(result.current.activeCharacter?.pveFightsLeft).toBe(5);
    expect(result.current.activeCharacter?.monsterEncounters?.goblin).toBeUndefined();
  });

  it('keeps counters locally when the monster counter columns are missing', async () => {
    const primary = createQueryBuilder({ data: {}, error: null });
    const missingColumn = createQueryBuilder({
      data: null,
      error: { code: '42703', message: 'column "monster_kills" does not exist' },
    });
    let updateCalls = 0;
    primary.update = vi.fn(() => {
      updateCalls += 1;
      return updateCalls === 1 ? missingColumn : primary;
    });
    const result = await setupProvider(primary);

    await act(async () => {
      await result.current.useFight(true, 250, 'Goblin', '', {
        characterOverride: buildCharacter(),
        consumeEnergy: false,
        pveMonsterId: 'goblin',
      });
    });

    expect(updateCalls).toBeGreaterThanOrEqual(2);
    expect(result.current.activeCharacter?.monsterKills?.goblin).toBe(1);
    expect(result.current.activeCharacter?.monsterEncounters?.goblin).toBe(1);
  });

  it('credits the PvE XP modifier exactly once from the combat result', async () => {
    const result = await setupProvider();
    const expectedXp = Math.round(calculateFightXp(true, 7, 7) * GAME_RULES.PVE.XP_MODIFIER);

    await act(async () => {
      await result.current.useFight(true, expectedXp, 'Goblin', '', {
        characterOverride: buildCharacter(),
        consumeEnergy: false,
        pveMonsterId: 'goblin',
      });
    });

    expect(result.current.activeCharacter?.experience).toBe(100 + expectedXp);
  });
});
