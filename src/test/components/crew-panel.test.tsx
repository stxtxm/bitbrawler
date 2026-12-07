import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CrewPanel } from '../../components/arena/CrewPanel';
import { ArenaHeader } from '../../components/arena/ArenaHeader';
import { CREW_EMOTES, CREW_EMOTE_LIST } from '../../config/crewConfig';
import { MODAL_EXIT_MS } from '../../hooks/useModalExitTransition';
import type { UseCrewResult } from '../../hooks/useCrew';
import type { Crew, CrewPool } from '../../utils/crewUtils';

const makePool = (overrides: Partial<CrewPool> = {}): CrewPool => ({
  bossId: 'void_titan',
  bossMaxHp: 1000,
  bossHp: 650,
  totalKills: 2,
  lastActivityAt: Date.now(),
  ...overrides,
});

const makeCrew = (overrides: Partial<Crew> = {}): Crew => ({
  id: 'crew-1',
  name: 'Les Téméraires',
  inviteCode: 'ABC234',
  members: [
    { id: 'hero', name: 'Hero', contribution: 100, lastActiveAt: Date.now() },
    { id: 'mate', name: 'Mate', contribution: 300, lastActiveAt: Date.now() },
  ],
  pool: makePool(),
  createdAt: Date.now(),
  ...overrides,
});

const makeCrewState = (overrides: Partial<UseCrewResult> = {}): UseCrewResult => ({
  crew: null,
  available: true,
  loading: false,
  isFrozen: false,
  contributionPercent: 25,
  lastEmote: null,
  emotes: CREW_EMOTES,
  create: vi.fn().mockResolvedValue(makeCrew()),
  join: vi.fn().mockResolvedValue(makeCrew()),
  leave: vi.fn().mockResolvedValue(true),
  attack: vi.fn().mockResolvedValue(null),
  shareCode: vi.fn().mockResolvedValue(true),
  sendEmote: vi.fn().mockReturnValue(true),
  refresh: vi.fn().mockResolvedValue(undefined),
  ...overrides,
});

const renderPanel = (overrides: Partial<UseCrewResult> = {}, onClose = vi.fn()) => {
  render(<CrewPanel open crew={makeCrewState(overrides)} onClose={onClose} />);
  return onClose;
};

afterEach(() => {
  vi.useRealTimers();
});

describe('CrewPanel', () => {
  it('affiche le crew, le code d’invitation, les membres et la barre du pool partagé', () => {
    renderPanel({ crew: makeCrew() });

    const dialog = screen.getByRole('dialog', { name: 'Crew Raids' });
    expect(within(dialog).getByTestId('crew-name')).toHaveTextContent('Les Téméraires');
    expect(within(dialog).getByTestId('crew-invite-code')).toHaveTextContent('ABC234');
    expect(within(dialog).getByTestId('crew-member-hero')).toHaveTextContent('Hero');
    expect(within(dialog).getByTestId('crew-member-hero')).toHaveTextContent('25 %');
    expect(within(dialog).getByTestId('crew-member-mate')).toHaveTextContent('75 %');

    const pool = within(dialog).getByTestId('crew-pool-hp');
    expect(pool).toHaveAttribute('role', 'progressbar');
    expect(pool).toHaveAttribute('aria-valuenow', '650');
    expect(pool).toHaveAttribute('aria-valuemax', '1000');
    expect(within(dialog).getByText('650 / 1000 PV')).toBeInTheDocument();
    expect(within(dialog).getByText('35 % DE DÉGÂTS')).toBeInTheDocument();
  });

  it('copie le code d’invitation et confirme la copie', async () => {
    const shareCode = vi.fn().mockResolvedValue(true);
    renderPanel({ crew: makeCrew(), shareCode });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /copier le code/i }));
    });

    expect(shareCode).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('crew-copy-status')).toHaveTextContent('Code copié');
  });

  it('signale un échec de copie du code', async () => {
    const shareCode = vi.fn().mockResolvedValue(false);
    renderPanel({ crew: makeCrew(), shareCode });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /copier le code/i }));
    });

    expect(screen.getByTestId('crew-copy-status')).toHaveTextContent('Copie impossible');
  });

  it('affiche un message explicite quand le pool est gelé', () => {
    renderPanel({ crew: makeCrew(), isFrozen: true });

    expect(screen.getByTestId('crew-frozen')).toHaveTextContent(/gelé/i);
    expect(screen.getByTestId('crew-frozen')).toHaveTextContent(/inactif/i);
  });

  it('explique qu’aucune table crew n’existe encore avant la migration', () => {
    renderPanel({ available: false });

    expect(screen.getByTestId('crew-unavailable')).toHaveTextContent(/n’existe pas encore/i);
    expect(screen.getByTestId('crew-unavailable')).toHaveTextContent(/migration/i);
    expect(screen.queryByRole('button', { name: /créer un crew/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /rejoindre/i })).not.toBeInTheDocument();
  });

  it('propose création et jointure dans l’état vide', async () => {
    const create = vi.fn().mockResolvedValue(makeCrew());
    const join = vi.fn().mockResolvedValue(makeCrew());
    renderPanel({ create, join });

    fireEvent.change(screen.getByLabelText('Nom du crew'), {
      target: { value: 'Nouveau Crew' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /créer un crew/i }));
    });
    expect(create).toHaveBeenCalledWith('Nouveau Crew');

    fireEvent.change(screen.getByLabelText('Code d’invitation'), {
      target: { value: 'abc234' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /rejoindre un crew/i }));
    });
    expect(join).toHaveBeenCalledWith('abc234');
  });

  it('refuse un code d’invitation invalide sans appeler le hook', () => {
    const join = vi.fn().mockResolvedValue(null);
    renderPanel({ join });

    fireEvent.change(screen.getByLabelText('Code d’invitation'), {
      target: { value: 'BAD' },
    });
    fireEvent.click(screen.getByRole('button', { name: /rejoindre un crew/i }));

    expect(join).not.toHaveBeenCalled();
    expect(screen.getByTestId('crew-join-error')).toHaveTextContent(/code invalide/i);
  });

  it('signale un échec de création ou de jointure', async () => {
    const create = vi.fn().mockResolvedValue(null);
    const join = vi.fn().mockResolvedValue(null);
    renderPanel({ create, join });

    fireEvent.change(screen.getByLabelText('Nom du crew'), { target: { value: 'Échec' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /créer un crew/i }));
    });
    expect(screen.getByTestId('crew-create-error')).toHaveTextContent(/création impossible/i);

    fireEvent.change(screen.getByLabelText('Code d’invitation'), { target: { value: 'ABC234' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /rejoindre un crew/i }));
    });
    expect(screen.getByTestId('crew-join-error')).toHaveTextContent(/introuvable|impossible/i);
  });

  it('n’expose que les emotes prédéfinies et affiche la dernière envoyée', () => {
    const sendEmote = vi.fn().mockReturnValue(true);
    renderPanel({ crew: makeCrew(), sendEmote, lastEmote: CREW_EMOTES.GG });

    for (const label of ['GG', 'READY', 'FIRE', 'FOCUS', 'THANKS', 'WAIT']) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
    }
    expect(screen.getAllByRole('button', { name: /^[A-Z]+$/ })).toHaveLength(
      CREW_EMOTE_LIST.length,
    );

    fireEvent.click(screen.getByRole('button', { name: 'GG' }));
    expect(sendEmote).toHaveBeenCalledWith(CREW_EMOTES.GG);
    expect(screen.getByTestId('crew-last-emote')).toHaveTextContent('GG');
    expect(screen.queryByRole('textbox', { name: /chat|message/i })).not.toBeInTheDocument();
  });

  it('permet de quitter le crew', async () => {
    const leave = vi.fn().mockResolvedValue(true);
    renderPanel({ crew: makeCrew(), leave });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /quitter le crew/i }));
    });

    expect(leave).toHaveBeenCalledTimes(1);
  });

  it('se ferme via le bouton, l’overlay et la touche Échap', () => {
    const onClose = renderPanel({ crew: makeCrew() });

    fireEvent.click(screen.getByRole('button', { name: 'Close crew raids' }));
    fireEvent.click(screen.getByRole('dialog').parentElement as HTMLElement);
    fireEvent.keyDown(document, { key: 'Escape' });

    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('ne rend rien quand la modale est fermée', () => {
    render(<CrewPanel open={false} crew={makeCrewState()} onClose={vi.fn()} />);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('joue la transition de sortie avant de démonter la modale', () => {
    vi.useFakeTimers();
    const { rerender } = render(<CrewPanel open crew={makeCrewState()} onClose={vi.fn()} />);

    rerender(<CrewPanel open={false} crew={makeCrewState()} onClose={vi.fn()} />);
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(MODAL_EXIT_MS);
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('ArenaHeader — ouverture du panneau Crew', () => {
  const makeHeaderProps = (overrides: { onOpenCrew?: () => void } = {}) => ({
    characterName: 'Header Hero',
    level: 7,
    essence: 99,
    onOpenSettings: vi.fn(),
    onOpenInventory: vi.fn(),
    onLogout: vi.fn(),
    ...overrides,
  });

  it('expose un bouton accessible qui ouvre le panneau Crew', () => {
    const onOpenCrew = vi.fn();
    render(<ArenaHeader {...makeHeaderProps({ onOpenCrew })} />);

    fireEvent.click(screen.getByRole('button', { name: 'Crew Raids' }));

    expect(onOpenCrew).toHaveBeenCalledTimes(1);
  });

  it('n’affiche pas le bouton Crew tant que le handler n’est pas fourni', () => {
    render(<ArenaHeader {...makeHeaderProps()} />);

    expect(screen.queryByRole('button', { name: 'Crew Raids' })).not.toBeInTheDocument();
  });
});
