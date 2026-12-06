export const PUSH_BANNER_DISMISS_KEY = 'pushOptInDismissed';
export const PUSH_MODAL_DISMISS_KEY = 'pushCapOptInDismissed';

export type PushInvitation = 'banner' | 'modal';

export interface PushInvitationState {
  hasCharacter: boolean;
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  subscribed: boolean;
  dismissed: boolean;
  inArena: boolean;
}

export const resolvePushInvitation = (state: PushInvitationState): PushInvitation | null => {
  if (!state.hasCharacter || !state.supported || state.subscribed) return null;
  if (state.permission !== 'default' || state.dismissed) return null;
  return state.inArena ? 'modal' : 'banner';
};

export const readPushInvitationDismissed = (): boolean => {
  try {
    return (
      window.localStorage.getItem(PUSH_BANNER_DISMISS_KEY) === '1' ||
      window.localStorage.getItem(PUSH_MODAL_DISMISS_KEY) === '1'
    );
  } catch {
    return false;
  }
};
