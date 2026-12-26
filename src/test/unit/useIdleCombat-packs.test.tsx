import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useIdleCombat } from '../../hooks/useIdleCombat';
import { Character } from '../../types/Character';
import { getIdleWinEssence } from '../../config/gameRules';
import { calculateIdleEssence } from '../../utils/idleXpUtils';

import { applyEquipmentToCharacter } from '../../utils/equipmentUtils';
import { calculateCombatStats } from '../../utils/combatUtils';
import { getReferenceMonster } from '../../utils/monsterUtils';
import { computeEfficiency, calculateStatEssenceMultiplier } from '../../utils/idleEfficiencyUtils';

const { generateMock, simMock } = vi.hoisted(() => ({
  generateMock: vi.fn(),
  simMock: vi.fn(),
}));

vi.mock('../../utils/monsterUtils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../utils/monsterUtils')>();
  return {
    ...actual,
    generateMonsterForPlayer: (...args: unknown[]) => generateMock(...args),
    getReferenceMonster: vi.fn(() => ({
      level: 5, seed: 'reference', name: 'Reference', gender: 'male',
      experience: 0, strength: 10, vitality: 10, dexterity: 10, luck: 10,
      intelligence: 10, focus: 10, hp: 100, maxHp: 100, wins: 0, losses: 0,
      fightsLeft: 0, lastFightReset: 0,
      equippedItems: { weapon: null, armor: null, accessory: null },
    })),
  };
});

vi.mock('../../utils/combatUtils', async (importOriginal) => {
  const mod = await importOriginal<typeof import('../../utils/combatUtils')>();
  return {
    ...mod,
    simulateCombat: (...args: unknown[]) => simMock(...args),
    calculateCombatStats: mod.calculateCombatStats,
  };
});

vi.mock('../../data/liveOps', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../data/liveOps')>();
  return {
    ...actual,
    isBurstActive: () => false,
  };
});

vi.mock('../../utils/biomeSurge', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../utils/biomeSurge')>();
  return {
    ...actual,
    getSurgeEssenceMultiplier: () => 1,
  };
});

vi.mock('../../utils/biomeRushUtils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../utils/biomeRushUtils')>();
  return {
    ...actual,
    isRushActive: () => false,
  };
});


const makeCharacter = (overrides: Partial<Character> = {}): Character => ({
  id: 'hero-id',
  seed: 'hero-seed',
  name: 'Test Hero',
  gender: 'male',
  level: 25,
  experience: 0,
  strength: 30,
  vitality: 30,
  dexterity: 30,
  luck: 30,
  intelligence: 30,
  focus: 30,
  hp: 200,
  maxHp: 200,
  wins: 0,
  losses: 0,
  fightsLeft: 5,
  lastFightReset: 0,
  lastActive: 0,
  equippedItems: { weapon: null, armor: null, accessory: null },
  ...overrides,
});

const weakMonster = (id: string, name: string) => ({
  character: {
    level: 1, seed: id, name, gender: 'male', experience: 0,
    strength: 1, vitality: 1, dexterity: 1, luck: 1, intelligence: 1, focus: 1,
    hp: 10, maxHp: 10, wins: 0, losses: 0, fightsLeft: 0, lastFightReset: 0,
    equippedItems: { weapon: null, armor: null, accessory: null },
  },
  def: { id, name },
});

describe('useIdleCombat packs', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-14T12:00:00Z'));
    generateMock.mockReset();
    simMock.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function setup(script: Array<'win' | 'lose'>, monsterIds: string[], characterOverrides: Partial<Character> = {}) {
    let genCall = 0;
    let simCall = 0;
    const ids = [...monsterIds];
    generateMock.mockImplementation(() => {
      const id = ids[genCall % ids.length] ?? 'goblin';
      genCall++;
      return weakMonster(id, id);
    });
    simMock.mockImplementation((attacker: Character) => {
      const outcome = script[Math.min(simCall, script.length - 1)];
      simCall++;
      if (outcome === 'lose') {
        return { winner: 'defender', timeline: [{ attackerHp: 0, defenderHp: 10 }] };
      }
      return { winner: 'attacker', timeline: [{ attackerHp: (attacker.hp ?? 100) - 5, defenderHp: 0 }] };
    });
    const onCharacterUpdate = vi.fn();
    const onSyncCharacter = vi.fn();
    const onLevelUp = vi.fn();
    const { result } = renderHook(() =>
      useIdleCombat({
        character: makeCharacter(characterOverrides),
        isPaused: false,
        onCharacterUpdate,
        onSyncCharacter,
        onLevelUp,
      }),
    );
    return { result, onCharacterUpdate };
  }

  const neutralStats: Partial<Character> = {
    strength: 10,
    vitality: 10,
    dexterity: 10,
    luck: 10,
    intelligence: 10,
    focus: 10,
  };

  function advanceUntilQuiescent(result: { current: { combatLog: unknown[]; currentMonster: unknown; packInfo: unknown } }, targetLog: number, maxSteps = 1500) {
    for (let i = 0; i < maxSteps; i++) {
      const r = result.current;
      if (r.combatLog.length >= targetLog && !r.currentMonster && !r.packInfo) return;
      act(() => {
        vi.advanceTimersByTime(100);
      });
    }
    throw new Error(
      `stuck: log=${result.current.combatLog.length}/${targetLog} monster=${result.current.currentMonster} pack=${JSON.stringify(result.current.packInfo)}`,
    );
  }

  function samplePack(result: { current: { packInfo: unknown; combatLog: unknown[] } }, steps = 200) {
    const seen: string[] = [];
    for (let i = 0; i < steps; i++) {
      const p = result.current.packInfo as { size: number; index: number } | null;
      const key = p ? `${p.size}:${p.index}` : 'null';
      if (seen[seen.length - 1] !== key) seen.push(key);
      act(() => {
        vi.advanceTimersByTime(100);
      });
      if (key === 'null' && seen.length > 2 && result.current.combatLog.length >= 10) break;
    }
    return seen;
  }

  it('fights 7 singles then a 3-pack on the 8th visit (level 25)', () => {
    const { result } = setup(
      Array(30).fill('win'),
      ['goblin', 'ogre', 'wraith'],
    );
    advanceUntilQuiescent(result, 7);
    expect(result.current.combatLog.length).toBe(7);
    expect(result.current.packInfo).toBeNull();
    const seen = samplePack(result);
    expect(seen).toContain('3:0');
    expect(seen).toContain('3:1');
    expect(seen).toContain('3:2');
    expect(seen[seen.length - 1]).toBe('null');
    expect(result.current.combatLog.length).toBe(10);
    expect(result.current.currentMonster).toBeNull();
  });

  it('records every idle encounter and only counts wins as kills', () => {
    const script: Array<'win' | 'lose' | 'win'> = ['win', 'lose', 'win'];
    const ids = ['goblin', 'ogre', 'wraith'];
    let genCall = 0;
    let simCall = 0;
    generateMock.mockImplementation(() => {
      const id = ids[genCall % ids.length] ?? 'goblin';
      genCall++;
      return weakMonster(id, id);
    });
    simMock.mockImplementation(() => {
      const outcome = script[Math.min(simCall, script.length - 1)];
      simCall++;
      return outcome === 'lose'
        ? { winner: 'defender', timeline: [{ attackerHp: 0, defenderHp: 10 }] }
        : { winner: 'attacker', timeline: [{ attackerHp: 95, defenderHp: 0 }] };
    });

    let current = makeCharacter();
    let rerender: (props: { character: Character }) => void = () => {};
    const onSyncCharacter = vi.fn();
    const onLevelUp = vi.fn();
    const onCharacterUpdate = vi.fn((char: Character) => {
      current = char;
      rerender({ character: current });
    });
    const rendered = renderHook(
      ({ character }: { character: Character }) =>
        useIdleCombat({
          character,
          isPaused: false,
          onCharacterUpdate,
          onSyncCharacter,
          onLevelUp,
        }),
      { initialProps: { character: current } },
    );
    rerender = rendered.rerender;

    advanceUntilQuiescent(rendered.result, 3);

    const lastUpdate = onCharacterUpdate.mock.calls[onCharacterUpdate.mock.calls.length - 1][0] as Character;
    expect(lastUpdate.monsterEncounters).toEqual({ goblin: 1, ogre: 1, wraith: 1 });
    expect(lastUpdate.monsterKills).toEqual({ goblin: 1, wraith: 1 });
  });

  it('never wounds in idle: every pack member faces arrival-shape HP', () => {
    const { result, onCharacterUpdate } = setup(
      Array(30).fill('win'),
      ['goblin', 'ogre', 'wraith'],
    );
    advanceUntilQuiescent(result, 7);
    const preCalls = simMock.mock.calls.map(([attacker]) => (attacker as Character).hp);
    advanceUntilQuiescent(result, 10);
    const packPres = simMock.mock.calls.slice(preCalls.length).map(([attacker]) => (attacker as Character).hp);
    expect(packPres.length).toBe(3);
    expect(packPres.every((hp) => hp === 200)).toBe(true);
    const lastUpdate = onCharacterUpdate.mock.calls[onCharacterUpdate.mock.calls.length - 1][0] as Character;
    expect(lastUpdate.hp).toBe(200);
  });

  it('stops the pack early on defeat, keeps partial kills, resets streak', () => {
    const script: Array<'win' | 'lose'> = [...Array(8).fill('win'), 'lose', ...Array(10).fill('win')];
    const { result } = setup(script, ['goblin', 'ogre']);
    advanceUntilQuiescent(result, 7);
    expect(result.current.currentStreak).toBe(7);
    advanceUntilQuiescent(result, 9);
    expect(result.current.combatLog.length).toBe(9);
    expect(result.current.currentStreak).toBe(0);
    expect(result.current.lastCombatResult).toBe('lose');
    expect(result.current.packInfo).toBeNull();
    expect(result.current.currentMonster).toBeNull();
  });

  it('cycles pack monsters in order on screen', () => {    const { result } = setup(Array(30).fill('win'), ['goblin', 'ogre', 'wraith']);
    advanceUntilQuiescent(result, 7);
    const seen: Array<string | null> = [];
    for (let i = 0; i < 600; i++) {
      const m = result.current.currentMonster;
      if (seen[seen.length - 1] !== m) seen.push(m);
      if (result.current.combatLog.length >= 10 && !m && !result.current.packInfo) break;
      act(() => {
        vi.advanceTimersByTime(100);
      });
    }
    expect(seen).toContain('goblin');
    expect(seen).toContain('ogre');
    expect(seen).toContain('wraith');
    expect(seen[seen.length - 1]).toBeNull();
  });

  it('crowns the 20th visit with an enraged elite (level+8, essence x2)', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const { result, onCharacterUpdate } = setup(Array(60).fill('win'), ['goblin']);
    // defender levels per sim call: 23 normal kills at 24, then elite at 28
    // (no level-ups mid-test: thresholds dwarf 24 kills of XP)
    advanceUntilQuiescent(result, 23);
    const defenderLevels = simMock.mock.calls.map(([, defender]) => (defender as Character).level);
    expect(defenderLevels.length).toBeGreaterThanOrEqual(23);
    expect(defenderLevels.slice(0, 23).every((lvl) => lvl === 1)).toBe(true);
    // elite banner + aura state during the elite visit
    let sawElite = false;
    for (let i = 0; i < 600; i++) {
      if (result.current.eliteName) {
        sawElite = true;
        expect(result.current.eliteElement).not.toBeNull();
        break;
      }
      if (result.current.combatLog.length >= 24) break;
      act(() => {
        vi.advanceTimersByTime(100);
      });
    }
    expect(sawElite).toBe(true);
    advanceUntilQuiescent(result, 24);
    const eliteDefenderLevels = simMock.mock.calls.slice(23).map(([, defender]) => (defender as Character).level);
    expect(eliteDefenderLevels[0]).toBe(29);
    // essence ratio elite vs previous normal kill: exactly x2 (same level)
    const snaps = onCharacterUpdate.mock.calls
      .map(([c]) => c as Character)
      .filter((c, idx, arr) => idx === 0 || c.idleTotalKills !== arr[idx - 1].idleTotalKills);
    const kill23 = snaps.find((c) => c.idleTotalKills === 23)!;
    const kill24 = snaps.find((c) => c.idleTotalKills === 24)!;
    expect(kill23).toBeDefined();
    expect(kill24).toBeDefined();
    const idx23 = snaps.indexOf(kill23);
    const prev23 = idx23 > 0 ? snaps[idx23 - 1].essence ?? 0 : 0;
    const idx24 = snaps.indexOf(kill24);
    const prev24 = snaps[idx24 - 1].essence ?? 0;
    expect(kill24.level).toBe(kill23.level);
    expect((kill24.essence ?? 0) - prev24).toBeCloseTo(((kill23.essence ?? 0) - prev23) * 2, 6);
  });

  describe('essence faucet', () => {
    function expectedEssence(level: number) {
      const effectiveChar = applyEquipmentToCharacter(makeCharacter({ level, ...neutralStats }));
      const playerStats = calculateCombatStats(effectiveChar);
      const monsterStats = calculateCombatStats(getReferenceMonster(effectiveChar.level));
      const eff = computeEfficiency(playerStats, monsterStats, effectiveChar.dexterity ?? 10);
      const statMultiplier = calculateStatEssenceMultiplier(effectiveChar.intelligence ?? 10, effectiveChar.focus ?? 10);
      const perWin = getIdleWinEssence(true, level) * statMultiplier * eff.xpBonusMultiplier;
      const perMinute = Math.round(perWin * (60000 / eff.effectiveInterval) * 100) / 100;
      return { perWin, perMinute, xpBonus: eff.xpBonusMultiplier };
    }

    it.each([
      [1, 0.52],
      [20, 0.9],
      [50, 1.5],
      [60, 1.5],
    ])('credits the idle win faucet at level %i (%f before multipliers)', (level, base) => {
      expect(getIdleWinEssence(true, level)).toBe(base);
      const { result, onCharacterUpdate } = setup(['win'], ['goblin'], { level, ...neutralStats });
      advanceUntilQuiescent(result, 1);
      const update = onCharacterUpdate.mock.calls[0][0] as Character;
      expect(update.essence).toBeCloseTo(expectedEssence(level).perWin, 6);
      expect(update.essence).toBeGreaterThanOrEqual(base);
    });

    it('keeps the legacy loss essence instead of the win faucet on defeat', () => {
      const { result, onCharacterUpdate } = setup(['lose'], ['goblin'], { level: 20, ...neutralStats });
      advanceUntilQuiescent(result, 1);
      const update = onCharacterUpdate.mock.calls[0][0] as Character;
      const statMultiplier = calculateStatEssenceMultiplier(10, 10);
      expect(update.essence).toBeCloseTo(
        calculateIdleEssence(false, 20, 10, 10) * expectedEssence(20).xpBonus,
        6,
      );
      expect(update.essence).toBeLessThan(getIdleWinEssence(true, 20) * statMultiplier);
    });

    it('reflects the win faucet in the displayed essence per minute', () => {
      const { result } = setup(['win'], ['goblin'], { level: 20, ...neutralStats });
      expect(result.current.efficiencyData?.essencePerMinute).toBeCloseTo(
        expectedEssence(20).perMinute,
        2,
      );
    });

    it('never regresses a fresher essence when the local catch-up credits offline gains', async () => {
      let rejectFetch: (err: Error) => void = () => {};
      vi.stubGlobal('fetch', vi.fn(() => new Promise((_resolve, reject) => {
        rejectFetch = reject;
      })));
      generateMock.mockImplementation(() => weakMonster('goblin', 'goblin'));
      simMock.mockImplementation(() => ({
        winner: 'attacker',
        timeline: [{ attackerHp: 95, defenderHp: 0 }],
      }));

      const away = Date.now() - 60 * 60_000;
      const stale = makeCharacter({ level: 25, essence: 0, lastActive: away, lastIdleCheck: away });
      const fresher: Character = { ...stale, essence: 100 };
      const onCharacterUpdate = vi.fn();
      const { rerender } = renderHook(
        ({ character }: { character: Character }) =>
          useIdleCombat({
            character,
            isPaused: true,
            onCharacterUpdate,
            onSyncCharacter: vi.fn(),
            onLevelUp: vi.fn(),
          }),
        { initialProps: { character: stale } },
      );

      rerender({ character: fresher });
      await act(async () => {
        rejectFetch(new Error('offline'));
      });
      await act(async () => {});

      const updates = onCharacterUpdate.mock.calls.map(([c]) => c as Character);
      expect(updates.length).toBeGreaterThan(0);
      const last = updates[updates.length - 1];
      expect(last.essence).toBeGreaterThanOrEqual(100);
      expect(last.essence).toBeGreaterThanOrEqual(0);
    });
  });
});
