import { memo } from 'react'
import { ELEMENT_LABELS, type Element } from '../../types/Item'

export interface DualXpIndicatorProps {
  activeXp: number
  passiveXp: number
  passiveRatio: number
  passiveCapped: boolean
  winStreak: number
  comboStacks: number
  synergyMultiplier: number
  harmonyElement: Element | null
}

export const DualXpIndicator = memo(function DualXpIndicator({
  activeXp,
  passiveXp,
  passiveRatio,
  passiveCapped,
  winStreak,
  comboStacks,
  synergyMultiplier,
  harmonyElement,
}: DualXpIndicatorProps) {
  const ratioLabel = passiveCapped ? 'MAX' : `×${passiveRatio.toFixed(2)}`
  return (
    <div
      className="dual-xp"
      data-testid="dual-xp-indicator"
      data-capped={passiveCapped ? 'true' : undefined}
    >
      <span
        className="dual-xp-chip dual-xp-active"
        data-testid="dual-xp-active"
        title="XP gagnée en combat actif"
      >
        ACTIF {activeXp}
      </span>
      <span
        className="dual-xp-chip dual-xp-passive"
        data-testid="dual-xp-passive"
        title="XP gagnée en idle"
      >
        PASSIF {passiveXp}
      </span>
      <span
        className="dual-xp-ratio"
        data-testid="dual-xp-ratio"
        title="Ratio XP passive / XP active (plafond ×2)"
      >
        {ratioLabel}
      </span>
      {winStreak > 0 && (
        <span className="dual-xp-streak" data-testid="dual-xp-streak">
          SÉRIE {winStreak}
        </span>
      )}
      {(comboStacks > 0 || synergyMultiplier > 1) && (
        <span
          className="dual-xp-synergy"
          data-testid="dual-xp-synergy"
          title={`Synergie: ${comboStacks} combo(s) actif(s)`}
        >
          SYN ×{synergyMultiplier.toFixed(2)}
        </span>
      )}
      {harmonyElement && (
        <span
          className={`dual-xp-harmony element-${harmonyElement}`}
          data-testid="dual-xp-harmony"
          data-element={harmonyElement}
        >
          {ELEMENT_LABELS[harmonyElement]}
        </span>
      )}
    </div>
  )
})
