import { memo } from 'react';
import { ELEMENT_COLORS, ELEMENT_LABELS } from '../../types/Item';
import type { DualXpSnapshot } from '../../utils/dualXpUtils';

interface DualXpIndicatorProps {
  dual: DualXpSnapshot;
}

export const DualXpIndicator = memo(function DualXpIndicator({ dual }: DualXpIndicatorProps) {
  const hasData = dual.activeXp > 0 || dual.passiveXp > 0;

  return (
    <div className={`dual-xp-indicator ${dual.tier}`} aria-label="Dual XP synergies">
      <div className="dual-xp-head">
        <span className="dual-xp-title">DUAL XP</span>
        <span className="dual-xp-mult">x{dual.synergyMultiplier.toFixed(2)}</span>
      </div>

      <div className="dual-xp-chips">
        {!hasData && <span className="dual-xp-chip locked">NO DATA</span>}
        {dual.activeStreak > 0 && (
          <span className="dual-xp-chip streak">WIN x{dual.activeStreak}</span>
        )}
        {dual.idleStreak > 0 && (
          <span className="dual-xp-chip idle">IDLE x{dual.idleStreak}</span>
        )}
        {dual.comboBonus > 0 && <span className="dual-xp-chip combo">COMBO</span>}
        {dual.harmony.bonus > 0 && <span className="dual-xp-chip harmony">HARMONY</span>}
        {!dual.passiveAllowed && <span className="dual-xp-chip capped">PASSIVE CAPPED</span>}
      </div>

      {dual.harmony.elements.length > 0 && (
        <div className="dual-xp-elements">
          {dual.harmony.elements.map((element) => (
            <span
              key={element}
              className="dual-xp-element"
              aria-label={ELEMENT_LABELS[element]}
              title={ELEMENT_LABELS[element]}
              style={{ backgroundColor: ELEMENT_COLORS[element] }}
            />
          ))}
        </div>
      )}
    </div>
  );
});
