import { memo, type CSSProperties } from 'react';

export interface ComebackPanelProps {
  secondWindEssence: number;
  comebackBadge: 'comeback_rookie' | 'comeback_regular' | 'comeback_hero' | null;
  /** La quête de retour a été retirée de l'UI (décision mainteneur) : elle
   *  se complète toujours en arrière-plan sur victoire (voir
   *  GameContext), mais la carte ne s'affiche plus — elle écrasait l'écran
   *  en PvE comme en PvP. Seuls second wind et badge restent visibles. */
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

export const ComebackPanel = memo(function ComebackPanel({
  secondWindEssence,
  comebackBadge,
}: ComebackPanelProps) {
  const hasSecondWind = secondWindEssence > 0;
  const showPanel = hasSecondWind || !!comebackBadge;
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

      {comebackBadge && (
        <div className="comeback-profile-badge" style={profileBadgeStyle} aria-label={`Badge profil ${BADGE_LABELS[comebackBadge]}`}>
          <span className="comeback-profile-badge-label" style={{ opacity: 0.8 }}>PROFIL</span>
          <span className="comeback-profile-badge-value">{BADGE_LABELS[comebackBadge]}</span>
        </div>
      )}
    </div>
  );
});
