import { useState } from 'react';
import { ModalShell } from '../ui/ModalShell';
import { useNotification } from '../../hooks/useNotification';
import {
  usePushNotifications,
  type OnPushSubscriptionChange,
} from '../../hooks/usePushNotifications';
import { IDLE_CONFIG } from '../../config/idleConfig';
import { PUSH_MODAL_DISMISS_KEY } from '../../utils/pushOptIn';
import type { Character } from '../../types/Character';

export interface PushNotificationManagerProps {
  character: Character | null;
  onSubscriptionChange?: OnPushSubscriptionChange;
  open?: boolean;
  onClose?: () => void;
}

const DISMISS_KEY = PUSH_MODAL_DISMISS_KEY;

const isDismissed = (): boolean => {
  try {
    return window.localStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
};

const rememberDismissal = (): void => {
  try {
    window.localStorage.setItem(DISMISS_KEY, '1');
  } catch {
    return;
  }
};

export function PushNotificationManager({
  character,
  onSubscriptionChange,
  open,
  onClose,
}: PushNotificationManagerProps) {
  const { notify } = useNotification();
  const push = usePushNotifications(character, onSubscriptionChange);
  const [dismissed, setDismissed] = useState(isDismissed);

  const permissionPending =
    typeof Notification === 'undefined' || Notification.permission === 'default';

  const shouldShow =
    push.supported &&
    !!character &&
    (open === undefined
      ? !dismissed && !push.subscribed && permissionPending
      : open);

  const close = () => {
    rememberDismissal();
    setDismissed(true);
    onClose?.();
  };

  const handleEnable = async () => {
    const enabled = await push.subscribe();
    notify(
      enabled
        ? 'Alertes activées : plafond idle et lootbox 🔔'
        : "Impossible d'activer les notifications pour le moment.",
      enabled ? 'success' : 'error',
      3000
    );
    close();
  };

  const handleDisable = async () => {
    const disabled = await push.unsubscribe();
    notify(
      disabled ? 'Alertes désactivées.' : "Impossible de désactiver les notifications.",
      disabled ? 'info' : 'error',
      3000
    );
    onClose?.();
  };

  if (!shouldShow) return null;

  return (
    <ModalShell labelledBy="push-manager-title" modalClassName="push-manager-modal">
      <h2 id="push-manager-title">Ne rate plus tes gains</h2>
      <p>
        Tes gains hors ligne plafonnent après {IDLE_CONFIG.MAX_OFFLINE_HOURS} h. Reçois une
        alerte à ce moment-là, et quand ta lootbox quotidienne est prête.
      </p>
      <div className="push-manager-actions">
        {push.subscribed ? (
          <button type="button" disabled={push.busy} onClick={() => void handleDisable()}>
            Désactiver les alertes
          </button>
        ) : (
          <>
            <button type="button" disabled={push.busy} onClick={() => void handleEnable()}>
              Activer les alertes
            </button>
            <button type="button" disabled={push.busy} onClick={close}>
              Plus tard
            </button>
          </>
        )}
      </div>
    </ModalShell>
  );
}
