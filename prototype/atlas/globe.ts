import { greatCircle } from './measure';
import { Software } from './software';
import {
  initialWorldCamera,
  dragWorldCamera,
  moveWorldCamera,
  positionWorldCamera,
  projectWorld,
  unprojectWorld,
  northScale,
  longitudeFactor,
  resizeWorldCamera,
  type WorldCamera,
  wrapLongitude,
} from '../../src/geography/worldCamera';
import type { GeographicPosition as Point } from '../../src/geography/types';
import type { AtlasPoint, AtlasSize } from '../../src/geography/atlas';
import {
  countries,
  contains,
  detailed,
  districts,
  fiction,
  outlines,
  overview,
  worldTexture,
  type Country,
  type District,
} from './cartography';
import { mosaic, photo, night, Sphere, surface } from './earth';
import { island, terrain } from './island';
import type { Area } from './layers';

type Unit = { id: string; regionId: string; name: string; target?: string };
export type Quality = 'low' | 'medium' | 'high';
export type View = {
  page: 'home' | 'setup' | 'play';
  mode: number;
  quality: Quality;
  inset: number;
  labels: boolean;
  areas: Area[];
  selected: string[];
  watch: string[];
  units: Unit[];
  unitIds: string[];
  country?: Country;
  district?: District;
  measure: Point[] | null;
  onMeasure: (points: Point[]) => void;
  routes: [string, string][];
  linked: boolean;
  demo: boolean;
  onClick: (id: string, multi: boolean, kind: 'area' | 'unit' | 'country' | 'district') => void;
  onAtlas: (c: Country[]) => void;
  onDistricts: (d: District[]) => void;
  onStatus: (msg: string) => void;
};
type Hit = {
  x: number;
  y: number;
  w: number;
  h: number;
  id: string;
  kind: 'area' | 'unit' | 'country' | 'district';
  name: string;
};
const centerOf = (size: AtlasSize) => ({ x: size.width / 2, y: size.height / 2 });
const at = (id: string) => island.find((r) => r.id === id)!.center;
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export class Globe {
  private cam = initialWorldCamera();
  private saved?: WorldCamera;
  private travel = new Map<string, { from: string; start: number }>();
  private size = { width: 1, height: 1 };
  private view: View;
  private frame = 0;
  private glyphs: CanvasRenderingContext2D;
  private gpu?: Sphere | Software;
  private tracks: Hit[] = [];
  private offset: Point = [0, 0];
  private base?: HTMLImageElement | HTMLCanvasElement;
  private mask?: HTMLCanvasElement;
  private scenario?: HTMLCanvasElement;
  private light?: HTMLCanvasElement;
  private countries: Country[] = [];
  private paths = new Map<string, Path2D>();
  private admin: District[] = [];
  private detail = '';
  private regions = new Map<string, District[]>();
  private last = '';
  private input = new AbortController();
  private tip: HTMLElement;
  private movement?: { from: WorldCamera; to: WorldCamera; start: number; duration: number };
  private dots?: { x: number; y: number; id: number; drag: boolean };
  private epoch = 0;
  private scaled = false;
  private targetRatio = 1;
  private resized = 0;
  private invalid = true;
  private baseKey = '';

  constructor(
    private canvas: HTMLCanvasElement,
    private overlay: HTMLCanvasElement,
    private info: HTMLElement,
    tip: HTMLElement,
    view: View,
  ) {
    this.view = view;
    this.tip = tip;
    this.glyphs = overlay.getContext('2d', { willReadFrequently: true })!;
    this.initGL();
    const opts = { signal: this.input.signal };
    canvas.addEventListener(
      'webglcontextlost',
      (e) => {
        e.preventDefault();
        this.view.onStatus('Rendu interrompu. Restauration en cours…');
      },
      opts,
    );
    canvas.addEventListener(
      'webglcontextrestored',
      () => {
        this.initGL();
        this.invalid = true;
        this.request();
        this.view.onStatus('Globe restauré');
      },
      opts,
    );
    window.addEventListener('resize', () => this.resize(), opts);
    this.resize();
    this.events();
    this.load().catch(() => this.view.onStatus('Atlas incomplet. Rechargez la page pour réessayer.'));
  }
  private initGL() {
    const gl = this.canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false });
    if (!gl) {
      this.gpu = new Software(this.canvas.getContext('2d', { alpha: false })!);
      this.canvas.dataset.renderer = 'software';
      return;
    }
    this.gpu = new Sphere(gl);
    this.canvas.dataset.renderer = 'webgl2';
    [this.base, this.mask, this.light, this.scenario].forEach((img, i) => {
      if (img) this.gpu!.put(i, img);
    });
  }
  private async load() {
    const base = photo('./atlas/physical-v1/world.webp');
    const data = countries();
    this.base = await base;
    this.gpu?.put(0, this.base);
    this.invalid = true;
    this.request();
    const a = await data;
    this.countries = a.records;
    this.paths = a.paths;
    this.view.onAtlas(this.countries);
    this.mask = worldTexture(this.countries, this.paths, 2048);
    this.gpu?.put(1, this.mask);
    this.invalid = true;
    this.request();
    this.light = night();
    this.gpu?.put(2, this.light);
    this.invalid = true;
    this.request();
    const next = await Promise.all([overview(), mosaic(this.gpu instanceof Sphere ? 2 : 1)]);
    if (this.input.signal.aborted) return;
    this.paths = next[0];
    this.base = next[1];
    this.gpu?.put(0, this.base);
    this.mask = worldTexture(this.countries, this.paths, 4096);
    this.gpu?.put(1, this.mask);
    this.invalid = true;
    this.request();
    if ('requestIdleCallback' in window)
      window.requestIdleCallback(
        () => {
          if (!this.input.signal.aborted) terrain();
        },
        { timeout: 2500 },
      );
  }
  private resize() {
    this.size = { width: window.innerWidth, height: window.innerHeight };
    const { width: w, height: h } = this.size,
      d = Math.min(devicePixelRatio, 2);
    const ratio = this.view.quality === 'low' ? 0.62 : this.view.quality === 'high' ? d : Math.min(d, 1);
    this.targetRatio = ratio;
    this.scaled = false;
    this.canvas.width = Math.round(w * ratio);
    this.canvas.height = Math.round(h * ratio);
    this.invalid = true;
    this.overlay.width = Math.round(w * d);
    this.overlay.height = Math.round(h * d);
    this.glyphs.setTransform(d, 0, 0, d, 0, 0);
    this.cam = resizeWorldCamera(this.cam, this.size);
    this.request();
  }
  private homeView(): WorldCamera {
    const mobile = this.size.width < 700;
    return {
      ...initialWorldCamera(this.cam.flatOnly),
      zoom: this.cam.flatOnly ? 1 : mobile ? 1.38 : Math.min(1.86, (this.size.width / this.size.height) * 0.99),
      focus: [14, 30],
    };
  }
  private get inset() {
    return this.size.width < 760 ? 0 : Math.min(this.size.width * 0.47, this.view.inset);
  }
  private get scale() {
    return Math.min(
      7.45,
      Math.max(
        3,
        Math.min(((this.size.width - this.inset - 78) / this.size.height) * 5.98, 7.66 - 650 / this.size.height),
      ),
    );
  }
  set(view: View) {
    const was = this.view;
    this.view = view;
    if (!view.demo && !was.demo && view.page === 'play' && was.page === 'play' && !reduce()) {
      for (const u of view.units) {
        const old = was.units.find((a) => a.id === u.id);
        if (old && old.regionId !== u.regionId)
          this.travel.set(u.id, { from: old.regionId, start: performance.now() });
      }
    } else this.travel.clear();
    if (view.quality !== was.quality) this.resize();
    if (view.page !== was.page) {
      this.movement = undefined;
      if (was.page === 'play') this.saved = this.cam;
      if (view.page === 'setup')
        this.cam = {
          ...initialWorldCamera(this.cam.flatOnly),
          focus: [12, 25],
          zoom: this.cam.flatOnly ? 1 : 1.02,
        };
      if (view.page === 'play') {
        if (was.page === 'home' && this.saved) this.cam = this.saved;
        else this.fly([-43, 34], this.scale, 550);
      }
      this.tip.hidden = true;
    }
    if (view.page === 'play') {
      const key = JSON.stringify([view.mode, view.areas.map((a) => a.color), view.selected, view.watch]);
      if (key !== this.last) {
        this.last = key;
        this.scenario = fiction(view.areas, view.mode, view.selected, view.watch);
        this.gpu?.put(3, this.scenario);
      }
    }
    this.request();
  }
  fly(focus: Point, zoom: number, duration = 390) {
    const to = positionWorldCamera(this.cam, this.size, focus, this.cam.flatOnly ? zoom * 2 : zoom);
    this.movement = { from: this.cam, to, start: performance.now(), duration: reduce() ? 1 : duration };
    this.tip.hidden = true;
    this.request();
  }
  locate(id?: string) {
    this.fly(id ? at(id) : [-43, 34], id ? Math.max(this.scale, 10) : this.scale);
  }
  world() {
    this.fly([12, 25], 1, 460);
  }
  zoom(ratio: number, point?: AtlasPoint) {
    this.movement = undefined;
    const anchor = point || centerOf(this.size);
    this.moving();
    this.cam = moveWorldCamera(this.cam, this.size, anchor, anchor, this.cam.zoom * ratio);
    this.request();
  }
  pan(x: number, y: number) {
    this.movement = undefined;
    this.cam = dragWorldCamera(this.cam, this.size, { x: 0, y: 0 }, { x, y });
    this.request();
  }
  private moving() {
    if (!(this.gpu instanceof Sphere)) return;
    if (!this.scaled) {
      this.scaled = true;
      const r = Math.min(
        this.targetRatio,
        (this.view.quality === 'high' ? 1300 : this.view.quality === 'low' ? 650 : 910) / this.size.width,
      );
      this.canvas.width = Math.round(this.size.width * r);
      this.canvas.height = Math.round(this.size.height * r);
      this.invalid = true;
    }
    clearTimeout(this.resized);
    this.resized = window.setTimeout(() => {
      if (!this.dots?.drag) this.finishMotion();
    }, 170);
  }
  private finishMotion() {
    if (!this.scaled) return;
    clearTimeout(this.resized);
    this.scaled = false;
    this.canvas.width = Math.round(this.size.width * this.targetRatio);
    this.canvas.height = Math.round(this.size.height * this.targetRatio);
    this.invalid = true;
    this.request();
  }
  private request = () => {
    if (!this.frame && !this.input.signal.aborted) this.frame = requestAnimationFrame(this.paint);
  };
  private paint = (time: number) => {
    this.frame = 0;
    const v = this.view,
      menu = v.page === 'home';
    const { width: w, height: h } = this.size;
    if (this.movement) {
      const { from, to, start, duration } = this.movement;
      const t = Math.max(0, Math.min(1, (time - start) / duration)),
        f = t * t * (3 - 2 * t);
      if (t < 1) this.moving();
      this.cam = positionWorldCamera(
        this.cam,
        this.size,
        [from.focus[0] + wrapLongitude(to.focus[0] - from.focus[0]) * f, from.focus[1] * (1 - f) + to.focus[1] * f],
        from.zoom * (to.zoom / from.zoom) ** f,
      );
      if (t < 1) this.request();
      else this.movement = undefined;
    }
    const cam = menu ? this.homeView() : this.cam;
    const center: Point =
      menu && !cam.flatOnly
        ? w < 700
          ? [w * 0.58, h * 0.26]
          : [w * 0.89, h * 0.7]
        : [w / 2 + this.inset * 0.48, h / 2 + 5];
    this.offset = [center[0] - w / 2, center[1] - h / 2];
    const baseKey = [
      v.page,
      cam.focus[0],
      cam.focus[1],
      cam.zoom,
      cam.projection,
      ...center,
      v.mode,
      this.last,
    ].join('|');
    if (this.invalid || this.baseKey !== baseKey) {
      this.baseKey = baseKey;
      this.invalid = false;
      this.gpu?.draw(cam, this.size, center, menu, v.page === 'play', v.mode);
    }

    this.glyphs.clearRect(0, 0, w, h);
    this.tracks = [];
    if (menu) return;
    const [lon, lat] = cam.focus;
    this.info.textContent = [
      Math.abs(lat).toFixed(1) + '° ' + (lat >= 0 ? 'N' : 'S'),
      Math.abs(lon).toFixed(1) + '° ' + (lon >= 0 ? 'E' : 'O'),
      '×' + cam.zoom.toFixed(1),
      cam.projection === 'globe' ? '3D' : '2D',
    ].join('   ·   ');
    Object.assign(this.canvas.dataset, {
      mode: v.mode,
      zoom: cam.zoom.toFixed(4),
      lon: lon.toFixed(4),
      lat: lat.toFixed(4),
    });
    this.earthLabels();
    if (v.page === 'play') this.islandLabels();
    if (v.measure) this.ruler(v.measure);
  };
  private ruler(points: Point[]) {
    const c = this.glyphs;
    c.save();
    if (points.length === 2) {
      c.lineWidth = 2;
      c.strokeStyle = '#ffdc8a';
      c.setLineDash([6, 3]);
      c.beginPath();
      let prev: AtlasPoint | null = null;
      for (const ll of greatCircle(points[0], points[1]).path) {
        const p = this.project(ll);
        if (p) {
          if (!prev || Math.abs(p.x - prev.x) > this.size.width * 0.5) c.moveTo(p.x, p.y);
          else c.lineTo(p.x, p.y);
        }
        prev = p;
      }
      c.stroke();
      c.setLineDash([]);
    }
    points.forEach((point, i) => {
      const p = this.project(point);
      if (!p) return;
      c.lineWidth = 2;
      c.strokeStyle = '#ffdc8a';
      c.fillStyle = '#192334';
      c.beginPath();
      c.arc(p.x, p.y, 6, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      this.label(point, i ? 'B' : 'A', 15, '#ffe2a5', 700, -19, 0, false);
    });
    c.restore();
  }
  private project(p: Point) {
    const a = projectWorld(this.cam, this.size, p);
    return a ? { x: a.x + this.offset[0], y: a.y + this.offset[1] } : null;
  }
  private label(
    point: Point,
    text: string,
    size: number,
    color = '#f2f0e2',
    weight = 600,
    dy = 0,
    space = 0,
    avoid = true,
  ) {
    const p = this.project(point);
    if (!p) return;
    const { x } = p,
      y = p.y + dy,
      c = this.glyphs;
    if (x < 0 || y < 0 || x > this.size.width || y > this.size.height) return;
    c.font = weight + ' ' + size + 'px system-ui';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.letterSpacing = space + 'px';
    const w = c.measureText(text).width + 14,
      h = size + 9;
    if (avoid && this.tracks.some((b) => Math.abs(x - b.x) < (w + b.w) / 2 && Math.abs(y - b.y) < (h + b.h) / 2))
      return;
    c.lineWidth = 3.3;
    c.lineJoin = 'round';
    c.strokeStyle = '#07111d85';
    c.strokeText(text, x, y);
    c.fillStyle = color;
    c.fillText(text, x, y);
    c.letterSpacing = '0px';
    return { x, y, w, h };
  }
  private earthLabels() {
    const view = this.view,
      cam = this.cam,
      z = cam.zoom,
      ctx = this.glyphs;
    const code = view.country?.code ?? '';
    if (code !== this.detail) {
      this.detail = code;
      this.admin = [];
      const epoch = ++this.epoch;
      if (detailed.includes(code)) {
        (this.regions.has(code) ? Promise.resolve(this.regions.get(code)!) : districts(code))
          .then((rows) => {
            this.regions.set(code, rows);
            if (this.epoch === epoch) {
              this.admin = rows;
              this.view.onDistricts(rows);
              this.request();
            }
          })
          .catch(() => this.view.onStatus('Découpage administratif inaccessible.'));
      }
    }
    if (cam.projection === 'flat') {
      const sy = northScale(cam, this.size),
        sx = sy * longitudeFactor(cam);
      ctx.save();
      ctx.translate(this.size.width / 2 + this.offset[0], this.size.height / 2 + this.offset[1]);
      ctx.scale(sx, -sy);
      ctx.translate(-cam.focus[0], -cam.focus[1]);
      ctx.lineWidth = 1.1 / sx;
      for (const c of this.countries) {
        const [w, s, e, n] = c.bounds;
        const dy = (this.size.height / sy) * 0.53,
          dx = (this.size.width / sx) * 0.78;
        if (cam.focus[0] + dx < w || cam.focus[0] - dx > e || cam.focus[1] - dy > n || cam.focus[1] + dy < s)
          continue;
        const path = this.paths.get(c.id);
        if (!path) continue;
        if (this.view.mode !== 8) {
          ctx.globalAlpha = 0.8;
          ctx.fillStyle = this.view.mode === 0 ? c.color : '#566c71';
          ctx.fill(path, 'evenodd');
          ctx.globalAlpha = 1;
        }
        ctx.strokeStyle = '#eff9f8c5';
        if (view.mode !== 8) ctx.stroke(path);
        if (code === c.code) {
          ctx.strokeStyle = '#ffda8a';
          ctx.lineWidth = 2 / sx;
          ctx.stroke(path);
          ctx.lineWidth = 1.1 / sx;
        }
      }
      for (const d of this.admin) {
        ctx.strokeStyle = '#f8efd3a8';
        ctx.stroke(d.path);
        if (d.id === view.district?.id) {
          ctx.fillStyle = '#ebad4f99';
          ctx.fill(d.path, 'evenodd');
          ctx.strokeStyle = '#ffda8a';
          ctx.stroke(d.path);
        }
      }
      ctx.restore();
      if (view.labels && z >= 12)
        for (const d of this.admin) {
          const b = this.label(d.label, d.name, 12, d.id === view.district?.id ? '#ffe9ac' : '#f3efe6', 570);
          if (b) this.tracks.push({ ...b, id: d.id, name: d.name, kind: 'district' });
        }
    }
    if (!view.labels) return;
    for (const c of this.countries) {
      if ((c.area * z * z < 98 && c.code !== code) || (this.admin.length && z > 8 && c.code === code)) continue;
      const b = this.label(
        c.label,
        c.name.toLocaleUpperCase('fr'),
        c.area * z * z > 1200 ? 14 : 12,
        c.code === code ? '#ffdc90' : '#edf1ee',
        650,
        0,
        1.1,
      );
      if (b) this.tracks.push({ ...b, kind: 'country', id: c.id, name: c.name });
    }
  }
  private islandLabels() {
    const { areas, mode, labels, units, unitIds, routes, linked, watch, selected } = this.view;
    const c = this.glyphs,
      z = this.cam.zoom;
    if (z < 3.6) {
      const pos = this.project([-43, 34]);
      if (!pos) return;
      const { x, y } = pos;
      c.beginPath();
      c.arc(x, y, 7, 0, 2 * Math.PI);
      c.fillStyle = '#efbf69';
      c.fill();
      c.strokeStyle = '#151f28';
      c.stroke();
      this.label([-43, 34], 'ÎLE FICTIVE', 13, '#ffe2a5', 700, 21, 1);
      this.tracks.push({ x, y, w: 102, h: 60, id: 'island', kind: 'area', name: 'Recentrer la campagne' });
      return;
    }
    const arc = (a: string, b: string, color: string, width: number, dash: number[]) => {
      const from = this.project(at(a)),
        to = this.project(at(b));
      if (!from || !to) return;
      c.save();
      c.lineWidth = width;
      c.setLineDash(dash);
      c.strokeStyle = color;
      c.beginPath();
      c.moveTo(from.x, from.y);
      const lineOffset = width > 2 ? -44 : 0;
      c.beginPath();
      c.moveTo(from.x, from.y + lineOffset);
      c.quadraticCurveTo((from.x + to.x) / 2, (from.y + to.y) / 2 - 52 + lineOffset, to.x, to.y + lineOffset);
      c.stroke();
      if (width > 2) {
        c.translate(to.x, to.y + lineOffset);
        c.rotate(Math.atan2(to.y - from.y + 104, to.x - from.x));
        c.fillStyle = color;
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(-13, -6);
        c.lineTo(-13, 6);
        c.closePath();
        c.fill();
      }
      c.restore();
    };
    if (linked) for (const [a, b] of routes) arc(a, b, '#f3d9a6c4', 2, [5, 6]);
    for (const u of units) if (u.target) arc(u.regionId, u.target, '#ffe9a8', 3, [9, 5]);
    for (const a of areas) {
      const point = at(a.id),
        p = this.project(point);
      if (!p) continue;
      const { x, y } = p;
      if (labels) {
        const text = (watch.includes(a.id) ? '◆ ' : '') + a.name;
        const b = this.label(
          point,
          text,
          z < 5 ? 12 : Math.min(19, 13 + z * 0.55),
          selected.includes(a.id) ? '#ffe1a3' : '#fffdf4',
          680,
          -8,
          0.1,
        );
        if (b) {
          if (a.text) this.label(point, a.text, 13, '#fef5dd', 560, 13, 0.4, false);
          this.tracks.push({ ...b, h: 53, kind: 'area', id: a.id, name: a.name });
        }
      }
      if (a.crisis && (mode === 6 || mode === 7) && !units.some((u) => u.regionId === a.id)) {
        c.beginPath();
        c.arc(x, y - 38, 10, 0, Math.PI * 2);
        c.fillStyle = '#a0402d';
        c.fill();
        this.label(point, '!', 15, '#fff', 700, -38, 0, false);
      }
      const here = units.filter((u) => u.regionId === a.id);
      here.forEach((unit, i) => {
        let cx = x + (i - (here.length - 1) / 2) * 44,
          cy = y - 44;
        const chosen = unitIds.includes(unit.id);
        const move = this.travel.get(unit.id);
        if (move) {
          const u = Math.min(1, (performance.now() - move.start) / 640);
          const prev = this.project(at(move.from));
          if (u < 1 && prev) {
            cx += (prev.x - x) * (1 - u);
            cy += (prev.y - y) * (1 - u) - 100 * u * (1 - u);
            this.request();
          } else this.travel.delete(unit.id);
        }
        c.beginPath();
        c.roundRect(cx - 19, cy - 13, 38, 26, 4);
        c.fillStyle = chosen ? '#f0cd89' : '#132433';
        c.fill();
        c.strokeStyle = chosen ? '#fff5cd' : '#cededc';
        c.lineWidth = 1.6;
        c.stroke();
        c.fillStyle = chosen ? '#0c1a28' : '#f1e9d8';
        c.font = 'bold 14px system-ui';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('⚑ ' + (unit.id.startsWith('demo-') ? unit.id.slice(-2) : '1'), cx, cy);
        this.tracks.unshift({ x: cx, y: cy, w: 40, h: 28, kind: 'unit', id: unit.id, name: unit.name });
      });
      if (mode === 5 && z > 5) {
        c.fillStyle = '#f9d99e';
        c.beginPath();
        c.arc(x, y - 30, 4, 0, 6.29);
        c.fill();
      }
    }
  }
  private hit(x: number, y: number) {
    const h = this.tracks.find((b) => Math.abs(x - b.x) <= b.w / 2 && Math.abs(y - b.y) <= b.h / 2);
    if (h) return h;
    const ll = unprojectWorld(this.cam, this.size, { x: x - this.offset[0], y: y - this.offset[1] });
    if (!ll) return;
    if (this.view.page === 'play' && ll[0] > -56 && ll[0] < -30 && ll[1] > 26 && ll[1] < 42)
      for (const a of this.view.areas)
        if (contains(outlines.get(a.id)!, ll)) return { id: a.id, name: a.name, kind: 'area' as const };
    if (this.cam.projection === 'flat')
      for (const d of this.admin)
        if (contains(d.path, ll)) return { id: d.id, name: d.name, kind: 'district' as const };
    for (const country of this.countries) {
      const [w, s, e, n] = country.bounds;
      if (ll[0] < w || ll[0] > e || ll[1] < s || ll[1] > n) continue;
      const path = this.paths.get(country.id);
      if (path && contains(path, ll)) return { id: country.id, name: country.name, kind: 'country' as const };
    }
  }
  private events() {
    const c = this.canvas,
      opts = { signal: this.input.signal },
      tip = this.tip;
    c.addEventListener(
      'wheel',
      (e) => {
        if (this.view.page === 'home' || e.ctrlKey) return;
        e.preventDefault();
        tip.hidden = true;
        this.zoom(Math.exp(-Math.max(-290, Math.min(290, e.deltaY * (e.deltaMode === 1 ? 20 : 1))) * 0.0019), {
          x: e.clientX - this.offset[0],
          y: e.clientY - this.offset[1],
        });
      },
      { ...opts, passive: false },
    );
    c.addEventListener(
      'pointerdown',
      (e) => {
        if (this.view.page === 'home' || this.dots || e.button !== 0) return;
        tip.hidden = true;
        c.setPointerCapture(e.pointerId);
        this.dots = { x: e.clientX, y: e.clientY, id: e.pointerId, drag: false };
      },
      opts,
    );
    c.addEventListener(
      'pointermove',
      (e) => {
        if (this.view.page === 'home') return;
        const a = this.dots,
          x = e.clientX,
          y = e.clientY;
        if (a && a.id === e.pointerId) {
          if (!a.drag && Math.hypot(a.x - x, a.y - y) < 3) return;
          this.moving();
          this.pan(x - a.x, y - a.y);
          a.x = x;
          a.y = y;
          a.drag = true;
          c.style.cursor = 'grabbing';
          return;
        }
        if (this.view.measure) {
          tip.hidden = true;
          c.style.cursor = 'crosshair';
          return;
        }
        const h = this.hit(x, y);
        tip.hidden = !h;
        c.style.cursor = h ? 'pointer' : 'grab';
        if (h) {
          const entry = h.kind === 'area' ? this.view.areas.find((r) => r.id === h.id) : null;
          tip.textContent = entry && entry.text ? entry.name + ' · ' + entry.text : h.name;
          tip.style.left = Math.min(x + 15, this.size.width - 205) + 'px';
          tip.style.top = Math.min(y + 19, this.size.height - 54) + 'px';
        }
      },
      opts,
    );
    c.addEventListener('pointerleave', () => (tip.hidden = true), opts);
    c.addEventListener(
      'pointercancel',
      () => {
        this.dots = undefined;
        this.finishMotion();
      },
      opts,
    );
    c.addEventListener(
      'pointerup',
      (e) => {
        if (this.dots?.id !== e.pointerId) return;
        const a = this.dots;
        this.dots = undefined;
        c.style.cursor = 'grab';
        if (a.drag) {
          this.finishMotion();
          return;
        }
        if (this.view.measure) {
          const ll = unprojectWorld(this.cam, this.size, {
            x: e.clientX - this.offset[0],
            y: e.clientY - this.offset[1],
          });
          if (ll) this.view.onMeasure(this.view.measure.length === 1 ? [this.view.measure[0], ll] : [ll]);
          return;
        }
        const h = this.hit(e.clientX, e.clientY);
        if (h?.id === 'island') this.locate();
        else if (h) this.view.onClick(h.id, e.shiftKey || e.ctrlKey || e.metaKey, h.kind);
      },
      opts,
    );
  }
  dispose() {
    this.input.abort();
    clearTimeout(this.resized);
    cancelAnimationFrame(this.frame);
    this.gpu?.dispose();
  }
}
