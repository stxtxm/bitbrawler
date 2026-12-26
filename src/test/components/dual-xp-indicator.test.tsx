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

describe('DualXpIndicator — variante compacte pour l’écran équipement', () => {
  it('affiche les réservoirs, la synergie et la série sous un identifiant dédié', () => {
    render(<DualXpIndicator {...baseProps} compact />)
    const readout = screen.getByTestId('inventory-dual-xp')
    expect(readout).toHaveAttribute('data-compact', 'true')
    expect(readout).toHaveTextContent('ACTIF 120')
    expect(readout).toHaveTextContent('PASSIF 30')
    expect(readout).toHaveTextContent('×0.25')
    expect(readout).toHaveTextContent('SÉRIE 3')
    expect(readout).toHaveTextContent('SYN ×1.30')
  })

  it('ne duplique pas les identifiants du composant principal', () => {
    render(<DualXpIndicator {...baseProps} compact />)
    expect(screen.queryByTestId('dual-xp-indicator')).not.toBeInTheDocument()
    expect(screen.queryByTestId('dual-xp-active')).not.toBeInTheDocument()
    expect(screen.queryByTestId('dual-xp-bar')).not.toBeInTheDocument()
  })

  it('masque la série et la synergie neutres et signale le plafond', () => {
    render(
      <DualXpIndicator
        {...baseProps}
        compact
        winStreak={0}
        comboStacks={0}
        synergyMultiplier={1}
        passiveCapped
        passiveRatio={2}
      />,
    )
    const readout = screen.getByTestId('inventory-dual-xp')
    expect(readout).toHaveAttribute('data-capped', 'true')
    expect(readout).toHaveTextContent('MAX')
    expect(readout).not.toHaveTextContent('SÉRIE')
    expect(readout).not.toHaveTextContent('SYN')
  })

  it('affiche l’élément harmonique en mode compact', () => {
    render(<DualXpIndicator {...baseProps} compact harmonyElement="fire" />)
    expect(screen.getByTestId('inventory-dual-xp')).toHaveTextContent('Fire')
  })
})
