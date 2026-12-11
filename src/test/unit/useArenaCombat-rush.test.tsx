import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useArenaCombat } from '../../hooks/useArenaCombat';
import type { Character } from '../../types/Character';
import { getRushBiomeId } from '../../utils/biomeRushUtils';

const { getRandomMonsterIdMock } = vi.hoisted(() => ({
  getRandomMonsterIdMock: vi.fn(),
}));

vi.mock('../../utils/monsterUtils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../utils/monsterUtils')>();
  return {
    ...actual,
    getRandomMonsterId: (...args: unknown[]) => getRandomMonsterIdMock(...args),
  };
});

const makeCharacter = (overrides: Partial<Character> = {}): Character => ({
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
  pveFightsLeft: 5,
  lastFightReset: 0,
  equippedItems: { weapon: null, armor: null, accessory: null },
  ...overrides,
});

const buildOptions = () => ({
  character: makeCharacter(),
  isOfflineMode: false,
  connectionMessage: 'offline',
  ensureConnection: vi.fn().mockResolvedValue(true),
  openModal: vi.fn(),
  startMatchmaking: vi.fn().mockResolvedValue(null),
  findPreviewOpponent: vi.fn().mockResolvedValue(null),
  useFight: vi.fn().mockResolvedValue(null),
  useBossFight: vi.fn().mockResolvedValue(null),
  onLevelUp: vi.fn(),
  salvageItems: vi.fn().mockResolvedValue(null),
});

const launchFieldOps = async () => {
  const options = buildOptions();
  const { result } = renderHook(() => useArenaCombat(options));
  await act(async () => {
    await result.current.onFight();
  });
  return result;
};

describe('useArenaCombat - rush spawn context', () => {
  beforeEach(() => {
    getRandomMonsterIdMock.mockReset();
    getRandomMonsterIdMock.mockReturnValue('goblin');
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('forwards the rush spawn context during the Biome Rush window', async () => {
    vi.setSystemTime(new Date('2026-12-12T12:00:00Z'));
    await launchFieldOps();

    expect(getRandomMonsterIdMock).toHaveBeenCalledWith(
      10,
      'plains',
      undefined,
      { biomeId: getRushBiomeId(new Date()), unlockedBiomeIds: ['plains'] },
    );
  });

  it('omits the rush spawn context outside the rush window', async () => {
    vi.setSystemTime(new Date('2026-12-09T12:00:00Z'));
    await launchFieldOps();

    expect(getRandomMonsterIdMock).toHaveBeenCalledWith(10, 'plains', undefined, undefined);
  });
});
