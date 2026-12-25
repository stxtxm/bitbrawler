import { memo } from 'react';
import type { ComponentProps, CSSProperties } from 'react';
import { PixelIcon } from '../PixelIcon';
import { ITEM_PALETTE } from '../../data/itemAssets';
import type { CoachAdvice } from '../../utils/combatCoach';

type PixelIconType = ComponentProps<typeof PixelIcon>['type'];

interface CoachKindMeta {
  icon: PixelIconType;
  label: string;
  palette: number;
}

const KIND_META: Record<CoachAdvice['kind'], CoachKindMeta> = {
  stat: { icon: 'strength', label: 'STAT', palette: 5 },
  item: { icon: 'backpack', label: 'ÉQUIPEMENT', palette: 4 },
  element: { icon: 'focus', label: 'ÉLÉMENT', palette: 7 },
};

export interface CombatCoachCardProps {
  advice: CoachAdvice | null;
  enabled: boolean;
  onApply: (kind: CoachAdvice['kind']) => void;
}

export const CombatCoachCard = memo(function CombatCoachCard({
  advice,
  enabled,
  onApply,
}: CombatCoachCardProps) {
  if (!enabled || !advice) return null;

  const meta = KIND_META[advice.kind];
  const style = { '--combat-coach-accent': ITEM_PALETTE[meta.palette] } as CSSProperties;

  return (
    <section
      className="combat-coach-card"
      data-testid="combat-coach-card"
      data-kind={advice.kind}
      style={style}
      aria-label="Guide de combat"
    >
      <header className="combat-coach-header">
        <span className="combat-coach-icon" aria-hidden="true">
          <PixelIcon type={meta.icon} size={16} />
        </span>
        <span className="combat-coach-title">GUIDE DE COMBAT</span>
        <span className="combat-coach-optional">OPTIONNEL</span>
      </header>

      <div className="combat-coach-body" aria-live="polite">
        <span className="combat-coach-kind">{meta.label}</span>
        <p className="combat-coach-advice-title">{advice.title}</p>
        <p className="combat-coach-detail">{advice.detail}</p>
      </div>

      <div className="combat-coach-actions">
        <button
          type="button"
          className="combat-coach-apply"
          data-testid="combat-coach-apply"
          onClick={() => onApply(advice.kind)}
        >
          APPLIQUER
        </button>
        <span className="combat-coach-no-penalty">AUCUN MALUS SI IGNORÉ</span>
      </div>
    </section>
  );
});
