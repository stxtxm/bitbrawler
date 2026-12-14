import { memo, useMemo, useState } from 'react';
import { ModalHeader } from '../ui/ModalHeader';
import { ModalShell } from '../ui/ModalShell';
import type { RebirthKeptField } from '../../data/rebirth';
import type { RebirthLostField, RebirthPreview } from '../../utils/rebirthUtils';

export interface RebirthConfirmModalProps {
  preview: RebirthPreview;
  onConfirm: () => void;
  onCancel: () => void;
  pending?: boolean;
  closing?: boolean;
  level?: number;
}

const KEPT_LABELS: Record<RebirthKeptField, string> = {
  id: 'Identité du brawler',
  codex: 'Compendium',
  codexPity: 'Compendium',
  shinyCodex: 'Compendium',
  medalProgress: 'Médailles',
  medalXpBonus: 'Médailles',
  medalInventoryBonus: 'Médailles',
  medalTitle: 'Médailles',
  medalAura: 'Médailles',
  achievementProgress: 'Succès',
  achievementTitle: 'Succès',
  achievementXpBonus: 'Succès',
  fightHistory: 'Hall of Fame & historique',
  appearance: 'Apparence',
  passProgress: 'Pass de saison',
  bossKills: 'Boss & légendaires',
  legendaryLooted: 'Boss & légendaires',
};

const LOST_LABELS: Record<RebirthLostField, string> = {
  level: 'Niveau & XP',
  experience: 'Niveau & XP',
  idleTotalXp: 'XP idle',
  strength: 'Stats',
  vitality: 'Stats',
  dexterity: 'Stats',
  luck: 'Stats',
  intelligence: 'Stats',
  focus: 'Stats',
  hp: 'PV',
  maxHp: 'PV',
  statPoints: 'Points de stats',
  inventory: 'Équipement (vendu en essence)',
  equippedItems: 'Équipement (vendu en essence)',
  itemUpgrades: 'Équipement (vendu en essence)',
  fightsLeft: 'Combats quotidiens',
  pveFightsLeft: 'Combats quotidiens',
  lastFightReset: 'Combats quotidiens',
  foughtToday: 'Combats quotidiens',
  pendingFight: 'Combat en attente',
};

const uniqueLabels = <T extends string>(
  fields: readonly T[],
  labels: Record<T, string>
): string[] => {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const field of fields) {
    const label = labels[field];
    if (!seen.has(label)) {
      seen.add(label);
      result.push(label);
    }
  }
  return result;
};

const formatMultiplier = (value: number): string => {
  if (!Number.isFinite(value)) return '×1';
  return `×${Math.round(value * 100) / 100}`;
};

const modalStyle = {
  maxWidth: '420px',
  textAlign: 'left' as const,
};

const contentStyle = {
  display: 'flex',
  flexDirection: 'column' as const,
  gap: '12px',
  marginTop: '14px',
};

const levelRowStyle = {
  display: 'flex',
  alignItems: 'baseline',
  justifyContent: 'center',
  gap: '10px',
  padding: '10px 12px',
  border: '2px solid rgba(255, 204, 64, 0.45)',
  borderRadius: '8px',
  background: 'rgba(255, 204, 64, 0.08)',
};

const levelLabelStyle = {
  fontSize: '0.5rem',
  letterSpacing: '2px',
  color: '#ffcc66',
};

const levelValueStyle = {
  fontSize: '1rem',
  color: '#fff3c4',
};

const arrowStyle = {
  fontSize: '0.9rem',
  color: '#ff9a6b',
};

const levelTargetStyle = {
  fontSize: '1.4rem',
  color: '#7ce38b',
  textShadow: '0 0 12px rgba(124, 227, 139, 0.6)',
};

const gainsStyle = {
  display: 'grid',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  gap: '8px',
};

const gainCardStyle = {
  display: 'flex',
  flexDirection: 'column' as const,
  alignItems: 'center',
  gap: '4px',
  padding: '10px 6px',
  border: '1px solid rgba(255, 204, 64, 0.25)',
  borderRadius: '8px',
  background: 'linear-gradient(180deg, rgba(255, 255, 255, 0.06), rgba(255, 255, 255, 0.015))',
};

const gainValueStyle = {
  fontSize: '0.85rem',
  color: '#ffe27a',
};

const gainLabelStyle = {
  fontSize: '0.42rem',
  letterSpacing: '1px',
  color: 'rgba(255, 255, 255, 0.55)',
};

const listsStyle = {
  display: 'grid',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  gap: '8px',
};

const listCardStyle = {
  padding: '10px',
  borderRadius: '8px',
  background: 'rgba(255, 255, 255, 0.035)',
};

const keptCardStyle = {
  ...listCardStyle,
  border: '1px solid rgba(124, 227, 139, 0.35)',
};

const lostCardStyle = {
  ...listCardStyle,
  border: '1px solid rgba(255, 120, 120, 0.35)',
};

const listTitleStyle = {
  margin: '0 0 6px',
  fontSize: '0.46rem',
  letterSpacing: '1px',
};

const listStyle = {
  margin: 0,
  padding: 0,
  listStyle: 'none',
  display: 'flex',
  flexDirection: 'column' as const,
  gap: '4px',
  fontSize: '0.46rem',
  lineHeight: 1.6,
  color: 'rgba(255, 255, 255, 0.78)',
};

const warningStyle = {
  margin: 0,
  padding: '8px',
  border: '1px solid rgba(255, 90, 90, 0.5)',
  borderRadius: '6px',
  background: 'rgba(120, 0, 0, 0.25)',
  fontSize: '0.48rem',
  lineHeight: 1.6,
  color: '#ffb3b3',
  textAlign: 'center' as const,
};

const actionsStyle = {
  display: 'flex',
  gap: '8px',
};

const actionStyle = {
  flex: 1,
  minHeight: '48px',
  fontSize: '0.58rem',
};

export const RebirthConfirmModal = memo(function RebirthConfirmModal({
  preview,
  onConfirm,
  onCancel,
  pending = false,
  closing = false,
  level,
}: RebirthConfirmModalProps) {
  const [armed, setArmed] = useState(false);
  const locked = pending || closing;
  const kept = useMemo(() => uniqueLabels(preview.kept, KEPT_LABELS), [preview.kept]);
  const lost = useMemo(() => uniqueLabels(preview.lost, LOST_LABELS), [preview.lost]);

  const handleCancel = () => {
    if (locked) return;
    setArmed(false);
    onCancel();
  };

  const handlePrimary = () => {
    if (locked) return;
    if (!armed) {
      setArmed(true);
      return;
    }
    onConfirm();
  };

  return (
    <ModalShell
      onClose={handleCancel}
      closing={closing}
      labelledBy="rebirth-confirm-title"
      overlayClassName="rebirth-confirm-overlay"
      modalClassName="rebirth-confirm-modal"
      modalStyle={modalStyle}
    >
      <ModalHeader
        title="REBIRTH"
        titleId="rebirth-confirm-title"
        onClose={handleCancel}
        closeLabel="Fermer la confirmation de rebirth"
      />

      <div style={contentStyle}>
        <div style={levelRowStyle} data-testid="rebirth-level">
          <span style={levelLabelStyle}>NIVEAU</span>
          {level !== undefined && <span style={levelValueStyle}>{level}</span>}
          <span style={arrowStyle} aria-hidden="true">
            →
          </span>
          <span style={levelTargetStyle}>1</span>
        </div>

        <div style={gainsStyle}>
          <div style={gainCardStyle}>
            <span style={gainValueStyle} data-testid="rebirth-embers">
              +{preview.embersToGain}
            </span>
            <span style={gainLabelStyle}>SOUL EMBERS</span>
          </div>
          <div style={gainCardStyle}>
            <span style={gainValueStyle} data-testid="rebirth-multiplier">
              {formatMultiplier(preview.multiplierBefore)} → {formatMultiplier(preview.multiplierAfter)}
            </span>
            <span style={gainLabelStyle}>MULTIPLICATEUR XP</span>
          </div>
        </div>

        <div style={listsStyle}>
          <section style={keptCardStyle} aria-labelledby="rebirth-kept-title" data-testid="rebirth-kept">
            <h3 id="rebirth-kept-title" style={{ ...listTitleStyle, color: '#7ce38b' }}>
              CONSERVÉ
            </h3>
            <ul style={listStyle}>
              {kept.map((label) => (
                <li key={label}>✓ {label}</li>
              ))}
            </ul>
          </section>

          <section style={lostCardStyle} aria-labelledby="rebirth-lost-title" data-testid="rebirth-lost">
            <h3 id="rebirth-lost-title" style={{ ...listTitleStyle, color: '#ff9a9a' }}>
              PERDU
            </h3>
            <ul style={listStyle}>
              {lost.map((label) => (
                <li key={label}>✕ {label}</li>
              ))}
            </ul>
          </section>
        </div>

        {armed && !pending && (
          <p role="alert" style={warningStyle}>
            Action définitive : cette renaissance ne peut pas être annulée.
          </p>
        )}

        <div style={actionsStyle}>
          <button
            type="button"
            className="button secondary"
            style={actionStyle}
            onClick={handleCancel}
            disabled={locked}
          >
            ANNULER
          </button>
          <button
            type="button"
            className={`button ${armed ? 'danger-btn' : 'primary-btn'}`}
            style={actionStyle}
            onClick={handlePrimary}
            disabled={locked}
            aria-busy={pending}
          >
            {armed ? 'CONFIRMER' : 'REBIRTH'}
          </button>
        </div>
      </div>
    </ModalShell>
  );
});
