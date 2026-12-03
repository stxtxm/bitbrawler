import { memo } from 'react';
import { PixelMonster } from '../PixelMonster';
import { getCompanionDef, COMPANION_MAX_LEVEL, type CompanionDef } from '../../data/companions';
import { COMPANION_PITY_THRESHOLD, getFeedCost } from '../../utils/companionFeedUtils';
import { getCompanionLevel } from '../../utils/companionUtils';
import type { CharacterCompanion } from '../../types/Character';
import type { MonsterId } from '../../data/monsterAssets';

export interface CompanionPanelProps {
  companion: CharacterCompanion | undefined;
  essence: number;
  unlockedCompanions: string[];
  defs: CompanionDef[];
  onSelect: (id: string) => void;
  onFeed: () => void;
  canFeed: boolean;
  feedCost?: number;
  pity?: number;
}

function getPassiveLabel(def: CompanionDef | undefined, level: number): string {
  if (!def) return 'Aucun passif';
  const tier = def.tiers.find((t) => t.level === level) ?? def.tiers[def.tiers.length - 1];
  const passive = tier?.passive;
  if (!passive) return 'Aucun passif';
  if (passive.type === 'xpPercent') return `+${Math.round(passive.value * 100)}% XP`;
  if (passive.type === 'dodgeFirstHit') return 'Esquive le 1er coup';
  if (passive.type === 'postCombatHeal') return `Soin post-combat ${Math.round(passive.value * 100)}%`;
  return 'Passif actif';
}

function getXpProgress(xp: number, def: CompanionDef | undefined, level: number): { current: number; needed: number; pct: number } {
  if (!def) return { current: 0, needed: 1, pct: 0 };
  let total = 0;
  for (let l = 1; l < level; l++) total += Math.floor(def.baseXpPerLevel * Math.pow(def.xpGrowth, l - 1));
  const current = Math.max(0, Math.floor(xp) - total);
  const needed = level >= COMPANION_MAX_LEVEL ? 0 : Math.floor(def.baseXpPerLevel * Math.pow(def.xpGrowth, level - 1));
  const pct = needed > 0 ? Math.max(0, Math.min(100, (current / needed) * 100)) : 100;
  return { current, needed, pct };
}

export const CompanionPanel = memo(function CompanionPanel({
  companion,
  essence,
  unlockedCompanions,
  defs,
  onSelect,
  onFeed,
  canFeed,
  feedCost,
  pity,
}: CompanionPanelProps) {
  const activeDef = companion?.id ? getCompanionDef(companion.id) : undefined;
  const level = companion?.id
    ? Math.max(1, Math.min(COMPANION_MAX_LEVEL, Math.floor(companion.level ?? getCompanionLevel(companion.xp ?? 0, activeDef))))
    : 1;
  const xp = Math.max(0, Math.floor(companion?.xp ?? 0));
  const progress = getXpProgress(xp, activeDef, level);
  const resolvedFeedCost = feedCost ?? getFeedCost(companion);
  const rawPity = pity ?? companion?.pity ?? 0;
  const resolvedPity = Number.isFinite(rawPity) ? Math.max(0, Math.floor(rawPity)) : 0;
  const journal = companion?.journal?.[companion.journal.length - 1];

  return (
    <div className="companion-panel">
      <div className="companion-header">
        <div className="companion-title">PIXEL COMPANION</div>
        <div className="companion-essence">{Math.floor(essence)} Essence</div>
      </div>

      {activeDef && companion?.id ? (
        <div className="companion-active" data-testid="companion-active">
          <div className="companion-sprite" aria-label={activeDef.name}>
            <PixelMonster monsterId={companion.id as MonsterId} scale={4} />
          </div>
          <div className="companion-info">
            <div className="companion-name-row">
              <span className="companion-name">{activeDef.name}</span>
              <span className="companion-level">Lv {level}/{COMPANION_MAX_LEVEL}</span>
              {level >= COMPANION_MAX_LEVEL && <span className="companion-badge">EVOLVED</span>}
            </div>
            <div className="companion-xp-bar" role="progressbar" aria-valuenow={Math.round(progress.pct)} aria-valuemin={0} aria-valuemax={100}>
              <div className="companion-xp-fill" style={{ width: `${progress.pct}%` }} />
            </div>
            <div className="companion-xp-text">
              {level >= COMPANION_MAX_LEVEL ? 'MAX' : `${progress.current} / ${progress.needed} XP`}
            </div>
            <div className="companion-passive" data-testid="companion-passive">{getPassiveLabel(activeDef, level)}</div>
            <div className="companion-pity" data-testid="companion-pity">Pity: {resolvedPity} / {COMPANION_PITY_THRESHOLD}</div>
            <div className="companion-feed-row">
              <button
                type="button"
                className="button companion-feed-btn"
                onClick={onFeed}
                disabled={!canFeed}
                aria-label="Feed companion"
              >
                FEED ({resolvedFeedCost} Essence)
              </button>
            </div>
            {journal && <div className="companion-journal" data-testid="companion-journal">{journal.text}</div>}
          </div>
        </div>
      ) : (
        <div className="companion-empty" data-testid="companion-empty">
          Aucun compagnon actif. Débloquez-en un en affrontant des monstres.
        </div>
      )}

      <div className="companion-list" role="listbox" aria-label="Compagnons">
        {defs.map((def) => {
          const unlocked = unlockedCompanions.includes(def.id);
          const selected = companion?.id === def.id;
          return (
            <button
              key={def.id}
              type="button"
              role="option"
              aria-selected={selected}
              aria-label={unlocked ? `Select ${def.name}` : `${def.name} locked`}
              className={`companion-card ${selected ? 'selected' : ''} ${unlocked ? '' : 'locked'}`}
              disabled={!unlocked}
              onClick={() => unlocked && onSelect(def.id)}
              data-testid={`companion-option-${def.id}`}
            >
              <div className="companion-card-sprite">
                <PixelMonster monsterId={def.id as MonsterId} scale={2} />
              </div>
              <div className="companion-card-name">{unlocked ? def.name : '???'}</div>
              {!unlocked && <div className="companion-card-lock">LOCKED</div>}
            </button>
          );
        })}
      </div>
    </div>
  );
});
