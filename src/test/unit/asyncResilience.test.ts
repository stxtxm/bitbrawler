import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  DEFAULT_REQUEST_TIMEOUT_MS,
  YIELD_EVERY_N_FIGHTS,
  RequestTimeoutError,
  fetchWithTimeout,
  shouldYield,
  yieldToMainThread,
} from '../../utils/asyncResilience';

describe('asyncResilience — request timeouts', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('exposes a bounded default timeout compatible with QA action timeouts', () => {
    expect(DEFAULT_REQUEST_TIMEOUT_MS).toBeGreaterThan(0);
    expect(DEFAULT_REQUEST_TIMEOUT_MS).toBeLessThanOrEqual(10_000);
  });

  it('returns the response and passes through the init options when the request resolves in time', async () => {
    const response = { ok: true, status: 200 } as Response;
    const fetchMock = vi.fn().mockResolvedValue(response);
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchWithTimeout('/api/idle-processor', {
      method: 'POST',
      body: '{}',
    });

    expect(result).toBe(response);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.method).toBe('POST');
    expect(init.body).toBe('{}');
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('aborts the in-flight request and rejects with RequestTimeoutError after the timeout', async () => {
    let capturedSignal: AbortSignal | undefined;
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      capturedSignal = init?.signal ?? undefined;
      return new Promise<Response>((_resolve, reject) => {
        capturedSignal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const pending = fetchWithTimeout('/api/idle-processor', { method: 'POST' }, 5000);
    const assertion = expect(pending).rejects.toBeInstanceOf(RequestTimeoutError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(capturedSignal?.aborted).toBe(false);

    await vi.advanceTimersByTimeAsync(4999);
    expect(capturedSignal?.aborted).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    await assertion;
    expect(capturedSignal?.aborted).toBe(true);
  });

  it('still rejects with RequestTimeoutError when a mocked fetch ignores the abort signal', async () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})));

    const pending = fetchWithTimeout('/api/idle-processor', {}, 2000);
    const assertion = expect(pending).rejects.toBeInstanceOf(RequestTimeoutError);
    await vi.advanceTimersByTimeAsync(2000);
    await assertion;
  });

  it('propagates the original error for non-timeout failures and clears the timeout', async () => {
    const networkError = new Error('ECONNRESET');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(networkError));

    await expect(fetchWithTimeout('/api/idle-processor', {}, 5000)).rejects.toBe(networkError);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('honours an external AbortSignal and cleans up the timeout', async () => {
    const external = new AbortController();
    vi.stubGlobal('fetch', vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    }));

    const pending = fetchWithTimeout('/api/idle-processor', { signal: external.signal }, 5000);
    const assertion = expect(pending).rejects.not.toBeInstanceOf(RequestTimeoutError);
    external.abort(new Error('cancelled'));

    await assertion;
    expect(vi.getTimerCount()).toBe(0);
  });

  it('clears the timer after a successful request', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true } as Response));

    await fetchWithTimeout('/api/idle-processor', {}, 5000);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('asyncResilience — cooperative yielding', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('yields via scheduler.yield when available', async () => {
    const schedulerYield = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('scheduler', { yield: schedulerYield });

    await yieldToMainThread();
    expect(schedulerYield).toHaveBeenCalledTimes(1);
  });

  it('falls back to a macrotask when scheduler.yield is unavailable', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('scheduler', undefined);

    let done = false;
    const pending = yieldToMainThread().then(() => {
      done = true;
    });
    await Promise.resolve();
    expect(done).toBe(false);

    await vi.advanceTimersByTimeAsync(0);
    await pending;
    expect(done).toBe(true);
  });

  it('yields every N iterations in long loops and never on iteration 0', () => {
    expect(YIELD_EVERY_N_FIGHTS).toBeGreaterThan(0);
    expect(shouldYield(0)).toBe(false);
    for (let i = 1; i < YIELD_EVERY_N_FIGHTS; i++) {
      expect(shouldYield(i)).toBe(false);
    }
    expect(shouldYield(YIELD_EVERY_N_FIGHTS)).toBe(true);
    expect(shouldYield(YIELD_EVERY_N_FIGHTS * 2)).toBe(true);
    expect(shouldYield(3, 0)).toBe(false);
  });
});
