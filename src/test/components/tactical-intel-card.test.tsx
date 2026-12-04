import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { TacticalIntelCard } from '../../components/arena/TacticalIntelCard';

describe('TacticalIntelCard (composant)', () => {
  it('affiche la carte, le badge archetype, le conseil et le garde-fou anti-malus', () => {
    render(
      <TacticalIntelCard
        archetype="BRUTE"
        advice="LES BRUTES CRAIGNENT LES BURSTS DEX"
        suggestion={null}
        onSuggestCounter={vi.fn()}
        onOpenInventory={vi.fn()}
      />,
    );

    expect(screen.getByTestId('tactical-intel-card')).toBeInTheDocument();
    expect(screen.getByText('BRUTE')).toBeInTheDocument();
    expect(screen.getByLabelText('Archetype BRUTE')).toBeInTheDocument();
    expect(screen.getByText('LES BRUTES CRAIGNENT LES BURSTS DEX')).toBeInTheDocument();
    expect(screen.getByText(/OPTIONNEL/i)).toBeInTheDocument();
    expect(screen.getByText(/AUCUN MALUS SI IGNOR/i)).toBeInTheDocument();
  });

  it('clic sur tactical-intel-suggest-btn appelle onSuggestCounter uniquement (sans ouvrir inventaire)', () => {
    const onSuggestCounter = vi.fn();
    const onOpenInventory = vi.fn();
    render(
      <TacticalIntelCard
        archetype="RAPIDE"
        advice="LES RAPIDES CRAIGNENT LES COUPS LOURDS STR"
        suggestion={null}
        onSuggestCounter={onSuggestCounter}
        onOpenInventory={onOpenInventory}
      />,
    );

    fireEvent.click(screen.getByTestId('tactical-intel-suggest-btn'));

    expect(onSuggestCounter).toHaveBeenCalledTimes(1);
    expect(onOpenInventory).not.toHaveBeenCalled();
  });

  it('affiche l état suggestion quand une suggestion est présente (libellé de confirmation inventaire)', () => {
    render(
      <TacticalIntelCard
        archetype="TANK"
        advice="LES TANKS CRAIGNENT LES CRITIQUES LUK"
        suggestion={{ itemName: 'Bone Dagger', reason: '+3 DEXTERITY VS TANK' }}
        onSuggestCounter={vi.fn()}
        onOpenInventory={vi.fn()}
      />,
    );

    expect(screen.getByText('Bone Dagger')).toBeInTheDocument();
    expect(screen.getByText(/\+3 DEXTERITY VS TANK/)).toBeInTheDocument();
    expect(screen.getByText(/À TOI DE CONFIRMER DANS L'INVENTAIRE/i)).toBeInTheDocument();
  });

  it('accessibilité: le badge expose un aria-label "Archetype ..."', () => {
    render(
      <TacticalIntelCard
        archetype="CRITIQUE"
        advice="LES CRITIQUES CRAIGNENT LES MURS VIT/HP"
        suggestion={null}
        onSuggestCounter={vi.fn()}
        onOpenInventory={vi.fn()}
      />,
    );

    expect(screen.getByLabelText('Archetype CRITIQUE')).toBeInTheDocument();
  });

  it('absence d équipement automatique: les callbacks ne déclenchent que les props passées', () => {
    const onSuggestCounter = vi.fn();
    const onOpenInventory = vi.fn();
    render(
      <TacticalIntelCard
        archetype="BRUTE"
        advice="LES BRUTES CRAIGNENT LES BURSTS DEX"
        suggestion={null}
        onSuggestCounter={onSuggestCounter}
        onOpenInventory={onOpenInventory}
      />,
    );

    fireEvent.click(screen.getByTestId('tactical-intel-suggest-btn'));

    expect(onSuggestCounter).toHaveBeenCalledTimes(1);
    expect(onOpenInventory).not.toHaveBeenCalled();
  });
});
