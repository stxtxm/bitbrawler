import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const setNavigatorOnline = (onLine: boolean) => {
  Object.defineProperty(window.navigator, 'onLine', {
    configurable: true,
    value: onLine
  });
};

describe('lazyPages', () => {
  let onLineDescriptor: PropertyDescriptor | undefined;

  beforeEach(() => {
    vi.resetModules();
    onLineDescriptor = Object.getOwnPropertyDescriptor(window.navigator, 'onLine');
  });

  afterEach(() => {
    if (onLineDescriptor) {
      Object.defineProperty(window.navigator, 'onLine', onLineDescriptor);
    }
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it('returns false from canPrefetch when browser is offline', async () => {
    setNavigatorOnline(false);
    const { canPrefetch } = await import('../../routes/lazyPages');
    expect(canPrefetch()).toBe(false);
  });

  it('returns true from canPrefetch when browser is online', async () => {
    setNavigatorOnline(true);
    const { canPrefetch } = await import('../../routes/lazyPages');
    expect(canPrefetch()).toBe(true);
  });

  it('does not preload Arena page while offline', async () => {
    const loadArenaModule = vi.fn();
    setNavigatorOnline(false);
    vi.doMock('../../pages/Arena', () => {
      loadArenaModule();
      return { default: () => null };
    });

    const { prefetchArena } = await import('../../routes/lazyPages');
    await prefetchArena();

    expect(loadArenaModule).not.toHaveBeenCalled();
  });

  it('preloads Arena page while online', async () => {
    const loadArenaModule = vi.fn();
    setNavigatorOnline(true);
    vi.doMock('../../pages/Arena', () => {
      loadArenaModule();
      return { default: () => null };
    });

    const { prefetchArena } = await import('../../routes/lazyPages');
    await prefetchArena();

    expect(loadArenaModule).toHaveBeenCalledTimes(1);
  });

  it('prefetchAllPages précharge toutes les pages en ligne (pas de LOADING entre menus)', async () => {
    const loaded = vi.fn();
    setNavigatorOnline(true);
    for (const page of ['HomePage', 'CharacterCreation', 'Rankings', 'Login', 'Arena', 'NotFound', 'Achievements']) {
      vi.doMock(`../../pages/${page}`, () => {
        loaded(page);
        return { default: () => null };
      });
    }

    const { prefetchAllPages } = await import('../../routes/lazyPages');
    await prefetchAllPages();

    expect(loaded).toHaveBeenCalledTimes(7);
  });

  it('prefetchAllPages ne charge rien hors ligne', async () => {
    const loaded = vi.fn();
    setNavigatorOnline(false);
    vi.doMock('../../pages/Rankings', () => {
      loaded();
      return { default: () => null };
    });

    const { prefetchAllPages } = await import('../../routes/lazyPages');
    await prefetchAllPages();

    expect(loaded).not.toHaveBeenCalled();
  });

  it('scheduleIdlePrefetch renvoie une fonction d’annulation qui empêche le préchargement', async () => {
    vi.useFakeTimers();
    const loaded = vi.fn();
    setNavigatorOnline(true);
    vi.doMock('../../pages/Rankings', () => {
      loaded();
      return { default: () => null };
    });
    const ric = window.requestIdleCallback;
    // jsdom n'a pas requestIdleCallback : on force le repli setTimeout.
    (window as unknown as { requestIdleCallback?: unknown }).requestIdleCallback = undefined;
    try {
      const { scheduleIdlePrefetch } = await import('../../routes/lazyPages');
      const cancel = scheduleIdlePrefetch();
      cancel();
      await vi.runAllTimersAsync();
      expect(loaded).not.toHaveBeenCalled();
    } finally {
      (window as unknown as { requestIdleCallback?: unknown }).requestIdleCallback = ric;
      vi.useRealTimers();
    }
  });
});
