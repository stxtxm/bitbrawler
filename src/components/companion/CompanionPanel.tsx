import { memo } from 'react';
import type { BossId } from '../../data/bossAssets';
import type { MonsterId } from '../../data/monsterAssets';
import { PixelMonster } from '../PixelMonster';
import '../../styles/components/_companion.scss';

export type CompanionPanelId = MonsterId | BossId;

export type CompanionJournalKind = 'return' | 'bored';

export interface CompanionPanelJournal {
  kind: CompanionJournalKind;
  text: string;
}

export interface CompanionPanelCompanion {
  id: CompanionPanelId;
  name: string;
  level: number;
  xp: number;
  xpToNextLevel: number;
  xpProgressPct: number;
  badgeLabel: string;
  passiveLabel: string;
  journal: CompanionPanelJournal | null;
}

export interface CompanionPanelProps {
  companion: CompanionPanelCompanion | null;
  unlockedCompanions: CompanionPanelId[];
  onSelect: (id: CompanionPanelId) => void;
  onFeed: () => void;
}

const formatCompanionId = (id: CompanionPanelId): string =>
  id
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

export const CompanionPanel = memo(function CompanionPanel({
  companion,
  unlockedCompanions,
  onSelect,
  onFeed,
}: CompanionPanelProps) {
  return (
    <div className="companion-panel" data-testid="companion-panel">
      <div className="companion-header">
        <div>
          <div className="companion-title">COMPAGNON</div>
          <div className="companion-subtitle">Un allié qui grandit avec vous</div>
        </div>
      </div>

      {!companion ? (
        <div className="companion-empty" role="status">
          <p className="companion-empty-title">Aucun compagnon actif</p>
          <p className="companion-empty-text">
            Choisissez un compagnon débloqué pour commencer votre progression.
          </p>
        </div>
      ) : (
        <div className="companion-card">
          <div className="companion-identity">
            <div className="companion-sprite">
              <PixelMonster monsterId={companion.id} scale={2} />
            </div>
            <div className="companion-info">
              <div className="companion-name-row">
                <h3 className="companion-name">{companion.name}</h3>
                <span className="companion-badge">{companion.badgeLabel}</span>
              </div>
              <p className="companion-level">Niveau {companion.level}</p>
              <div
                className="companion-xp-bar"
                role="progressbar"
                aria-valuenow={Math.max(0, Math.min(100, Math.round(companion.xpProgressPct)))}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Progression XP du compagnon"
              >
                <div
                  className="companion-xp-fill"
                  style={{ width: `${Math.max(0, Math.min(100, companion.xpProgressPct))}%` }}
                />
              </div>
              <p className="companion-xp-text">
                {companion.xp} / {companion.xpToNextLevel} XP
              </p>
            </div>
          </div>

          <div className="companion-passive">
            <span className="companion-passive-label">Passif actif</span>
            <p className="companion-passive-value">{companion.passiveLabel}</p>
          </div>

          {companion.journal ? (
            <p className={`companion-journal companion-journal--${companion.journal.kind}`}>
              {companion.journal.text}
            </p>
          ) : null}

          <button
            type="button"
            className="companion-feed-btn"
            onClick={onFeed}
            disabled
            aria-label="Nourrir le compagnon"
          >
            Nourrir (bientôt)
          </button>
        </div>
      )}

      <div className="companion-selection">
        <p className="companion-selection-title">Compagnons débloqués</p>
        {unlockedCompanions.length === 0 ? (
          <p className="companion-selection-empty">Aucun compagnon débloqué pour le moment.</p>
        ) : (
          <div className="companion-selection-grid">
            {unlockedCompanions.map((id) => {
              const isActive = companion?.id === id;
              return (
                <button
                  key={id}
                  type="button"
                  className={`companion-select-btn ${isActive ? 'is-active' : ''}`}
                  onClick={() => onSelect(id)}
                  aria-pressed={isActive}
                  aria-label={formatCompanionId(id)}
                >
                  <span className="companion-select-sprite">
                    <PixelMonster monsterId={id} scale={2} />
                  </span>
                  <span className="companion-select-name">{formatCompanionId(id)}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
});
