export const DEFAULT_REQUEST_TIMEOUT_MS = 8000;
export const YIELD_EVERY_N_FIGHTS = 16;

export class RequestTimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`Request timed out after ${timeoutMs}ms`);
    this.name = 'RequestTimeoutError';
  }
}

interface SchedulerLike {
  yield?: () => Promise<void>;
}

export function yieldToMainThread(): Promise<void> {
  const scheduler = (globalThis as { scheduler?: SchedulerLike }).scheduler;
  if (scheduler && typeof scheduler.yield === 'function') {
    return scheduler.yield();
  }
  return new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });
}

export function shouldYield(index: number, every: number = YIELD_EVERY_N_FIGHTS): boolean {
  return every > 0 && index > 0 && index % every === 0;
}

export function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs: number = DEFAULT_REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const externalSignal = init.signal;
  if (externalSignal?.aborted) {
    return Promise.reject(externalSignal.reason);
  }

  const controller = new AbortController();
  const onExternalAbort = () => controller.abort(externalSignal?.reason);
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      controller.abort(new RequestTimeoutError(timeoutMs));
      reject(new RequestTimeoutError(timeoutMs));
    }, timeoutMs);
  });

  const cleanup = () => {
    if (timer !== undefined) clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  };

  return Promise.race([
    fetch(input, { ...init, signal: controller.signal }),
    timeoutPromise,
  ]).finally(cleanup);
}
