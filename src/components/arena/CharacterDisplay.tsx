import { memo, useMemo } from 'react';
import type { CSSProperties } from 'react';
import { Character } from '../../types/Character';
import { formatXpDisplay, getMaxLevel, getXpAccounting, getXpProgress } from '../../utils/xpUtils';
import { getActiveXpRewards } from '../../utils/activeXpMilestoneUtils';
import { getAscensionEssenceMultiplier, getAscensionTitle, isTerminalAscension } from '../../utils/ascensionUtils';
import { ExperienceBar } from './ExperienceBar';
import { DualXpIndicator, type DualXpIndicatorProps } from './DualXpIndicator';
import { SceneBox } from './SceneBox';
import { StatsPanel } from './StatsPanel';
import type { ArenaIdleViewModel, ArenaStatOption } from './arenaTypes';

interface CharacterDisplayProps {
  character: Character;
  effectiveCharacter: Character;
  pveMode: boolean;
  xpBarAnimating: boolean;
  showXpGain: boolean;
  lastXpGain: number | null;
  statOptions: ArenaStatOption[];
  idle: ArenaIdleViewModel;
  dualXp?: DualXpIndicatorProps;
}

export const CharacterDisplay = memo(function CharacterDisplay({
  character,
  effectiveCharacter,
  pveMode,
  xpBarAnimating,
  showXpGain,
  lastXpGain,
  statOptions,
  idle,
  dualXp,
}: CharacterDisplayProps) {
  const xpProgress = useMemo(() => getXpProgress(character), [character]);
  const xpText = useMemo(() => formatXpDisplay(character), [character]);
  const xpAccounting = useMemo(() => getXpAccounting(character), [character]);
  const isMaxLevel = character.level >= getMaxLevel();
  const ascensionLevel = character.ascensionLevel ?? 0;
  const ascensionTitle = getAscensionTitle(ascensionLevel);
  const terminalAscension = isTerminalAscension(ascensionLevel);
  const essenceBonusPct = Math.round((getAscensionEssenceMultiplier(ascensionLevel) - 1) * 100);
  const ascensionStyle = { '--ascension-hue': `${ascensionLevel * 18}deg` } as CSSProperties;
  const activeXpRewards = useMemo(
    () => getActiveXpRewards(xpAccounting.activeXp),
    [xpAccounting.activeXp],
  );

  return (
    <div className="character-display" data-ascension={ascensionLevel} style={ascensionStyle}>
      {activeXpRewards.title && (
        <div
          className="active-xp-title-badge"
          data-testid="active-xp-title"
          data-reward-type={activeXpRewards.unlockedMilestones[activeXpRewards.unlockedMilestones.length - 1]?.rewardType}
        >
          <span className="active-xp-title-name">{activeXpRewards.title}</span>
          {activeXpRewards.emote && (
            <span className="active-xp-title-emote" aria-label="Active XP emote">
              {activeXpRewards.emote}
            </span>
          )}
        </div>
      )}
      {ascensionTitle && (
        <div
          className={`ascension-badge${terminalAscension ? ' terminal' : ''}`}
          data-ascension={ascensionLevel}
          data-terminal={terminalAscension ? 'true' : undefined}
        >
          <span className="ascension-badge-title">{ascensionTitle}</span>
          <span className="ascension-badge-bonus">+{essenceBonusPct}% PvE ESSENCE</span>
          {terminalAscension && <span className="ascension-badge-terminal">MAX</span>}
        </div>
      )}
      <SceneBox
        character={character}
        effectiveCharacter={effectiveCharacter}
        pveMode={pveMode}
        idle={idle}
      />
      <ExperienceBar
        xpText={xpText}
        xpPercentage={xpProgress.percentage}
        xpBarAnimating={xpBarAnimating}
        isMaxLevel={isMaxLevel}
        showXpGain={showXpGain}
        lastXpGain={lastXpGain}
        activeXp={xpAccounting.activeXp}
        idleXp={xpAccounting.idleXp}
      />
      {dualXp && <DualXpIndicator {...dualXp} />}
      <StatsPanel
        effectiveCharacter={effectiveCharacter}
        pveMode={pveMode}
        statOptions={statOptions}
        idle={idle}
      />
    </div>
  );
});
