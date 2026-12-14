import { memo } from 'react';
import { formatXpCompact, type DualXpSnapshot } from '../../utils/dualXpUtils';

interface ExperienceBarProps {
  xpText: string;
  xpPercentage: number;
  xpBarAnimating: boolean;
  isMaxLevel: boolean;
  showXpGain: boolean;
  lastXpGain: number | null;
  dual?: DualXpSnapshot | null;
}

export const ExperienceBar = memo(function ExperienceBar({
  xpText,
  xpPercentage,
  xpBarAnimating,
  isMaxLevel,
  showXpGain,
  lastXpGain,
  dual,
}: ExperienceBarProps) {
  const hasDual = Boolean(dual && (dual.activeXp > 0 || dual.passiveXp > 0));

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

      {hasDual && dual && (
        <>
          <div className="xp-dual-lanes" aria-label="Active and passive XP split">
            <div className="xp-dual-lane active">
              <span className="xp-dual-label">ACTIVE</span>
              <div className="xp-dual-track">
                <div className="xp-dual-fill" style={{ width: `${Math.round(dual.activeShare * 100)}%` }} />
              </div>
              <span className="xp-dual-value">+{formatXpCompact(dual.activeXp)}</span>
            </div>
            <div className={`xp-dual-lane passive ${dual.passiveAllowed ? '' : 'capped'}`}>
              <span className="xp-dual-label">PASSIVE</span>
              <div className="xp-dual-track">
                <div className="xp-dual-fill" style={{ width: `${Math.round(dual.passiveShare * 100)}%` }} />
              </div>
              <span className="xp-dual-value">+{formatXpCompact(dual.passiveXp)}</span>
              {!dual.passiveAllowed && <span className="xp-dual-cap">CAP x2</span>}
            </div>
          </div>
          <div className="xp-dual-legend">
            <span className={`xp-dual-synergy ${dual.tier}`}>
              SYNERGY x{dual.synergyMultiplier.toFixed(2)}
            </span>
            {dual.activeStreak > 0 && (
              <span className="xp-dual-streak">WIN STREAK {dual.activeStreak}</span>
            )}
            {dual.idleStreak > 0 && (
              <span className="xp-dual-idle">IDLE STREAK {dual.idleStreak}</span>
            )}
          </div>
        </>
      )}

      {isMaxLevel && <span className="max-level-badge">★ MAX LEVEL ★</span>}
    </div>
  );
});
