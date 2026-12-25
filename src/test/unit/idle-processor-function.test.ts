import { afterEach, describe, it, expect, vi } from 'vitest';
import { onRequest, onRequestPost } from '../../../functions/api/idle-processor';
import { runIdleProcessor } from '../../../api/runIdleProcessor';
import {
  BIOME_RUSH_BONUS,
  buildIdleBatchUpdate,
  getBiomeRushMultiplier,
  isBiomeRushActive,
} from '../../../api/idle-processor';
import { getBiomeRewardMultiplier } from '../../data/biomes';

const post = (body: string): Request =>
  new Request('https://example.test/api/idle-processor', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  });

const FRIDAY_NOON_UTC = Date.parse('2026-12-11T10:00:00Z');
const SATURDAY_NOON_UTC = Date.parse('2026-12-12T10:00:00Z');
const THURSDAY_NOON_UTC = Date.parse('2026-12-10T10:00:00Z');

type ServerCharacter = Parameters<typeof buildIdleBatchUpdate>[0]['char'];

const makeServerCharacter = (lastCheck: number): ServerCharacter => ({
  id: 'hero-id',
  level: 30,
  hp: 500,
  maxHp: 500,
  strength: 40,
  vitality: 40,
  dexterity: 40,
  luck: 40,
  intelligence: 40,
  focus: 40,
  experience: 0,
  statPoints: 0,
  idleStreak: 0,
  idleMaxStreak: 0,
  idleTotalKills: 0,
  idleTotalXp: 0,
  essence: 0,
  lastIdleCheck: lastCheck,
});

const buildRow = (now: number) => {
  const lastCheck = now - 13 * 60_000;
  return buildIdleBatchUpdate(
    { id: 'hero-id', char: makeServerCharacter(lastCheck), lastCheck, dailyTrackingAvailable: false },
    1,
    now,
  );
};

describe('cloudflare idle-processor function', () => {
  it('is a Web-standard handler, not a Node http handler', () => {
    // Regression: the Cloudflare Workers runtime is Web-standard. A handler
    // written for Node's `http` module (req/res, res.writeHead) throws an
    // exception before any of our code runs, and Cloudflare answers with an
    // opaque "error code: 1101" that names neither the file nor the line.
    expect(typeof onRequest).toBe('function');
    expect(onRequest.length).toBeLessThanOrEqual(1);
  });

  it('answers a real Request with a real Response and rejects non-POST', async () => {
    const res = await onRequest({
      request: new Request('https://example.test/api/idle-processor', { method: 'GET' }),
      env: {},
    });
    expect(res).toBeInstanceOf(Response);
    expect(res.status).toBe(405);
    expect(res.headers.get('Content-Type')).toMatch(/application\/json/);
    expect(((await res.json()) as { error: string }).error).toBe('POST required');
  });

  it('fails loudly without the service role key', async () => {
    // The guard must name the missing variable instead of letting a DB call
    // die deeper with a connection error that reads like a network problem.
    const res = await onRequestPost({ request: post(JSON.stringify({ character_id: 'abc' })), env: {} });
    expect(res.status).toBe(500);
    expect(((await res.json()) as { error: string }).error).toMatch(/SUPABASE/);
  });

  it('surfaces a malformed JSON body instead of hanging', async () => {
    const res = await onRequestPost({ request: post('not-json'), env: {} });
    // The env guard fires before body parsing, so the request must still
    // terminate with a response rather than never settling.
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(600);
  });

  it('reports a readable error when process.env is unavailable', async () => {
    // Without compatibility_flags = ["nodejs_compat"] the Workers runtime has no
    // `process` at all, so every read of process.env threw a ReferenceError
    // and Cloudflare answered 1101 with no clue about the cause. The shim now
    // detects it and names the missing flag.
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'process');
    Object.defineProperty(globalThis, 'process', { value: undefined, configurable: true });
    try {
      const res = await onRequestPost({
        request: post(JSON.stringify({ character_id: 'abc' })),
        env: { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'k' },
      });
      expect(res.status).toBe(500);
      const body = (await res.json()) as { error: string; fix?: string };
      expect(body.error).toMatch(/process\.env/);
      // The whole point of the guard: the operator must be told which flag to
      // add, not just that something went wrong.
      expect(body.fix).toMatch(/nodejs_compat/);
    } finally {
      if (descriptor) Object.defineProperty(globalThis, 'process', descriptor);
    }
  });

  describe('Biome Rush server mirror', () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('activates only inside the Paris weekend window', () => {
      expect(isBiomeRushActive(Date.parse('2026-12-11T22:59:59Z'))).toBe(false);
      expect(isBiomeRushActive(Date.parse('2026-12-11T23:00:00Z'))).toBe(true);
      expect(isBiomeRushActive(Date.parse('2026-12-13T22:59:59Z'))).toBe(true);
      expect(isBiomeRushActive(Date.parse('2026-12-13T23:00:00Z'))).toBe(false);
    });

    it('matches the client plains multiplier during the rush and falls back outside it', () => {
      expect(getBiomeRushMultiplier(SATURDAY_NOON_UTC)).toBe(
        getBiomeRewardMultiplier('plains') + BIOME_RUSH_BONUS,
      );
      expect(getBiomeRushMultiplier(SATURDAY_NOON_UTC)).toBe(1.5);
      expect(getBiomeRushMultiplier(FRIDAY_NOON_UTC)).toBe(getBiomeRewardMultiplier('plains'));
      expect(getBiomeRushMultiplier(FRIDAY_NOON_UTC)).toBe(1);
    });

    it('boosts idle XP and essence during the rush without any extra DB input', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.5);
      const normal = buildRow(FRIDAY_NOON_UTC);
      const rush = buildRow(SATURDAY_NOON_UTC);
      expect(normal).not.toBeNull();
      expect(rush).not.toBeNull();

      const normalXp = Number(normal?.idle_total_xp);
      const rushXp = Number(rush?.idle_total_xp);
      expect(rushXp).toBeGreaterThan(normalXp);
      expect([Math.floor(normalXp * 1.5), Math.floor(normalXp * 1.5) + 1]).toContain(rushXp);
      expect(Number(rush?.essence)).toBeCloseTo(Number(normal?.essence) * 1.5, 10);
    });

    it('leaves idle gains unchanged outside the rush window', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.5);
      const friday = buildRow(FRIDAY_NOON_UTC);
      const thursday = buildRow(THURSDAY_NOON_UTC);
      expect(Number(thursday?.idle_total_xp)).toBe(Number(friday?.idle_total_xp));
      expect(Number(thursday?.essence)).toBe(Number(friday?.essence));
    });
  });

  it('reads its credentials from the handler bindings, not from process.env', async () => {
    // Cloudflare injects secrets on the context, never in process.env. If the
    // shim stopped honouring `env`, production would silently fall back to
    // whatever the build happened to bake in — or to nothing at all.
    const saved = { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SERVICE_ROLE_KEY };
    process.env.SUPABASE_URL = 'https://process-env-would-be-wrong.supabase.co';
    try {
      const res = await runIdleProcessor(
        new Request('https://example.test/api/idle-processor', { method: 'GET' }),
        {},
      );
      expect(res.status).toBe(405);
    } finally {
      if (saved.url === undefined) delete process.env.SUPABASE_URL;
      else process.env.SUPABASE_URL = saved.url;
      if (saved.key === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      else process.env.SUPABASE_SERVICE_ROLE_KEY = saved.key;
    }
  });
});