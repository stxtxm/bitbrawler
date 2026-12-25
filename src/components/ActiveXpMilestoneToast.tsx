import { useEffect, useRef } from 'react';
import type { ActiveXpMilestone } from '../data/activeXpMilestones';
import '../styles/components/_active-xp-milestone-toast.scss';

interface ActiveXpMilestoneToastProps {
  milestone: ActiveXpMilestone;
  onDismiss: () => void;
  autoHideDuration?: number;
}

const REWARD_ICONS: Record<ActiveXpMilestone['rewardType'], string> = {
  title: '⚔️',
  frame: '🖼️',
  particles: '✨',
  emote: '🎭',
};

export function ActiveXpMilestoneToast({
  milestone,
  onDismiss,
  autoHideDuration = 4000,
}: ActiveXpMilestoneToastProps) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    timerRef.current = setTimeout(() => {
      onDismiss();
    }, autoHideDuration);

    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [onDismiss, autoHideDuration]);

  return (
    <div className="milestone-unlock-toast" role="alert" aria-live="polite">
      <div className="milestone-unlock-toast__icon">{REWARD_ICONS[milestone.rewardType]}</div>
      <div className="milestone-unlock-toast__content">
        <div className="milestone-unlock-toast__title">Milestone Unlocked!</div>
        <div className="milestone-unlock-toast__name">{milestone.title}</div>
        <div className="milestone-unlock-toast__reward">{milestone.rewardLabel}</div>
      </div>
      <button
        className="milestone-unlock-toast__close"
        onClick={onDismiss}
        aria-label="Close milestone notification"
      >
        ×
      </button>
    </div>
  );
}
