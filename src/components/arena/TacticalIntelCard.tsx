import { memo } from 'react';

export interface TacticalIntelSuggestion {
  itemName: string;
  reason: string;
}

export interface TacticalIntelCardProps {
  archetype: string;
  advice: string;
  suggestion: TacticalIntelSuggestion | null;
  onSuggestCounter: () => void;
  onOpenInventory: () => void;
}

export const TacticalIntelCard = memo(function TacticalIntelCard({
  archetype,
  advice,
  suggestion,
  onSuggestCounter,
  onOpenInventory,
}: TacticalIntelCardProps) {
  const handleSuggestClick = () => {
    if (suggestion) {
      onOpenInventory();
      return;
    }
    onSuggestCounter();
  };

  return (
    <div className="tactical-lens tactical-intel-card" data-testid="tactical-intel-card">
      <div className="tactical-lens-label tactical-intel-header">
        <span className="tactical-intel-title">TACTICAL INTEL</span>
        <span className="tactical-intel-optional">OPTIONNEL</span>
      </div>

      <div className="tactical-lens-card tactical-intel-body">
        <div className="tactical-intel-badge" aria-label={`Archetype ${archetype}`}>
          {archetype}
        </div>
        <div className="tactical-intel-copy">
          <div className="tactical-lens-archetype tactical-intel-advice">{advice}</div>
          <div className="tactical-intel-no-penalty">AUCUN MALUS SI IGNORÉ</div>
        </div>
      </div>

      <div className="tactical-lens-hint tactical-intel-suggestion" aria-live="polite">
        {suggestion ? (
          <>
            <div className="tactical-intel-suggestion-main">
              <span className="tactical-intel-suggestion-label">CONTRE SUGGÉRÉ</span>
              <span className="tactical-intel-suggestion-item">{suggestion.itemName}</span>
            </div>
            <div className="tactical-intel-suggestion-reason">{suggestion.reason}</div>
            <div className="tactical-intel-confirm">À TOI DE CONFIRMER DANS L'INVENTAIRE</div>
          </>
        ) : (
          <div className="tactical-intel-suggestion-empty">
            AUCUNE SUGGESTION APPLIQUÉE — CHOISIS TON CONTRE
          </div>
        )}
      </div>

      <div className="tactical-intel-actions">
        <button
          type="button"
          className="button tactical-lens-switch-btn tactical-intel-suggest-btn"
          data-testid="tactical-intel-suggest-btn"
          onClick={handleSuggestClick}
        >
          {suggestion ? 'OUVRIR L\'INVENTAIRE' : 'CONTRE SUGGÉRÉ'}
        </button>
        {suggestion ? (
          <button
            type="button"
            className="tactical-intel-link"
            data-testid="tactical-intel-open-inventory"
            onClick={onOpenInventory}
          >
            VOIR DANS L'INVENTAIRE
          </button>
        ) : null}
      </div>
    </div>
  );
});
