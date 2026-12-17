import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CharacterCreation from '../../pages/CharacterCreation';
import { useGame } from '../../context/GameContext';
import { useConnectionGate } from '../../hooks/useConnectionGate';
import { Character } from '../../types/Character';

const { mockInsert } = vi.hoisted(() => ({
  mockInsert: vi.fn(),
}));

vi.mock('../../config/supabase', () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          limit: vi.fn(() => Promise.resolve({ data: [], error: null })),
        })),
      })),
      insert: mockInsert,
    })),
  },
  CharacterRow: {},
}));

vi.mock('../../context/GameContext', () => ({
  useGame: vi.fn(),
}));

vi.mock('../../hooks/useConnectionGate', () => ({
  useConnectionGate: vi.fn(),
}));

vi.mock('../../utils/characterUtils', () => ({
  generateInitialStats: vi.fn(),
  generateCharacterName: vi.fn().mockReturnValue('TestName'),
}));

vi.mock('../../routes/lazyPages', () => ({
  prefetchArena: vi.fn(),
}));

vi.mock('../../hooks/useSound', () => ({
  useSound: () => ({ play: vi.fn() }),
}));

const mockUseGame = useGame as unknown as ReturnType<typeof vi.fn>;
const mockUseConnectionGate = useConnectionGate as unknown as ReturnType<typeof vi.fn>;

const mockCharacter: Character = {
  seed: 'seed-creation',
  name: 'NEW HERO',
  gender: 'male',
  level: 1,
  experience: 0,
  strength: 7,
  vitality: 6,
  dexterity: 5,
  luck: 4,
  intelligence: 3,
  focus: 5,
  hp: 38,
  maxHp: 38,
  wins: 0,
  losses: 0,
  fightsLeft: 5,
  lastFightReset: Date.now(),
  ascensionLevel: 0,
};

const pgrst204 = (column: string) => ({
  code: 'PGRST204',
  message: `Could not find the '${column}' column of 'characters' in the schema cache`,
});

function insertResult(error: unknown) {
  return {
    select: vi.fn(() => ({
      single: vi.fn(() =>
        error
          ? Promise.resolve({ data: null, error })
          : Promise.resolve({ data: { id: 'new-char-id' }, error: null }),
      ),
    })),
  };
}

async function submitCreation(getByRole: (role: string, options: { name: RegExp }) => HTMLElement) {
  fireEvent.change(getByRole('textbox', { name: /name/i }), { target: { value: 'HERO' } });
  fireEvent.click(getByRole('button', { name: /start game/i }));
}

describe('Character creation schema resilience', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { generateInitialStats } = await import('../../utils/characterUtils');
    (generateInitialStats as unknown as ReturnType<typeof vi.fn>).mockReturnValue(mockCharacter);
    mockUseGame.mockReturnValue({ setCharacter: vi.fn() });
    mockUseConnectionGate.mockReturnValue({
      ensureConnection: vi.fn().mockResolvedValue(true),
      openModal: vi.fn(),
      closeModal: vi.fn(),
      connectionModal: { open: false, message: '' },
    });
    mockInsert.mockReset();
  });

  it('replays the insert without ascension_level and saves the character', async () => {
    mockInsert
      .mockReturnValueOnce(insertResult(pgrst204('ascension_level')))
      .mockReturnValueOnce(insertResult(null));

    const { getByRole, getByText } = render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <CharacterCreation />
      </MemoryRouter>,
    );

    await waitFor(() => expect(getByRole('button', { name: /start game/i })).toBeInTheDocument());
    await submitCreation(getByRole);

    await waitFor(() => expect(getByText('WARRIOR CREATED')).toBeInTheDocument());

    const firstPayload = mockInsert.mock.calls[0][0][0];
    const retriedPayload = mockInsert.mock.calls[1][0][0];
    expect(firstPayload).toHaveProperty('ascension_level');
    expect(retriedPayload).not.toHaveProperty('ascension_level');
    expect(retriedPayload.name).toBe('HERO');
  });

  it('does not replay an insert when the missing column is required', async () => {
    mockInsert.mockReturnValueOnce(insertResult(pgrst204('name')));

    const { getByRole, getByText } = render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <CharacterCreation />
      </MemoryRouter>,
    );

    await waitFor(() => expect(getByRole('button', { name: /start game/i })).toBeInTheDocument());
    await submitCreation(getByRole);

    await waitFor(() =>
      expect(getByText('DATABASE SCHEMA MISMATCH - try again later')).toBeInTheDocument(),
    );
    expect(mockInsert).toHaveBeenCalledTimes(1);
  });

  it('tolerates several missing optional columns in a row', async () => {
    mockInsert
      .mockReturnValueOnce(insertResult(pgrst204('appearance')))
      .mockReturnValueOnce(insertResult(pgrst204('ascension_level')))
      .mockReturnValueOnce(insertResult(null));

    const { getByRole, getByText } = render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <CharacterCreation />
      </MemoryRouter>,
    );

    await waitFor(() => expect(getByRole('button', { name: /start game/i })).toBeInTheDocument());
    await submitCreation(getByRole);

    await waitFor(() => expect(getByText('WARRIOR CREATED')).toBeInTheDocument());

    const finalPayload = mockInsert.mock.calls[2][0][0];
    expect(finalPayload).not.toHaveProperty('appearance');
    expect(finalPayload).not.toHaveProperty('ascension_level');
  });
});
