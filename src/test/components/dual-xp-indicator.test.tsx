import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DualXpIndicator } from '../../components/arena/DualXpIndicator'

const baseProps = {
  activeXp: 120,
  passiveXp: 30,
  passiveRatio: 0.25,
  passiveCapped: false,
  winStreak: 3,
  comboStacks: 3,
  synergyMultiplier: 1.3,
  harmonyElement: null,
}

describe('DualXpIndicator', () => {
  it('affiche les deux réservoirs d’XP et le ratio', () => {
    render(<DualXpIndicator {...baseProps} />)
    expect(screen.getByTestId('dual-xp-indicator')).toBeInTheDocument()
    expect(screen.getByTestId('dual-xp-active')).toHaveTextContent('ACTIF 120')
    expect(screen.getByTestId('dual-xp-passive')).toHaveTextContent('PASSIF 30')
    expect(screen.getByTestId('dual-xp-ratio')).toHaveTextContent('×0.25')
  })

  it('affiche la série active et le bonus de synergie', () => {
    render(<DualXpIndicator {...baseProps} />)
    expect(screen.getByTestId('dual-xp-streak')).toHaveTextContent('SÉRIE 3')
    expect(screen.getByTestId('dual-xp-synergy')).toHaveTextContent('SYN ×1.30')
  })

  it('masque la série et la synergie quand elles sont neutres', () => {
    render(
      <DualXpIndicator
        {...baseProps}
        winStreak={0}
        comboStacks={0}
        synergyMultiplier={1}
      />,
    )
    expect(screen.queryByTestId('dual-xp-streak')).not.toBeInTheDocument()
    expect(screen.queryByTestId('dual-xp-synergy')).not.toBeInTheDocument()
  })

  it('signale le plafond passif', () => {
    render(<DualXpIndicator {...baseProps} passiveCapped passiveRatio={2} />)
    const indicator = screen.getByTestId('dual-xp-indicator')
    expect(indicator).toHaveAttribute('data-capped', 'true')
    expect(screen.getByTestId('dual-xp-ratio')).toHaveTextContent('MAX')
  })

  it('affiche l’élément harmonique quand il existe', () => {
    render(<DualXpIndicator {...baseProps} harmonyElement="fire" />)
    const harmony = screen.getByTestId('dual-xp-harmony')
    expect(harmony).toHaveAttribute('data-element', 'fire')
  })
})
