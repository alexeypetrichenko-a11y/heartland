// T07 artwork only. This fictitious island, its relief and the rivers are
// independent of the Earth atlas. No distances, rules or routes use this data.
type Point = [number, number];
type Region = { id: string; center: Point; rings: Point[][] };
const geographic = ([x, y]: Point): Point => [x - 56, 42 - y];
function sequence(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function coastlines(): Region[] {
  // Draft coordinates run east and south from the northwest corner. Each
  // shared frontier is subdivided once, then traversed in opposite directions.
  const random = sequence(2401);
  function edge(points: Point[], roughness = 0.21) {
    const path: Point[] = [];
    // Keep detail inside the envelope of each drafted segment. Narrow
    // headlands and the four-way junctions must remain non-intersecting.
    let origin: Point, ux: number, uy: number, square: number;
    function split(a: Point, b: Point) {
      const dx = b[0] - a[0],
        dy = b[1] - a[1];
      if (dx * dx + dy * dy < 0.00042) {
        path.push(a);
        return;
      }
      const offset = (random() * 2 - 1) * roughness;
      const t = 0.43 + 0.14 * random();
      const p: Point = [a[0] + t * dx - offset * dy, a[1] + t * dy + offset * dx];
      const x = p[0] - origin[0],
        y = p[1] - origin[1];
      const u = (x * ux + y * uy) / square,
        v = (y * ux - x * uy) / square;
      const limit = 0.23 * Math.min(u, 1 - u);
      if (Math.abs(v) > limit) {
        const shift = Math.sign(v) * (limit * 0.91 - Math.abs(v));
        p[0] -= uy * shift;
        p[1] += ux * shift;
      }
      split(a, p);
      split(p, b);
    }
    for (let i = 1; i < points.length; i++) {
      origin = points[i - 1];
      ux = points[i][0] - origin[0];
      uy = points[i][1] - origin[1];
      square = ux * ux + uy * uy;
      split(origin, points[i]);
    }
    path.push(points[points.length - 1]);
    return path;
  }
  const west: Point = [1.84, 8.48],
    east: Point = [23.38, 7.38];
  const nw: Point = [8.52, 3.8],
    ne: Point = [15.32, 2.52];
  const sw: Point = [9.51, 13.16],
    se: Point = [16.68, 12.36];
  const a: Point = [8.88, 8.18],
    b: Point = [16.42, 7.09];

  const vale = edge([
    west,
    [1.45, 7.99],
    [2.26, 7.81],
    [2.43, 7.58],
    [1.84, 7.43],
    [2.07, 6.99],
    [3.58, 7.11],
    [3.86, 6.6],
    [3.09, 6.64],
    [2.69, 6.12],
    [3.11, 5.51],
    [4.1, 5.73],
    [4.54, 5.55],
    [4.09, 5.13],
    [4.63, 4.29],
    [5.35, 4.05],
    [5.92, 2.97],
    [6.46, 3.34],
    [6.27, 4.01],
    [7.28, 4.78],
    [7.99, 4.55],
    nw,
  ]);
  const plain = edge([
    nw,
    [9.39, 3.69],
    [10.27, 4.08],
    [11.28, 3.73],
    [11.66, 2.87],
    [10.78, 2.54],
    [11.05, 2.11],
    [12.35, 2.35],
    [13.17, 1.87],
    [13.82, 1.91],
    [14.08, 1.29],
    [14.58, 1.41],
    [14.57, 2.21],
    ne,
  ]);
  const basin = edge([
    ne,
    [16.24, 2.77],
    [16.4, 3.55],
    [17.31, 4.1],
    [18.26, 3.66],
    [18.38, 2.69],
    [19.1, 2.92],
    [19.46, 2.59],
    [20.65, 3.29],
    [20.14, 3.81],
    [19.72, 4.5],
    [21, 4.24],
    [21.93, 4.49],
    [21.22, 5.09],
    [21.85, 5.46],
    [22.98, 5.31],
    [23.53, 5.9],
    [22.38, 6.26],
    [23.48, 6.54],
    [24.07, 6.93],
    east,
  ]);
  const ridge = edge([
    east,
    [22.77, 7.98],
    [23.59, 8.42],
    [24.66, 8.43],
    [24.43, 8.96],
    [23.23, 9.1],
    [22.45, 9.68],
    [22.38, 10.48],
    [21.33, 10.75],
    [20.24, 10.54],
    [20.12, 11.06],
    [20.9, 11.79],
    [20.47, 12.38],
    [19.61, 11.98],
    [18.67, 12.43],
    [18.15, 13.24],
    [17.67, 13.1],
    [17.63, 12.15],
    se,
  ]);
  const hills = edge([
    se,
    [16.11, 11.93],
    [15.27, 12.7],
    [15.3, 13.38],
    [14.48, 14.24],
    [13.66, 14.06],
    [12.99, 13.38],
    [12.18, 13.25],
    [11.9, 12.73],
    [11.41, 13.6],
    [11.77, 14.14],
    [11.04, 14.7],
    [10.53, 14.47],
    [10.61, 13.47],
    sw,
  ]);
  const reed = edge([
    sw,
    [8.72, 13.51],
    [8.49, 14.09],
    [7.89, 14.5],
    [7.29, 13.7],
    [6.91, 13.79],
    [6.17, 13.12],
    [6.52, 12.28],
    [5.96, 11.78],
    [4.91, 12.01],
    [4.85, 12.75],
    [4.14, 12.51],
    [3.72, 11.57],
    [3.04, 11.18],
    [3.39, 10.83],
    [2.91, 10.37],
    [1.73, 10.54],
    [1.39, 10.12],
    [2.53, 9.49],
    [2.48, 9.12],
    west,
  ]);

  const border = (...p: Point[]) => edge(p, 0.13);
  const an = border(nw, [8.77, 4.91], [9.09, 5.72], [9.35, 6.81], [8.7, 7.43], a);
  const as = border(a, [9.22, 9.55], [8.59, 10.44], [8.56, 11.76], [9.34, 12.3], sw);
  const bn = border(ne, [14.99, 3.39], [15.64, 4.15], [15.41, 5.13], [16.32, 5.86], b);
  const bs = border(b, [15.91, 8.03], [16.83, 8.94], [16.35, 9.86], [17.12, 11.06], se);
  const wa = border(west, [3.49, 8.31], [4.7, 8.76], [5.9, 8.03], [7.52, 8.62], a);
  const ab = border(a, [10.28, 7.57], [11.72, 8.16], [13.18, 7.02], [14.87, 7.51], b);
  const be = border(b, [17.38, 7.4], [18.9, 6.56], [20.57, 7.29], [21.89, 7.05], east);
  const reverse = (path: Point[]) => [...path].reverse();
  function region(id: string, center: Point, ...paths: Point[][]): Region {
    const ring = paths.flatMap((path) => path.slice(0, -1));
    ring.push(ring[0]);
    return { id, center: geographic(center), rings: [ring.reverse().map(geographic)] };
  }
  const regions = [
    region('alden-vale', [6.21, 6.44], vale, an, reverse(wa)),
    region('reed-coast', [5.81, 10.37], wa, as, reed),
    region('amber-plain', [12.51, 5.39], plain, bn, reverse(ab), reverse(an)),
    region('silver-hills', [12.71, 10.29], ab, bs, hills, reverse(as)),
    region('cedar-basin', [18.93, 5.15], basin, reverse(be), reverse(bn)),
    region('dawn-ridge', [19.43, 9.11], be, ridge, reverse(bs)),
  ];
  // Offshore skerries are outer rings belonging to the nearest province.
  const skerries = [
    [0, 1.64, 5.88, 0.5, 0.21],
    [0, 2.22, 5.33, 0.16, 0.12],
    [0, 4.12, 3.41, 0.4, 0.18],
    [0, 6.43, 2.28, 0.25, 0.3],
    [0, 7.01, 2.08, 0.12, 0.19],
    [0, 1.04, 7.35, 0.17, 0.1],
    [1, 1.9, 11.32, 0.37, 0.22],
    [1, 2.57, 11.67, 0.26, 0.12],
    [1, 4.78, 13.62, 0.35, 0.29],
    [1, 5.51, 13.81, 0.16, 0.23],
    [1, 6.2, 14.56, 0.23, 0.09],
    [1, 8.96, 14.53, 0.17, 0.25],
    [2, 10.11, 2.72, 0.24, 0.14],
    [2, 9.59, 2.49, 0.14, 0.08],
    [2, 12.9, 1.17, 0.19, 0.11],
    [3, 14.25, 14.95, 0.36, 0.15],
    [3, 15.59, 14.27, 0.17, 0.09],
    [3, 12.58, 14.79, 0.15, 0.13],
    [4, 17.41, 2.52, 0.35, 0.58],
    [4, 17.8, 1.79, 0.15, 0.13],
    [4, 18.16, 1.67, 0.12, 0.06],
    [4, 21.5, 3.34, 0.22, 0.21],
    [4, 23.48, 4.37, 0.37, 0.25],
    [4, 24.14, 5.26, 0.19, 0.3],
    [5, 24.19, 7.64, 0.31, 0.16],
    [5, 24.87, 7.79, 0.19, 0.1],
    [5, 22.58, 11.43, 0.31, 0.38],
    [5, 22.06, 12.15, 0.22, 0.17],
    [5, 21.66, 12.49, 0.14, 0.11],
    [5, 18.4, 14.09, 0.38, 0.16],
  ];
  for (const [i, x, y, w, h] of skerries) {
    const p: Point[] = [];
    for (let j = 0; j < 12; j++) {
      const t = (j * Math.PI) / 6,
        r = 0.69 + 0.52 * random();
      p.push([x + Math.cos(t) * w * r + Math.sin(t) * h * 0.19, y - Math.sin(t) * h * r]);
    }
    p.push(p[0]);
    regions[i].rings.push(edge(p, 0.15).map(geographic));
  }
  return regions;
}

export const island = coastlines();

const width = 1536,
  height = 1024;
const clamp = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const sq = (n: number) => n * n;

// An inexpensive distance transform softens the foothills at the water's edge.
function coastDistance(mask: Uint8ClampedArray) {
  const d = new Uint16Array(width * height);
  for (let i = width; i < d.length; i++) {
    if (mask[i * 4 + 3])
      d[i] = Math.min(d[i - 1] + 3, d[i - width] + 3, d[i - width - 1] + 4, d[i - width + 1] + 4);
  }
  for (let i = d.length - width - 1; i >= 0; i--) {
    if (d[i]) d[i] = Math.min(d[i], d[i + 1] + 3, d[i + width] + 3, d[i + width - 1] + 4, d[i + width + 1] + 4);
  }
  return d;
}

// A deterministic, tiled noise lattice with smooth interpolation. The ridge
// octaves rotate between frequencies to avoid a visible rectangular grid.
function noiseField() {
  const random = sequence(5281);
  const values = Float32Array.from({ length: 65536 }, () => 2 * random() - 1);
  return (x: number, y: number) => {
    const ix = Math.floor(x),
      iy = Math.floor(y);
    let u = x - ix,
      v = y - iy;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    const a = (ix & 255) | ((iy & 255) << 8),
      b = ((ix + 1) & 255) | ((iy & 255) << 8);
    const c = (a + 256) & 65535,
      d = (b + 256) & 65535;
    return (values[a] * (1 - u) + values[b] * u) * (1 - v) + (values[c] * (1 - u) + values[d] * u) * v;
  };
}

function massif(x: number, y: number) {
  return 1 / sq(1 + x * x + y * y);
}

function relief(distance: Uint16Array, forest: Uint8Array) {
  const field = noiseField();
  const rock = new Float32Array(distance.length);
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i++) {
      if (!distance[i]) continue;
      const a = field(x / 109, y / 109),
        b = field(y / 96 + 30, x / 96);
      const fine = field(x / 21, y / 21);
      const p = x + a * 38 + fine * 9,
        q = y + b * 45 + field(y / 27, x / 27) * 10;
      const range =
        1.18 * massif((p - 385) / 176, (q + 0.61 * p - 560) / 83) +
        0.73 * massif((p - 475) / 133, (q - 0.77 * p - 246) / 94) +
        1.24 * massif((p - 821) / 202, (q + 0.73 * p - 1236) / 112) +
        0.93 * massif((p - 925) / 161, (q - 0.68 * p + 336) / 88) +
        1.39 * massif((p - 1167) / 192, (q + 0.84 * p - 1551) / 99);
      let u = p / 81,
        v = q / 81,
        ridges = 0,
        amplitude = 0.49;
      for (let j = 0; j < 6; j++) {
        const ridge = 1 - Math.abs(field(u, v));
        ridges += ridge * ridge * amplitude;
        const old = u;
        u = 1.66 * u + 1.23 * v + 7.6;
        v = 1.66 * v - 1.23 * old - 3.2;
        amplitude *= 0.54;
      }
      const foothills = 0.065 + 0.038 * b + 0.019 * fine;
      const ramp = clamp(distance[i] / 235);
      rock[i] = (0.12 + 0.88 * ramp * (2 - ramp)) * (foothills + (0.09 + range) * ridges * ridges);
      const wet =
        0.52 +
        0.38 * field(p / 175 + 71, q / 164) +
        0.21 * b +
        0.125 * fine +
        0.08 * field(x / 6, y / 6) +
        0.13 * a +
        0.28 * (0.45 - y / height);
      forest[i] = 255 * clamp((wet - 0.27) * 2.45);
    }
  }
  return rock;
}

// Trace stylised watersheds on a lower resolution copy. A bucketed flood
// from the shore gives every cell one outlet, even in local depressions.
function drain(ctx: CanvasRenderingContext2D, rock: Float32Array) {
  const step = 4,
    w = width / step,
    count = rock.length / (step * step);
  const next = new Int32Array(count),
    outlet = new Int32Array(count).fill(-1);
  const level = new Uint16Array(count),
    flow = new Uint32Array(count);
  const order = new Uint32Array(count),
    head = new Int32Array(1024);
  const delta = [-w, -1, 1, w, -w - 1, -w + 1, w - 1, w + 1];
  for (let i = 0; i < count; i++) {
    const h = rock[(((i / w) | 0) * step + 2) * width + (i % w) * step + 2];
    if (h > 0) level[i] = 1 + ((clamp(h * 0.8) * 1022) | 0);
  }
  function queue(i: number, from: number, bucket: number) {
    outlet[i] = from;
    next[i] = head[bucket];
    head[bucket] = i;
  }
  for (let i = 0; i < count; i++) {
    if (!level[i]) continue;
    flow[i] = 1;
    for (const d of delta) {
      if (!level[i + d]) {
        queue(i, i + d, level[i]);
        break;
      }
    }
  }
  let end = 0;
  for (let bucket = 1; bucket < head.length; bucket++) {
    while (head[bucket]) {
      const i = head[bucket];
      head[bucket] = next[i];
      order[end++] = i;
      for (const d of delta) {
        const n = i + d;
        if (level[n] && outlet[n] < 0) queue(n, i, Math.max(level[n], bucket));
      }
    }
  }
  while (end) {
    const i = order[--end];
    flow[outlet[i]] += flow[i];
  }
  const lines = [new Path2D(), new Path2D(), new Path2D()];
  const cx = (i: number) => (i % w) * step + 2,
    cy = (i: number) => ((i / w) | 0) * step + 2;
  for (let i = 0; i < count; i++) {
    if (flow[i] < 215 || outlet[i] < 0) continue;
    const j = outlet[i],
      k = outlet[j],
      path = lines[+(flow[i] > 340) + +(flow[i] > 950)];
    path.moveTo((cx(i) + cx(j)) / 2, (cy(i) + cy(j)) / 2);
    if (k < 0) path.lineTo(cx(j), cy(j));
    else path.quadraticCurveTo(cx(j), cy(j), (cx(j) + cx(k)) / 2, (cy(j) + cy(k)) / 2);
  }
  ctx.globalCompositeOperation = 'source-atop';
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(57,114,146,.42)';
  lines.forEach((path, i) => {
    ctx.lineWidth = [0.65, 0.91, 1.46][i];
    ctx.stroke(path);
  });
  ctx.globalCompositeOperation = 'source-over';
}

let texture: HTMLCanvasElement | undefined;
/** Equirectangular, west −56°, east −30°, north 42°, south 26°. */
export function terrain(): HTMLCanvasElement {
  if (texture) return texture;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.beginPath();
  for (const region of island)
    for (const ring of region.rings) {
      for (let i = 0; i < ring.length; i++) {
        const x = (ring[i][0] + 56) * (width / 26),
          y = (42 - ring[i][1]) * (height / 16);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
    }
  ctx.fill();
  const img = ctx.getImageData(0, 0, width, height),
    rgba = img.data;
  const coast = coastDistance(rgba);
  const forest = new Uint8Array(width * height);
  const rock = relief(coast, forest);
  const random = sequence(1119);
  for (let i = 0; i < rock.length; i++) {
    if (!coast[i]) continue;
    // Northwest illumination at two scales preserves both the main ridges
    // seen from orbit and the finer detail visible on the regional map.
    const dx = (rock[i + 1] - rock[i - 1]) * 20 + (rock[i + 5] - rock[i - 5]) * 4;
    const dy = (rock[i + width] - rock[i - width]) * 20 + (rock[i + 5 * width] - rock[i - 5 * width]) * 4;
    const light = (0.79 + 0.55 * dx + 0.48 * dy) / Math.sqrt(1 + dx * dx + dy * dy);
    const green = forest[i] / 255;
    const high = clamp((rock[i] - 0.24) * 2.45);
    const snow = clamp((rock[i] - 0.65) * 3.1);
    const sand = clamp((16 - coast[i]) / 16);
    const grain = (random() - 0.5) * (7 + green * 14);
    const shade = 0.64 + 0.49 * light;
    const base = (1 - high) * (1 - sand),
      stone = high * (1 - sand);
    rgba[i * 4] = grain + shade * (base * (199 - 103 * green) + stone * (160 + 83 * snow) + sand * 226);
    rgba[i * 4 + 1] = grain + shade * (base * (187 - 55 * green) + stone * (151 + 94 * snow) + sand * 215);
    rgba[i * 4 + 2] = grain + shade * (base * (135 - 46 * green) + stone * (134 + 111 * snow) + sand * 174);
  }
  ctx.putImageData(img, 0, 0);
  drain(ctx, rock);
  texture = canvas;
  return canvas;
}
