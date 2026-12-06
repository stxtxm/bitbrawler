import { useCallback, useEffect, useRef, useState } from 'react';
import { IDLE_CONFIG } from '../config/idleConfig';
import { supabase } from '../config/supabase';
import type { Character } from '../types/Character';
import { getDailyResetKey, getNextDailyResetAt } from '../utils/dailyReset';
import { canRollLootbox } from '../utils/lootboxUtils';
import { parsePushKeysJson } from '../utils/pushNotifierUtils';
import {
  isPushSupported,
  requestPermission,
  subscribePush,
  serializeSubscription,
  unsubscribePush,
} from '../utils/pushNotifications';
import type { SerializedPushSubscription } from '../utils/pushNotifications';
import { toFiniteTimestamp } from '../utils/timestampUtils';
import {
  getLastPushSentAt,
  setLastPushSentAt,
} from './usePushReminders';
import { shouldSendToday } from '../utils/reminderScheduler';

export interface PushAlertMessage {
  title: string;
  body: string;
  url: string;
  tag: string;
}

export interface ScheduledPing {
  message: PushAlertMessage;
  at: number;
}

export type OnPushSubscriptionChange = (
  subscription: SerializedPushSubscription | null
) => void | Promise<void>;

const CAP_MS = IDLE_CONFIG.MAX_OFFLINE_HOURS * 3_600_000;
const CAP_HOURS = `${IDLE_CONFIG.MAX_OFFLINE_HOURS} h`;

export const getCapReachedAt = (lastActive: unknown, now: number): number => {
  const activeAt = toFiniteTimestamp(lastActive);
  return activeAt > 0 ? activeAt + CAP_MS : now;
};

export const createIdleCapMessage = (now: number = Date.now()): PushAlertMessage => ({
  title: '⛏️ Gains idle au maximum !',
  body: `Tes ${CAP_HOURS} de gains hors ligne sont atteints — reviens récupérer tes combats !`,
  url: '/arena',
  tag: `idle-cap-${getDailyResetKey(now)}`,
});

export const createLootboxMessage = (now: number = Date.now()): PushAlertMessage => ({
  title: '🎁 Lootbox quotidienne',
  body: "Ta lootbox quotidienne t'attend !",
  url: '/arena',
  tag: `lootbox-${getDailyResetKey(now)}`,
});

export const getNextIdlePing = (
  character: Character,
  now: number = Date.now(),
  lastSentAt: number | undefined = getLastPushSentAt()
): ScheduledPing | null => {
  if (!character.pushSubscribed) return null;
  if (!shouldSendToday(lastSentAt, now)) return null;
  const serverPushDay = parsePushKeysJson(character.pushKeys)?.lastPushDay;
  if (serverPushDay === getDailyResetKey(now)) return null;

  const capAt = getCapReachedAt(character.lastActive, now);
  if (capAt <= now) return { message: createIdleCapMessage(now), at: now };
  if (canRollLootbox(character.lastLootRoll, now)) {
    return { message: createLootboxMessage(now), at: now };
  }
  const resetAt = getNextDailyResetAt(now);
  return { message: createLootboxMessage(resetAt), at: resetAt };
};

export const savePushSubscription = async (
  characterId: string,
  subscription: SerializedPushSubscription
): Promise<boolean> => {
  if (!characterId) return false;
  try {
    const { error } = await supabase.from('push_subscriptions').upsert(
      {
        character_id: characterId,
        subscription_token: JSON.stringify(subscription),
        opt_in_status: true,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'character_id,subscription_token' }
    );
    return !error;
  } catch {
    return false;
  }
};

export const setPushOptInStatus = async (
  characterId: string,
  token: string,
  optedIn: boolean
): Promise<boolean> => {
  if (!characterId || !token) return false;
  try {
    const { error } = await supabase
      .from('push_subscriptions')
      .update({ opt_in_status: optedIn, updated_at: new Date().toISOString() })
      .eq('character_id', characterId)
      .eq('subscription_token', token);
    return !error;
  } catch {
    return false;
  }
};

const showLocalAlert = async (message: PushAlertMessage): Promise<boolean> => {
  try {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;
    const registration = await navigator.serviceWorker.ready;
    if (!registration?.showNotification) return false;
    await registration.showNotification(message.title, {
      body: message.body,
      icon: '/icon-192.png',
      badge: '/badge-96.png',
      tag: message.tag,
      data: { url: message.url },
    });
    return true;
  } catch {
    return false;
  }
};

export interface PushNotificationsApi {
  supported: boolean;
  subscribed: boolean;
  busy: boolean;
  subscribe: () => Promise<boolean>;
  unsubscribe: () => Promise<boolean>;
}

export const usePushNotifications = (
  character: Character | null,
  onSubscriptionChange?: OnPushSubscriptionChange
): PushNotificationsApi => {
  const [busy, setBusy] = useState(false);
  const changeRef = useRef(onSubscriptionChange);
  changeRef.current = onSubscriptionChange;

  const supported = isPushSupported();

  const subscribe = useCallback(async (): Promise<boolean> => {
    if (!character?.id || busy) return false;
    if (typeof Notification !== 'undefined' && Notification.permission !== 'granted') {
      const permission = await requestPermission();
      if (permission !== 'granted') return false;
    }
    setBusy(true);
    try {
      const registration = await navigator.serviceWorker?.ready;
      const subscription = await subscribePush(registration as ServiceWorkerRegistration);
      const serialized = serializeSubscription(subscription);
      if (!serialized) return false;
      await savePushSubscription(character.id, serialized);
      await changeRef.current?.(serialized);
      return true;
    } finally {
      setBusy(false);
    }
  }, [character?.id, busy]);

  const unsubscribe = useCallback(async (): Promise<boolean> => {
    if (!character?.id || busy) return false;
    setBusy(true);
    try {
      const registration = await navigator.serviceWorker?.ready;
      const current = await registration?.pushManager?.getSubscription?.();
      const serialized = serializeSubscription(current ?? null);
      const token = serialized ? JSON.stringify(serialized) : (character.pushEndpoint ?? '');
      const removed = await unsubscribePush(current ?? null);
      await setPushOptInStatus(character.id, token, false);
      await changeRef.current?.(null);
      return removed;
    } finally {
      setBusy(false);
    }
  }, [character?.id, busy]);

  useEffect(() => {
    if (!character?.pushSubscribed) return;
    const ping = getNextIdlePing(character);
    if (!ping) return;
    const delay = Math.max(0, ping.at - Date.now());
    const timeout = window.setTimeout(() => {
      const pending = getNextIdlePing(character);
      if (!pending || pending.at > Date.now()) return;
      void showLocalAlert(pending.message).then((sent) => {
        if (sent) setLastPushSentAt(Date.now());
      });
    }, delay);
    return () => window.clearTimeout(timeout);
  }, [character?.id, character?.pushSubscribed, character?.lastActive, character?.lastLootRoll, character?.pushKeys]);

  return {
    supported,
    subscribed: !!character?.pushSubscribed,
    busy,
    subscribe,
    unsubscribe,
  };
};
