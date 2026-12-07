import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { supabase } from '../../config/supabase';
import { clearCacheForTesting, refreshRemoteConfig, setCacheForTesting } from '../../config/remoteConfig';
import { GAME_RULES } from '../../config/gameRules';
import { Character } from '../../types/Character';
import { getBossKillXp } from '../../utils/bossUtils';
import { calculateFightXp } from '../../utils/xpUtils';

vi.mock('../../config/supabase');

const mockSupabase = vi.mocked(supabase);

const makePlayer = (level: number): Character => ({
  seed: 'player-remote-xp',
  name: 'Remote XP Player',
  gender: 'male',
  level,
  experience: 0,
  strength: 17,
  vitality: 17,
  dexterity: 16,
  luck: 16,
  intelligence: 16,
  focus: 17,
  hp: 584,
  maxHp: 584,
  wins: 10,
  losses: 2,
  fightsLeft: 5,
  lastFightReset: Date.now(),
  equippedItems: { weapon: null, armor: null, accessory: null },
});

const fixVariance = () => vi.spyOn(Math, 'random').mockReturnValue(0.5);

const expectedBossKillXp = (player: Character, xpWin: number): number => {
  const levelScaling = 1 + (player.level - 1) * 0.06;
  return Math.round(xpWin * levelScaling * GAME_RULES.BOSS_TIERS.void_titan.XP_MODIFIER);
};

describe('COMBAT.XP_WIN / COMBAT.XP_LOSS remote config', () => {
  beforeEach(() => {
    clearCacheForTesting();
    vi.clearAllMocks();
  });

  afterEach(() => {
    clearCacheForTesting();
    vi.restoreAllMocks();
  });

  it('keeps the local rules when no remote config is loaded', () => {
    fixVariance();

    expect(calculateFightXp(true, 1)).toBe(GAME_RULES.COMBAT.XP_WIN);
    expect(calculateFightXp(false, 1)).toBe(GAME_RULES.COMBAT.XP_LOSS);
  });

  it('applies the remote overrides to fight XP', () => {
    setCacheForTesting({ 'COMBAT.XP_WIN': 180, 'COMBAT.XP_LOSS': 60 });
    fixVariance();

    expect(calculateFightXp(true, 1)).toBe(180);
    expect(calculateFightXp(false, 1)).toBe(60);
  });

  it('applies the remote XP_WIN override to boss kill XP', () => {
    const player = makePlayer(30);
    setCacheForTesting({ 'COMBAT.XP_WIN': 180 });

    expect(getBossKillXp(player)).toBe(expectedBossKillXp(player, 180));
    expect(getBossKillXp(player)).not.toBe(expectedBossKillXp(player, GAME_RULES.COMBAT.XP_WIN));
  });

  it('falls back to local values when the remote load hits a network error', async () => {
    mockSupabase.from.mockImplementation(() => {
      throw new Error('network down');
    });

    await refreshRemoteConfig();

    const player = makePlayer(30);
    fixVariance();
    expect(calculateFightXp(true, 1)).toBe(GAME_RULES.COMBAT.XP_WIN);
    expect(calculateFightXp(false, 1)).toBe(GAME_RULES.COMBAT.XP_LOSS);
    expect(getBossKillXp(player)).toBe(expectedBossKillXp(player, GAME_RULES.COMBAT.XP_WIN));
  });
});
