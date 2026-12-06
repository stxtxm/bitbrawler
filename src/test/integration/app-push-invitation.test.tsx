import { act, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App';
import { useGame } from '../../context/GameContext';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { PushOptInBanner } from '../../components/PushOptInBanner';
import { PushNotificationManager } from '../../components/push/PushNotificationManager';
import { isPushSupported } from '../../utils/pushNotifications';
import type { SerializedPushSubscription } from '../../utils/pushNotifications';
import { PUSH_BANNER_DISMISS_KEY, PUSH_MODAL_DISMISS_KEY } from '../../utils/pushOptIn';
import type { Character } from '../../types/Character';

vi.mock('../../context/GameContext', () => ({
  useGame: vi.fn(),
}));

vi.mock('../../hooks/useOnlineStatus', () => ({
  useOnlineStatus: vi.fn(),
}));

vi.mock('../../hooks/useAppHeight', () => ({
  useAppHeight: vi.fn(),
}));

vi.mock('../../hooks/useStreakLadderSubmission', () => ({
  useStreakLadderSubmission: vi.fn(),
}));

vi.mock('../../hooks/useSound', () => ({
  initClickSound: vi.fn(),
}));

vi.mock('../../utils/telemetry', () => ({
  initTelemetry: vi.fn(),
  setTelemetryLevel: vi.fn(),
}));

vi.mock('../../routes/lazyPages', () => ({
  HomePage: () => null,
  CharacterCreation: () => null,
  Rankings: () => null,
  Login: () => null,
  Arena: () => null,
  NotFound: () => null,
  Achievements: () => null,
  scheduleIdlePrefetch: () => () => {},
}));

vi.mock('../../components/PushOptInBanner', () => ({
  PushOptInBanner: vi.fn(() => null),
}));

vi.mock('../../components/push/PushNotificationManager', () => ({
  PushNotificationManager: vi.fn(() => null),
}));

vi.mock('../../utils/pushNotifications', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../utils/pushNotifications')>();
  return { ...actual, isPushSupported: vi.fn() };
});

const mockUseGame = useGame as unknown as ReturnType<typeof vi.fn>;
const mockUseOnlineStatus = useOnlineStatus as unknown as ReturnType<typeof vi.fn>;
const mockIsPushSupported = isPushSupported as unknown as ReturnType<typeof vi.fn>;
const mockBanner = PushOptInBanner as unknown as ReturnType<typeof vi.fn>;
const mockManager = PushNotificationManager as unknown as ReturnType<typeof vi.fn>;

interface BannerProps {
  onSubscribe?: (subscription: SerializedPushSubscription) => void;
  onDismiss?: () => void;
}

interface ManagerProps {
  character: Character | null;
  open?: boolean;
  onClose?: () => void;
  onSubscriptionChange?: (subscription: SerializedPushSubscription | null) => void;
}

const character = (overrides: Partial<Character> = {}): Character => ({
  id: 'char-1',
  seed: 'seed-1',
  name: 'Hero',
  gender: 'male',
  level: 3,
  experience: 120,
  strength: 6,
  vitality: 6,
  dexterity: 5,
  luck: 5,
  intelligence: 5,
  focus: 5,
  hp: 50,
  maxHp: 50,
  wins: 2,
  losses: 1,
  fightsLeft: 4,
  lastFightReset: 0,
  ...overrides,
});

const subscription: SerializedPushSubscription = {
  endpoint: 'https://push.example.com/sub',
  p256dh: 'p256dh',
  auth: 'auth',
};

const setPermission = (permission: NotificationPermission | undefined) => {
  Object.defineProperty(window, 'Notification', {
    configurable: true,
    value: permission !== undefined ? { permission } : undefined,
  });
};

const lastManagerProps = (): ManagerProps =>
  mockManager.mock.calls[mockManager.mock.calls.length - 1][0] as ManagerProps;

const renderAt = (path: string) =>
  render(
    <MemoryRouter
      initialEntries={[path]}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <App />
    </MemoryRouter>
  );

describe('App push invitations', () => {
  let updatePushSubscription: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    window.localStorage.clear();
    vi.clearAllMocks();
    setPermission('default');
    mockIsPushSupported.mockReturnValue(true);
    mockUseOnlineStatus.mockReturnValue(true);
    updatePushSubscription = vi.fn();
    mockUseGame.mockReturnValue({
      activeCharacter: character(),
      loading: false,
      dbAvailable: true,
      lastUnlockedMedal: null,
      clearMedalNotification: vi.fn(),
      updatePushSubscription,
    });
  });

  afterEach(() => {
    setPermission(undefined);
    window.localStorage.clear();
  });

  it('ouvre la modale dans l’arène et persiste l’abonnement sur le personnage', () => {
    renderAt('/arena');

    expect(mockBanner).not.toHaveBeenCalled();
    const props = lastManagerProps();
    expect(props.open).toBe(true);
    expect(props.character?.id).toBe('char-1');

    props.onSubscriptionChange?.(subscription);

    expect(updatePushSubscription).toHaveBeenCalledWith({
      push_endpoint: subscription.endpoint,
      push_keys: JSON.stringify({ p256dh: subscription.p256dh, auth: subscription.auth }),
      push_subscribed: true,
    });
  });

  it('désabonne le personnage quand la souscription est retirée', () => {
    renderAt('/arena');

    lastManagerProps().onSubscriptionChange?.(null);

    expect(updatePushSubscription).toHaveBeenCalledWith({ push_subscribed: false });
  });

  it('n’affiche que le bandeau hors de l’arène', () => {
    renderAt('/rankings');

    expect(lastManagerProps().open).toBe(false);
    expect(mockBanner).toHaveBeenCalledTimes(1);

    const props = mockBanner.mock.calls[0][0] as BannerProps;
    props.onSubscribe?.(subscription);

    expect(updatePushSubscription).toHaveBeenCalledWith({
      push_endpoint: subscription.endpoint,
      push_keys: JSON.stringify({ p256dh: subscription.p256dh, auth: subscription.auth }),
      push_subscribed: true,
    });
  });

  it.each([PUSH_BANNER_DISMISS_KEY, PUSH_MODAL_DISMISS_KEY])(
    'coupe les deux invitations quand la clé de refus %s est posée',
    (key) => {
      window.localStorage.setItem(key, '1');

      renderAt('/arena');

      expect(lastManagerProps().open).toBe(false);
      expect(mockBanner).not.toHaveBeenCalled();
    }
  );

  it('cache tout quand le joueur est déjà abonné', () => {
    mockUseGame.mockReturnValue({
      activeCharacter: character({ pushSubscribed: true }),
      loading: false,
      dbAvailable: true,
      lastUnlockedMedal: null,
      clearMedalNotification: vi.fn(),
      updatePushSubscription,
    });

    renderAt('/arena');

    expect(lastManagerProps().open).toBe(false);
    expect(mockBanner).not.toHaveBeenCalled();
  });

  it('cache tout quand la permission a déjà été accordée', () => {
    setPermission('granted');

    renderAt('/arena');

    expect(lastManagerProps().open).toBe(false);
    expect(mockBanner).not.toHaveBeenCalled();
  });

  it('ferme l’invitation courante sans en ouvrir une autre', () => {
    renderAt('/rankings');

    const banner = mockBanner.mock.calls[0][0] as BannerProps;
    act(() => banner.onDismiss?.());

    expect(lastManagerProps().open).toBe(false);
    expect(mockBanner).toHaveBeenCalledTimes(1);
  });
});
