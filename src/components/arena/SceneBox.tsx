import { memo, useEffect, useState } from 'react';
import { Character } from '../../types/Character';
import { IdleRunnerScene } from '../IdleRunnerScene';
import { SpriteCanvas } from '../sprite/SpriteCanvas';
import { ProceduralTerrain } from '../procedural/ProceduralTerrain';
import { BiomeTerrain } from '../procedural/BiomeTerrain';
import { getBiomeForCharacter } from '../../data/biomes';
import { useLowPerformanceMode } from '../../hooks/useLowPerformanceMode';
import { useViewportSize } from '../../hooks/useViewportSize';
import { getBiomeLighting, sceneLightingStyle } from './sceneLighting';
import type { ArenaIdleViewModel } from './arenaTypes';

interface SceneBoxProps {
  character: Character;
  effectiveCharacter: Character;
  pveMode: boolean;
  idle: ArenaIdleViewModel;
}

export const SceneBox = memo(function SceneBox({
  character,
  effectiveCharacter,
  pveMode,
  idle,
}: SceneBoxProps) {
  const { width: viewportWidth, height: viewportHeight } = useViewportSize();
  const pvpScale = viewportWidth < 380 || viewportHeight < 520 ? 5 : viewportWidth < 480 ? 6 : 8;
  const lowPerf = useLowPerformanceMode();
  const [hasMountedPve, setHasMountedPve] = useState(pveMode);

  useEffect(() => {
    if (pveMode && !hasMountedPve) {
      setHasMountedPve(true);
    }
  }, [pveMode, hasMountedPve]);

  // Le biome affiché suit la sélection idle (temps réel) pour que le changement
  // de biome soit immédiat, même avant refresh du personnage.
  const biome = getBiomeForCharacter(character);
  const activeBiomeId = idle.activeBiomeId ?? biome.id;
  const lighting = getBiomeLighting(activeBiomeId);

  return (
    <div
      className={`scene-box${lowPerf ? ' scene-low-perf' : ''}${pveMode ? ' scene-box-pve' : ' scene-box-pvp'}`}
      data-biome={activeBiomeId}
      data-low-perf={lowPerf ? 'true' : 'false'}
      style={sceneLightingStyle(lighting, lowPerf)}
    >
      <div className="scene-biome-swap" key={activeBiomeId}>
        {activeBiomeId === 'plains' ? (
          <ProceduralTerrain
            seed={character.seed}
            animated={pveMode}
          />
        ) : (
          <BiomeTerrain
            biomeId={activeBiomeId}
            seed={character.seed}
            animated={pveMode}
          />
        )}
      </div>
      <div
        className="scene-lighting"
        data-biome={activeBiomeId}
        data-low-perf={lowPerf ? 'true' : 'false'}
        aria-hidden="true"
      />
      {/* Garde IdleRunnerScene monté entre bascules PvE ⇄ PvP pour préserver
          le rythme de course sans flash noir ni saut de terrain. */}
      <div className="scene-swap" data-scene-mode={pveMode ? 'pve' : 'pvp'}>
        {(pveMode || hasMountedPve) && (
          <div
            className={`scene-layer scene-layer-pve ${pveMode ? 'is-active' : 'is-hidden'}`}
            aria-hidden={!pveMode}
          >
            <IdleRunnerScene
              character={effectiveCharacter}
              appearance={effectiveCharacter.appearance}
              currentMonster={idle.currentMonster}
              scenePhase={idle.scenePhase}
              lastCombatResult={idle.lastCombatResult}
              lastCombatXp={idle.lastCombatXp}
              offlineGains={idle.offlineGains}
              onClearOfflineGains={idle.clearOfflineGains}
              onDoubleOfflineGains={idle.doubleOfflineGains}
              recentLevelUp={idle.recentLevelUp}
              currentStreak={idle.currentStreak}
              streakMilestone={idle.streakMilestone}
              eliteName={idle.eliteName ?? null}
              eliteElement={idle.eliteElement ?? null}
              paused={!pveMode}
            />
          </div>
        )}
        {!pveMode && (
          <div className="scene-layer scene-layer-pvp is-active">
            <div className="scene-pvp-center">
              <div className="fighter-character-wrap">
                <SpriteCanvas
                  seed={character.seed}
                  gender={character.gender}
                  appearance={character.appearance}
                  equippedItems={character.equippedItems}
                  scale={pvpScale}
                  animate="idle"
                  className="pixel-character"
                />
                <div className="scene-ground-shadow" aria-hidden="true" />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
});
