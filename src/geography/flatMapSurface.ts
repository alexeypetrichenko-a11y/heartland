import type { AtlasSize } from './atlas';
import { longitudeFactor, northScale, wrapLongitude, type WorldCamera } from './worldCamera.ts';

/** Extra CSS pixels painted on each edge. Bound the texture size on large displays. */
export function surfacePadding(size: AtlasSize) {
  return { x: Math.min(160, Math.ceil(size.width * .3)), y: Math.min(160, Math.ceil(size.height * .3)) };
}

/** Map the painted plane to the live north-up flat projection around the viewport center. */
export function flatSurfaceTransform(painted: WorldCamera, live: WorldCamera, size: AtlasSize) {
  const liveScale = northScale(live, size);
  const scaleY = liveScale / northScale(painted, size);
  const parallel = longitudeFactor(live);
  return {
    x: wrapLongitude(painted.focus[0] - live.focus[0]) * liveScale * parallel,
    y: (live.focus[1] - painted.focus[1]) * liveScale,
    scaleX: scaleY * parallel / longitudeFactor(painted),
    scaleY,
  };
}

export function surfaceCoversViewport(transform: ReturnType<typeof flatSurfaceTransform>, size: AtlasSize) {
  const pad = surfacePadding(size);
  const { x, y, scaleX, scaleY } = transform;
  // Refresh for sharpness after a sustained zoom, or before an unpainted edge appears.
  return Math.max(scaleX, scaleY) <= 1.4 &&
    Math.abs(x) + size.width / 2 <= (size.width / 2 + pad.x) * scaleX &&
    Math.abs(y) + size.height / 2 <= (size.height / 2 + pad.y) * scaleY;
}
