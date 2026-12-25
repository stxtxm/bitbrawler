import { memo, useRef } from 'react';

export const TOMORROW_OBJECTIVE_GOAL = 3;

export interface TomorrowCardProps {
  progress: number;
  goal?: number;
  onSeen: () => void;
  visible?: boolean;
}

const normalizeGoal = (goal: number | undefined): number =>
  typeof goal === 'number' && Number.isFinite(goal) && goal > 0
    ? Math.floor(goal)
    : TOMORROW_OBJECTIVE_GOAL;

const normalizeProgress = (progress: number): number =>
  Number.isFinite(progress) && progress > 0 ? Math.floor(progress) : 0;

export const TomorrowCard = memo(function TomorrowCard({
  progress,
  goal,
  onSeen,
  visible = true,
}: TomorrowCardProps) {
  const seenRef = useRef(false);
  const target = normalizeGoal(goal);
  const current = Math.min(normalizeProgress(progress), target);
  const percent = Math.round((current / target) * 100);
  const complete = current >= target;

  if (!visible) return null;

  const handleSeen = () => {
    if (seenRef.current) return;
    seenRef.current = true;
    onSeen();
  };

  return (
    <div className="tactical-lens tomorrow-card" data-testid="tomorrow-card">
      <div className="tactical-lens-label tomorrow-card-header">
        <span className="tomorrow-card-title">DEMAIN</span>
        <span className="tomorrow-card-goal" data-testid="tomorrow-card-goal">
          {complete ? 'OBJECTIF ATTEINT' : `OBJECTIF ${current}/${target}`}
        </span>
      </div>

      <div className="tactical-lens-hint tomorrow-card-objective" data-testid="tomorrow-card-objective">
        {complete
          ? 'REVIENS DEMAIN POUR LA SUITE'
          : 'REVIENS DEMAIN : TON OBJECTIF T ATTEND'}
      </div>

      <div
        className="xp-bar-container tomorrow-card-progress"
        data-testid="tomorrow-card-progress"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={target}
        aria-valuenow={current}
        aria-label={`Progression objectif demain ${current} sur ${target}`}
      >
        <div className="xp-bar" style={{ width: `${percent}%` }} />
      </div>

      <div className="tactical-intel-actions">
        <button
          type="button"
          className="button tactical-lens-switch-btn tomorrow-card-seen-btn"
          data-testid="tomorrow-card-seen-btn"
          onClick={handleSeen}
        >
          VU
        </button>
      </div>
    </div>
  );
});
