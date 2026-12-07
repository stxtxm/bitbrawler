import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { DAILY_CONTRACTS } from '../../data/dailyContracts';
import {
  DAILY_CONTRACTS_EVENT,
  loadDailyChallenges,
  recordCombatChallenge,
} from '../../utils/dailyChallengeUtils';
import { DailyContractsPanel } from '../../components/arena/DailyContractsPanel';

const characterId = 'char-daily-panel';
const storageKey = `bitbrawler_daily_challenges_${characterId}`;

describe('DailyContractsPanel', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders one row per contract with progress, target and reward', () => {
    const { container } = render(<DailyContractsPanel characterId={characterId} />);
    const rows = container.querySelectorAll('.streak-indicator.compact');
    expect(rows).toHaveLength(3);

    for (const contract of Object.values(DAILY_CONTRACTS)) {
      expect(screen.getByText(contract.label)).toBeDefined();
      expect(
        screen.getByLabelText(
          `${contract.label} 0 sur ${contract.target}, récompense ${contract.essenceReward} essence`
        )
      ).toBeDefined();
    }
    expect(screen.getAllByText(/^\+\d+ essence$/)).toHaveLength(3);
  });

  it('marks completed contracts with the done class', () => {
    const state = loadDailyChallenges(characterId);
    state.challenges.combattant = {
      ...state.challenges.combattant,
      progress: state.challenges.combattant.target,
      completed: true,
    };
    localStorage.setItem(storageKey, JSON.stringify(state));

    const { container } = render(<DailyContractsPanel characterId={characterId} />);
    const doneRows = container.querySelectorAll('.streak-indicator.compact.done');
    expect(doneRows).toHaveLength(1);
    expect(doneRows[0].getAttribute('aria-label')).toContain('terminé');
    expect(
      screen.getByLabelText(
        `Combattant ${state.challenges.combattant.target} sur ${state.challenges.combattant.target}, terminé, récompense ${DAILY_CONTRACTS.COMBAT.essenceReward} essence`
      )
    ).toBeDefined();
  });

  it('refreshes when a daily contracts event is dispatched', () => {
    render(<DailyContractsPanel characterId={characterId} />);
    expect(screen.getByLabelText(/Combattant 0 sur 3/)).toBeDefined();

    act(() => {
      recordCombatChallenge(characterId);
    });

    expect(screen.getByLabelText(/Combattant 1 sur 3/)).toBeDefined();
  });

  it('removes its event listener on unmount', () => {
    const removeSpy = vi.spyOn(window, 'removeEventListener');
    const { unmount } = render(<DailyContractsPanel characterId={characterId} />);

    unmount();

    expect(removeSpy).toHaveBeenCalledWith(DAILY_CONTRACTS_EVENT, expect.any(Function));
  });

  it('renders nothing without a character id', () => {
    const { container } = render(<DailyContractsPanel />);
    expect(container.firstChild).toBeNull();
  });
});
