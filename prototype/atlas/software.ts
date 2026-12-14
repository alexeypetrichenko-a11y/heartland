import {
  globeRadius,
  northScale,
  longitudeFactor,
  RADIANS,
  type WorldCamera,
} from '../../src/geography/worldCamera';
import type { AtlasSize } from '../../src/geography/atlas';
import { surface } from './earth';

type MapSource = HTMLCanvasElement | HTMLImageElement;
const unit = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (t: number) => ((t = unit(t)), t * t * (3 - 2 * t));
const square = (n: number) => n * n;
const fourth = (n: number) => square(square(n));
const empty = new ImageData(1, 1);

// Same north-up orthographic projection and texture slots as Sphere.
// During navigation the CPU traces fewer rays. The overlay and input always
// use the original CSS-pixel camera and the settled view is redrawn once.
export class Software {
  private g: CanvasRenderingContext2D;
  private slots: ImageData[] = [empty, empty, empty, empty];
  private region?: MapSource;
  private buffer = surface(1, 1);
  private frame = empty;
  private key = '';
  private timer = 0;
  private revision = 0;
  private regionRevision = 0;
  constructor(g: CanvasRenderingContext2D) {
    this.g = g;
  }

  put(i: number, map: MapSource) {
    if (i === 3) {
      this.region = map;
      this.regionRevision++;
    } else this.revision++;
    const w = map.width,
      h = map.height;
    if (!w || !h) return;
    const canvas = map instanceof HTMLCanvasElement ? map : surface(w, h);
    const c = canvas.getContext('2d', { willReadFrequently: true })!;
    if (map !== canvas) c.drawImage(map, 0, 0);
    this.slots[i] = c.getImageData(0, 0, w, h);
  }
  draw(cam: WorldCamera, size: AtlasSize, center: [number, number], menu: boolean, play: boolean, mode: number) {
    const c = this.g.canvas;
    if (!size.width || !size.height || !c.width || !c.height) return;
    const flat = cam.projection === 'flat';
    const key = [
      cam.zoom,
      ...cam.focus,
      cam.projection,
      cam.flatOnly,
      ...center,
      size.width,
      size.height,
      c.width,
      c.height,
      menu,
      play,
      mode,
      this.revision,
      flat ? 0 : this.regionRevision,
    ].join(',');
    if (this.key === key) {
      // Reapplying even an unchanged canvas size clears its pixels. The
      // previous ray buffer is still valid, including for flat selection changes.
      this.blit(cam, size, center, play);
      return;
    }
    this.key = key;
    clearTimeout(this.timer);
    this.trace(cam, size, center, menu, play, mode, false);
    this.timer = window.setTimeout(() => {
      if (this.key === key) this.trace(cam, size, center, menu, play, mode, true);
    }, 115);
  }
  private blit(cam: WorldCamera, size: AtlasSize, center: [number, number], play: boolean) {
    const g = this.g,
      { width: w, height: h } = g.canvas;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = true;
    g.drawImage(this.buffer, 0, 0, w, h);
    // Keep the 1,536px regional texture at native quality even while panning.
    if (cam.projection === 'flat' && play && this.region) {
      const sy = northScale(cam, size),
        sx = sy * longitudeFactor(cam);
      const y = center[1] + (cam.focus[1] - 42) * sy;
      g.setTransform(w / size.width, 0, 0, h / size.height, 0, 0);
      for (let turn = -360; turn <= 360; turn += 360) {
        const x = center[0] + (turn - 56 - cam.focus[0]) * sx;
        if (x < size.width && x + 26 * sx > 0) g.drawImage(this.region, x, y, 26 * sx, 16 * sy);
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
    }
  }
  private trace(
    cam: WorldCamera,
    size: AtlasSize,
    center: [number, number],
    menu: boolean,
    play: boolean,
    mode: number,
    settled: boolean,
  ) {
    const [base, mask, lights, area] = this.slots;
    const ne = base.data,
      pol = mask.data,
      lit = lights.data,
      scenario = area.data;
    const canvas = this.g.canvas,
      flat = cam.projection === 'flat';
    const limit = settled ? (flat ? 700000 : 1550000) : menu ? 320000 : flat ? 90000 : 132000;
    const ratio = Math.min(1, Math.sqrt(limit / (canvas.width * canvas.height)));
    const w = Math.max(1, Math.round(canvas.width * ratio)),
      h = Math.max(1, Math.round(canvas.height * ratio));
    if (this.buffer.width !== w || this.buffer.height !== h) {
      this.buffer.width = w;
      this.buffer.height = h;
      this.frame = new ImageData(w, h);
    }
    const pixels = this.frame.data;
    const radius = globeRadius(cam, size),
      sy = northScale(cam, size),
      sx = sy * longitudeFactor(cam);
    const [lon, lat] = cam.focus,
      s = Math.sin(lat * RADIANS),
      c = Math.cos(lat * RADIANS);
    const dx = size.width / w,
      dy = size.height / h,
      ux = -0.66063,
      uy = 0.75071;
    let seed = 8731;
    for (let j = 0, k = 0; j < h; j++) {
      const offY = center[1] - (j + 0.5) * dy,
        y = offY / radius,
        yy = y * y;
      for (let i = 0; i < w; i++, k += 4) {
        const offX = (i + 0.5) * dx - center[0],
          x = offX / radius;
        const r2 = x * x + yy,
          dot = x * ux + y * uy;
        const sun = flat || dot <= 0 ? 0 : dot / Math.sqrt(Math.max(1e-8, r2));
        const s4 = fourth(sun),
          s16 = fourth(s4),
          dawn = fourth(s16);
        const rimR = 31 + 184 * dawn,
          rimG = 125 + 48 * dawn,
          rimB = 242 - 119 * dawn;
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const grain = (seed >>> 24) * 0.022 - 2.8;
        pixels[k + 3] = 255;
        if (!flat && r2 > 1) {
          const dist = Math.sqrt(r2) - 1;
          const halo =
            (0.42 * Math.exp(-68 * dist) + 0.16 * Math.exp(-16 * dist) + 0.048 * Math.exp(-4 * dist)) *
            (0.32 + 0.94 * sun);
          const flare = menu
            ? 4.59 / (0.012 + 4 * (square(x - ux) + square(y - uy))) +
              33 * Math.exp(-150 * Math.abs(y - uy) - 3 * Math.abs(x - ux))
            : 0;
          const star = seed > 4290000000 ? (seed & 127) * (settled ? 1 : 0.4) : 0;
          const dust =
            1 / (1 + 5 * dist) + (0.6 * fourth(unit(1 - Math.abs(0.8 * y - 0.4 * x - 0.72))) * (seed & 255)) / 255;
          const noise = star + grain * 0.42;
          pixels[k] = 3 + 4 * dust + halo * rimR + flare + noise;
          pixels[k + 1] = 6 + 9 * dust + halo * rimG + 0.68 * flare + noise;
          pixels[k + 2] = 12 + 14 * dust + halo * rimB + 0.37 * flare + noise;
          continue;
        }
        const z = flat ? 1 : Math.sqrt(1 - r2);
        let longitude = lon + (flat ? offX / sx : Math.atan2(x, z * c - y * s) / RADIANS);
        longitude -= 360 * Math.floor((longitude + 180) / 360);
        const latitude = lat + (flat ? offY / sy : 0);
        const v = flat
          ? unit((90 - latitude) / 180)
          : 0.5 - Math.asin(Math.max(-1, Math.min(1, y * c + z * s))) / Math.PI;
        const u = (longitude + 180) / 360;
        const row = Math.min(0.99999999, v);
        const p = 4 * (((row * mask.height) | 0) * mask.width + ((u * mask.width) | 0));
        const t = 4 * (((row * base.height) | 0) * base.width + ((u * base.width) | 0));
        const land = flat && mode !== 8 ? 0 : pol[p + 3] / 255;
        const level = flat && mode !== 8 ? 0.4 : unit((ne[t + 2] - 150) * 0.0117647);
        let red = 7 + 9 * level,
          green = 24 + 32 * level,
          blue = 41 + 41 * level;
        const edge = smooth((pol[p] - 232) / 23);
        let a = unit(ne[t] * 0.005647 - 0.3652) * 217;
        let b = unit(ne[t + 1] * 0.005647 - 0.3652) * 245;
        let d = unit(ne[t + 2] * 0.005647 - 0.3652) * 245;
        if (menu) {
          const day = smooth((dot - z * 0.49 + 0.28) / 0.88);
          const l = 4 * (((row * lights.height) | 0) * lights.width + ((u * lights.width) | 0));
          const night = 1 - day;
          a = (a * 0.07 + 3 + lit[l] * 1.7) * night + a * 0.66 * day + 56 * edge;
          b = (b * 0.12 + 6 + lit[l + 1] * 1.18) * night + b * 0.53 * day + 51 * edge;
          d = (d * 0.17 + 12 + lit[l + 2] * 0.74) * night + d * 0.39 * day + 43 * edge;
          red = 0.27 * red + 14 * day;
          green = 0.46 * green + 27 * day;
          blue = 0.6 * blue + 38 * day;
        } else if (mode !== 8) {
          if (mode === 0) {
            const f = 0.7 * (0.33 + b * 0.002902);
            a = a * 0.3 + pol[p] * f;
            b = b * 0.3 + pol[p + 1] * f;
            d = d * 0.3 + pol[p + 2] * f;
          } else {
            a = 39 + 0.406 * a;
            b = 55 + 0.406 * b;
            d = 67 + 0.406 * d;
          }
          a += 110 * edge;
          b += 122 * edge;
          d += 130 * edge;
        }
        const shade = flat || menu ? 1 : 0.6 + 0.35 * z + 0.12 * sun;
        red = (red + (a - red) * land) * shade;
        green = (green + (b - green) * land) * shade;
        blue = (blue + (d - blue) * land) * shade;
        if (!menu && land < 1) {
          const xGrid = longitude / 15,
            yGrid = v * 12;
          const near = Math.min(Math.abs(xGrid - Math.round(xGrid)), Math.abs(yGrid - Math.round(yGrid)));
          const grid = 8.67 * (1 - smooth(near * 250)) * (1 - land);
          red += grid;
          green += grid;
          blue += grid;
        }
        if (!flat && play && longitude > -56 && longitude < -30 && v > 48 / 180 && v < 64 / 180) {
          const q =
            4 *
            (((((v * 180 - 48) * area.height) / 16) | 0) * area.width +
              ((((longitude + 56) * area.width) / 26) | 0));
          const mix = scenario[q + 3] / 255;
          red += (scenario[q] - red) * mix;
          green += (scenario[q + 1] - green) * mix;
          blue += (scenario[q + 2] - blue) * mix;
        }
        if (!flat) {
          const limb = fourth(1 - z);
          const glow = (limb * 0.49 + fourth(limb) * 0.71) * (0.33 + sun);
          red += rimR * glow;
          green += rimG * glow;
          blue += rimB * glow;
          if (menu && dot > 0) {
            const dawnLight = 168 * fourth(fourth(dot)),
              hot = 255 * dawn * dawn * dawn * limb * square(1 - z);
            red += dawnLight + hot;
            green += dawnLight * 0.55 + hot * 0.79;
            blue += dawnLight * 0.18 + hot * 0.49;
          }
        }
        pixels[k] = red + grain;
        pixels[k + 1] = green + grain;
        pixels[k + 2] = blue + grain;
      }
    }
    this.buffer.getContext('2d')!.putImageData(this.frame, 0, 0);
    this.blit(cam, size, center, play);
  }
  dispose() {
    clearTimeout(this.timer);
    this.key = '';
    this.region = undefined;
    this.slots = [];
    this.frame = empty;
    this.buffer.width = this.buffer.height = 1;
  }
}
