import { memo, useEffect, useMemo, useState, type CSSProperties } from 'react';
import type { RecoveryQuest } from '../../utils/comebackUtils';
import type { ArenaMode } from './arenaTypes';

export interface ComebackPanelProps {
  secondWindEssence: number;
  quest: RecoveryQuest | null;
  comebackBadge: 'comeback_rookie' | 'comeback_regular' | 'comeback_hero' | null;
  onModeChange: (mode: ArenaMode) => void;
  canSwitchToPvp?: boolean;
  matchmaking: boolean;
  /** La carte quête n'a de sens qu'en PvE (l'idle la complète en arrière-plan) :
   *  en PvP elle écrasait l'écran au-dessus du journal. Second wind et badge
   *  restent visibles partout. */
  showQuest?: boolean;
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

const questCardStyle: CSSProperties = {
  border: '1px solid rgba(255, 170, 0, 0.45)',
  background: 'rgba(40, 24, 0, 0.35)',
  padding: '6px 8px',
  display: 'flex',
  flexDirection: 'column',
  gap: '4px',
};

const questHeadStyle: CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: '8px',
};

const questTitleStyle: CSSProperties = {
  fontSize: '0.55rem',
  color: '#ffcc66',
  letterSpacing: '0.5px',
};

const questBodyStyle: CSSProperties = {
  margin: 0,
  fontSize: '0.48rem',
  color: '#ddd',
  lineHeight: 1.4,
};

const ctaStyle: CSSProperties = {
  width: '100%',
  minHeight: '34px',
  fontSize: '0.55rem',
  padding: '6px 8px',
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
  if (hours <= 0) return `${minutes} min`;
  if (minutes === 0) return `${hours} h`;
  return `${hours} h ${minutes} min`;
};

const formatExpiry = (expiresAt: number): string => {
  return new Date(expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

export const ComebackPanel = memo(function ComebackPanel({
  secondWindEssence,
  quest,
  comebackBadge,
  onModeChange,
  canSwitchToPvp = true,
  matchmaking,
  showQuest = true,
}: ComebackPanelProps) {
  const [now, setNow] = useState(() => Date.now());

  const activeQuest = showQuest && quest && !quest.completed && quest.expiresAt > now ? quest : null;

  useEffect(() => {
    if (!activeQuest) return;
    setNow(Date.now());
    const interval = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(interval);
  }, [activeQuest]);

  const hoursRemaining = useMemo(
    () => (activeQuest ? formatHoursRemaining(activeQuest.expiresAt, now) : ''),
    [activeQuest, now],
  );

  const expiryLabel = useMemo(
    () => (activeQuest ? formatExpiry(activeQuest.expiresAt) : ''),
    [activeQuest],
  );

  const hasSecondWind = secondWindEssence > 0;
  const showPanel = hasSecondWind || !!activeQuest || !!comebackBadge;
  if (!showPanel) return null;

  return (
    <div className="comeback-panel" style={panelStyle} aria-label="Comeback status">
      {hasSecondWind && (
        <div className="essence-badge comeback-second-wind" style={secondWindStyle} title="Bonus de comeback actif">
          <span className="comeback-second-wind-main">SECOND WIND +{secondWindEssence} 💎</span>
          <span className="comeback-second-wind-sub" style={{ fontSize: '0.42rem', opacity: 0.9 }}>
            Chaque défaite augmente le bonus — plafond 25 💎
          </span>
        </div>
      )}

      {activeQuest && (
        <div className="comeback-quest-card" style={questCardStyle}>
          <div className="comeback-quest-head" style={questHeadStyle}>
            <span className="comeback-quest-title" style={questTitleStyle}>QUÊTE DE RETOUR</span>
            <span className="eff-streak comeback-quest-timer">{hoursRemaining}</span>
          </div>
          <p className="comeback-quest-body" style={questBodyStyle}>
            Gagnez 1 combat avant {expiryLabel} → +40 💎
          </p>
          <button
            type="button"
            className="button secondary comeback-quest-cta"
            style={ctaStyle}
            onClick={() => onModeChange('pvp')}
            disabled={!canSwitchToPvp || matchmaking}
            aria-label="Passer en mode PvP pour accomplir la quête de retour"
          >
            {matchmaking ? 'SEARCHING...' : '⚔️ PASSER EN PVP'}
          </button>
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
