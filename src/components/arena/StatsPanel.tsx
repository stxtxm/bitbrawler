import { memo, useEffect, useState } from 'react';
import { BIOMES, type BiomeId } from '../../data/biomes';
import { IDLE_BOOSTS } from '../../config/idleBoostConfig';
import { Character } from '../../types/Character';
import { STAT_TOOLTIPS } from '../../utils/statUtils';
import { PixelIcon } from '../PixelIcon';
import type { ArenaIdleViewModel, ArenaStatOption } from './arenaTypes';

interface StatsPanelProps {
  effectiveCharacter: Character;
  pveMode: boolean;
  statOptions: ArenaStatOption[];
  idle: ArenaIdleViewModel;
  essence?: number;
}

const formatDuration = (seconds: number): string => {
  if (seconds <= 0) return 'now';
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60);
    return `${hours}h ${minutes % 60}m`;
  }
  if (minutes > 0) return `${minutes}m ${remainder}s`;
  return `${remainder}s`;
};

export const StatsPanel = memo(function StatsPanel({
  effectiveCharacter,
  pveMode,
  statOptions,
  idle,
  essence = 0,
}: StatsPanelProps) {
  const remainingSeconds = idle.remainingSeconds;
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!idle.activeBoost?.until) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [idle.activeBoost?.until]);

  const activeBoost = idle.activeBoost && idle.activeBoost.until > now
    ? idle.activeBoost
    : null;
  const activeBoostRemaining = activeBoost ? Math.max(0, Math.ceil((activeBoost.until - now) / 1000)) : 0;

  const hpPercentage = effectiveCharacter.maxHp > 0
    ? (effectiveCharacter.hp / effectiveCharacter.maxHp) * 100
    : 0;

  return (
    <div className={`stats-panel ${pveMode ? 'stats-panel-pve' : 'stats-panel-pvp'}`}>
      <div className="stats-grid-compact">
        {statOptions.map((stat) => (
          <div key={stat.key} className="compact-stat" title={`${stat.label}: ${STAT_TOOLTIPS[stat.key]}`}>
            <span className="compact-stat-icon">
              <PixelIcon type={stat.icon} size={12} />
            </span>
            <span className="compact-stat-label">{stat.label}</span>
            <span className="compact-stat-value">{stat.value}</span>
          </div>
        ))}
      </div>

      <div className="stats-content">
        <div className="stat-row principal">
          <span>HP</span>
          <div className="bar-container">
            <div className="bar hp-bar" style={{ width: `${hpPercentage}%` }} />
          </div>
          <span className="stat-val">{effectiveCharacter.maxHp}</span>
        </div>
      </div>

      {idle.efficiencyData && (
        <div className="idle-efficiency">
          {pveMode && (
            <>
              <div className="idle-boost-panel" aria-label="Idle XP boost">
                <div className="idle-boost-head">
                  <span className="idle-boost-title">XP BOOST</span>
                  {activeBoost ? (
                    <span className="idle-boost-active">x{activeBoost.mult} · {formatDuration(activeBoostRemaining)}</span>
                  ) : (
                    <span className="idle-boost-idle">NO BOOST</span>
                  )}
                </div>
                <div className="idle-boost-options">
                  {IDLE_BOOSTS.map((boost) => {
                    const affordable = essence >= boost.cost;
                    const disabled = Boolean(activeBoost) || !affordable || !idle.onPurchaseBoost;
                    return (
                      <button
                        key={boost.id}
                        type="button"
                        className={`idle-boost-card ${activeBoost?.mult === boost.xpMult ? 'active' : ''}`}
                        disabled={disabled}
                        onClick={() => idle.onPurchaseBoost?.(boost.id)}
                        title={activeBoost ? 'Boost already active' : affordable ? `Spend ${boost.cost} essence` : 'Not enough essence'}
                      >
                        <span className="idle-boost-name">{boost.label}</span>
                        <span className="idle-boost-mult">x{boost.xpMult} XP</span>
                        <span className="idle-boost-meta">{Math.round(boost.durationMin / 60)}h · 💎 {boost.cost}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="biome-selector" role="radiogroup" aria-label="Idle biome">
                <div className="biome-selector-head">
                  <span className="biome-selector-title">BIOME</span>
                  <span className="biome-selector-bonus">GAINS x{(idle.biomeRewardMultiplier ?? 1).toFixed(2)}</span>
                </div>
                <div className="biome-selector-options">
                  {BIOMES.map((biome) => {
                    const unlocked = (idle.unlockedBiomeIds ?? ['plains']).includes(biome.id as BiomeId);
                    const active = idle.activeBiomeId === biome.id;
                    return (
                      <button
                        key={biome.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        disabled={!unlocked}
                        data-click-sound={unlocked ? 'nav' : 'error'}
                        className={`biome-option ${active ? 'active' : ''} ${unlocked ? '' : 'locked'}`}
                        onClick={() => unlocked && idle.onSelectBiome?.(biome.id as BiomeId)}
                        title={unlocked ? `${biome.label} · x${biome.rewardMultiplier.toFixed(2)} rewards` : `${biome.label} (locked)`}
                      >
                        <span className="biome-option-name">{biome.label}</span>
                        <span className="biome-option-mult">x{biome.rewardMultiplier.toFixed(2)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
          <div className="efficiency-primary">
            <span className="eff-rate eff-essence">
              <small>Essence/min</small>
              <strong>💎 ~{idle.efficiencyData.essencePerMinute.toFixed(2)}</strong>
            </span>
            <span className="eff-rate eff-xp">
              <small>XP/min</small>
              <strong>⚡ ~{Math.round(idle.efficiencyData.xpPerMinute ?? 0).toLocaleString()}</strong>
            </span>
            {remainingSeconds != null && (
              <span className="eff-rate eff-next">
                <small>Next level</small>
                <strong>⬆ {remainingSeconds > 0 ? formatDuration(remainingSeconds) : 'now'}</strong>
              </span>
            )}
          </div>
          <div className="efficiency-breakdown">
            <span className="eff-stat eff-power" title="Power ratio (STR/DEX vs monster)">
              <small>Power</small>
              <strong>⚔ {idle.efficiencyData.powerRatio.toFixed(2)}x</strong>
            </span>
            <span className="eff-stat eff-speed" title="Speed ratio (DEX vs monster)">
              <small>Speed</small>
              <strong>⚡ {idle.efficiencyData.speedEfficiency.toFixed(2)}x</strong>
            </span>
            <span className="eff-stat eff-magic" title="Essence stat bonus (INT+FOC)">
              <small>Magic</small>
              <strong>🧠 {idle.efficiencyData.statEssenceMultiplier.toFixed(2)}x</strong>
            </span>
            <span className="eff-stat eff-interval" title="Time per fight">
              <small>Interval</small>
              <strong>◈ {(idle.efficiencyData.effectiveInterval / 1000).toFixed(1)}s</strong>
            </span>
          </div>
          <div className="efficiency-footer">
            {idle.currentStreak > 0 && (
              <span className="eff-streak">🔥 {idle.currentStreak}-win streak (+{(idle.efficiencyData.streakBonus * 100).toFixed(0)}%)</span>
            )}
            {idle.efficiencyData.streakMilestone != null && (
              <span className="eff-milestone">🎯 {idle.efficiencyData.streakMilestone} milestone!</span>
            )}
          </div>
        </div>
      )}

      <div className="stats-content" aria-hidden={!pveMode}>
        <div className="stats-grid-compact">
          <div className="compact-stat">
            <span className="compact-stat-icon">👾</span>
            <span className="compact-stat-label">MONSTER</span>
            <span className="compact-stat-value">{idle.currentMonster ?? '—'}</span>
          </div>
          <div className="compact-stat">
            <span className="compact-stat-icon">🎯</span>
            <span className="compact-stat-label">LAST XP</span>
            <span className="compact-stat-value">{idle.lastCombatXp > 0 ? `+${idle.lastCombatXp}` : '—'}</span>
          </div>
          <div className="compact-stat">
            <span className="compact-stat-icon">⚔</span>
            <span className="compact-stat-label">FIGHTS</span>
            <span className="compact-stat-value">{idle.idleFightsCount}</span>
          </div>
        </div>
        <div className="pve-extra-stats">
          <span className="pve-extra-item">💀 {idle.totalKills} slain</span>
          {idle.currentStreak > 0 && <span className="pve-extra-item streak">🔥 {idle.currentStreak}</span>}
        </div>
      </div>
    </div>
  );
});
