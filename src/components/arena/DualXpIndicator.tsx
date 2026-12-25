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
  passiveShare?: number
  streakMultiplier?: number
  compact?: boolean
}

function clampShare(value: number | undefined): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  return Math.min(1, Math.max(0, value))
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
  passiveShare,
  streakMultiplier,
  compact = false,
}: DualXpIndicatorProps) {
  const tid = (name: string) => (compact ? undefined : name)
  const totalXp = activeXp + passiveXp
  const providedShare = clampShare(passiveShare)
  const computedShare = totalXp > 0 ? passiveXp / totalXp : 0
  const passivePercent = totalXp > 0 ? Math.round((providedShare ?? computedShare) * 100) : 0
  const activePercent = totalXp > 0 ? 100 - passivePercent : 0
  const ratioLabel = passiveCapped ? 'MAX' : `×${passiveRatio.toFixed(2)}`
  const streakLabel =
    typeof streakMultiplier === 'number' && Number.isFinite(streakMultiplier)
      ? `SÉRIE ${winStreak} ×${streakMultiplier.toFixed(2)}`
      : `SÉRIE ${winStreak}`

  return (
    <div
      className={`dual-xp${compact ? ' dual-xp-compact' : ''}`}
      data-testid={compact ? 'inventory-dual-xp' : 'dual-xp-indicator'}
      data-compact={compact ? 'true' : undefined}
      data-capped={passiveCapped ? 'true' : undefined}
    >
      {!compact && (
        <div
          className="dual-xp-bar"
          data-testid="dual-xp-bar"
          role="img"
          aria-label={`XP duale : ${activePercent}% active, ${passivePercent}% passive`}
        >
          <span
            className="dual-xp-bar-fill dual-xp-bar-active"
            data-testid="dual-xp-bar-active"
            style={{ width: `${activePercent}%` }}
          />
          <span
            className="dual-xp-bar-fill dual-xp-bar-passive"
            data-testid="dual-xp-bar-passive"
            data-capped={passiveCapped ? 'true' : undefined}
            style={{ width: `${passivePercent}%` }}
          />
        </div>
      )}
      <div className="dual-xp-legend">
        <span
          className="dual-xp-chip dual-xp-active"
          data-testid={tid('dual-xp-active')}
          title="XP gagnée en combat actif"
        >
          ACTIF {activeXp}
        </span>
        <span
          className="dual-xp-chip dual-xp-passive"
          data-testid={tid('dual-xp-passive')}
          title="XP gagnée en idle"
        >
          PASSIF {passiveXp}
        </span>
        <span
          className="dual-xp-ratio"
          data-testid={tid('dual-xp-ratio')}
          title="Ratio XP passive / XP active (plafond ×2)"
        >
          {ratioLabel}
        </span>
        {winStreak > 0 && (
          <span className="dual-xp-streak" data-testid={tid('dual-xp-streak')}>
            {streakLabel}
          </span>
        )}
        {(comboStacks > 0 || synergyMultiplier > 1) && (
          <span
            className="dual-xp-synergy"
            data-testid={tid('dual-xp-synergy')}
            title={`Synergie: ${comboStacks} combo(s) actif(s)`}
          >
            SYN ×{synergyMultiplier.toFixed(2)}
          </span>
        )}
        {harmonyElement && (
          <span
            className={`dual-xp-harmony element-${harmonyElement}`}
            data-testid={tid('dual-xp-harmony')}
            data-element={harmonyElement}
          >
            {ELEMENT_LABELS[harmonyElement]}
          </span>
        )}
      </div>
    </div>
  )
})
