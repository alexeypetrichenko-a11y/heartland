import { memo, useEffect, useMemo, useState } from 'react';
import { intersectsGeography, projectGeography, projectPolygonParts } from '../geography/atlas';
import { createGeographyLoader } from '../geography/loadGeography';
import type { GeographicBounds, GeographicCountryId, GeographicRegionId, GeographicPosition } from '../geography/types';
import type { EuropeScenario } from '../game/europeScenario';
import type { GameState } from '../game/models';
import type { PlayerDrafts } from '../game/playerDrafts';
import { pendingFormations } from './strategicDrafts';
import { NationalFlag } from './NationalFlag';
import { campaignUnits, openingNumbers } from './formationSelection';
import { strategicOrderRoutes, type StrategicRoute } from '../game/strategicCommandView';
import { projectWorld, type WorldCamera } from '../geography/worldCamera';
import type { AtlasPoint, AtlasSize } from '../geography/atlas';

const bounds: GeographicBounds = [-13, 33, 47, 62];
const colors: Record<string, string> = {
  fra: '#577eb5', deu: '#84736c', gbr: '#996387', ita: '#427d68', pol: '#a76065', tur: '#a7824e',
};
type Part = ReturnType<typeof projectPolygonParts>[number];
export type ProvinceShape = { parts: Part[]; outline: string };

const point = (position: GeographicPosition) => {
  const { x, y } = projectGeography(position);
  return `${+x.toFixed(6)},${+y.toFixed(6)}`;
};

function addBoundary(edges: Map<string, string>, rings: GeographicPosition[][]) {
  for (const ring of rings) {
    let a = point(ring[0]);
    for (const position of ring.slice(1)) {
      const b = point(position);
      const key = a < b ? `${a}|${b}` : `${b}|${a}`;
      // A shared Admin-1 edge is internal to this game province.
      if (!edges.delete(key)) edges.set(key, `M${a}L${b}`);
      a = b;
    }
  }
}

const geography = createGeographyLoader({ appBaseUrl: import.meta.env.BASE_URL });
async function loadCountryMap(scenario: EuropeScenario, country: EuropeScenario['countries'][number]) {
  const id: GeographicCountryId = `ne:admin0:${country.iso3}`;
  const index = await geography.loadRegionIndex(id);
  if (!index) throw new Error(`No province geography for ${country.name}.`);
  const regions = scenario.provinces.filter(region => region.ownerId === country.id);
  const members = new Map(regions.flatMap(region => (region.naturalEarth.admin1 ?? []).map(member => [member, region.id] as const)));
  const assets = new Map(index.regions.filter(region => members.has(region.id) && region.geometryStatus === 'valid')
    .map(region => [region.geometry.path, region.geometry]));
  const shapes = new Map(regions.map(region => [region.id, { parts: [] as Part[], edges: new Map<string, string>() }]));
  for (const asset of assets.values()) {
    const chunk = await geography.loadRegionChunk(id, asset);
    for (const feature of chunk.features) {
      const province = members.get(feature.id as GeographicRegionId);
      if (!province) continue;
      const shape = shapes.get(province)!;
      const polygons = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
      projectPolygonParts(feature.geometry).forEach((part, index) => {
        if (!intersectsGeography(part.bbox, bounds)) return;
        shape.parts.push(part);
        addBoundary(shape.edges, polygons[index]);
      });
    }
  }
  for (const region of regions) {
    if (!shapes.get(region.id)?.parts.length) throw new Error(`No usable geography for ${region.name}.`);
  }
  return [...shapes].map(([id, { parts, edges }]): [string, ProvinceShape] => [id, { parts, outline: [...edges.values()].join('') }]);
}

// Cache only successful loads for this immutable scenario. Failure in one
// country's geographic chunks must never discard a neighbor's province pins.
const countryMaps = new WeakMap<EuropeScenario, Map<string, ReturnType<typeof loadCountryMap>>>();

export type Campaign = {
  scenario: EuropeScenario;
  state: GameState;
  drafts: PlayerDrafts;
  selectedUnits: readonly string[];
  toggleUnit: (id: string) => void;
  selectUnits: (ids: string[]) => void;
  clearSelection: () => void;
  locate: { id: string; unitId?: string } | null;
  matchKey: number;
  fixtures: boolean;
  markerStress: boolean;
};

export function useEuropeMap(scenario?: EuropeScenario) {
  const [map, setMap] = useState<{ regions: Map<string, ProvinceShape> }>();
  const [failures, setFailures] = useState<string[]>([]);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!scenario) { setMap(undefined); return; }
    let active = true;
    setFailures([]);
    let cache = countryMaps.get(scenario);
    if (!cache) { cache = new Map(); countryMaps.set(scenario, cache); }
    const requests = cache;
    const loaded = new Map<string, ProvinceShape>();
    for (const country of scenario.countries) {
      let request = requests.get(country.id);
      if (!request) {
        request = loadCountryMap(scenario, country).catch(error => {
          requests.delete(country.id);
          throw error;
        });
        requests.set(country.id, request);
      }
      void request.then(entries => {
        if (!active) return;
        for (const [id, shape] of entries) loaded.set(id, shape);
        setMap({ regions: new Map(loaded) });
      }, () => {
        if (active) setFailures(current => [...current, country.name]);
      });
    }
    return () => { active = false; };
  }, [scenario, attempt]);
  return { map, error: failures.length ? 'Province geography unavailable for ' + failures.join(', ') + '.' : '',
    retry: () => setAttempt(value => value + 1) };
}

const provincePins = new WeakMap<ProvinceShape, GeographicPosition>();
let anchorContext: CanvasRenderingContext2D | null = null;
export function provinceAnchor(shape: ProvinceShape): GeographicPosition {
  const cached = provincePins.get(shape);
  if (cached) return cached;
  // Use the largest part and choose a point inside it. This denotes a
  // province's presence, with no claim that a formation is stationed here.
  const area = ([w, s, e, n]: Part['bbox']) => (e - w) * (n - s);
  const part = shape.parts.reduce((main, entry) => area(entry.bbox) > area(main.bbox) ? entry : main);
  const [w, s, e, n] = part.bbox;
  const center: GeographicPosition = [(w + e) / 2, (s + n) / 2];
  if (!anchorContext) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    anchorContext = canvas.getContext('2d');
  }
  const context = anchorContext;
  if (!context) return center;
  const path = new Path2D(part.path);
  for (const radius of [0, .12, .25, .4]) for (let step = 0; step < 16; step++) {
    const angle = step / 16 * Math.PI * 2;
    const candidate: GeographicPosition = [center[0] + Math.cos(angle) * radius * (e - w), center[1] + Math.sin(angle) * radius * (n - s)];
    const point = projectGeography(candidate);
    if (context.isPointInPath(path, point.x, point.y, 'evenodd')) {
      provincePins.set(shape, candidate);
      return candidate;
    }
  }
  provincePins.set(shape, center);
  return center;
}

export const ProvincePaths = memo(function ProvincePaths({ shapes, state, selected, fills, terrain }: {
  shapes: Map<string, ProvinceShape>; state: GameState; selected: string; fills: boolean; terrain: boolean;
}) {
  return <>
    {state.regions.filter(region => shapes.has(region.id)).map(region => <path key={region.id}
      data-province={region.id} d={shapes.get(region.id)!.parts.map(part => part.path).join('')}
      fillOpacity={fills ? terrain ? .46 : .86 : selected === region.id ? .24 : 0} fill={selected === region.id ? '#e4b15e' : colors[region.ownerId] ?? '#435868'} fillRule="evenodd">
      <title>{region.name}</title>
    </path>)}
    <g aria-hidden="true" fill="none" stroke="#192c3b" strokeWidth=".85">
      {[...shapes].map(([id, shape]) => <path key={id} d={shape.outline} vectorEffect="non-scaling-stroke" />)}
    </g>
  </>;
});

// Long source names remain available in Details. Keep the map labels that fit
// at this scale and reserve space around province pins for numbered flags.
export function ProvinceLabels({ campaign, anchors, view, size }: {
  campaign: Campaign; anchors: Map<string, GeographicPosition>; view: WorldCamera; size: AtlasSize;
}) {
  const occupied: { x: number; y: number; halfWidth: number; halfHeight: number }[] = [];
  const pinRegions = useMemo(() => new Set(campaignUnits(campaign.state).map(unit => unit.regionId)), [campaign.state]);
  for (const id of pinRegions) {
    const anchor = id && anchors.get(id);
    const pin = anchor && projectWorld(view, size, anchor, 'flat');
    if (pin) occupied.push({ ...pin, halfWidth: 34, halfHeight: 27 });
  }
  const labels = [];
  for (const province of campaign.scenario.provinces) {
    const anchor = anchors.get(province.id);
    if (!anchor) continue;
    const point = projectWorld(view, size, anchor, 'flat')!;
    const text = province.name.split(' (')[0];
    const halfWidth = text.length * 3.7 + 4;
    const x = point.x, y = point.y + 38;
    if (x - halfWidth < 4 || x + halfWidth > size.width - 4 || y < 12 || y > size.height - 6 ||
      (x + halfWidth > size.width - 56 && y < 148)) continue;
    if (occupied.some(other => Math.abs(x - other.x) < halfWidth + other.halfWidth &&
      Math.abs(y - other.y) < 9 + other.halfHeight)) continue;
    occupied.push({ x, y, halfWidth, halfHeight: 9 });
    labels.push(<text key={province.id} x={x} y={y} textAnchor="middle">{text}</text>);
  }
  return <>{labels}</>;
}

type Unit = ReturnType<typeof campaignUnits>[number];

export function ProvinceDetails({ campaign, selected, onProvince, onCountry }: {
  campaign: Campaign; selected: string; onProvince: (id: string) => void; onCountry: (id: string) => void;
}) {
  const { scenario, state } = campaign;
  const province = scenario.provinces.find(region => region.id === selected);
  const region = state.regions.find(region => region.id === selected);
  const eligible = useMemo(() => campaignUnits(state).filter(unit => unit.regionId === selected && unit.status === 'available').map(unit => unit.id), [state, selected]);
  const owner = state.countries.find(country => country.id === region?.ownerId);
  const names = (ids: string[]) => ids.map(id => state.regions.find(region => region.id === id)?.name ?? id).join(', ') || 'None';
  return <section className="europe-map" aria-label="Europe 2023 provinces">
    <div className="europe-map-controls">
      <div><label htmlFor="europe-map-view">Map view</label><select id="europe-map-view" value="" onChange={event => onCountry(event.target.value)}>
        <option value="" disabled>Center on country</option>
        {scenario.countries.map(country => <option key={country.id} value={country.id}>{country.name}</option>)}
      </select></div>
      <div><label htmlFor="europe-province">Province</label><select id="europe-province" value={selected} onChange={event => onProvince(event.target.value)}>
        <option value="" disabled>Select a province</option>
        {scenario.countries.map(country => <optgroup key={country.id} label={country.name}>
          {scenario.provinces.filter(region => region.ownerId === country.id).map(region => <option key={region.id} value={region.id}>{region.name}</option>)}
        </optgroup>)}
      </select></div>
    </div>
    {province && <div className="region-summary" aria-live="polite">
      <h3>{province.name}</h3><p>Controlled by {owner?.name}</p>
      {eligible.length > 0 && <button type="button" onClick={() => campaign.selectUnits(eligible)}>Select available divisions ({eligible.length})</button>}
      <details><summary>Advanced information</summary><code>{province.id}</code><p>{province.naturalEarth.admin1?.join(', ')}</p></details>
      <details key={province.id}><summary>Province connections</summary>
        <dl className="data-list">
          <div><dt>Land borders</dt><dd>{names(province.landAdjacentRegionIds)}</dd></div>
          <div><dt>Maritime trade</dt><dd>{names(province.maritimeLinkedRegionIds)}</dd></div>
          <div><dt>Military movement links</dt><dd>{names(province.movementAdjacentRegionIds)}</dd></div>
        </dl>
      </details>
    </div>}
  </section>;
}

const orderStyle = {
  move: { symbol: '→', label: 'Pending move', dash: '7 4' },
  attack: { symbol: '×', label: 'Pending attack', dash: '2 4' },
  active: { symbol: '!', label: 'Active engagement', dash: '' },
  reinforce: { symbol: '+', label: 'Pending reinforcement', dash: '10 4 2 4' },
  retreat: { symbol: '↶', label: 'Completed retreat', dash: '4 5' },
  withdraw: { symbol: '⇤', label: 'Pending withdrawal', dash: '3 6' },
  defend: { symbol: '◇', label: 'Pending defence', dash: '3 3' },
  suspended: { symbol: 'Ⅱ', label: 'Suspended engagement', dash: '12 6' },
};
type Route = StrategicRoute;

function campaignRoutes(campaign: Campaign, units: Unit[]): Route[] {
  const { state, drafts } = campaign;
  const viewer = state.playerCountryId;
  if (!viewer) return [];
  const roster = new Map(units.map(unit => [unit.id, unit]));
  const routes: Route[] = state.strategicLand ? strategicOrderRoutes(state, viewer, pendingFormations(drafts, state.week).orders) : [];
  if (!state.strategicLand) {
    for (const { divisionId, countryId, order } of drafts.military) {
      if (countryId === viewer && roster.has(divisionId) && order.kind !== 'defend') {
        routes.push({ kind: order.kind, origin: roster.get(divisionId)?.regionId, destination: order.targetRegionId });
      }
    }
    for (const unit of units) {
      const order = state.divisions.find(division => division.id === unit.id)?.order;
      const destination = unit.destination ?? (order?.kind === 'attack' ? order.targetRegionId : undefined);
      if (destination && unit.regionId) routes.push({ kind: 'active', origin: unit.regionId, destination });
    }
  }
  if (campaign.fixtures) {
    const origin = units.find(unit => unit.regionId && state.regions.find(region => region.id === unit.regionId)?.adjacentRegionIds.length)?.regionId;
    const destination = state.regions.find(region => region.id === origin)?.adjacentRegionIds[0];
    if (origin && destination) routes.push({ kind: 'reinforce', origin, destination, fixture: true },
      { kind: 'retreat', origin: destination, destination: origin, fixture: true });
  }
  return [...new Map(routes.map(route => [JSON.stringify(route), route])).values()];
}

export function DivisionFlag({ country, number, count = 1 }: { country: string; number?: number; count?: number }) {
  return <span className="flag-counter"><NationalFlag country={country}/><b>{number}</b>
    {count > 1 && <small aria-label={count + ' grouped divisions'}>×{count}</small>}
  </span>;
}

// Keep short order routes legible even when the origin and destination fit under
// one formation counter. Only viewer-visible counters participate in placement.
function placeOrderBadge(start: AtlasPoint | null, end: AtlasPoint, size: AtlasSize,
  flags: readonly AtlasPoint[], badges: readonly AtlasPoint[]) {
  const dx = end.x - (start?.x ?? end.x), dy = end.y - (start?.y ?? end.y);
  const mid = { x: end.x - dx / 2, y: end.y - dy / 2 };
  const length = Math.hypot(dx, dy);
  const nx = length ? -dy / length : 0, ny = length ? dx / length : -1;
  for (const offset of [16, -16, 36, -36, 58, -58, 82, -82, 108, -108]) {
    const x = mid.x + nx * offset, y = mid.y + ny * offset;
    if (x < 19 || y < 19 || x > size.width - 19 || y > size.height - 19) continue;
    if (flags.some(flag => Math.abs(flag.x - x) < 48 && Math.abs(flag.y - y) < 40)) continue;
    if (badges.some(badge => Math.hypot(badge.x - x, badge.y - y) < 38)) continue;
    return { x, y };
  }
  return mid;
}

export function CampaignMarkers({ campaign, view, size, anchors, orders, locatedId, onInspect, onOpen }: {
  campaign: Campaign; view: WorldCamera; size: AtlasSize; anchors: Map<string, GeographicPosition>;
  orders: boolean; locatedId?: string; onInspect: (id: string) => void; onOpen: (ids: string[]) => void;
}) {
  const units = useMemo(() => campaignUnits(campaign.state), [campaign.state]);
  const numbers = useMemo(() => openingNumbers(campaign.scenario.fixture.divisions), [campaign.scenario]);
  const displayUnits = useMemo(() => campaign.markerStress && units.length
    ? Array.from({ length: 90 }, (_, index) => ({ ...units[index % units.length], id: `synthetic-${index}` }))
    : units, [campaign.markerStress, units]);
  const routes = useMemo(() => orders ? campaignRoutes(campaign, units) : [], [campaign, orders, units]);
  const at = (id?: string | null) => {
    const coordinate = id ? anchors.get(id) : undefined;
    return coordinate ? projectWorld(view, size, coordinate, 'flat') : null;
  };
  const ranks = new Map<string, number>();
  const groups: { x: number; y: number; ids: string[] }[] = [];
  const ordered = locatedId ? [...displayUnits].sort((a, b) => Number(b.id === locatedId) - Number(a.id === locatedId)) : displayUnits;
  const located = units.find(unit => unit.id === locatedId);
  for (const unit of ordered) {
    if (!unit.regionId) continue;
    const point = at(unit.regionId);
    if (!point || point.x < 0 || point.y < 0 || point.x > size.width || point.y > size.height) continue;
    // In close detail, typeset a compact formation strip around the shared province pin.
    if (view.zoom >= 24 && !campaign.markerStress) {
      const index = ranks.get(unit.regionId) ?? 0;
      ranks.set(unit.regionId, index + 1);
      const count = units.filter(entry => entry.regionId === unit.regionId).length;
      if (located && unit.regionId === located.regionId) {
        // Reserve the province pin for the formation the player asked to locate.
        if (unit.id !== locatedId) {
          const slot = index - 1;
          point.x += ((slot % 2) * 2 - 1) * Math.ceil(index / 2) * 66;
        }
      } else {
        point.x += (index % 3 - (Math.min(count, 3) - 1) / 2) * 66;
        point.y += (Math.floor(index / 3) - (Math.ceil(count / 3) - 1) / 2) * 56;
      }
      point.x = Math.max(32, Math.min(size.width - 32, point.x));
      point.y = Math.max(28, Math.min(size.height - 28, point.y));
    }
    point.x = Math.max(32, Math.min(size.width - 32, point.x));
    point.y = Math.max(28, Math.min(size.height - 28, point.y));
    const near = groups.find(group => Math.abs(group.x - point.x) < 65 && Math.abs(group.y - point.y) < 55);
    if (near) {
      near.ids.push(unit.id);
    } else groups.push({ ...point, ids: [unit.id] });
  }
  const liveRoutes = routes.filter(route => !route.fixture);
  const examples = routes.filter(route => route.fixture);
  const regionName = (id?: string | null) => campaign.state.regions.find(region => region.id === id)?.name;
  const reportRoute = liveRoutes[0] ?? examples[0];
  const routeLanes = new Map<string, number>();
  const badges: AtlasPoint[] = [];
  return <>
    {orders && <div className="geo-order-feedback" role="status">
      <strong>{liveRoutes.length ? `${liveRoutes.length} order route${liveRoutes.length === 1 ? '' : 's'}` : 'No current orders'}</strong>
      {examples.length > 0 && <span> · {examples.length} review fixtures</span>}
      {reportRoute && <span className="geo-route-description">{orderStyle[reportRoute.kind].label} · {reportRoute.origin && regionName(reportRoute.origin) + ' → '}{regionName(reportRoute.destination)}</span>}
    </div>}
    {orders && <svg className="geo-orders" viewBox={`0 0 ${size.width} ${size.height}`} aria-hidden="true">
      {routes.map((route, i) => {
        const start = at(route.origin), end = at(route.destination);
        if (!end) return null;
        const style = orderStyle[route.kind];
        const dx = end.x - (start?.x ?? end.x), dy = end.y - (start?.y ?? end.y);
        const length = Math.hypot(dx, dy) || 1;
        if (campaign.state.strategicLand) {
          const badge = placeOrderBadge(start, end, size, groups, badges);
          badges.push(badge);
          // The curve passes through the badge. Its tangent there points from the
          // origin to the destination, so the arrow remains visible at country fit.
          const cx = 2 * badge.x - (end.x + (start?.x ?? end.x)) / 2;
          const cy = 2 * badge.y - (end.y + (start?.y ?? end.y)) / 2;
          return <g key={i} data-geo-order={route.kind}><title>{style.label} · {regionName(route.destination)}</title>
            {start && <path d={`M${start.x} ${start.y}Q${cx} ${cy} ${end.x} ${end.y}`} strokeDasharray={style.dash}/>}
            <g data-route-badge="" transform={`translate(${badge.x} ${badge.y})`}>
              <circle r="11" fill="#192c40" stroke="#fff5d5" strokeWidth="1.5"/>
              <text y="6" textAnchor="middle" style={{ fontSize: 18, strokeWidth: 1 }}>{style.symbol}</text>
              {start && length > 1 && <polygon data-route-direction="" points="11,-5 18,0 11,5"
                transform={`rotate(${Math.atan2(dy, dx) * 180 / Math.PI})`} fill="#fff5d5" stroke="#192c40"/>}
            </g>
          </g>;
        }
        const key = JSON.stringify([route.origin ?? null, route.destination]);
        const lane = routeLanes.get(key) ?? 0;
        routeLanes.set(key, lane + 1);
        // Opposing routes bend to their own left, separating their symbols.
        const bend = start ? Math.min(34, Math.max(18, length / 3)) + 25 * lane : 0;
        const midX = start ? end.x - dx / 2 - dy / length * bend : end.x + (lane % 2 ? 1 : -1) * Math.ceil(lane / 2) * 23;
        // A local order gets a badge beside the province flag. No line implies a
        // fallback or enemy approach that has not been observed.
        const midY = start ? end.y - dy / 2 + dx / length * bend : (end.y < 48 ? end.y + 44 : end.y - 30);
        return <g key={i} data-geo-order={route.kind} data-fixture={route.fixture || undefined}><title>{style.label} · {regionName(route.destination)}{route.fixture ? ' (fixture)' : ''}</title>
          {start && <path d={`M${start.x} ${start.y}Q${midX} ${midY} ${end.x} ${end.y}`} strokeDasharray={style.dash} />}
          <text x={midX} y={midY} textAnchor="middle">{style.symbol}</text>
        </g>;
      })}
    </svg>}
    <div className="geo-counters" data-marker-roster={displayUnits.length} data-marker-visible={groups.reduce((total, group) => total + group.ids.length, 0)}>
      {groups.map(group => {
        const representative = group.ids.find(id => locatedId === id)
          ?? group.ids.find(id => campaign.selectedUnits.includes(id)) ?? group.ids[0];
        const province = displayUnits.find(unit => unit.id === representative)!.regionId!;
        const number = campaign.markerStress ? Number(representative.slice(10)) + 1 : numbers.get(representative);
        return <button type="button" key={group.ids[0]} style={{ left: group.x, top: group.y }}
        data-representative={representative} data-members={group.ids.join(' ')} aria-pressed={group.ids.some(id => campaign.selectedUnits.includes(id))}
        aria-label={`Division ${number} · ${group.ids.length} ${group.ids.length === 1 ? 'division' : 'divisions'} near ${campaign.state.regions.find(region => region.id === province)?.name}`}
        data-geo-counter="" data-located={representative === locatedId || undefined} disabled={campaign.markerStress} onKeyDown={event => event.stopPropagation()}
        onClick={() => { onInspect(province); onOpen(group.ids); }}>
        {representative === locatedId && <span className="geo-located-name">Located · Division {number}</span>}
        <DivisionFlag country={campaign.state.playerCountryId!} number={number} count={group.ids.length}/></button>;
      })}
    </div>
  </>;
}

export function CampaignUnitList({ campaign, open, onProvince, onClose }: { campaign: Campaign; open: string[]; onProvince: (id: string) => void; onClose: () => void }) {
  const units = useMemo(() => campaignUnits(campaign.state), [campaign.state]);
  const numbers = useMemo(() => openingNumbers(campaign.scenario.fixture.divisions), [campaign.scenario]);
  if (!open.length) return null;
  return <div className="geo-counter-detail" aria-label="Formations in counter">
    <div className="formation-title"><h3>Formations</h3><button type="button" onClick={onClose}>Close formations</button></div>
    <ul>{units.filter(unit => open.includes(unit.id)).map(unit => <li key={unit.id}>
      <button type="button" data-unit={unit.id} aria-pressed={campaign.selectedUnits.includes(unit.id)} onClick={() => { campaign.toggleUnit(unit.id); if (unit.regionId) onProvince(unit.regionId); }}>
        <DivisionFlag country={campaign.state.playerCountryId!} number={numbers.get(unit.id)}/>
        <span><strong>Division {numbers.get(unit.id)}</strong><br/>{campaign.state.regions.find(region => region.id === unit.regionId)?.name} · {unit.strength.toLocaleString()} · {unit.status}</span>
        <span className="geo-pick-state">{campaign.selectedUnits.includes(unit.id) ? '✓ Selected' : 'Select'}</span>
      </button>
    </li>)}</ul>
    <details><summary>Formation identifiers</summary>{units.filter(unit => open.includes(unit.id)).map(unit => <p key={unit.id}><code>{unit.id}</code></p>)}</details>
  </div>;
}

export function OrdersKey({ fixtures }: { fixtures: boolean }) {
  return <p className="geo-orders-key">{Object.values(orderStyle).map(style => `${style.symbol} ${style.label}`).join(' · ')}
    {fixtures && ' · Reinforcement and retreat examples are review fixtures.'}</p>;
}
