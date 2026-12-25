import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { RequestTimeoutError } from '../../utils/asyncResilience';
import { IDLE_REQUEST_TIMEOUT_MS, postIdleProcessor } from '../../utils/idleApi';
import { useIdleCombat } from '../../hooks/useIdleCombat';
import { Character } from '../../types/Character';
import { MONSTER_ASSETS } from '../../data/monsterAssets';

const { generateMonsterForPlayerMock } = vi.hoisted(() => ({
  generateMonsterForPlayerMock: vi.fn(),
}));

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
  experience: 4800,
  strength: 20,
  vitality: 20,
  dexterity: 20,
  luck: 20,
  intelligence: 20,
  focus: 20,
  hp: 180,
  maxHp: 180,
  wins: 10,
  losses: 5,
  fightsLeft: 5,
  lastFightReset: 0,
  inventory: [],
  equippedItems: { weapon: null, armor: null, accessory: null },
  essence: 12,
  lastActive: 0,
  lastIdleCheck: 0,
  ...overrides,
});

describe('idle processor network resilience', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-09-14T10:00:00Z'));
    vi.stubGlobal('ResizeObserver', vi.fn(() => ({ observe: vi.fn(), disconnect: vi.fn() })));
    generateMonsterForPlayerMock.mockReturnValue({
      character: makeCharacter({ seed: 'monster_goblin', name: 'Goblin', isBot: true, experience: 0 }),
      def: MONSTER_ASSETS.find((m) => m.id === 'goblin')!,
    });
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('bounds the idle processor request below the QA action timeout', () => {
    expect(IDLE_REQUEST_TIMEOUT_MS).toBeGreaterThan(0);
    expect(IDLE_REQUEST_TIMEOUT_MS).toBeLessThanOrEqual(10_000);
  });

  it('posts the character id and aborts with RequestTimeoutError when the server hangs', async () => {
    let capturedInit: RequestInit | undefined;
    vi.stubGlobal('fetch', vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      capturedInit = init;
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    }));

    const pending = postIdleProcessor('hero-id');
    const assertion = expect(pending).rejects.toBeInstanceOf(RequestTimeoutError);
    expect(capturedInit?.method).toBe('POST');
    expect(capturedInit?.body).toBe(JSON.stringify({ character_id: 'hero-id' }));

    await vi.advanceTimersByTimeAsync(IDLE_REQUEST_TIMEOUT_MS);
    await assertion;
    expect(capturedInit?.signal?.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('falls back to local idle gains when the server never responds', async () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})));
    const onCharacterUpdate = vi.fn();
    const away = Date.now() - 60 * 60_000;
    const character = makeCharacter({ lastActive: away, lastIdleCheck: away });

    renderHook(() =>
      useIdleCombat({
        character,
        isPaused: true,
        onCharacterUpdate,
        onSyncCharacter: vi.fn(),
        onLevelUp: vi.fn(),
      }),
    );

    expect(onCharacterUpdate).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(IDLE_REQUEST_TIMEOUT_MS + 100);
    });
    expect(onCharacterUpdate).toHaveBeenCalled();
    const updated = onCharacterUpdate.mock.calls[0][0] as Character;
    expect(updated.experience).toBeGreaterThan(character.experience);
    expect(updated.lastActive).toBeGreaterThan(away);
  });
});
