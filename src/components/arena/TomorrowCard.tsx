import { memo } from 'react';

export interface TomorrowCardProps {
  progress: number;
  goal?: number;
  onSeen: () => void;
  visible?: boolean;
}

const DEFAULT_GOAL = 3;

export const TomorrowCard = memo(function TomorrowCard({
  progress,
  goal = DEFAULT_GOAL,
  onSeen,
  visible = true,
}: TomorrowCardProps) {
  if (!visible) return null;

  const safeGoal = Math.max(1, Math.floor(goal));
  const safeProgress = Math.max(0, Math.floor(progress));
  const clampedProgress = Math.min(safeProgress, safeGoal);
  const percentage = Math.round((clampedProgress / safeGoal) * 100);

  return (
    <section className="tactical-lens tomorrow-card" data-testid="tomorrow-card" aria-label="Objectif demain">
      <div className="tactical-lens-label">
        <span>DEMAIN</span>
      </div>

      <div className="tactical-lens-card">
        <div className="tactical-lens-info">
          <span className="tactical-lens-archetype">{`${clampedProgress}/${safeGoal} combats`}</span>
          <span className="tactical-lens-badges">{`${percentage}% de l objectif`}</span>
        </div>
      </div>

      <div className="tactical-lens-hint">
        <progress
          className="tomorrow-card-progress"
          value={clampedProgress}
          max={safeGoal}
          aria-label="Progression objectif demain"
        />
      </div>

      <button
        type="button"
        className="button tactical-lens-switch-btn"
        data-testid="tomorrow-card-seen"
        onClick={onSeen}
      >
        VU
      </button>
    </section>
  );
});
