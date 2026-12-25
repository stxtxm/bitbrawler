import type { ReturnRiteDefinition, ReturnRiteId } from '../../utils/returnRites';

export interface ReturnRiteChoiceProps {
  offers: ReturnRiteDefinition[];
  selectedId: ReturnRiteId | null;
  onSelect: (id: ReturnRiteId) => void;
}

export function ReturnRiteChoice({ offers, selectedId, onSelect }: ReturnRiteChoiceProps) {
  if (offers.length === 0) return null;

  return (
    <div className="return-rite-choice" role="group" aria-label="Choisis un rite de retour">
      <p className="return-rite-kicker">CHOISIS UN RITE</p>
      <div className="return-rite-list">
        {offers.map((rite) => {
          const selected = rite.id === selectedId;
          return (
            <button
              key={rite.id}
              type="button"
              className={`return-rite-card${selected ? ' is-selected' : ''}`}
              data-testid={`return-rite-${rite.id}`}
              data-rarity={rite.rarity}
              aria-pressed={selected}
              onClick={() => onSelect(rite.id)}
            >
              <span className="return-rite-icon" aria-hidden="true">
                {rite.icon}
              </span>
              <span className="return-rite-body">
                <span className="return-rite-name">{rite.name}</span>
                <span className="return-rite-desc">{rite.description}</span>
              </span>
              <span className="return-rite-check" aria-hidden="true">
                {selected ? '✓' : ''}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
