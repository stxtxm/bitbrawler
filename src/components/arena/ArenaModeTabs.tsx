import { memo } from 'react';
import { useRovingTabs } from '../../hooks/useRovingTabs';
import type { ArenaMode } from './arenaTypes';

interface ArenaModeTabsProps {
  mode: ArenaMode;
  onModeChange?: (mode: ArenaMode) => void;
  /** Affiche un cadenas sur l'onglet BOSS tant qu'il n'est pas débloqué. */
  bossLocked?: boolean;
}

const TABS: Array<{ id: ArenaMode; icon: string; label: string }> = [
  { id: 'pve', icon: '👹', label: 'PVE' },
  { id: 'pvp', icon: '⚔️', label: 'PVP' },
  { id: 'boss', icon: '👑', label: 'BOSS' },
];

const TAB_IDS = TABS.map((tab) => tab.id);

/**
 * Barre d'onglets mobile en bas de l'arène. Un seul point d'entrée pour les
 * trois modes, partagé par l'ActionPanel (PVE/PVP) et l'écran BOSS.
 */
export const ArenaModeTabs = memo(function ArenaModeTabs({
  mode,
  onModeChange,
  bossLocked = false,
}: ArenaModeTabsProps) {
  const modeTabs = useRovingTabs<ArenaMode>({
    tabs: TAB_IDS,
    activeTab: mode,
    onChange: (next) => onModeChange?.(next),
    idPrefix: 'arena-mode',
  });

  return (
    <div
      className="arena-bottom-tabs"
      role="tablist"
      aria-label="Game mode"
      ref={modeTabs.listRef}
      onKeyDown={modeTabs.handleKeyDown}
    >
      {TABS.map((tab) => (
        <button
          key={tab.id}
          type="button"
          {...modeTabs.getTabProps(tab.id)}
          className={`arena-bottom-tab ${mode === tab.id ? 'active' : ''}`}
          aria-label={tab.id === 'boss' && bossLocked ? 'BOSS (locked)' : undefined}
        >
          <span className="arena-bottom-tab-icon" aria-hidden="true">{tab.icon}</span>
          <span className="arena-bottom-tab-label">{tab.label}</span>
          {tab.id === 'boss' && bossLocked && (
            <span className="arena-bottom-tab-lock" aria-hidden="true">🔒</span>
          )}
        </button>
      ))}
    </div>
  );
});
