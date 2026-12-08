import { memo } from 'react';
import { PixelIcon } from '../PixelIcon';
import { GAME_RULES } from '../../config/gameRules';
import { TacticalLens } from './TacticalLens';
import { TacticalIntelCard } from './TacticalIntelCard';
import type { Character } from '../../types/Character';
import type { TacticalHint } from '../../utils/tacticalLens';
import { ArenaModeTabs } from './ArenaModeTabs';
import type { ArenaMode } from './arenaTypes';
import type { SettingsLogEntry } from '../../utils/arenaUtils';
import { formatRelativeLogDate, formatSettingsLogDate } from '../../utils/arenaUtils';
import { IDLE_BOOSTS, type IdleBoostId } from '../../config/idleBoostConfig';
import { isAscensionUnlocked, nextAscensionLevel } from '../../utils/ascensionUtils';
import { useViewportSize } from '../../hooks/useViewportSize';
import { useEffect, useState } from 'react';

interface ActionPanelProps {
  mode?: ArenaMode;
  pveMode?: boolean;
  canFight?: boolean;
  matchmaking?: boolean;
  hasPendingFight?: boolean;
  autoMode?: boolean;
  isOfflineMode?: boolean;
  fightsLeft?: number;
  maxDailyFights?: number;
  middayRefillActive?: boolean;
  middayRefillRemaining?: number;
  canClaimRewardedFight?: boolean;
  onClaimRewardedFight?: () => void;
  onModeChange?: (mode: ArenaMode) => void;
  onFight?: () => void;
  tacticalOpponent?: Character | null;
  tacticalHint?: TacticalHint | null;
  tacticalIntel?: { archetype: string; advice: string } | null;
  suggestedCounter?: { itemName: string; reason: string } | null;
  onSuggestCounter?: () => void;
  onOpenInventory?: (element?: string) => void;
  rivalHeadline?: string | null;
  onFightRival?: () => void;
  pvpHistory?: SettingsLogEntry[];
  /** Ouvre le Hall of Fame (classement global) depuis l'onglet PVP. */
  onViewHallOfFame?: () => void;
  idleBoostActive?: { id: IdleBoostId; xpMult: number; until: number } | null;
  essence?: number;
  onPurchaseIdleBoost?: (boostId: IdleBoostId) => void;
  idleBoostPurchasing?: boolean;
  characterLevel?: number;
  ascensionLevel?: number;
  ascensionUpdating?: boolean;
  onAscensionChange?: (level: number) => void;
}

function formatBoostRemaining(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, '0')}m`;
  return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
}

/**
 * Panneau d'action des modes PVE (idle) et PVP. Le mode BOSS a son propre écran
 * (`BossScreen`) : plus de jauge de boss ni de bouton à double libellé ici.
 */
export const ActionPanel = memo(function ActionPanel({
  mode = 'pve',
  pveMode,
  canFight = false,
  matchmaking = false,
  hasPendingFight = false,
  autoMode = false,
  isOfflineMode = false,
  fightsLeft = 0,
  maxDailyFights = GAME_RULES.COMBAT.MAX_DAILY_FIGHTS,
  middayRefillActive = false,
  middayRefillRemaining = 0,
  canClaimRewardedFight = false,
  onClaimRewardedFight,
  onModeChange,
  onFight,
  tacticalOpponent,
  tacticalHint,
  tacticalIntel,
  suggestedCounter,
  onSuggestCounter,
  onOpenInventory,
  rivalHeadline,
  onFightRival,
  pvpHistory = [],
  onViewHallOfFame,
  idleBoostActive = null,
  essence = 0,
  onPurchaseIdleBoost,
  idleBoostPurchasing = false,
  characterLevel = 1,
  ascensionLevel = 0,
  ascensionUpdating = false,
  onAscensionChange,
}: ActionPanelProps) {
  const isPve = pveMode ?? mode !== 'pvp';
  const [boostNow, setBoostNow] = useState(Date.now());
  useEffect(() => {
    if (!idleBoostActive) return;
    const id = window.setInterval(() => setBoostNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [idleBoostActive?.until]);
  // Les conseils tactiques sont optionnels : sur mobile ils masquaient la
  // scène du personnage. Repliés par défaut sur petit écran, ouverts sur
  // desktop ; le choix explicite du joueur prime sur l'auto.
  const { width: viewportWidth } = useViewportSize();
  const isCompactViewport = viewportWidth <= 768;
  const [tacticalFoldChoice, setTacticalFoldChoice] = useState<boolean | null>(null);
  const tacticalFoldOpen = tacticalFoldChoice ?? !isCompactViewport;
  const showTacticalLens = !isPve && tacticalOpponent && tacticalHint && onOpenInventory
    && !hasPendingFight && !autoMode;
  const showTacticalIntel = !isPve && tacticalOpponent && tacticalIntel && onSuggestCounter && onOpenInventory
    && !hasPendingFight && !autoMode;
  const showTacticalFold = Boolean(showTacticalLens || showTacticalIntel);
  const visibleHistory = pvpHistory.slice(0, 8);

  return (
    <div className={`action-panel ${isPve ? 'action-panel-pve' : 'action-panel-pvp'}`}>
      <div className="daily-status-compact">
        {isPve ? (
          <div className="status-label">
            <PixelIcon type="sword" size={32} />
            <div className="label-text">
              <span className="label-main">IDLE HUNT</span>
              <span className="label-sub">
                {isOfflineMode ? 'OFFLINE SNAPSHOT' : 'AUTO-BATTLE RUNNING'}
              </span>
            </div>
          </div>
        ) : (
          <>
            <div className="status-label">
              <PixelIcon type="sword" size={32} />
              <div className="label-text">
                <span className="label-main">BATTLE ENERGY</span>
                <span className="label-sub">
                  {isOfflineMode
                    ? 'OFFLINE SNAPSHOT'
                    : `${fightsLeft} / ${maxDailyFights} AVAILABLE`}
                </span>
                {middayRefillActive && middayRefillRemaining > 0 ? (
                  <span className="label-tag midday-refill-tag">+2 MIDDAY</span>
                ) : null}
              </div>
            </div>
            <div className="mini-pips">
              {Array.from({ length: maxDailyFights }).map((_, i) => (
                <div key={i} className={`mini-pip ${i < fightsLeft ? 'active' : 'used'}`} />
              ))}
            </div>
          </>
        )}
      </div>

      {isPve ? (
        <>
          <div className="idle-hunt-strip">
            <span className="idle-hunt-dot" aria-hidden="true" />
            <span>MONSTERS FIGHT ON THEIR OWN — NO ENERGY SPENT</span>
          </div>

          <div className="idle-boost-panel" aria-label="Idle XP boosts">
            <div className="idle-boost-header">
              <span className="idle-boost-title">IDLE BOOST</span>
              {idleBoostActive ? (
                <span className="idle-boost-active">x{idleBoostActive.xpMult} ACTIVE {formatBoostRemaining(idleBoostActive.until - boostNow)}</span>
              ) : (
                <span className="idle-boost-sub">Spend essence for temporary XP boost</span>
              )}
            </div>
            <div className="idle-boost-cards">
              {IDLE_BOOSTS.map((boost) => {
                const insufficient = essence < boost.cost;
                const disabled = idleBoostPurchasing || !!idleBoostActive || insufficient || !onPurchaseIdleBoost;
                return (
                  <button
                    key={boost.id}
                    type="button"
                    className={`idle-boost-card ${idleBoostActive?.id === boost.id ? 'active' : ''}`}
                    disabled={disabled}
                    onClick={() => onPurchaseIdleBoost?.(boost.id)}
                  >
                    <span className="idle-boost-name">{boost.label}</span>
                    <span className="idle-boost-mult">x{boost.xpMult} XP</span>
                    <span className="idle-boost-duration">{Math.round(boost.durationMin / 60)}h</span>
                    <span className="idle-boost-cost">{boost.cost} 💎</span>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      ) : (
        <>
          {showTacticalFold && (
            <section
              className="tactical-fold"
              data-open={tacticalFoldOpen ? 'true' : 'false'}
              data-testid="tactical-fold"
            >
              <button
                type="button"
                className="tactical-fold-toggle"
                aria-expanded={tacticalFoldOpen}
                aria-controls="tactical-fold-body"
                onClick={() => setTacticalFoldChoice(!tacticalFoldOpen)}
              >
                <span className="tactical-fold-title">CONSEIL TACTIQUE</span>
                {!tacticalFoldOpen && (
                  <span className="tactical-fold-meta">
                    {tacticalIntel?.archetype ?? 'OPTIONNEL'}
                  </span>
                )}
                <span className="tactical-fold-chevron" aria-hidden="true">
                  {tacticalFoldOpen ? '▴' : '▾'}
                </span>
              </button>
              <div className="tactical-fold-body" id="tactical-fold-body">
                {showTacticalLens && (
                  <TacticalLens
                    opponent={tacticalOpponent}
                    hint={tacticalHint}
                    onOpenInventory={onOpenInventory}
                  />
                )}
                {showTacticalIntel && (
                  <TacticalIntelCard
                    archetype={tacticalIntel.archetype}
                    advice={tacticalIntel.advice}
                    suggestion={suggestedCounter ?? null}
                    onSuggestCounter={onSuggestCounter}
                    onOpenInventory={() => onOpenInventory()}
                  />
                )}
              </div>
            </section>
          )}

          <div className="pvp-feed" aria-label="PvP and defense history">
            <div className="pvp-feed-head">
              <span className="pvp-feed-title">
                <span className="pvp-feed-live" aria-hidden="true" />
                PVP &amp; DEFENSE LOG
              </span>
              <span className="pvp-feed-badge">
                {visibleHistory.length > 0 ? `${visibleHistory.length} RECENT` : 'STANDBY'}
              </span>
            </div>

            {visibleHistory.length === 0 ? (
              <div className="pvp-feed-empty">
                <span className="pvp-feed-empty-icon" aria-hidden="true">🛡</span>
                <span>NO ACTIVITY YET — DEFEND TO EARN XP &amp; 💎</span>
              </div>
            ) : (
              <ul className="pvp-feed-list" role="list">
                {visibleHistory.map((fight, i) => {
                  const incoming = fight.direction === 'incoming';
                  const outcome = incoming
                    ? (fight.won ? 'HELD' : 'BREACHED')
                    : (fight.won ? 'VICTORY' : 'DEFEAT');
                  const fullDate = formatSettingsLogDate(fight.date);

                  return (
                    <li
                      key={`${fight.date}-${fight.direction}-${i}`}
                      className={`pvp-feed-item ${fight.won ? 'won' : 'lost'} ${incoming ? 'incoming' : 'outgoing'}`}
                      title={`${incoming ? 'DEFENSE' : 'ATTACK'} · ${fight.displayName} · ${fullDate}`}
                    >
                      <span className="pvp-feed-icon" aria-hidden="true">
                        {incoming ? '🛡' : '⚔'}
                      </span>

                      <div className="pvp-feed-main">
                        <div className="pvp-feed-line">
                          <span className="pvp-feed-direction">{incoming ? 'DEFENSE' : 'ATTACK'}</span>
                          <span className="pvp-feed-opponent">{fight.displayName}</span>
                        </div>
                        <div className="pvp-feed-meta">
                          <span className={`pvp-feed-outcome ${fight.won ? 'won' : 'lost'}`}>{outcome}</span>
                          <span className="pvp-feed-date">{formatRelativeLogDate(fight.date)}</span>
                        </div>
                      </div>

                      <div className="pvp-feed-rewards">
                        {fight.xpGained ? (
                          <span className="pvp-feed-reward xp">+{fight.xpGained} XP</span>
                        ) : null}
                        {fight.essenceGained ? (
                          <span className="pvp-feed-reward essence">+{fight.essenceGained} 💎</span>
                        ) : null}
                        {!fight.xpGained && !fight.essenceGained ? (
                          <span className="pvp-feed-reward muted">—</span>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {rivalHeadline ? (
            <div className="daily-status-compact rival-banner" aria-label="Rival">
              <div className="status-label">
                <PixelIcon type="sword" size={32} />
                <div className="label-text">
                  <span className="label-main">{rivalHeadline}</span>
                  <span className="label-sub">REVANCHE ?</span>
                </div>
              </div>
              <button
                type="button"
                className="button secondary rival-fight-btn"
                disabled={!canFight || matchmaking || !onFightRival}
                onClick={onFightRival}
              >
                REVANCHE
              </button>
            </div>
          ) : null}

          <div className="fight-row">
            <button
              type="button"
              className="button primary-btn giant-btn fight-btn"
              disabled={!canFight || matchmaking}
              onClick={onFight}
            >
              {matchmaking
                ? 'SEARCHING...'
                : hasPendingFight
                  ? 'RESOLVING...'
                  : autoMode
                    ? 'AUTO MODE'
                    : isOfflineMode
                      ? 'OFFLINE'
                      : fightsLeft > 0 ? 'FIGHT!' : 'REST NOW'}
            </button>
          </div>

          {!isPve && fightsLeft === 0 && canClaimRewardedFight && onClaimRewardedFight ? (
            <button
              type="button"
              className="button secondary rewarded-fight-btn"
              onClick={onClaimRewardedFight}
            >
              📺 +1 COMBAT AVEC PUB
            </button>
          ) : null}

          <button
            type="button"
            className="button secondary hall-fame-btn"
            onClick={onViewHallOfFame}
            disabled={!onViewHallOfFame}
          >
            🏆 HALL OF FAME
          </button>
        </>
      )}

      {isAscensionUnlocked(characterLevel) && (
        <div className="ascension-panel" role="group" aria-label="Ascension">
          <div className="ascension-info">
            <span className="ascension-title">ASCENSION</span>
            <span className={`ascension-level ${ascensionLevel > 0 ? 'active' : ''}`}>
              {ascensionLevel > 0
                ? `${ascensionLevel} / ${GAME_RULES.ASCENSION.MAX_LEVEL}`
                : 'OPT-IN'}
            </span>
          </div>
          <button
            type="button"
            className="button secondary ascension-plus"
            aria-label="Increase ascension level"
            disabled={ascensionLevel >= GAME_RULES.ASCENSION.MAX_LEVEL || ascensionUpdating || !onAscensionChange}
            onClick={() => onAscensionChange?.(nextAscensionLevel(ascensionLevel))}
          >
            +
          </button>
        </div>
      )}

      <ArenaModeTabs mode={mode} onModeChange={onModeChange} />
    </div>
  );
});
