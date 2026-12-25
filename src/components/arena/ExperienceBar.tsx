import { memo } from 'react';

interface ExperienceBarProps {
  xpText: string;
  xpPercentage: number;
  xpBarAnimating: boolean;
  isMaxLevel: boolean;
  showXpGain: boolean;
  lastXpGain: number | null;
  activeXp?: number;
  idleXp?: number;
}

function formatXp(value: number): string {
  return Math.max(0, Math.floor(value)).toLocaleString();
}

export const ExperienceBar = memo(function ExperienceBar({
  xpText,
  xpPercentage,
  xpBarAnimating,
  isMaxLevel,
  showXpGain,
  lastXpGain,
  activeXp,
  idleXp,
}: ExperienceBarProps) {
  const hasContribution = typeof activeXp === 'number' && typeof idleXp === 'number';
  const safeActive = hasContribution && Number.isFinite(activeXp) ? Math.max(0, Math.floor(activeXp)) : 0;
  const safeIdle = hasContribution && Number.isFinite(idleXp) ? Math.max(0, Math.floor(idleXp)) : 0;
  const total = safeActive + safeIdle;
  const activePercent = total > 0 ? (safeActive / total) * 100 : 0;
  const idlePercent = total > 0 ? 100 - activePercent : 0;

  return (
    <div className="xp-section">
      <div className="xp-header">
        <span className="xp-label">EXP</span>
        <span className="xp-text">{xpText}</span>
      </div>
      <div className="xp-bar-container">
        <div
          className={`xp-bar ${xpBarAnimating ? 'animating' : ''} ${isMaxLevel ? 'max-level' : ''}`}
          style={{ width: `${xpPercentage}%` }}
        >
          <div className="xp-bar-shine" />
        </div>
        {showXpGain && lastXpGain && (
          <div className="xp-gain-popup">+{lastXpGain} XP</div>
        )}
      </div>
      {hasContribution && (
        <div className="active-xp-contribution" data-testid="active-xp-contribution">
          <div className="active-xp-contribution-head">
            <span>YOUR CONTRIBUTION</span>
            <span>{Math.round(activePercent)}%</span>
          </div>
          <div
            className="active-xp-contribution-bar"
            role="img"
            aria-label={`Active XP ${formatXp(safeActive)} of ${formatXp(total)} (${Math.round(activePercent)}%), idle XP ${formatXp(safeIdle)}`}
          >
            <span
              className="active-xp-contribution-fill active"
              style={{ width: `${activePercent}%` }}
            />
            <span
              className="active-xp-contribution-fill idle"
              style={{ width: `${idlePercent}%` }}
            />
          </div>
          <div className="active-xp-contribution-legend">
            <span className="active-xp-chip active" title="XP earned in active combat">ACTIVE {formatXp(safeActive)}</span>
            <span className="active-xp-chip idle" title="XP earned from idle">IDLE {formatXp(safeIdle)}</span>
          </div>
        </div>
      )}
      {isMaxLevel && <span className="max-level-badge">★ MAX LEVEL ★</span>}
    </div>
  );
});
