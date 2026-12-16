import { memo } from 'react';

export interface TomorrowCardProps {
  label: string;
  progress: number;
  target: number;
  onSeen: () => void;
}

export const TomorrowCard = memo(function TomorrowCard({
  label,
  progress,
  target,
  onSeen,
}: TomorrowCardProps) {
  const safeTarget = Math.max(1, Math.round(target));
  const safeProgress = Math.min(safeTarget, Math.max(0, Math.round(progress)));
  const ratio = Math.min(1, Math.max(0, safeProgress / safeTarget));

  return (
    <section className="tomorrow-card" data-testid="tomorrow-card" aria-label="Tomorrow objective">
      <header className="tomorrow-card-header">
        <span className="tomorrow-card-title">DEMAIN</span>
        <button
          type="button"
          className="tomorrow-card-close"
          aria-label="Masquer la carte DEMAIN"
          onClick={onSeen}
        >
          ✕
        </button>
      </header>

      <p className="tomorrow-card-objective">{label}</p>

      <div
        className="tomorrow-card-progress"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={safeTarget}
        aria-valuenow={safeProgress}
      >
        <span className="tomorrow-card-progress-fill" style={{ width: `${Math.round(ratio * 100)}%` }} />
      </div>

      <span className="tomorrow-card-count">{safeProgress}/{safeTarget}</span>
    </section>
  );
});
