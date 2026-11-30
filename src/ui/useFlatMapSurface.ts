import { useEffect, useMemo, useState } from 'react';
import { flatSurfaceTransform, surfaceCoversViewport, surfacePadding } from '../geography/flatMapSurface';
import type { AtlasSize } from '../geography/atlas';
import { worldLayout, type WorldCamera } from '../geography/worldCamera';

/** Reuse the painted SVG while the live camera moves. Picking and HTML counters stay live. */
export function useFlatMapSurface(view: WorldCamera, size: AtlasSize, enabled: boolean, liveLayout: ReturnType<typeof worldLayout>) {
  const [reference, setReference] = useState<{ camera: WorldCamera; size: AtlasSize } | null>(null);
  const transform = enabled && reference?.size === size && reference.camera.flatOnly === view.flatOnly
    ? flatSurfaceTransform(reference.camera, view, size) : null;
  const reuse = transform && surfaceCoversViewport(transform, size) ? transform : null;
  const camera = reuse && reference ? reference.camera : view;
  useEffect(() => {
    if (!enabled) { setReference(null); return; }
    if (camera === view) {
      if (reference?.camera !== view || reference.size !== size) setReference({ camera: view, size });
      return;
    }
    const timer = window.setTimeout(() => setReference({ camera: view, size }), 150);
    return () => window.clearTimeout(timer);
  }, [enabled, reference, camera, view, size]);
  const padding = useMemo(() => enabled ? surfacePadding(size) : { x: 0, y: 0 }, [enabled, size]);
  const paintedLayout = useMemo(() => enabled ? worldLayout(camera, size, padding) : null, [enabled, camera, size, padding]);
  return { camera, layout: paintedLayout ?? liveLayout, padding, transform: reuse
    ? `translate3d(${reuse.x}px, ${reuse.y}px, 0) scale(${reuse.scaleX}, ${reuse.scaleY})` : undefined };
}
