import { memo, useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { Character } from '../../types/Character';
import type { CharacterAppearance } from '../../types/Character';
import { IdleRunnerScene } from '../IdleRunnerScene';
import { SpriteCanvas } from '../sprite/SpriteCanvas';
import { ProceduralTerrain } from '../procedural/ProceduralTerrain';
import { BiomeTerrain } from '../procedural/BiomeTerrain';
import { BIOMES, getBiomeForCharacter, isBiomeUnlocked } from '../../data/biomes';
import { getEffectiveRushBiome, isRushActive } from '../../utils/biomeRushUtils';
import { useLowPerformanceMode } from '../../hooks/useLowPerformanceMode';
import { useViewportSize } from '../../hooks/useViewportSize';
import { getEquippedCosmetic } from '../../utils/cosmeticStorage';
import type { CosmeticPalette } from '../../data/cosmeticCatalog';
import { getBiomeLighting, sceneLightingStyle } from './sceneLighting';
import type { ArenaIdleViewModel } from './arenaTypes';

interface SceneBoxProps {
  character: Character;
  effectiveCharacter: Character;
  pveMode: boolean;
  idle: ArenaIdleViewModel;
}

function mergeCosmeticPalette(
  appearance: CharacterAppearance | undefined,
  palette: CosmeticPalette | undefined,
): CharacterAppearance | undefined {
  if (!palette) return appearance;
  const merged: CharacterAppearance = { ...appearance };
  if (palette.skinColor) merged.skinColor = palette.skinColor;
  if (palette.hairColor) merged.hairColor = palette.hairColor;
  if (palette.shirtColor) merged.shirtColor = palette.shirtColor;
  if (palette.pantsColor) merged.pantsColor = palette.pantsColor;
  if (palette.eyeColor) merged.eyeColor = palette.eyeColor;
  return merged;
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
  const now = new Date();
  const rushBiomeId = isRushActive(now)
    ? getEffectiveRushBiome(
        BIOMES.filter((candidate) => isBiomeUnlocked(character, candidate.id)).map(
          (candidate) => candidate.id,
        ),
        now,
      )
    : null;
  const lightingBiomeId = rushBiomeId ?? activeBiomeId;
  const lighting = getBiomeLighting(lightingBiomeId);
  const rushBiome = rushBiomeId ? BIOMES.find((candidate) => candidate.id === rushBiomeId) : null;

  const characterId = character.id ?? character.seed;
  const avatarCosmetic = getEquippedCosmetic(characterId, 'avatar');
  const frameCosmetic = getEquippedCosmetic(characterId, 'frame');
  const pvpAppearance = mergeCosmeticPalette(character.appearance, avatarCosmetic?.palette);
  const pveAppearance = mergeCosmeticPalette(
    effectiveCharacter.appearance,
    avatarCosmetic?.palette,
  );
  const frameClassName = frameCosmetic
    ? ` cosmetic-frame cosmetic-frame-${frameCosmetic.tier}`
    : '';

  return (
    <div
      className={`scene-box${lowPerf ? ' scene-low-perf' : ''}${pveMode ? ' scene-box-pve' : ' scene-box-pvp'}`}
      data-biome={activeBiomeId}
      data-low-perf={lowPerf ? 'true' : 'false'}
      style={sceneLightingStyle(lighting, lowPerf)}
    >
      {rushBiome && (
        <div
          className="biome-rush-banner surge-badge"
          data-biome={rushBiomeId}
          role="status"
          aria-label={`Biome Rush: ${rushBiome.label}`}
          style={
            {
              '--rush-tint': lighting.tint,
              backgroundColor: lighting.tint,
              position: 'absolute',
              top: 4,
              left: 6,
              zIndex: 6,
              pointerEvents: 'none',
            } as CSSProperties
          }
        >
          <span className="biome-rush-banner-label surge-badge-label">{rushBiome.label}</span>
        </div>
      )}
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
        data-biome={lightingBiomeId}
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
              appearance={pveAppearance}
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
              returnRiteOffers={idle.returnRiteOffers}
              selectedReturnRiteId={idle.selectedReturnRiteId}
              onSelectReturnRite={idle.onSelectReturnRite}
              returnRiteBuffs={idle.returnRiteBuffs}
              paused={!pveMode}
            />
          </div>
        )}
        {!pveMode && (
          <div className="scene-layer scene-layer-pvp is-active">
            <div className="scene-pvp-center">
              <div
                className={`fighter-character-wrap${frameClassName}`}
                data-cosmetic-frame={frameCosmetic?.id}
              >
                <SpriteCanvas
                  seed={character.seed}
                  gender={character.gender}
                  appearance={pvpAppearance}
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
