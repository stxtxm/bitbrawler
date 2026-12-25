import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { ActiveXpMilestoneToast } from '../../components/ActiveXpMilestoneToast';
import { ACTIVE_XP_MILESTONES } from '../../data/activeXpMilestones';

const firstMilestone = ACTIVE_XP_MILESTONES[0];

describe('ActiveXpMilestoneToast', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders the milestone unlock label', () => {
    render(<ActiveXpMilestoneToast milestone={firstMilestone} onDismiss={vi.fn()} />);
    expect(screen.getByText('Milestone Unlocked!')).toBeInTheDocument();
  });

  it('renders the unlocked title and reward label', () => {
    render(<ActiveXpMilestoneToast milestone={firstMilestone} onDismiss={vi.fn()} />);
    expect(screen.getByText(firstMilestone.title)).toBeInTheDocument();
    expect(screen.getByText(firstMilestone.rewardLabel)).toBeInTheDocument();
  });

  it('auto-dismisses after autoHideDuration', () => {
    const onDismiss = vi.fn();
    render(
      <ActiveXpMilestoneToast
        milestone={firstMilestone}
        onDismiss={onDismiss}
        autoHideDuration={3000}
      />,
    );

    expect(onDismiss).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('does not auto-dismiss before autoHideDuration', () => {
    const onDismiss = vi.fn();
    render(
      <ActiveXpMilestoneToast
        milestone={firstMilestone}
        onDismiss={onDismiss}
        autoHideDuration={4000}
      />,
    );

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('renders a close button that dismisses the toast', () => {
    const onDismiss = vi.fn();
    render(<ActiveXpMilestoneToast milestone={firstMilestone} onDismiss={onDismiss} />);
    const close = screen.getByLabelText('Close milestone notification');
    close.click();
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
