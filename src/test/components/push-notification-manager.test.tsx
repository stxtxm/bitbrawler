import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PushNotificationManager } from '../../components/push/PushNotificationManager';
import { usePushNotifications } from '../../hooks/usePushNotifications';
import { useNotification } from '../../hooks/useNotification';
import type { Character } from '../../types/Character';

vi.mock('../../hooks/usePushNotifications', () => ({
  usePushNotifications: vi.fn(),
}));

vi.mock('../../hooks/useNotification', () => ({
  useNotification: vi.fn(),
}));

const mockUsePushNotifications = usePushNotifications as unknown as ReturnType<typeof vi.fn>;
const mockUseNotification = useNotification as unknown as ReturnType<typeof vi.fn>;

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
  ...overrides,
});

const DISMISS_KEY = 'pushCapOptInDismissed';

const setPermission = (permission: NotificationPermission | undefined) => {
  Object.defineProperty(window, 'Notification', {
    configurable: true,
    value: permission !== undefined ? { permission } : undefined,
  });
};

const mockApi = (overrides: Partial<ReturnType<typeof usePushNotifications>> = {}) => ({
  supported: true,
  subscribed: false,
  busy: false,
  subscribe: vi.fn().mockResolvedValue(true),
  unsubscribe: vi.fn().mockResolvedValue(true),
  ...overrides,
});

describe('PushNotificationManager', () => {
  beforeEach(() => {
    window.localStorage.clear();
    setPermission('default');
    mockApi();
    mockUsePushNotifications.mockReturnValue(mockApi());
    mockUseNotification.mockReturnValue({ notify: vi.fn() });
  });

  afterEach(() => {
    vi.clearAllMocks();
    setPermission(undefined);
    window.localStorage.clear();
  });

  it('ne rend rien quand les notifications ne sont pas supportées', () => {
    mockUsePushNotifications.mockReturnValue(mockApi({ supported: false }));
    render(<PushNotificationManager character={character()} open />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('affiche la modale d’opt-in quand elle est ouverte', () => {
    render(<PushNotificationManager character={character()} open />);
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText('Ne rate plus tes gains')).toBeInTheDocument();
    expect(screen.getByText(/8 h/)).toBeInTheDocument();
    expect(screen.getByText(/lootbox/i)).toBeInTheDocument();
  });

  it('active les alertes et prévient le parent', async () => {
    const api = mockApi();
    mockUsePushNotifications.mockReturnValue(api);
    const onSubscriptionChange = vi.fn();
    const onClose = vi.fn();
    render(
      <PushNotificationManager
        character={character()}
        open
        onSubscriptionChange={onSubscriptionChange}
        onClose={onClose}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /activer les alertes/i }));

    await waitFor(() => {
      expect(api.subscribe).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalledTimes(1);
    });
    expect(mockUsePushNotifications).toHaveBeenCalledWith(
      expect.anything(),
      onSubscriptionChange
    );
  });

  it('propose la désactivation quand le joueur est déjà abonné', async () => {
    setPermission('granted');
    const api = mockApi({ subscribed: true });
    mockUsePushNotifications.mockReturnValue(api);
    render(<PushNotificationManager character={character()} open />);

    fireEvent.click(screen.getByRole('button', { name: /désactiver/i }));

    await waitFor(() => expect(api.unsubscribe).toHaveBeenCalledTimes(1));
  });

  it('mémorise le refus quand le joueur clique sur Plus tard', () => {
    const onClose = vi.fn();
    mockUsePushNotifications.mockReturnValue(mockApi());
    render(<PushNotificationManager character={character()} open onClose={onClose} />);

    fireEvent.click(screen.getByRole('button', { name: /plus tard/i }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem(DISMISS_KEY)).toBe('1');
  });

  it('ne s’affiche pas automatiquement après un refus', () => {
    window.localStorage.setItem(DISMISS_KEY, '1');
    mockUsePushNotifications.mockReturnValue(mockApi());
    render(<PushNotificationManager character={character()} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('s’affiche automatiquement quand le joueur n’a pas encore choisi', () => {
    mockUsePushNotifications.mockReturnValue(mockApi());
    render(<PushNotificationManager character={character()} />);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
