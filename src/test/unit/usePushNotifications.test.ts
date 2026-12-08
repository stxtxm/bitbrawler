import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { Character } from '../../types/Character';
import {
  createIdleCapMessage,
  createLootboxMessage,
  getNextIdlePing,
  savePushSubscription,
  setPushOptInStatus,
  usePushNotifications,
} from '../../hooks/usePushNotifications';
import { getIdleCapReachedAt } from '../../utils/idleCapUtils';
import { LAST_PUSH_SENT_KEY } from '../../hooks/usePushReminders';

const { mockUpsert, mockUpdateEq, mockUpdate, mockUpdateEqFirst } = vi.hoisted(() => {
  const mockUpdateEq = vi.fn(() => Promise.resolve({ error: null }));
  const mockUpdateEqFirst = vi.fn(() => ({ eq: mockUpdateEq }));
  const mockUpdate = vi.fn(() => ({ eq: mockUpdateEqFirst }));
  return {
    mockUpsert: vi.fn(() => Promise.resolve({ error: null })),
    mockUpdateEq,
    mockUpdate,
    mockUpdateEqFirst,
  };
});

vi.mock('../../config/supabase', () => ({
  supabase: { from: vi.fn(() => ({ upsert: mockUpsert, update: mockUpdate })) },
}));

const {
  mockIsPushSupported,
  mockRequestPermission,
  mockSubscribePush,
  mockSerializeSubscription,
  mockUnsubscribePush,
} = vi.hoisted(() => ({
  mockIsPushSupported: vi.fn(() => true),
  mockRequestPermission: vi.fn(() => Promise.resolve('granted')),
  mockSubscribePush: vi.fn((): Promise<unknown> => Promise.resolve(null)),
  mockSerializeSubscription: vi.fn((): unknown => null),
  mockUnsubscribePush: vi.fn(() => Promise.resolve(true)),
}));

vi.mock('../../utils/pushNotifications', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../utils/pushNotifications')>();
  return {
    ...actual,
    isPushSupported: mockIsPushSupported,
    requestPermission: mockRequestPermission,
    subscribePush: mockSubscribePush,
    serializeSubscription: mockSerializeSubscription,
    unsubscribePush: mockUnsubscribePush,
  };
});

const NOW = Date.UTC(2026, 0, 2, 12, 0, 0);
const DAY_BEFORE = Date.UTC(2026, 0, 1, 12, 0, 0);

const character = (overrides: Partial<Character> = {}): Character => ({
  seed: 'seed-1',
  name: 'Hero',
  gender: 'male',
  level: 1,
  experience: 0,
  strength: 5,
  vitality: 5,
  dexterity: 5,
  luck: 5,
  intelligence: 5,
  focus: 5,
  hp: 50,
  maxHp: 50,
  wins: 0,
  losses: 0,
  fightsLeft: 5,
  lastFightReset: 0,
  pushSubscribed: true,
  ...overrides,
});

const showNotification = vi.fn(() => Promise.resolve());

const setServiceWorker = (registration: unknown) => {
  Object.defineProperty(window.navigator, 'serviceWorker', {
    configurable: true,
    value: registration ? { ready: Promise.resolve(registration) } : undefined,
  });
};

beforeEach(() => {
  window.localStorage.clear();
  showNotification.mockClear();
  mockIsPushSupported.mockReset().mockReturnValue(true);
  mockRequestPermission.mockReset().mockResolvedValue('granted');
  mockSubscribePush.mockReset().mockResolvedValue(null);
  mockSerializeSubscription.mockReset().mockReturnValue(null);
  mockUnsubscribePush.mockReset().mockResolvedValue(true);
  mockUpsert.mockReset().mockResolvedValue({ error: null });
  mockUpdate.mockClear();
  mockUpdateEqFirst.mockClear();
  mockUpdateEq.mockReset().mockResolvedValue({ error: null });
  setServiceWorker({ showNotification, pushManager: { getSubscription: () => Promise.resolve(null) } });
});

afterEach(() => {
  setServiceWorker(null);
  Object.defineProperty(window, 'Notification', { configurable: true, value: undefined });
});

describe('push subscription persistence', () => {
  const serialized = {
    endpoint: 'https://push.example.com/sub',
    p256dh: 'AQID',
    auth: 'BAUG',
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('enregistre la subscription avec opt-in dans push_subscriptions', async () => {
    await expect(savePushSubscription('c1', serialized)).resolves.toBe(true);
    expect(mockUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        character_id: 'c1',
        subscription_token: JSON.stringify(serialized),
        opt_in_status: true,
      }),
      { onConflict: 'character_id,subscription_token' }
    );
  });

  it('échoue proprement sans identifiant de personnage', async () => {
    await expect(savePushSubscription('', serialized)).resolves.toBe(false);
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it('retourne false quand la table est indisponible', async () => {
    mockUpsert.mockRejectedValueOnce(new Error('table missing'));
    await expect(savePushSubscription('c1', serialized)).resolves.toBe(false);
  });

  it('désactive l’opt-in pour le token existant', async () => {
    await expect(setPushOptInStatus('c1', 'token', false)).resolves.toBe(true);
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ opt_in_status: false })
    );
    expect(mockUpdateEqFirst).toHaveBeenCalledWith('character_id', 'c1');
    expect(mockUpdateEq).toHaveBeenCalledWith('subscription_token', 'token');
  });

  it('ne tente rien sans token', async () => {
    await expect(setPushOptInStatus('c1', '', false)).resolves.toBe(false);
    expect(mockUpdate).not.toHaveBeenCalled();
  });
});

describe('push idle cap scheduling', () => {
  it('calcule le moment où le plafond est atteint depuis la dernière activité', () => {
    expect(getIdleCapReachedAt(NOW - 2 * 3_600_000, NOW)).toBe(NOW + 6 * 3_600_000);
  });

  it('considère le plafond déjà atteint sans horodatage valide', () => {
    expect(getIdleCapReachedAt(undefined, NOW)).toBe(NOW);
    expect(getIdleCapReachedAt('invalide', NOW)).toBe(NOW);
  });

  it('prépare un message de plafond avec le nombre d’heures configuré', () => {
    const message = createIdleCapMessage();
    expect(message.title).toContain('⛏️');
    expect(message.body).toContain('8 h');
    expect(message.url).toBe('/arena');
  });

  it('prépare un message de lootbox quotidienne', () => {
    const message = createLootboxMessage();
    expect(message.title).toContain('🎁');
    expect(message.body).toContain('lootbox');
    expect(message.url).toBe('/arena');
  });

  it('ne programme rien sans opt-in', () => {
    expect(getNextIdlePing(character({ pushSubscribed: false }), NOW, undefined)).toBeNull();
  });

  it('ne programme rien quand un ping a déjà été envoyé le même jour', () => {
    expect(getNextIdlePing(character(), NOW, NOW)).toBeNull();
  });

  it('envoie immédiatement le ping de plafond quand il est atteint', () => {
    const ping = getNextIdlePing(character({ lastActive: DAY_BEFORE }), NOW, DAY_BEFORE);
    expect(ping?.at).toBe(NOW);
    expect(ping?.message.title).toContain('⛏️');
  });

  it('programme le ping de lootbox au prochain reset quand elle est déjà ouverte', () => {
    const ping = getNextIdlePing(
      character({ lastActive: NOW - 60_000, lastLootRoll: NOW }),
      NOW,
      DAY_BEFORE
    );
    expect(ping?.at).toBeGreaterThan(NOW);
    expect(ping?.message.title).toContain('🎁');
  });

  it('ne reprogramme pas un ping déjà envoyé par le notificateur serveur', () => {
    const pushKeys = JSON.stringify({
      p256dh: 'AQID',
      auth: 'BAUG',
      lastPushDay: '2026-01-02',
    });
    const ping = getNextIdlePing(
      character({ lastActive: DAY_BEFORE, pushKeys }),
      NOW,
      DAY_BEFORE
    );
    expect(ping).toBeNull();
  });
});

describe('usePushNotifications', () => {
  const serialized = {
    endpoint: 'https://push.example.com/sub',
    p256dh: 'AQID',
    auth: 'BAUG',
  };

  it('souscrit et notifie le changement pour la persistance', async () => {
    Object.defineProperty(window, 'Notification', {
      configurable: true,
      value: { permission: 'default' },
    });
    mockSubscribePush.mockResolvedValue({ endpoint: serialized.endpoint });
    mockSerializeSubscription.mockReturnValue(serialized);
    const onSubscriptionChange = vi.fn();
    const { result } = renderHook(() =>
      usePushNotifications(character({ id: 'c1' }), onSubscriptionChange)
    );

    await act(async () => {
      await expect(result.current.subscribe()).resolves.toBe(true);
    });

    expect(mockRequestPermission).toHaveBeenCalledTimes(1);
    expect(mockUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        character_id: 'c1',
        subscription_token: JSON.stringify(serialized),
        opt_in_status: true,
      }),
      { onConflict: 'character_id,subscription_token' }
    );
    expect(onSubscriptionChange).toHaveBeenCalledWith(serialized);
  });

  it('refuse la souscription sans permission', async () => {
    Object.defineProperty(window, 'Notification', {
      configurable: true,
      value: { permission: 'default' },
    });
    mockRequestPermission.mockResolvedValue('denied');
    const { result } = renderHook(() => usePushNotifications(character({ id: 'c1' })));

    await act(async () => {
      await expect(result.current.subscribe()).resolves.toBe(false);
    });

    expect(mockSubscribePush).not.toHaveBeenCalled();
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it('se désabonne et met à jour le statut en base', async () => {
    mockSerializeSubscription.mockReturnValue(serialized);
    setServiceWorker({
      showNotification,
      pushManager: { getSubscription: () => Promise.resolve({ endpoint: serialized.endpoint }) },
    });
    const onSubscriptionChange = vi.fn();
    const { result } = renderHook(() =>
      usePushNotifications(character({ id: 'c1' }), onSubscriptionChange)
    );

    await act(async () => {
      await expect(result.current.unsubscribe()).resolves.toBe(true);
    });

    expect(mockUnsubscribePush).toHaveBeenCalledTimes(1);
    expect(mockUpdateEqFirst).toHaveBeenCalledWith('character_id', 'c1');
    expect(mockUpdateEq).toHaveBeenCalledWith('subscription_token', JSON.stringify(serialized));
    expect(onSubscriptionChange).toHaveBeenCalledWith(null);
  });

  it('affiche le ping de plafond au chargement puis mémorise l’envoi', async () => {
    const sent = character({
      id: 'c1',
      lastActive: NOW - 10 * 3_600_000,
      pushSubscribed: true,
    });

    renderHook(() => usePushNotifications(sent));

    await waitFor(() => {
      expect(showNotification).toHaveBeenCalledWith(
        expect.stringContaining('⛏️'),
        expect.objectContaining({ data: { url: '/arena' } })
      );
    });
    expect(window.localStorage.getItem(LAST_PUSH_SENT_KEY)).not.toBeNull();
  });

  it('ne programme aucun ping pour un personnage non abonné', async () => {
    renderHook(() => usePushNotifications(character({ pushSubscribed: false })));
    await act(async () => Promise.resolve());
    expect(showNotification).not.toHaveBeenCalled();
  });
});
