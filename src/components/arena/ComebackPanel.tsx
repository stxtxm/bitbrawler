import { memo, useEffect, useState, type CSSProperties } from 'react';
import type { RecoveryQuest } from '../../utils/comebackUtils';

export interface ComebackPanelProps {
  secondWindEssence: number;
  /** Quête de retour active (ou null) : affichée en chip compacte, sans CTA.
   *  Elle se complète sur la prochaine victoire, en PvE comme en PvP. */
  quest: RecoveryQuest | null;
  comebackBadge: 'comeback_rookie' | 'comeback_regular' | 'comeback_hero' | null;
}

const BADGE_LABELS: Record<NonNullable<ComebackPanelProps['comebackBadge']>, string> = {
  comeback_rookie: 'Rookie',
  comeback_regular: 'Regular',
  comeback_hero: 'Hero',
};

const panelStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '4px',
  margin: '4px 0',
  flexShrink: 0,
};

const secondWindStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: '2px',
  width: '100%',
  whiteSpace: 'normal',
  textAlign: 'left',
};

const questChipStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
  padding: '4px 8px',
  border: '1px solid rgba(255, 170, 0, 0.45)',
  background: 'linear-gradient(90deg, rgba(255, 170, 0, 0.12), rgba(40, 24, 0, 0.35))',
  fontSize: '0.45rem',
  color: '#ffcc66',
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
};

const profileBadgeStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '6px',
  alignSelf: 'flex-start',
  padding: '2px 6px',
  border: '1px solid rgba(255, 215, 0, 0.35)',
  background: 'rgba(255, 215, 0, 0.08)',
  fontSize: '0.45rem',
  color: '#ffd700',
};

const formatHoursRemaining = (expiresAt: number, now: number): string => {
  const remainingMs = Math.max(0, expiresAt - now);
  const totalMinutes = Math.ceil(remainingMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours <= 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h${String(minutes).padStart(2, '0')}`;
};

export const ComebackPanel = memo(function ComebackPanel({
  secondWindEssence,
  quest,
  comebackBadge,
}: ComebackPanelProps) {
  const [now, setNow] = useState(() => Date.now());

  const activeQuest = quest && !quest.completed && quest.expiresAt > now ? quest : null;

  useEffect(() => {
    if (!activeQuest) return;
    setNow(Date.now());
    const interval = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(interval);
  }, [activeQuest]);

  const hasSecondWind = secondWindEssence > 0;
  const showPanel = hasSecondWind || !!activeQuest || !!comebackBadge;
  if (!showPanel) return null;

  return (
    <div className="comeback-panel" style={panelStyle} aria-label="Comeback status">
      {hasSecondWind && (
        <div className="essence-badge comeback-second-wind" style={secondWindStyle} title="Bonus de comeback actif">
          <span className="comeback-second-wind-main">SECOND WIND +{secondWindEssence} 💎</span>
          <span className="comeback-second-wind-sub" style={{ fontSize: '0.4rem', opacity: 0.9 }}>
            +💎 par défaite (max 25)
          </span>
        </div>
      )}

      {activeQuest && (
        <div
          className="comeback-quest-chip"
          style={questChipStyle}
          role="status"
          aria-label={`Quête de retour : gagne un combat avant expiration pour gagner 40 gemmes. Reste ${formatHoursRemaining(activeQuest.expiresAt, now)}.`}
        >
          <span aria-hidden="true">📜</span>
          <span>QUÊTE · 1 victoire → +40 💎</span>
          <span className="comeback-quest-timer" style={{ opacity: 0.85 }}>⏳ {formatHoursRemaining(activeQuest.expiresAt, now)}</span>
        </div>
      )}

      {comebackBadge && (
        <div className="comeback-profile-badge" style={profileBadgeStyle} aria-label={`Badge profil ${BADGE_LABELS[comebackBadge]}`}>
          <span className="comeback-profile-badge-label" style={{ opacity: 0.8 }}>PROFIL</span>
          <span className="comeback-profile-badge-value">{BADGE_LABELS[comebackBadge]}</span>
        </div>
      )}
    </div>
  );
});
