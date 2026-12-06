import type { MouseEvent, PointerEvent } from 'react';
import { PixelGridCanvas } from './sprite/PixelGridCanvas';
import { useLowPerformanceMode } from '../hooks/useLowPerformanceMode';
import type { SpriteGrid, SpritePalette } from './sprite/spriteTypes';

const WISP_GRID: SpriteGrid = [
  [0, 0, 0, 0, 1, 0, 0],
  [0, 0, 0, 1, 2, 1, 0],
  [0, 0, 1, 2, 3, 2, 1],
  [0, 1, 2, 3, 3, 3, 2],
  [1, 2, 3, 3, 3, 3, 3],
  [0, 1, 2, 3, 3, 3, 2],
  [0, 0, 1, 2, 3, 2, 0],
  [0, 0, 0, 1, 2, 1, 0],
  [0, 0, 0, 1, 2, 0, 0],
  [0, 0, 0, 0, 1, 0, 0],
];

const WISP_PALETTE: SpritePalette = {
  1: '#b87800',
  2: '#ffc93c',
  3: '#fff4b8',
};

const WISP_GLOW = '#ffd84a';

export interface GoldenWispProps {
  onTap: () => void;
  className?: string;
  label?: string;
}

export function GoldenWisp({
  onTap,
  className,
  label = 'Golden Wisp',
}: GoldenWispProps) {
  const lowPerf = useLowPerformanceMode();

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    onTap();
  };

  const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    event.stopPropagation();
  };

  return (
    <button
      type="button"
      className={`golden-wisp${lowPerf ? ' golden-wisp-low-perf' : ''}${className ? ` ${className}` : ''}`}
      data-testid="golden-wisp"
      data-low-perf={lowPerf ? 'true' : 'false'}
      aria-label={label}
      onClick={handleClick}
      onPointerDown={handlePointerDown}
    >
      <span className="golden-wisp-aura" aria-hidden="true" />
      <PixelGridCanvas
        grid={WISP_GRID}
        palette={WISP_PALETTE}
        scale={3}
        glowColor={WISP_GLOW}
        className="golden-wisp-sprite"
      />
    </button>
  );
}
