import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  PUSH_BANNER_DISMISS_KEY,
  PUSH_MODAL_DISMISS_KEY,
  readPushInvitationDismissed,
  resolvePushInvitation,
} from '../../utils/pushOptIn';
import type { PushInvitationState } from '../../utils/pushOptIn';

const baseState = (overrides: Partial<PushInvitationState> = {}): PushInvitationState => ({
  hasCharacter: true,
  supported: true,
  permission: 'default',
  subscribed: false,
  dismissed: false,
  inArena: true,
  ...overrides,
});

describe('resolvePushInvitation', () => {
  it('ne propose rien sans personnage actif', () => {
    expect(resolvePushInvitation(baseState({ hasCharacter: false }))).toBeNull();
  });

  it('ne propose rien quand le push n’est pas supporté', () => {
    expect(resolvePushInvitation(baseState({ supported: false }))).toBeNull();
  });

  it('ne propose rien quand le joueur est déjà abonné', () => {
    expect(resolvePushInvitation(baseState({ subscribed: true }))).toBeNull();
  });

  it('ne propose rien quand la permission n’est plus à demander', () => {
    expect(resolvePushInvitation(baseState({ permission: 'granted' }))).toBeNull();
    expect(resolvePushInvitation(baseState({ permission: 'denied' }))).toBeNull();
    expect(resolvePushInvitation(baseState({ permission: 'unsupported' }))).toBeNull();
  });

  it('ne propose rien quand une invitation a déjà été écartée', () => {
    expect(resolvePushInvitation(baseState({ dismissed: true }))).toBeNull();
  });

  it('propose la modale dans l’arène', () => {
    expect(resolvePushInvitation(baseState({ inArena: true }))).toBe('modal');
  });

  it('propose le bandeau hors de l’arène', () => {
    expect(resolvePushInvitation(baseState({ inArena: false }))).toBe('banner');
  });
});

describe('readPushInvitationDismissed', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it('est faux par défaut', () => {
    expect(readPushInvitationDismissed()).toBe(false);
  });

  it('est vrai quand le bandeau a été écarté', () => {
    window.localStorage.setItem(PUSH_BANNER_DISMISS_KEY, '1');
    expect(readPushInvitationDismissed()).toBe(true);
  });

  it('est vrai quand la modale a été écartée', () => {
    window.localStorage.setItem(PUSH_MODAL_DISMISS_KEY, '1');
    expect(readPushInvitationDismissed()).toBe(true);
  });

  it('reste faux quand localStorage est indisponible', () => {
    const original = window.localStorage;
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: {
        getItem: () => {
          throw new Error('blocked');
        },
      },
    });
    try {
      expect(readPushInvitationDismissed()).toBe(false);
    } finally {
      Object.defineProperty(window, 'localStorage', {
        configurable: true,
        value: original,
      });
    }
  });
});
