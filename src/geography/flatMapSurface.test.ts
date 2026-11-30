import test from 'node:test';
import assert from 'node:assert/strict';
import { flatSurfaceTransform, surfaceCoversViewport, surfacePadding } from './flatMapSurface.ts';
import { projectWorld, worldLayout, type WorldCamera } from './worldCamera.ts';
import type { GeographicPosition } from './types';

test('a retained flat surface matches the live projection through pan and pinch, including the date line', () => {
  for (const size of [{ width: 375, height: 518 }, { width: 667, height: 205 }]) {
    for (const flatOnly of [false, true]) {
      const base: WorldCamera = { projection: 'flat', flatOnly, focus: [179.7, 48], zoom: 15 };
      const live: WorldCamera = { ...base, focus: [-179.9, 48.4], zoom: 16.7 };
      const transform = flatSurfaceTransform(base, live, size);
      for (const location of [[179.3, 47.8], [-179.1, 49.2]] as GeographicPosition[]) {
        const old = projectWorld(base, size, location)!, now = projectWorld(live, size, location)!;
        const x = size.width / 2 + transform.x + (old.x - size.width / 2) * transform.scaleX;
        const y = size.height / 2 + transform.y + (old.y - size.height / 2) * transform.scaleY;
        assert.ok(Math.hypot(now.x - x, now.y - y) < 1e-8);
      }
      const buffered = worldLayout(base, size, surfacePadding(size));
      assert.ok(buffered.bounds.length === 2 && buffered.offsets.includes(360));
      assert.equal(buffered.transform, worldLayout(base, size).transform);
    }
  }
});

test('refresh the geographic surface before an exposed edge or excessive magnification', () => {
  const size = { width: 375, height: 518 };
  const transform = { x: 0, y: 0, scaleX: 1, scaleY: 1 };
  const pad = surfacePadding(size);
  assert.ok(surfaceCoversViewport({ ...transform, x: pad.x, y: -pad.y }, size));
  assert.equal(surfaceCoversViewport({ ...transform, x: -pad.x - 1 }, size), false);
  assert.equal(surfaceCoversViewport({ ...transform, y: pad.y + 1 }, size), false);
  assert.equal(surfaceCoversViewport({ ...transform, scaleY: .5 }, size), false);
  assert.equal(surfaceCoversViewport({ ...transform, scaleX: 1.41 }, size), false);
});
