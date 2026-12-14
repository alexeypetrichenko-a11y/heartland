import type {
  GeographicFeature,
  GeographicCollection,
  GeographicPosition as Point,
  CountryCatalog,
  RegionCatalog,
} from '../../src/geography/types';
import type { AtlasCatalog } from '../../src/geography/atlas';
import { regionName } from '../../src/geography/atlasRegions';
import { surface } from './earth';
import { island, terrain } from './island';
import type { Area } from './layers';

const root = './geography/natural-earth-5.1.1/';
export const detailed = ['FRA', 'DEU', 'GBR', 'ITA', 'POL', 'TUR'];
export type Country = {
  bounds: number[];
  id: string;
  code: string;
  name: string;
  label: Point;
  area: number;
  color: string;
  region: string;
  continent: string;
  zoom: number;
};
export type District = { id: string; name: string; path: Path2D; label: Point; country: string };
async function json<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw Error('Atlas ' + res.status);
  return res.json();
}
function shape(rings: Point[][]) {
  const path = new Path2D();
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      const [x, y] = ring[i];
      i ? path.lineTo(x, y) : path.moveTo(x, y);
    }
    path.closePath();
  }
  return path;
}
function polygons(collection: GeographicCollection) {
  const paths = new Map<string, Path2D>();
  for (const f of collection.features) {
    const g = f.geometry;
    paths.set(f.id, shape(g.type === 'Polygon' ? g.coordinates : g.coordinates.flat()));
  }
  return paths;
}
const indexer = surface(1, 1).getContext('2d')!;
export function contains(path: Path2D, p: Point) {
  return indexer.isPointInPath(path, ...p, 'evenodd');
}
export function worldTexture(countries: Country[], paths: Map<string, Path2D>, w: number) {
  const canvas = surface(w, w / 2),
    ctx = canvas.getContext('2d')!,
    s = w / 360;
  ctx.setTransform(s, 0, 0, -s, w / 2, w / 4);
  const stroke = '#fffadd';
  ctx.lineWidth = 1.35 / s;
  for (const c of countries) {
    const path = paths.get(c.id);
    if (!path) continue;
    ctx.fillStyle = c.color;
    ctx.fill(path, 'evenodd');
  }
  for (const path of paths.values()) {
    ctx.strokeStyle = stroke;
    ctx.stroke(path);
  }
  return canvas;
}
export async function countries() {
  const [atlas, meta, small] = await Promise.all([
    json<AtlasCatalog>('./atlas/political.json'),
    json<CountryCatalog>(root + 'countries.json'),
    json<GeographicCollection>(root + 'overview-110m.geojson'),
  ]);
  const fr = new Intl.DisplayNames('fr', { type: 'region' });
  const groups: Record<string, string> = {
    Africa: 'Afrique',
    Asia: 'Asie',
    Oceania: 'Océanie',
    'North America': 'Amérique du Nord',
    'South America': 'Amérique du Sud',
    Antarctica: 'Antarctique',
    'Northern Europe': 'Europe du Nord',
    'Eastern Europe': 'Europe de l’Est',
    'Southern Europe': 'Europe du Sud',
    'Western Europe': 'Europe de l’Ouest',
    'Northern Africa': 'Afrique du Nord',
    'Eastern Africa': 'Afrique de l’Est',
    'Middle Africa': 'Afrique centrale',
    'Western Africa': 'Afrique de l’Ouest',
    'Southern Africa': 'Afrique australe',
    'Central Asia': 'Asie centrale',
    'Southern Asia': 'Asie du Sud',
    'South-Eastern Asia': 'Asie du Sud-Est',
    'Western Asia': 'Asie de l’Ouest',
    'Eastern Asia': 'Asie de l’Est',
    'Central America': 'Amérique centrale',
    'Northern America': 'Amérique septentrionale',
    Caribbean: 'Caraïbes',
    'Australia and New Zealand': 'Australie et Nouvelle-Zélande',
    Micronesia: 'Micronésie',
    Melanesia: 'Mélanésie',
    Polynesia: 'Polynésie',
  };
  const records = atlas.countries
    .map((c) => {
      const row = meta.countries.find((d) => d.id === c.id)!;
      const [x, y, e, n] = c.mainBounds || c.bbox;
      const max = Math.max((e - x) * 0.7, n - y, 1);
      const a2 = String(row.source.ISO_A2);
      return {
        bounds: c.bbox,
        id: c.id,
        code: c.id.split(':')[2],
        name: /^[A-Z]{2}$/.test(a2) ? (fr.of(a2) ?? c.name) : c.name,
        label: c.label,
        area: c.area,
        color: c.color,
        region: groups[row.subregion] ?? row.subregion,
        continent: groups[row.continent] ?? row.continent,
        zoom: Math.min(38, Math.max(1.75, 77 / max)),
      };
    })
    .sort((a, b) => b.area - a.area);
  return { records, paths: polygons(small) };
}
export async function overview() {
  const large = await json<GeographicCollection>(root + 'overview-50m.geojson');
  const extra = await Promise.all(
    detailed.map((code) => json<GeographicFeature>(root + 'countries/' + code + '.geojson')),
  );
  return polygons({ ...large, features: [...large.features, ...extra] });
}
export async function districts(code: string) {
  if (!detailed.includes(code)) return [];
  const idx = await json<RegionCatalog>(root + 'regions/' + code + '.index.json');
  const chunks = await Promise.all(
    [...new Set(idx.regions.map((r) => r.geometry.path))].map((p) => json<GeographicCollection>(root + p)),
  );
  const paths = polygons({ type: 'FeatureCollection', features: chunks.flatMap((c) => c.features) });
  return idx.regions.flatMap((r) => {
    const path = paths.get(r.id);
    if (!path) return [];
    const [w, s, e, n] = r.bbox;
    return [{ id: r.id, name: regionName(r), path, country: code, label: [(w + e) / 2, (s + n) / 2] as Point }];
  });
}
export const outlines = new Map(island.map((r) => [r.id, shape(r.rings)]));
let base: HTMLCanvasElement;
export function fiction(rows: Area[], mode: number, selected: string[], watch: string[]) {
  base ??= terrain();
  const c = surface(base.width, base.height),
    ctx = c.getContext('2d', { willReadFrequently: true })!;
  const x = c.width / 26,
    y = c.height / 16;
  ctx.drawImage(base, 0, 0);
  ctx.setTransform(x, 0, 0, -y, 56 * x, 42 * y);
  for (const row of rows) {
    const path = outlines.get(row.id)!;
    if (mode !== 8) {
      ctx.globalCompositeOperation = 'color';
      ctx.fillStyle = row.color;
      ctx.fill(path, 'evenodd');
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = mode === 0 ? 0.34 : 0.53;
      ctx.fill(path, 'evenodd');
      ctx.globalAlpha = 1;
    }
    ctx.lineJoin = 'round';
    ctx.lineWidth = 0.065;
    ctx.strokeStyle = '#122031c4';
    ctx.stroke(path);
    ctx.lineWidth = 0.027;
    ctx.strokeStyle = '#f6edd6bb';
    ctx.stroke(path);
  }
  for (const id of [...watch, ...selected]) {
    const path = outlines.get(id);
    if (!path) continue;
    ctx.strokeStyle = selected.includes(id) ? '#ffdd94' : '#f3efe6';
    ctx.lineWidth = 0.085;
    if (!selected.includes(id)) ctx.setLineDash([0.14, 0.11]);
    ctx.stroke(path);
    ctx.setLineDash([]);
    if (selected.includes(id)) {
      ctx.fillStyle = '#ffcf7026';
      ctx.fill(path, 'evenodd');
    }
  }
  return c;
}
