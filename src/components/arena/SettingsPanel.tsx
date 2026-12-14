import { memo, useMemo, useState } from 'react';
import { PixelIcon } from '../PixelIcon';
import { MedalCard } from '../MedalCard';
import { CompendiumPanel } from '../compendium/CompendiumPanel';
import { CompanionPanel } from '../companion/CompanionPanel';
import { PatchNotesContent } from '../PatchNotesContent';
import { PassTrack } from '../pass/PassTrack';
import { RebirthConfirmModal } from '../prestige/RebirthConfirmModal';
import { SettingsLogEntry, formatSettingsLogDate } from '../../utils/arenaUtils';
import type { RebirthPreview } from '../../utils/rebirthUtils';
import { canRebirth } from '../../data/rebirth';
import { getMedalsByCategory, getUnlockedCount, getTotalMedalCount } from '../../utils/medalUtils';
import type { MedalCategory, MedalProgressMap } from '../../utils/medalUtils';
import { GAME_RULES, type CombatSpeed } from '../../config/gameRules';
import { JUICE_INTENSITIES, type JuiceIntensity } from '../../utils/combatJuice';
import { getDefaultSeasonId, usePassProgress, type PassMissionSource } from '../../hooks/usePassProgress';
import { computeMissionXp, resolveSeasonMissions, type PassMissionKind } from '../../data/passMissions';
import { useCompanion } from '../../hooks/useCompanion';
import { useRovingTabs } from '../../hooks/useRovingTabs';
import { ModalShell } from '../ui/ModalShell';
import { ModalHeader } from '../ui/ModalHeader';

const CATEGORY_LABELS: Record<MedalCategory, string> = {
  combat: 'Combat',
  loot: 'Loot',
  progression: 'Progression',
  special: 'Special',
  pve: 'PvE',
};

const CATEGORY_ORDERS: MedalCategory[] = ['combat', 'loot', 'progression', 'special', 'pve'];

const noop = () => {};

interface SettingsPanelProps {
  settingsView: 'main' | 'logs' | 'medals' | 'compendium' | 'pass' | 'companion' | 'notes' | 'rebirth';
  autoModeEnabled: boolean;
  autoModeUpdating: boolean;
  soundEnabled: boolean;
  deleteStep: 'idle' | 'confirm';
  deletePending: boolean;
  combinedHistory: SettingsLogEntry[];
  isOfflineMode: boolean;
  medalProgress?: MedalProgressMap;
  combatSpeed: CombatSpeed;
  juiceIntensity: JuiceIntensity;
  telemetryEnabled: boolean;
  combatCoachEnabled: boolean;
  characterLevel?: number;
  rebirthPreview?: RebirthPreview | null;
  rebirthPending?: boolean;
  onSelectCombatSpeed: (speed: CombatSpeed) => void;
  onSelectJuiceIntensity: (intensity: JuiceIntensity) => void;
  onClose: () => void;
  onToggleAutoMode: () => void;
  autopilotEnabled?: boolean;
  onToggleAutopilot?: () => void;
  onToggleSound: () => void;
  onToggleTelemetry: () => void;
  onToggleCombatCoach: () => void;
  onDeleteCharacter: () => void;
  onOpenLogs: () => void;
  onOpenMedals: () => void;
  onOpenCompendium: () => void;
  onOpenPass: () => void;
  onOpenCompanion: () => void;
  onOpenNotes: () => void;
  onOpenRebirth?: () => void;
  onConfirmRebirth?: () => void;
  onCancelRebirth?: () => void;
  onReturnToMain: () => void;
  onSetDeleteStep: (step: 'idle' | 'confirm') => void;
  closing?: boolean;
}

const PASS_MISSION_SOURCE: PassMissionSource = {
  getMissionsForSeason: resolveSeasonMissions,
  computeMissionXp: (kind, count) => computeMissionXp(kind as PassMissionKind, count),
};

const SeasonPassView = ({ onClose }: { onClose: () => void }) => {
  const seasonId = getDefaultSeasonId();
  const pass = usePassProgress({ seasonId, missions: PASS_MISSION_SOURCE });

  return (
    <PassTrack
      seasonId={pass.seasonId}
      passXp={pass.passXp}
      currentTier={pass.currentTier}
      progressPct={pass.progressPct}
      claimed={pass.claimed}
      tiers={pass.tiers}
      maxXp={pass.maxXp}
      xpToNext={pass.xpToNext}
      premium={pass.premium}
      premiumClaimed={pass.premiumClaimed}
      premiumRewards={pass.premiumRewards}
      missions={pass.missions}
      onClaim={(tier) => { pass.claimTier(tier); }}
      onResetSeason={pass.resetProgress}
      onClose={onClose}
    />
  );
};

const CompanionSettingsView = () => {
  const companion = useCompanion();
  return (
    <CompanionPanel
      companion={companion.companion}
      essence={companion.essence}
      unlockedCompanions={companion.unlockedIds}
      defs={companion.defs}
      onSelect={(id) => { void companion.select(id); }}
      onFeed={() => { void companion.feed(); }}
      canFeed={companion.canFeed}
      feedCost={companion.feedCost}
      pity={companion.pity}
    />
  );
};

export const SettingsPanel = memo(function SettingsPanel({
  settingsView, autoModeEnabled, autoModeUpdating, soundEnabled,
  deleteStep, deletePending, combinedHistory, isOfflineMode, medalProgress,
  combatSpeed,
  juiceIntensity,
  telemetryEnabled,
  combatCoachEnabled,
  characterLevel,
  rebirthPreview,
  rebirthPending,
  onSelectCombatSpeed,
  onSelectJuiceIntensity,
  onClose, onToggleAutoMode, autopilotEnabled = false, onToggleAutopilot, onToggleSound, onToggleTelemetry, onToggleCombatCoach, onDeleteCharacter,
  onOpenLogs, onOpenMedals, onOpenCompendium, onOpenPass, onOpenCompanion, onOpenNotes,
  onOpenRebirth, onConfirmRebirth, onCancelRebirth, onReturnToMain, onSetDeleteStep,
  closing = false,
}: SettingsPanelProps) {
  const groupedMedals = useMemo(() => getMedalsByCategory(), []);
  const unlockedCount = useMemo(() => getUnlockedCount(medalProgress ?? {}), [medalProgress]);
  const totalCount = useMemo(() => getTotalMedalCount(), []);

  const visibleCategories = useMemo(
    () => CATEGORY_ORDERS.filter(c => (groupedMedals[c]?.length ?? 0) > 0),
    [groupedMedals],
  );

  const [selectedCategory, setSelectedCategory] = useState<MedalCategory | null>(
    visibleCategories[0] ?? null,
  );

  const medalTabs = useRovingTabs<MedalCategory>({
    tabs: visibleCategories,
    activeTab: selectedCategory ?? visibleCategories[0] ?? 'combat',
    onChange: setSelectedCategory,
    idPrefix: 'medals',
  });

  const settingsTitle =
    settingsView === 'logs' ? 'COMBAT LOGS' :
    settingsView === 'medals' ? 'MEDALS' :
    settingsView === 'compendium' ? 'COMPENDIUM' :
    settingsView === 'pass' ? 'SEASON PASS' :
    settingsView === 'companion' ? 'COMPANION' :
    settingsView === 'rebirth' ? 'REBIRTH' :
    settingsView === 'notes' ? 'PATCH NOTES' : 'SETTINGS';

  const rebirthAvailable = canRebirth({ level: characterLevel });

  if (settingsView === 'rebirth' && rebirthPreview) {
    return (
      <RebirthConfirmModal
        preview={rebirthPreview}
        level={characterLevel}
        pending={rebirthPending}
        closing={closing}
        onConfirm={onConfirmRebirth ?? noop}
        onCancel={onCancelRebirth ?? onReturnToMain}
      />
    );
  }

  return (
    <ModalShell
      onClose={onClose}
      closing={closing}
      labelledBy="settings-modal-title"
      overlayClassName="settings-overlay"
      modalClassName="settings-modal"
    >
        <ModalHeader
          title={settingsTitle}
          titleId="settings-modal-title"
          onClose={onClose}
          closeLabel={`Close ${settingsTitle.toLowerCase()}`}
          className="inventory-header settings-header"
          leading={
            settingsView !== 'main' ? (
              <button type="button" className="button settings-back" onClick={onReturnToMain}>BACK</button>
            ) : undefined
          }
        />

        <div key={settingsView} className={`settings-body settings-view-pane ${settingsView === 'medals' || settingsView === 'compendium' || settingsView === 'pass' || settingsView === 'companion' ? 'settings-body--padded' : ''}`}>
          {settingsView === 'logs' ? (
            <>
              <div className="history-list settings-history-list">
                {combinedHistory.length === 0 ? (
                  <div className="no-history">NO COMBAT ACTIVITY YET</div>
                ) : (
                  combinedHistory.map((fight, i) => (
                    <div key={i} className={`history-item ${fight.won ? 'won' : 'lost'} ${fight.direction}`}>
                      <div className="history-status">
                        {fight.direction === 'incoming'
                          ? (fight.won ? 'DEFENDED' : 'HIT')
                          : (fight.won ? 'WIN' : 'LOST')}
                      </div>
                      <div className="history-info">
                        <div className="history-opponent">
                          {fight.direction === 'incoming'
                            ? `ATTACKED BY ${fight.displayName}`
                            : `VS ${fight.displayName}`}
                        </div>
                        <div className="history-date">{formatSettingsLogDate(fight.date)}</div>
                        {(fight.xpGained || fight.essenceGained) ? (
                          <div className="history-xp history-rewards">
                            {fight.xpGained ? `+${fight.xpGained} XP` : ''}
                            {fight.xpGained && fight.essenceGained ? ' · ' : ''}
                            {fight.essenceGained ? `+${fight.essenceGained} 💎` : ''}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  ))
                )}
              </div>
              <div className="inventory-footer">LAST 20 ENCOUNTERS</div>
            </>
          ) : settingsView === 'compendium' ? (
            <CompendiumPanel />
          ) : settingsView === 'pass' ? (
            <SeasonPassView onClose={onReturnToMain} />
          ) : settingsView === 'companion' ? (
            <CompanionSettingsView />
          ) : settingsView === 'notes' ? (
            <PatchNotesContent />
          ) : settingsView === 'medals' ? (
            <div className="settings-medals-list">
              <div
                className="settings-medals-categories"
                role="tablist"
                aria-label="Medal categories"
                ref={medalTabs.listRef}
                onKeyDown={medalTabs.handleKeyDown}
              >
                {visibleCategories.map((cat) => (
                  <button
                    type="button"
                    key={cat}
                    {...medalTabs.getTabProps(cat)}
                    className={`settings-medals-category-btn ${selectedCategory === cat ? 'active' : ''}`}
                  >
                    {CATEGORY_LABELS[cat]}
                  </button>
                ))}
              </div>

              {selectedCategory && (
                <div key={selectedCategory} className="settings-medals-section">
                  <div className="settings-medals-grid" {...medalTabs.getPanelProps(selectedCategory)}>
                    {(groupedMedals[selectedCategory] ?? []).map((medalDef) => {
                      const progress = medalProgress?.[medalDef.id] ?? { completed: false, progress: 0 };
                      return <MedalCard key={medalDef.id} medalDef={medalDef} progress={progress} />;
                    })}
                  </div>
                </div>
              )}

              <div className="inventory-footer">MEDALS: {unlockedCount} / {totalCount}</div>
            </div>
          ) : (
            <>
              <div className="settings-section">
                <div className="settings-row">
                  <div className="settings-label">
                    <span>AUTO MODE</span>
                    <span className="settings-sub">Let the bot engine handle fights.</span>
                  </div>
                  <button
                    className={`pixel-switch ${autoModeEnabled ? 'on' : 'off'}`}
                    onClick={onToggleAutoMode}
                    disabled={autoModeUpdating || isOfflineMode}
                    role="switch"
                    aria-checked={autoModeEnabled}
                    aria-label="Auto mode"
                  >
                    <span className="switch-knob" />
                    <span className="switch-text">{autoModeEnabled ? 'ON' : 'OFF'}</span>
                  </button>
                </div>
                <div className="settings-hint">Switching off returns full manual control.</div>
              </div>

              {onToggleAutopilot && (
                <>
                  <div className="settings-divider" />
                  <div className="settings-section">
                    <div className="settings-row">
                      <div className="settings-label">
                        <span>INVENTORY AUTOPILOT</span>
                        <span className="settings-sub">Auto-salvage par rareté, avec protections.</span>
                      </div>
                      <button
                        type="button"
                        className={`pixel-switch ${autopilotEnabled ? 'on' : 'off'}`}
                        onClick={onToggleAutopilot}
                        role="switch"
                        aria-checked={autopilotEnabled}
                        aria-label="Inventory autopilot"
                      >
                        <span className="switch-knob" />
                        <span className="switch-text">{autopilotEnabled ? 'ON' : 'OFF'}</span>
                      </button>
                    </div>
                    <div className="settings-hint">Règles détaillées dans l’inventaire, bouton AUTO-SALVAGE.</div>
                  </div>
                </>
              )}

              <div className="settings-divider" />

              <div className="settings-section">
                <div className="settings-row">
                  <div className="settings-label">
                    <span>SOUND</span>
                    <span className="settings-sub">Toggle game audio effects.</span>
                  </div>
                  <button
                    className={`pixel-switch ${soundEnabled ? 'on' : 'off'}`}
                    onClick={onToggleSound}
                    role="switch"
                    aria-checked={soundEnabled}
                    aria-label="Sound"
                  >
                    <span className="switch-knob" />
                    <span className="switch-text">{soundEnabled ? 'ON' : 'OFF'}</span>
                  </button>
                </div>
              </div>

              <div className="settings-divider" />

              <div className="settings-section">
                <div className="settings-row">
                  <div className="settings-label">
                    <span>ANONYMOUS STATS</span>
                    <span className="settings-sub">Help tune the game. No account, no personal data.</span>
                  </div>
                  <button
                    className={`pixel-switch ${telemetryEnabled ? 'on' : 'off'}`}
                    onClick={onToggleTelemetry}
                    role="switch"
                    aria-checked={telemetryEnabled}
                    aria-label="Anonymous stats"
                  >
                    <span className="switch-knob" />
                    <span className="switch-text">{telemetryEnabled ? 'ON' : 'OFF'}</span>
                  </button>
                </div>
                <div className="settings-hint">Turning this off deletes the anonymous device id.</div>
              </div>

              <div className="settings-divider" />

              <div className="settings-section">
                <div className="settings-row">
                  <div className="settings-label">
                    <span>GUIDE DE COMBAT</span>
                    <span className="settings-sub">1 conseil après une défaite</span>
                  </div>
                  <button
                    type="button"
                    className={`pixel-switch ${combatCoachEnabled ? 'on' : 'off'}`}
                    onClick={onToggleCombatCoach}
                    role="switch"
                    aria-checked={combatCoachEnabled}
                    aria-label="Guide de combat"
                  >
                    <span className="switch-knob" />
                    <span className="switch-text">{combatCoachEnabled ? 'ON' : 'OFF'}</span>
                  </button>
                </div>
              </div>

              <div className="settings-divider" />

              <div className="settings-section">
                <div className="settings-row">
                  <div className="settings-label">
                    <span>COMBAT SPEED</span>
                    <span className="settings-sub">Compress fight animations. Rewards are unchanged.</span>
                  </div>
                  <div className="combat-speed-dial" role="radiogroup" aria-label="Combat speed">
                    {GAME_RULES.COMBAT.SPEED_OPTIONS.map((speed) => (
                      <button
                        key={speed}
                        type="button"
                        role="radio"
                        aria-checked={combatSpeed === speed}
                        aria-label={`Combat speed x${speed}`}
                        className={`combat-speed-dial-option${combatSpeed === speed ? ' active' : ''}`}
                        onClick={() => onSelectCombatSpeed(speed)}
                      >
                        x{speed}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="settings-divider" />

              <div className="settings-section">
                <div className="settings-row">
                  <div className="settings-label">
                    <span>COMBAT FEEL</span>
                    <span className="settings-sub">Hit-stop, shake, vibrations et SFX — aucun effet sur les récompenses.</span>
                  </div>
                  <div className="combat-speed-dial" role="radiogroup" aria-label="Combat feel">
                    {JUICE_INTENSITIES.map((intensity) => (
                      <button
                        key={intensity}
                        type="button"
                        role="radio"
                        aria-checked={juiceIntensity === intensity}
                        aria-label={`Combat feel ${intensity}`}
                        className={`combat-speed-dial-option${juiceIntensity === intensity ? ' active' : ''}`}
                        onClick={() => onSelectJuiceIntensity(intensity)}
                      >
                        {intensity.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="settings-divider" />

              <div className="settings-section">
                <div className="settings-row">
                  <div className="settings-label">
                    <span>COMBAT LOGS</span>
                    <span className="settings-sub">Review your last 20 outgoing and incoming encounters.</span>
                  </div>
                  <button className="button settings-link" onClick={onOpenLogs}>
                    <PixelIcon type="history" size={14} />
                    VIEW LOGS
                  </button>
                </div>
              </div>

              <div className="settings-divider" />

              <div className="settings-section">
                <div className="settings-row">
                  <div className="settings-label">
                    <span>MEDALS</span>
                    <span className="settings-sub">Track achievements and permanent rewards.</span>
                  </div>
                  <button className="button settings-link" onClick={onOpenMedals}>
                    <PixelIcon type="trophy" size={14} />
                    <span>{unlockedCount}/{totalCount}</span>
                  </button>
                </div>
              </div>

              <div className="settings-divider" />

              <div className="settings-section">
                <div className="settings-row">
                  <div className="settings-label">
                    <span>COMPENDIUM</span>
                    <span className="settings-sub">Track every monster and item discovered.</span>
                  </div>
                  <button className="button settings-link" onClick={onOpenCompendium}>
                    <PixelIcon type="chest" size={14} />
                    VIEW
                  </button>
                </div>
              </div>

              <div className="settings-divider" />

              <div className="settings-section">
                <div className="settings-row">
                  <div className="settings-label">
                    <span>SEASON PASS</span>
                    <span className="settings-sub">Claim mastery rewards from your seasonal progress.</span>
                  </div>
                  <button className="button settings-link" onClick={onOpenPass} aria-label="Season pass">
                    <PixelIcon type="trophy" size={14} />
                    VIEW
                  </button>
                </div>
              </div>

              <div className="settings-divider" />

              <div className="settings-section">
                <div className="settings-row">
                  <div className="settings-label">
                    <span>COMPANION</span>
                    <span className="settings-sub">Manage your pixel companion and growth.</span>
                  </div>
                  <button className="button settings-link" onClick={onOpenCompanion} aria-label="Companion">
                    <PixelIcon type="user" size={14} />
                    VIEW
                  </button>
                </div>
              </div>

              <div className="settings-divider" />

              {rebirthAvailable && (
                <>
                  <div className="settings-section">
                    <div className="settings-row">
                      <div className="settings-label">
                        <span>PIXEL REBIRTH</span>
                        <span className="settings-sub">Restart at level 1 and keep permanent rewards.</span>
                      </div>
                      <button
                        className="button settings-link"
                        onClick={onOpenRebirth}
                        aria-label="Pixel Rebirth"
                      >
                        <PixelIcon type="levels" size={14} />
                        REBIRTH
                      </button>
                    </div>
                  </div>

                  <div className="settings-divider" />
                </>
              )}

              <div className="settings-section">
                <div className="settings-row">
                  <div className="settings-label">
                    <span>PATCH NOTES</span>
                    <span className="settings-sub">What changed in the latest versions.</span>
                  </div>
                  <button className="button settings-link" onClick={onOpenNotes} aria-label="Patch notes">
                    <PixelIcon type="updates" size={14} />
                    VIEW
                  </button>
                </div>
              </div>

              <div className="settings-divider" />

              <div className="settings-section danger-zone">
                <div className="settings-row">
                  <div className="settings-label danger-label">
                    <span>DELETE CHARACTER</span>
                    <span className="settings-sub">Permanent. Cannot be undone.</span>
                  </div>
                </div>
                {deleteStep === 'idle' ? (
                  <button className="button danger-btn" onClick={onDeleteCharacter}>DELETE</button>
                ) : (
                  <div className="danger-actions">
                    <button className="button danger-btn" onClick={onDeleteCharacter} disabled={deletePending}>
                      {deletePending ? 'DELETING...' : 'CONFIRM DELETE'}
                    </button>
                    <button className="button secondary" onClick={() => onSetDeleteStep('idle')} disabled={deletePending}>
                      CANCEL
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
    </ModalShell>
  );
});
