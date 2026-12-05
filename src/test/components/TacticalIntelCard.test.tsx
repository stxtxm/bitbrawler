import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { TacticalIntelCard } from '../../components/arena/TacticalIntelCard';

describe('TacticalIntelCard', () => {
  it('affiche la carte, le badge archetype et le conseil', () => {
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
    expect(screen.getByText('LES BRUTES CRAIGNENT LES BURSTS DEX')).toBeInTheDocument();
    expect(screen.getByText(/OPTIONNEL/i)).toBeInTheDocument();
    expect(screen.getByText(/AUCUN MALUS SI IGNOR/i)).toBeInTheDocument();
  });

  it('affiche le bouton de suggestion et appelle onSuggestCounter au premier tap', () => {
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

    const btn = screen.getByTestId('tactical-intel-suggest-btn');
    fireEvent.click(btn);

    expect(onSuggestCounter).toHaveBeenCalledTimes(1);
    expect(onOpenInventory).not.toHaveBeenCalled();
  });

  it('affiche la suggestion avec le libelle de confirmation inventaire', () => {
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

  it('ouvre l inventaire au second tap quand une suggestion est presente', () => {
    const onSuggestCounter = vi.fn();
    const onOpenInventory = vi.fn();
    render(
      <TacticalIntelCard
        archetype="CRITIQUE"
        advice="LES CRITIQUES CRAIGNENT LES MURS VIT/HP"
        suggestion={{ itemName: 'Iron Helm', reason: '+2 VITALITY VS CRITIQUE' }}
        onSuggestCounter={onSuggestCounter}
        onOpenInventory={onOpenInventory}
      />,
    );

    const btn = screen.getByTestId('tactical-intel-suggest-btn');
    fireEvent.click(btn);

    expect(onOpenInventory).toHaveBeenCalledTimes(1);
    expect(onSuggestCounter).not.toHaveBeenCalled();
  });

  it('propose aussi un lien explicite pour ouvrir l inventaire quand suggestion presente', () => {
    const onOpenInventory = vi.fn();
    render(
      <TacticalIntelCard
        archetype="BRUTE"
        advice="LES BRUTES CRAIGNENT LES BURSTS DEX"
        suggestion={{ itemName: 'Bone Dagger', reason: '+3 DEXTERITY VS BRUTE' }}
        onSuggestCounter={vi.fn()}
        onOpenInventory={onOpenInventory}
      />,
    );

    const link = screen.getByTestId('tactical-intel-open-inventory');
    fireEvent.click(link);
    expect(onOpenInventory).toHaveBeenCalledTimes(1);
  });

  it('ne fait aucun import/effet de combat: callbacks limites aux props', () => {
    const onSuggestCounter = vi.fn();
    const onOpenInventory = vi.fn();
    const { rerender } = render(
      <TacticalIntelCard
        archetype="BRUTE"
        advice="LES BRUTES CRAIGNENT LES BURSTS DEX"
        suggestion={null}
        onSuggestCounter={onSuggestCounter}
        onOpenInventory={onOpenInventory}
      />,
    );

    fireEvent.click(screen.getByTestId('tactical-intel-suggest-btn'));
    rerender(
      <TacticalIntelCard
        archetype="BRUTE"
        advice="LES BRUTES CRAIGNENT LES BURSTS DEX"
        suggestion={{ itemName: 'Bone Dagger', reason: '+3 DEXTERITY VS BRUTE' }}
        onSuggestCounter={onSuggestCounter}
        onOpenInventory={onOpenInventory}
      />,
    );
    fireEvent.click(screen.getByTestId('tactical-intel-suggest-btn'));

    expect(onSuggestCounter).toHaveBeenCalledTimes(1);
    expect(onOpenInventory).toHaveBeenCalledTimes(1);
  });
});
