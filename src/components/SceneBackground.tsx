import { CSSProperties, memo } from 'react';
import { BackgroundDef, BackgroundElement, BackgroundElementType } from '../data/backgrounds';

type SceneBackgroundProps = {
  def: BackgroundDef;
};

// Custom property consumed by .bg-el-peak shaping (cone silhouette colors).
type SceneElStyle = CSSProperties & { '--bg-el-color'?: string };

/**
 * Per-type default parallax depth (0 = far, 1 = foreground). Elements can
 * override with an explicit `depth`. Purely presentational.
 */
const TYPE_DEFAULT_DEPTH: Record<BackgroundElementType, number> = {
  halo: 0.15,
  star: 0.1,
  rock: 0.55,
  rune: 0.5,
  wisp: 0.7,
  peak: 0.25,
  lava: 0.35,
  ember: 0.85,
  smoke: 0.6,
  crack: 0.45,
};

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

const getElementStyle = (el: BackgroundElement): CSSProperties => {
  const base: SceneElStyle = {
    left: `${el.x}%`,
    top: `${el.y}%`,
    width: el.width ?? el.size,
    height: el.height ?? el.size,
    color: el.color,
    '--bg-el-color': el.color,
    boxShadow: el.glow ? `0 0 ${Math.max(6, el.size)}px ${el.glow}` : undefined,
    animationDuration: `${el.speed ?? 1}s`,
    animationDelay: `${el.delay ?? 0}s`,
  };
  if (el.type === 'halo') {
    base.background = `radial-gradient(circle, ${el.color} 0%, transparent 70%)`;
  }
  if (el.rotate !== undefined) {
    // Standalone `rotate` property — never conflicts with animation transforms.
    base.rotate = `${el.rotate}deg`;
  }
  return base as CSSProperties;
};

const elementDepth = (el: BackgroundElement): number =>
  el.depth !== undefined ? clamp01(el.depth) : TYPE_DEFAULT_DEPTH[el.type] ?? 0.5;

type LayerKey = 'far' | 'mid' | 'near';

const layerForDepth = (d: number): LayerKey => (d < 0.34 ? 'far' : d < 0.67 ? 'mid' : 'near');

/**
 * Generic pixel-background engine. Renders any `BackgroundDef` as an absolute
 * layer that fills its parent (the parent must be positioned). Reusable in any
 * window: boss raid combat, biomes, menus…
 *
 * Layering (back → front):
 *   gradient → light → parallax element layers (far/mid/near) →
 *   scanlines → vignette → corner tag.
 * Elements are bucketed into three parallax layers by `depth`; each layer
 * drifts at its own speed for a sense of 3D depth. Decorative layers are
 * `aria-hidden` and `pointer-events: none`.
 */
export const SceneBackground = memo(function SceneBackground({ def }: SceneBackgroundProps) {
  const vars = {
    '--scene-accent': def.accent,
    '--scene-accent-alt': def.accentAlt ?? def.accent,
  } as CSSProperties;

  const layers: Record<LayerKey, BackgroundElement[]> = { far: [], mid: [], near: [] };
  for (const el of def.elements) {
    layers[layerForDepth(elementDepth(el))].push(el);
  }

  const renderLayer = (key: LayerKey) => (
    <div className={`scene-bg-layer scene-bg-layer-${key}`} key={key}>
      {layers[key].map((el, i) => (
        <div
          key={`${key}-${i}`}
          className={`scene-bg-el bg-el-${el.type}`}
          style={getElementStyle(el)}
        />
      ))}
    </div>
  );

  return (
    <>
      <div className="scene-bg-root" style={vars} aria-hidden="true">
        <div className="scene-bg">
          <div className="scene-bg-gradient" style={{ background: def.gradient }} />
          {/* Soft accent bloom from the top for atmosphere. */}
          <div className="scene-bg-light" />
          <div className="scene-bg-elements">
            {renderLayer('far')}
            {renderLayer('mid')}
            {renderLayer('near')}
          </div>
          {/* CRT scanline veil — subtle retro texture. */}
          <div className="scene-bg-scanlines" />
          {/* Dithered noise to kill gradient banding. */}
          <div className="scene-bg-noise" />
          <div className="scene-bg-vignette" />
        </div>
      </div>
      {/* Sibling of the root: never trapped in the root's stacking context
          (z-index 0), so the tag stays above the combat content. Carries its
          own vars since siblings don't inherit the root's custom properties. */}
      {def.label && (
        <div className="scene-bg-tag" style={vars}>
          {def.label}
        </div>
      )}
    </>
  );
});
