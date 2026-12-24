import { memo } from 'react';
import type { ActiveXpViewModel } from '../../utils/activeXpUtils';

interface ExperienceBarProps {
  xpText: string;
  xpPercentage: number;
  xpBarAnimating: boolean;
  isMaxLevel: boolean;
  showXpGain: boolean;
  lastXpGain: number | null;
  activeXp?: ActiveXpViewModel;
}

export const ExperienceBar = memo(function ExperienceBar({
  xpText,
  xpPercentage,
  xpBarAnimating,
  isMaxLevel,
  showXpGain,
  lastXpGain,
  activeXp,
}: ExperienceBarProps) {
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
      {isMaxLevel && <span className="max-level-badge">★ MAX LEVEL ★</span>}
      {activeXp && (
        <div className="dual-xp" data-testid="active-xp-contribution">
          <div className="dual-xp-legend">
            <span className="dual-xp-chip dual-xp-active">
              YOUR CONTRIBUTION {activeXp.activeSharePct}% · {activeXp.activeXp.toLocaleString()} XP
            </span>
            <span className="dual-xp-chip dual-xp-passive">
              IDLE GAINS {activeXp.idleSharePct}% · {activeXp.idleXp.toLocaleString()} XP
            </span>
            {activeXp.title && <span className="dual-xp-ratio">{activeXp.title}</span>}
          </div>
          <div
            className="dual-xp-bar"
            role="img"
            aria-label={`Your contribution ${activeXp.activeSharePct}%, idle gains ${activeXp.idleSharePct}%`}
          >
            <span
              className="dual-xp-bar-fill dual-xp-bar-active"
              data-testid="active-xp-bar-fill"
              style={{ width: `${activeXp.activeSharePct}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
});
