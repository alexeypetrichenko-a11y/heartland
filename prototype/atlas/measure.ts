import { geographicVector, vectorGeography, type Vector3 } from '../../src/geography/worldCamera.ts';
import type { GeographicPosition as Point } from '../../src/geography/types';

// Presentation helper only. No travel or logistics computation uses these lengths.
export function greatCircle(a: Point, b: Point) {
  const u = geographicVector(a),
    v = geographicVector(b);
  const dot = u.reduce((sum, n, i) => sum + n * v[i], 0);
  const theta = Math.acos(Math.max(-1, Math.min(1, dot)));
  const km = Math.round(theta * 6371);
  const path: Point[] = [];
  if (theta < 1e-8 || Math.PI - theta < 1e-7) return { km, path };
  for (let i = 0; i <= 120; i++) {
    const t = i / 120,
      x = Math.sin((1 - t) * theta),
      y = Math.sin(t * theta);
    path.push(vectorGeography(u.map((n, j) => n * x + v[j] * y) as Vector3));
  }
  return { km, path };
}
