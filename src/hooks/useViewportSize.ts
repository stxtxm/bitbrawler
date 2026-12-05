import { useEffect, useState } from 'react';

export interface ViewportSize {
  width: number;
  height: number;
}

const DEFAULT_VIEWPORT: ViewportSize = { width: 1024, height: 768 };

function readViewport(): ViewportSize {
  if (typeof window === 'undefined') return DEFAULT_VIEWPORT;
  return {
    width: window.innerWidth,
    height: window.innerHeight,
  };
}

/**
 * Tracks browser viewport dimensions reactively for canvas sprite sizing
 * and responsive layout adjustments without duplicating resize listeners.
 */
export function useViewportSize(): ViewportSize {
  const [size, setSize] = useState<ViewportSize>(readViewport);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => {
      const next = readViewport();
      setSize((prev) =>
        prev.width === next.width && prev.height === next.height ? prev : next,
      );
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
    };
  }, []);

  return size;
}
