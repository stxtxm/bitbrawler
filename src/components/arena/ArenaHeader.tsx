import { memo } from 'react';
import { PixelIcon } from '../PixelIcon';
import type { BiomeDef } from '../../data/biomes';

export interface ArenaIdleStripData {
  essencePerMinute: number;
  xpPerMinute: number;
  nextLevelInSeconds: number | null;
  streak: number;
}

interface ArenaHeaderProps {
  characterName: string;
  level: number;
  essence: number;
  surgeBiome?: BiomeDef | null;
  soulEmbers?: number;
  rebirthCount?: number;
  xpMultiplier?: number;
  /** Bandeau idle (PvE uniquement) : débits + prochain niveau, toujours visible. */
  idleStrip?: ArenaIdleStripData | null;
  onOpenCrew?: () => void;
  onOpenSettings: () => void;
  onOpenInventory: () => void;
  onLogout: () => void;
}

const formatNextLevel = (seconds: number): string => {
  if (seconds <= 0) return 'now';
  const minutes = Math.floor(seconds / 60);
  if (minutes >= 60) return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
  if (minutes > 0) return `${minutes}m ${seconds % 60}s`;
  return `${seconds}s`;
};

const SURGE_EMOJI: Record<string, string> = {
  plains: '🌿',
  volcanic: '🌋',
  abyssal: '🌊',
  abyss: '🌊',
  forest: '🌲',
  desert: '🏜️',
};

const formatEmbers = (value: number): string =>
  Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, '');

const getXpBonusPercent = (multiplier?: number): number | null => {
  if (multiplier === undefined || !Number.isFinite(multiplier) || multiplier <= 1) return null;
  const percent = Math.round((multiplier - 1) * 100);
  return percent > 0 ? percent : null;
};

export const ArenaHeader = memo(function ArenaHeader({
  characterName,
  level,
  essence,
  surgeBiome,
  soulEmbers,
  rebirthCount,
  xpMultiplier,
  idleStrip,
  onOpenCrew,
  onOpenSettings,
  onOpenInventory,
  onLogout,
}: ArenaHeaderProps) {
  const embers =
    soulEmbers !== undefined && Number.isFinite(soulEmbers) && soulEmbers > 0 ? soulEmbers : 0;
  const rebirths =
    rebirthCount !== undefined && Number.isFinite(rebirthCount) && rebirthCount > 0
      ? Math.floor(rebirthCount)
      : 0;
  const xpPercent = getXpBonusPercent(xpMultiplier);
  const xpBonus = xpPercent === null ? null : `+${xpPercent}% XP`;
  const rebirthBadge =
    embers > 0
      ? {
          embers,
          rebirths,
          xpBonus,
          title: [
            `Soul Embers: ${formatEmbers(embers)}`,
            rebirths > 0 ? `Rebirths: ${rebirths}` : null,
            xpPercent === null ? null : `Bonus XP: +${xpPercent}%`,
          ]
            .filter((part): part is string => part !== null)
            .join(' · '),
        }
      : null;

  return (
    <header className="arena-header">
      <div className="char-info">
        <h2 className="arena-char-name">{characterName}</h2>
        <div className="arena-lvl">
          <span className="lvl-label">LVL</span>
          <span className="lvl-chip">{level}</span>
          {essence > 0 && (
            <span className="essence-badge" title="Essence">💎 {essence.toFixed(2)}</span>
          )}
          {rebirthBadge && (
            <span
              className="essence-badge rebirth-badge"
              title={rebirthBadge.title}
              aria-label={rebirthBadge.title}
            >
              <span aria-hidden="true">🔥</span>
              <span>{formatEmbers(rebirthBadge.embers)}</span>
              {rebirthBadge.rebirths > 0 && <span>R{rebirthBadge.rebirths}</span>}
              {rebirthBadge.xpBonus && <span>{rebirthBadge.xpBonus}</span>}
            </span>
          )}
          {surgeBiome && (
            <span
              className="surge-badge"
              title={`Biome Surge: ${surgeBiome.label} — +25% essence & XP`}
              aria-label={`Biome Surge ${surgeBiome.label}, bonus +25%`}
            >
              <span aria-hidden="true">{SURGE_EMOJI[surgeBiome.id] ?? '✨'}</span>
              <span className="surge-badge-label">{surgeBiome.label}</span>
              <span className="surge-badge-pct">+25%</span>
            </span>
          )}
        </div>
      </div>
      <div className="header-actions">
        {onOpenCrew && (
          <button
            className="button icon-btn crew-btn"
            onClick={onOpenCrew}
            title="Crew Raids"
            aria-label="Crew Raids"
          >
            <PixelIcon type="fighters" size={28} />
          </button>
        )}
        <button className="button icon-btn" onClick={onOpenSettings} title="Settings" aria-label="Settings">
          <PixelIcon type="gear" size={28} />
        </button>
        <button
          className="button icon-btn inventory-btn"
          onClick={onOpenInventory}
          title="Inventory"
          aria-label="Inventory"
        >
          <PixelIcon type="backpack" size={28} />
        </button>
        <button className="button icon-btn" onClick={onLogout} title="Logout">
          <PixelIcon type="power" size={28} />
        </button>
      </div>
      {idleStrip && (
        <div className="arena-header-idle-strip" data-testid="header-idle-strip" aria-label="Idle gains per minute">
          <span className="idle-strip-item idle-strip-essence" title="Essence par minute en idle">
            💎 ~{idleStrip.essencePerMinute.toFixed(2)}/min
          </span>
          <span className="idle-strip-item idle-strip-xp" title="XP par minute en idle">
            ⚡ ~{Math.round(idleStrip.xpPerMinute).toLocaleString()}/min
          </span>
          {idleStrip.nextLevelInSeconds !== null && (
            <span className="idle-strip-item idle-strip-next" title="Temps estimé avant le prochain niveau">
              ⬆ {formatNextLevel(idleStrip.nextLevelInSeconds)}
            </span>
          )}
          {idleStrip.streak > 0 && (
            <span className="idle-strip-item idle-strip-streak" title="Série de victoires idle en cours">
              🔥 {idleStrip.streak}
            </span>
          )}
        </div>
      )}
    </header>
  );
});
