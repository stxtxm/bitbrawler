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

  it('répartit les barres d’XP selon la part active et passive', () => {
    render(<DualXpIndicator {...baseProps} />)
    expect(screen.getByTestId('dual-xp-bar-active')).toHaveStyle({ width: '80%' })
    expect(screen.getByTestId('dual-xp-bar-passive')).toHaveStyle({ width: '20%' })
  })

  it('privilégie la part passive fournie par la session', () => {
    render(<DualXpIndicator {...baseProps} passiveShare={0.5} />)
    expect(screen.getByTestId('dual-xp-bar-active')).toHaveStyle({ width: '50%' })
    expect(screen.getByTestId('dual-xp-bar-passive')).toHaveStyle({ width: '50%' })
  })

  it('affiche le multiplicateur de série quand il est fourni', () => {
    render(<DualXpIndicator {...baseProps} streakMultiplier={1.3} />)
    expect(screen.getByTestId('dual-xp-streak')).toHaveTextContent('SÉRIE 3 ×1.30')
  })

  it('ne produit pas de largeur invalide sans XP gagnée', () => {
    render(
      <DualXpIndicator
        {...baseProps}
        activeXp={0}
        passiveXp={0}
        passiveRatio={0}
        winStreak={0}
      />,
    )
    expect(screen.getByTestId('dual-xp-bar-active')).toHaveStyle({ width: '0%' })
    expect(screen.getByTestId('dual-xp-bar-passive')).toHaveStyle({ width: '0%' })
    expect(screen.getByTestId('dual-xp-bar')).toHaveAttribute(
      'aria-label',
      'XP duale : 0% active, 0% passive',
    )
  })

  it('marque la barre passive quand le plafond est atteint', () => {
    render(<DualXpIndicator {...baseProps} passiveCapped passiveRatio={2} />)
    expect(screen.getByTestId('dual-xp-bar-passive')).toHaveAttribute('data-capped', 'true')
  })
})
