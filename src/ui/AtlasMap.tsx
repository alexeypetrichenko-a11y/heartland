import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { ATLAS_MAX_ZOOM, intersectsGeography, type AtlasCatalog, type AtlasCountry, type AtlasPoint, type AtlasShape, type AtlasSize, type AtlasView } from '../geography/atlas';
import { regionName } from '../geography/atlasRegions';
import { borderStyle, countryDetailAmount, smoothDetail } from '../geography/borderRendering';
import { pickAtlasCountry, pickAtlasFeature, type ContainsAtlasPart } from '../geography/countrySelection';
import { centeredCountryCamera } from '../geography/regionFraming';
import { globeViewportBounds, positionWorldCamera, projectWorld, transitionZoom, worldLayout, type WorldCamera } from '../geography/worldCamera';
import type { GeographicBounds, GeographicCountryId, GeographicPosition, GeographicRegion, GeographicRegionId } from '../geography/types';
import { useAtlasCamera } from './useAtlasCamera';
import { useFlatMapSurface } from './useFlatMapSurface';
import { useAtlasData } from './useAtlasData';
import { useProjectionTransition } from './useProjectionTransition';
import { AtlasTerrain } from './AtlasTerrain';
import { AtlasGlobe } from './AtlasGlobe';
import { useGeographicFade } from './useGeographicFade';
import { AtlasPolitical, politicalLayers } from './AtlasPolitical';
import { readTerrainPreference, writeTerrainPreference } from './atlasPreferences';
import { AtlasCountryPanel, AtlasRegionPanel } from './AtlasCountryPanel';
import { AtlasRegions } from './AtlasRegions';
import { useAtlasRegions } from './useAtlasRegions';
import { CampaignMarkers, CampaignUnitList, OrdersKey, ProvinceDetails, ProvinceLabels, ProvincePaths, provinceAnchor, useEuropeMap, type Campaign } from './EuropeMap';
import { campaignUnits, selectedFormations } from './formationSelection';
import { EUROPE_MILITARY_NOTICE, type EuropeScenario } from '../game/europeScenario';

const WORLD_SIZE: AtlasSize = { width: 360, height: 180 };
const WORLD_VIEW: AtlasView = { zoom: 1, center: { x: 180, y: 90 } };
const WORLD_BOUNDS: GeographicBounds[] = [[-180, -90, 180, 90]];

function labels(catalog: AtlasCatalog | null, camera: WorldCamera, size: AtlasSize, areaScale: number) {
  if (!catalog) return [];
  const placed: { x: number; y: number; width: number }[] = [];
  return [...catalog.countries].sort((a, b) => b.area - a.area).flatMap(country => {
    if (country.area * areaScale < 1400 || placed.length >= 35) return [];
    const { x, y } = projectWorld(camera, size, country.label, 'flat')!;
    const width = country.name.length * 6.2 + 12;
    if (x - width / 2 < 8 || x + width / 2 > size.width - 8 || y < 18 || y > size.height - 60) return [];
    if (x + width / 2 > size.width - 64 && y < 160) return [];
    if (placed.some(p => Math.abs(p.x - x) < (p.width + width) / 2 && Math.abs(p.y - y) < 23)) return [];
    placed.push({ x, y, width });
    return [{ ...country, x, y }];
  });
}

export default function AtlasMap({ active: visible, onSettled, campaign, setup, reviewCommit, reviewMilestone = 'GEO-01-STABILITY', terrainStorage = true }: {
  active: boolean; onSettled: () => void; campaign?: Campaign; reviewCommit?: string; reviewMilestone?: string; terrainStorage?: boolean;
  setup?: { scenario: EuropeScenario; choice: string; onChoose: (id: string) => void };
}) {
  const [revision, setRevision] = useState(0);
  const [regionShortcut, setRegionShortcut] = useState<{
    id: GeographicCountryId; followViewport: boolean; docked: boolean; destination: WorldCamera;
  } | null>(null);
  const [cameraTarget, setCameraTarget] = useState<{ country: AtlasCountry } | { province: GeographicPosition; locate: boolean } | null>(null);
  const stopRefitting = useCallback(() => {
    setCameraTarget(null);
    setRegionShortcut(shortcut => shortcut?.followViewport ? { ...shortcut, followViewport: false } : shortcut);
  }, []);
  const navigation = useAtlasCamera(visible, stopRefitting);
  const { view, size, layout, flying, flyTo, ref: viewport } = navigation;
  const [selectedId, setSelectedId] = useState<GeographicCountryId | null>(null);
  const [selectedRegion, setSelectedRegion] = useState<GeographicRegion | null>(null);
  const [showRegions, setShowRegions] = useState(true);
  const [focusedCountry, setFocusedCountry] = useState<GeographicCountryId | null>(null);
  const [terrainVisible, setTerrainVisible] = useState(() => terrainStorage ? readTerrainPreference() : false);
  useEffect(() => { if (terrainStorage) writeTerrainPreference(terrainVisible); }, [terrainVisible, terrainStorage]);
  const [flatTerrainStatus, setFlatTerrainStatus] = useState('');
  const [globeTerrainStatus, setGlobeTerrainStatus] = useState('');
  const [globeReady, setGlobeReady] = useState(false);
  const flatBlend = useProjectionTransition(view.projection === 'flat', visible, globeReady || view.flatOnly, view.flatOnly);
  const needsFlat = view.projection === 'flat' || flatBlend > 0;
  const { map: campaignMap, error: campaignError, retry: retryCampaign } = useEuropeMap(campaign?.scenario ?? setup?.scenario);
  const [provinceId, setProvinceId] = useState('');
  const [orderOverlay, setOrderOverlay] = useState(false);
  const [openUnits, setOpenUnits] = useState<string[]>([]);
  const [drawer, setDrawer] = useState<'layers' | 'details' | null>(null);
  const drawerElement = useRef<HTMLElement>(null);
  const detailsButton = useRef<HTMLButtonElement>(null);
  const [locatedId, setLocatedId] = useState<string>();
  const [context, setContext] = useState<'country' | 'province' | 'division'>('country');
  useEffect(() => { if (drawerElement.current) drawerElement.current.scrollTop = 0; }, [drawer, context, openUnits]);
  function dismissDrawer() {
    setDrawer(null);
    detailsButton.current?.focus({ preventScroll: true });
  }
  const [showLabels, setShowLabels] = useState(true);
  const [controlFills, setControlFills] = useState(true);
  const roster = useMemo(() => campaign ? campaignUnits(campaign.state) : [], [campaign?.state]);
  const selection = selectedFormations(roster, campaign?.selectedUnits ?? []);
  const campaignAnchors = useMemo(() => new Map([...campaignMap?.regions ?? []].map(([id, shape]) => [id, provinceAnchor(shape)])), [campaignMap]);
  const provinceShapes = useMemo(() => [...campaignMap?.regions ?? []].map(([id, shape]) => ({
    id: `ne:admin1:${id}` as GeographicRegionId, parts: shape.parts,
  })), [campaignMap]);
  const detailVisible = Boolean(campaign && needsFlat);
  const detailedCampaignView = detailVisible && view.projection === 'flat' && flatBlend >= .5 && (!view.flatOnly || view.zoom >= 3);
  const globeVisible = !view.flatOnly && (view.projection === 'globe' || flatBlend < 1);
  const buffered = visible && view.projection === 'flat' && flatBlend === 1 && !flying && (!view.flatOnly || view.zoom >= 3);
  const surface = useFlatMapSurface(view, size, buffered, layout);
  const paint = surface.layout;
  // A retained paint may cover hundreds of milliseconds of finger motion.
  // Stable paint bounds alone do not mean the user has stopped navigating.
  const allowDetailLoads = surface.camera === view;
  const loadBounds = needsFlat ? paint.bounds : WORLD_BOUNDS;
  const mediumOverview = needsFlat ? paint.view.zoom >= 2.5 : view.zoom >= 2.5;
  const shortcutCountry = selectedId !== null && regionShortcut?.id === selectedId;
  const explicitRegions = !campaign && visible && showRegions && shortcutCountry;
  // A fitted view can already have useful local resolution before the normal
  // projection-relative LOD reaches 1, especially in landscape.
  const localScale = Math.min(paint.scale, 2 * paint.scale * paint.longitudeScale);
  const fitDetail = shortcutCountry && view.projection === 'flat' ? smoothDetail((localScale - 12) / 4) : 0;
  const detailAmount = Math.max(countryDetailAmount(surface.camera, size), fitDetail);
  const detailEnabled = !flying && view.projection === 'flat' && flatBlend === 1 && detailAmount > 0;
  const regionalZoom = detailEnabled && detailAmount === 1;
  const automaticRegions = !campaign && visible && regionalZoom && showRegions && !explicitRegions;
  const detailCountryId = shortcutCountry && fitDetail === 1 ? selectedId ?? undefined : undefined;
  const options = useMemo(() => ({
    bounds: loadBounds, overviewOnly: !needsFlat, overviewScale: mediumOverview ? '50m' as const : '110m' as const, detailEnabled, detailCountryId, allowDetailLoads,
  }), [loadBounds, needsFlat, mediumOverview, detailEnabled, detailCountryId, allowDetailLoads]);
  const data = useAtlasData(needsFlat ? paint.view : WORLD_VIEW, needsFlat ? paint.loadSize : WORLD_SIZE, visible, revision, options,
    selectedId !== null || (automaticRegions && focusedCountry !== null));
  const [countryLabelsVisible, setCountryLabelsVisible] = useState(true);
  const pickContext = useRef<CanvasRenderingContext2D | null>(null);
  const pickPaths = useRef<WeakMap<AtlasShape['parts'][number], Path2D> | null>(null);
  const overviewFade = useGeographicFade(data.overview, visible && needsFlat);
  const detailFade = useGeographicFade(data.shapes, visible && needsFlat);
  const layers = useMemo(() => needsFlat ? politicalLayers(overviewFade, detailFade, data.catalog, paint.bounds) : [], [needsFlat, overviewFade, detailFade, data.catalog, paint.bounds]);
  const borders = borderStyle(surface.camera, size, window.devicePixelRatio);
  const countryLabels = needsFlat && !detailVisible && countryLabelsVisible ? labels(data.catalog, view, size, layout.scale ** 2 * layout.longitudeScale) : [];
  const terrainStatus = needsFlat ? flatTerrainStatus : globeTerrainStatus;
  const projectionLabel = view.flatOnly ? 'Flat atlas · Globe unavailable' : view.projection === 'globe' ? 'Globe' : 'Map';
  const initialLoading = !data.error && (!data.catalog || !data.overview.length || (!view.flatOnly && !globeReady));
  useEffect(() => { if (!initialLoading) onSettled(); }, [initialLoading, onSettled]);
  const selectedCountry = data.catalog?.countries.find(country => country.id === selectedId);
  const globeSelection = selectedId ? data.overview.find(shape => shape.id === selectedId) : undefined;
  // Keep the semantic destination across Safari chrome changes, hidden-panel
  // layout and rotation. Only a manual navigation gesture relinquishes it.
  useEffect(() => {
    const rect = viewport.current?.getBoundingClientRect();
    if (!visible || !cameraTarget || !rect?.width || !rect.height ||
      Math.abs(rect.width - size.width) > 1 || Math.abs(rect.height - size.height) > 1) return;
    if ('country' in cameraTarget) {
      const destination = centeredCountryCamera(view.flatOnly, size, cameraTarget.country);
      setRegionShortcut(current => current?.followViewport && current.id === cameraTarget.country.id
        ? { ...current, destination } : current);
      flyTo(destination);
    } else {
      const reference: WorldCamera = { focus: cameraTarget.province, zoom: 1, flatOnly: view.flatOnly, projection: 'flat' };
      const zoom = Math.max(cameraTarget.locate ? 28 : 12, transitionZoom(reference, size) * 1.2);
      flyTo(positionWorldCamera(reference, size, reference.focus, zoom));
    }
  }, [visible, cameraTarget, size, view.flatOnly, viewport, flyTo]);

  function geographicCountry(id: string) {
    const country = (campaign?.scenario ?? setup?.scenario)?.countries.find(country => country.id === id);
    return country ? `ne:admin0:${country.iso3}` as GeographicCountryId : null;
  }

  function centerCountry(id: string) {
    const geo = geographicCountry(id);
    if (!geo) return;
    setLocatedId(undefined);
    setContext('country');
    setSelectedId(geo);
    setSelectedRegion(null);
    const country = data.catalog?.countries.find(country => country.id === geo);
    if (country) {
      setRegionShortcut(null);
      setCameraTarget({ country });
    }
  }

  const inspectedCampaignCountry = (campaign?.scenario ?? setup?.scenario)?.countries.find(country => geographicCountry(country.id) === selectedId);
  const initialized = useRef<number | null>(null);
  useEffect(() => {
    if (!campaign || !visible || initialLoading || !viewport.current?.clientWidth || initialized.current === campaign.matchKey) return;
    const rect = viewport.current.getBoundingClientRect();
    if (Math.abs(rect.width - size.width) > 1 || Math.abs(rect.height - size.height) > 1) return;
    const player = campaign.state.playerCountryId;
    if (!player || !data.catalog?.countries.some(country => country.id === geographicCountry(player))) return;
    initialized.current = campaign.matchKey;
    setProvinceId(campaign.scenario.provinces.find(province => province.ownerId === player)?.id ?? '');
    setOpenUnits([]);
    setDrawer(null);
    setOrderOverlay(false);
    centerCountry(player);
  });

  useEffect(() => {
    if (!setup?.choice) return;
    const country = setup.scenario.countries.find(country => country.id === setup.choice);
    if (country) setSelectedId(`ne:admin0:${country.iso3}`);
  }, [setup?.choice, setup?.scenario]);

  const lastLocate = useRef<Campaign['locate']>(null);
  function selectProvince(id: string, center = false, inspectFormation = false) {
    if (!campaign) return;
    const province = campaign.scenario.provinces.find(province => province.id === id);
    if (!province) return;
    setLocatedId(undefined);
    setContext(inspectFormation ? 'division' : 'province');
    if (!inspectFormation) setOpenUnits([]);
    setProvinceId(id);
    setSelectedId(geographicCountry(province.ownerId));
    if (center) {
      const anchor = campaignAnchors.get(id);
      if (anchor) setCameraTarget({ province: anchor, locate: inspectFormation });
    }
  }

  useEffect(() => {
    if (!visible || !campaign?.locate || campaign.locate === lastLocate.current || !campaignAnchors.has(campaign.locate.id)) return;
    lastLocate.current = campaign.locate;
    setOpenUnits([]);
    selectProvince(campaign.locate.id, true, Boolean(campaign.locate.unitId));
    if (campaign.locate.unitId) {
      setLocatedId(campaign.locate.unitId);
      setContext('division');
      setOpenUnits([campaign.locate.unitId]);
    }
    setDrawer(null);
  });

  const containsPart: ContainsAtlasPart = useCallback((part, point) => {
    if (!pickContext.current) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      pickContext.current = canvas.getContext('2d');
    }
    const context = pickContext.current;
    if (!context) return false;
    const paths = pickPaths.current ??= new WeakMap();
    let path = paths.get(part);
    if (!path) {
      path = new Path2D(part.path);
      paths.set(part, path);
    }
    return context.isPointInPath(path, point.x, point.y, 'evenodd');
  }, []);

  const usingFlat = flatBlend >= .5;
  const fade = detailAmount >= .5 ? detailFade : overviewFade;
  const flatShapes = fade.previous && fade.mix < .5 ? fade.previous : fade.current;
  const preferredCountry = automaticRegions ? flatShapes.find(shape => shape.id === selectedId &&
    shape.parts.some(part => layout.bounds.some(box => intersectsGeography(box, part.bbox)))) : undefined;
  const findFocusedCountry = automaticRegions && !preferredCountry && !data.loading &&
    data.resolution === '10m detail' && detailFade.mix === 1;

  useEffect(() => {
    if (!findFocusedCountry) {
      setFocusedCountry(null);
      return;
    }
    const timer = window.setTimeout(() => {
      const center = { x: size.width / 2, y: size.height / 2 };
      setFocusedCountry(pickAtlasCountry(view, size, center, flatShapes, containsPart, false));
    }, 160);
    return () => window.clearTimeout(timer);
  }, [findFocusedCountry, view, size, flatShapes, containsPart]);

  const flatRegionParent = explicitRegions ? (flatShapes.find(shape => shape.id === selectedId) ?? globeSelection) :
    preferredCountry || (findFocusedCountry ? flatShapes.find(shape => shape.id === focusedCountry) : undefined);
  const globeRegionParent = explicitRegions ? globeSelection : undefined;
  const regionalParent = usingFlat ? flatRegionParent : globeRegionParent;
  const regionCountryId = explicitRegions ? selectedId : flatRegionParent?.id ?? null;
  const regionalCountry = data.catalog?.countries.find(country => country.id === regionCountryId);
  // Query the settled destination while it animates. Both renderers share the
  // resulting chunks through the projection dissolve.
  const destination = regionShortcut?.followViewport && explicitRegions ? regionShortcut.destination : null;
  const fittingRegions = destination && (flying || view.projection !== destination.projection ||
    Math.abs(view.zoom - destination.zoom) > .0001 || Math.abs(view.focus[0] - destination.focus[0]) > .0001 ||
    Math.abs(view.focus[1] - destination.focus[1]) > .0001);
  const requestView = fittingRegions ? destination! : surface.camera;
  const regionBounds = useMemo(() => requestView.projection === 'globe' ? globeViewportBounds(requestView, size) :
    worldLayout(requestView, size).bounds, [requestView, size]);
  const regional = useAtlasRegions(regionCountryId, regionCountryId ? data.countryGeography?.get(regionCountryId) : undefined,
    regionBounds, requestView.focus, revision, explicitRegions && requestView === regionShortcut?.destination);
  const inspectedRegion = !flying && regionCountryId && selectedRegion?.countryId === regionCountryId ? selectedRegion : null;
  const globeRegions = !flying && globeRegionParent && globeVisible ? regional?.entries : undefined;
  const regionStatus = data.countryGeographyError ? 'error' : regional?.status ?? 'loading';
  const selectedGeography = selectedId ? data.countryGeography?.get(selectedId) : undefined;
  const noRegions = selectedId !== null && (data.catalog?.countriesWithoutRegions?.includes(selectedId) || selectedGeography?.regionIndex === null ||
    (regionalCountry?.id === selectedId && regionStatus === 'missing'));
  const regionUnavailable = noRegions ? selectedGeography?.regionIndex === null ? 'No mapped regions' : 'No usable region boundaries' : undefined;
  const regionCaption = regionalCountry && regionStatus ? {
    loading: regional?.entries.length ? 'Loading more regions…' : 'Loading regions…',
    ready: `Regions in ${regionalCountry.name}`,
    missing: `No mapped regions in ${regionalCountry.name}`,
    unavailable: 'No usable region geometry in view',
    incomplete: 'Some source region geometry unavailable',
    outside: 'No mapped regions in view',
    limited: 'Partial regional coverage · pan or zoom for more',
    error: regional?.entries.length ? 'Partial regional coverage · some regions could not load' : 'Region data could not load',
  }[regionStatus] : undefined;

  function openRegions() {
    if (!selectedCountry || noRegions) return;
    setShowRegions(true);
    setRegionShortcut({ id: selectedCountry.id, followViewport: true, docked: true, destination: centeredCountryCamera(view.flatOnly, size, selectedCountry) });
    setCameraTarget({ country: selectedCountry });
    navigation.ref.current?.focus({ preventScroll: true });
  }

  function inspect(point: AtlasPoint, touch: boolean) {
    if (!visible || initialLoading || flying || !data.catalog) return;
    const camera = { ...view, projection: usingFlat ? 'flat' as const : 'globe' as const };
    if (campaign && usingFlat) {
      const province = pickAtlasFeature(camera, size, point, provinceShapes, containsPart, touch);
      if (province) {
        selectProvince(province.slice('ne:admin1:'.length));
        return;
      }
    }
    const shapes = usingFlat ? flatShapes : data.overview;
    const directCountry = pickAtlasCountry(camera, size, point, shapes, containsPart, false);
    if (regionalParent && regional?.entries.length && (!directCountry || directCountry === regionalParent.id)) {
      const id = pickAtlasFeature(camera, size, point, regional.entries, (part, sample) =>
        containsPart(part, sample) && regionalParent.parts.some(parentPart => containsPart(parentPart, sample)), touch);
      const entry = regional.entries.find(region => region.id === id);
      if (entry) {
        stopRefitting();
        setSelectedId(entry.record.countryId);
        setSelectedRegion(entry.record);
        return;
      }
    }
    const country = directCountry ?? (touch ? pickAtlasCountry(camera, size, point, shapes, containsPart, true) : null);
    if (country) {
      if (country !== selectedId) setRegionShortcut(null);
      setContext('country');
      setSelectedId(country);
      setSelectedRegion(null);
      const playable = setup?.scenario.countries.find(entry => geographicCountry(entry.id) === country);
      if (playable) setup?.onChoose(playable.id);
    }
  }

  function clearSelection() {
    setOpenUnits([]);
    setContext('country');
    if (!inspectedRegion) {
      navigation.stopFlight();
      setRegionShortcut(null);
      setSelectedId(null);
      setCameraTarget(null);
    } else {
      setRegionShortcut(current => current ? { ...current, docked: false } : null);
    }
    setSelectedRegion(null);
    navigation.ref.current?.focus({ preventScroll: true });
  }

  function pointerUp(event: PointerEvent<HTMLDivElement>) {
    const tap = navigation.events.onPointerUp(event);
    if (tap && !(event.target instanceof Element && event.target.closest('[data-geo-counter]'))) inspect(tap, event.pointerType === 'touch');
  }

  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!event.altKey && !event.ctrlKey && !event.metaKey) {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        if (!event.repeat) inspect({ x: size.width / 2, y: size.height / 2 }, false);
        return;
      }
      if (event.key === 'Escape' && selectedId) {
        event.preventDefault();
        clearSelection();
        return;
      }
    }
    navigation.events.onKeyDown(event);
  }

  const dockInspection = !campaign && shortcutCountry && regionShortcut.docked;
  const inspection = !campaign && selectedCountry && (inspectedRegion
    ? <AtlasRegionPanel region={inspectedRegion} country={selectedCountry} onClear={clearSelection} />
    : <AtlasCountryPanel country={selectedCountry} geography={selectedGeography} onClear={clearSelection}
        onRegions={openRegions} regionUnavailable={regionUnavailable}
        playability={setup ? inspectedCampaignCountry ? 'playable' : 'unavailable' : undefined} />);
  return <section className={campaign ? "atlas-view campaign-atlas" : "atlas-view"} aria-label="World atlas">
    {dockInspection && <div className="atlas-inspection-strip">{inspection}</div>}
    <div className="atlas-frame" aria-busy={initialLoading}>
      {(initialLoading || !data.overview.length) && <div className="atlas-loading" role="status">{data.error ? 'Earth data unavailable' : 'Loading Earth…'}</div>}
      <div className="atlas-viewport" ref={navigation.ref} tabIndex={0} role="group" aria-label="World geographic map" aria-describedby="atlas-help atlas-status"
        data-globe-status={view.flatOnly ? 'flat fallback' : globeReady ? 'ready' : 'initializing'}
        data-province-count={campaignMap?.regions.size ?? 0} data-province-error={campaignError || undefined} data-owned-with-anchors={reviewCommit && roster.filter(unit => unit.regionId && campaignAnchors.has(unit.regionId)).length}
        data-flying={flying} data-projection={view.flatOnly ? 'flat-fallback' : view.projection} data-zoom={view.zoom} data-longitude={layout.focus[0]} data-latitude={layout.focus[1]} data-bearing={layout.bearing}
        data-flat-blend={flatBlend} data-campaign={campaign ? "" : undefined} data-border-width={borders.width} data-border-opacity={borders.opacity} data-detail-blend={detailAmount}
        data-region-status={regionalCountry ? regionStatus : undefined}
        {...navigation.events} onPointerUp={pointerUp} onKeyDown={keyDown}>
        {!view.flatOnly && <div className="atlas-globe-layer" style={{ opacity: 1 - flatBlend, visibility: globeVisible ? 'visible' : 'hidden' }}>
          <AtlasGlobe camera={view} size={size} catalog={data.catalog} shapes={data.overview} selected={globeSelection} terrain={terrainVisible} active={visible && globeVisible}
            regions={globeRegions} selectedRegion={globeRegions?.find(region => region.id === inspectedRegion?.id)}
            revision={revision} onUnavailable={navigation.fallbackToFlat} onReady={setGlobeReady} onStatus={setGlobeTerrainStatus} />
        </div>}
        <div className="atlas-flat-surface" style={{
          inset: `-${surface.padding.y}px -${surface.padding.x}px`,
          opacity: flatBlend, visibility: needsFlat ? 'visible' : 'hidden',
          willChange: buffered ? 'transform' : undefined, transform: surface.transform,
        }}>
          <svg className={detailVisible ? 'atlas-svg europe-provinces' : 'atlas-svg'} aria-hidden={!detailVisible || undefined}
            role={detailVisible && campaignMap ? 'group' : undefined} aria-label={detailVisible && campaignMap ? 'Map of the 46 playable provinces' : undefined}
            viewBox={`${-surface.padding.x} ${-surface.padding.y} ${size.width + 2 * surface.padding.x} ${size.height + 2 * surface.padding.y}`}>
            <defs><pattern id="atlas-graticule" width="30" height="30" patternUnits="userSpaceOnUse">
              <path d="M30 0H0V30" fill="none" stroke="#80a5bd" strokeWidth=".16" opacity=".16" />
            </pattern></defs>
            <rect x={-surface.padding.x} y={-surface.padding.y} width={size.width + 2 * surface.padding.x} height={size.height + 2 * surface.padding.y} fill="#182d3d" />
            <g className="atlas-camera" transform={paint.transform} data-zoom={surface.camera.zoom}>
              {needsFlat && <AtlasPolitical phase="fills" layers={layers} offsets={paint.offsets} detail={detailAmount} {...borders} />}
              <AtlasTerrain view={paint.view} size={paint.loadSize} bounds={paint.bounds} offsets={paint.offsets} enabled={terrainVisible} active={visible && needsFlat} allowDetailLoads={allowDetailLoads}
                revision={revision} onStatus={setFlatTerrainStatus} />
              {!flying && needsFlat && flatRegionParent && regional && regional.entries.length > 0 && <AtlasRegions entries={regional.entries} parent={flatRegionParent}
                bounds={paint.bounds} offsets={paint.offsets} selectedId={inspectedRegion?.id} />}
              {needsFlat && <AtlasPolitical phase="borders" layers={layers} offsets={paint.offsets} detail={detailAmount} selectedId={inspectedRegion ? null : selectedId} {...borders} />}
              {detailVisible && campaignMap && <ProvincePaths fills={controlFills} terrain={terrainVisible} shapes={campaignMap.regions} state={campaign!.state} selected={provinceId} />}
            </g>
          </svg>
        </div>
        <svg className="atlas-label-surface" aria-hidden="true" viewBox={`0 0 ${size.width} ${size.height}`}
          style={{ opacity: flatBlend, visibility: needsFlat ? 'visible' : 'hidden' }}>
          <g className="atlas-labels" pointerEvents="none">
            {!detailVisible && countryLabels.map(c => <text key={c.id} x={c.x} y={c.y} textAnchor="middle">{c.name}</text>)}
            {detailVisible && showLabels && flatBlend >= .5 && view.zoom >= transitionZoom(view, size) * 1.45 &&
              <ProvinceLabels campaign={campaign!} anchors={campaignAnchors} view={view} size={size}/>}
          </g>
        </svg>
        {detailedCampaignView && <CampaignMarkers campaign={campaign!} view={view} size={size} anchors={campaignAnchors}
          orders={orderOverlay} locatedId={locatedId} onInspect={selectProvince} onOpen={ids => { setOpenUnits(ids); setContext('division'); setDrawer('details'); }} />}
      </div>
      <div className="map-controls atlas-controls" role="group" aria-label="Atlas view controls">
        <button type="button" aria-label="Zoom in atlas" onClick={() => navigation.zoomBy(1.5)} disabled={view.zoom >= ATLAS_MAX_ZOOM}>+</button>
        <button type="button" aria-label="Zoom out atlas" onClick={() => navigation.zoomBy(1 / 1.5)} disabled={view.zoom <= 1}>−</button>
        <button type="button" aria-label="Reset atlas view" onClick={navigation.reset}>↺</button>
      </div>
      <output className="atlas-zoom" aria-live="polite" aria-atomic="true">{view.zoom.toFixed(1)}×</output>
      <div hidden={Boolean(campaign)} className="atlas-layer-controls" role="group" aria-label="Atlas layers">
        {(regionalZoom || shortcutCountry) && <button type="button" aria-label="Administrative regions" aria-pressed={showRegions} onClick={() => {
          if (showRegions) stopRefitting();
          setShowRegions(value => !value);
        }}>Borders</button>}
        {regionalCountry && regionStatus === 'error' && <button type="button" aria-label="Retry region data" onClick={() => setRevision(n => n + 1)}>Retry</button>}
      </div>
      {!dockInspection && inspection}
      <p className="sr-only" role="status">{inspectedRegion ? `${regionName(inspectedRegion)}, ${selectedCountry?.name} selected` : selectedCountry ? `${selectedCountry.name} selected` : ''}</p>
      <div className={regionCaption ? 'atlas-caption atlas-region-caption' : 'atlas-caption'} hidden={!data.error && !terrainStatus && !regionCaption}>
        <p id="atlas-status" role="status">{flying || fittingRegions ? 'Opening regions…' : regionCaption ? `${projectionLabel} · ${regionCaption}` :
          data.error || terrainStatus || (data.loading ? 'Loading map detail…' : `${projectionLabel} · Natural Earth · ${terrainVisible ? 'Physical reference' : 'Country colors'}`)}</p>
        {(data.error || terrainStatus) && <button type="button" onClick={() => setRevision(n => n + 1)}>Retry map data</button>}
        <p id="atlas-help" className="sr-only">Tap a country or a visible administrative region to inspect it. The country card has a Regions button that fits the main territory and shows its regions. The Borders control switches between region and country selection. Drag to move the map, or pinch or use the wheel to zoom. Keyboard arrows navigate, Enter or Space inspects the center, Escape clears selection, plus and minus zoom, and 0 or Home resets the view.</p>
      </div>
      {drawer && <aside id="geo-drawer" ref={drawerElement} className="geo-drawer" aria-label={drawer === 'layers' ? 'Map layers' : campaign ? 'Campaign details' : 'Geographic details'}
        onKeyDown={event => { if (event.key === 'Escape') dismissDrawer(); }}>
        <header><strong>{drawer === 'layers' ? 'Map layers' : 'Details'}</strong><button aria-label="Close panel" onClick={dismissDrawer}>Close</button></header>
        {drawer === 'layers' ? <>
          {campaign ? <>
            <label><input type="checkbox" checked={controlFills} onChange={event => setControlFills(event.target.checked)}/> Territorial control shading</label>
            <label><input type="checkbox" checked={showLabels} onChange={event => setShowLabels(event.target.checked)}/> Province names at close zoom</label>
          </> : <>
            <label><input type="checkbox" checked={countryLabelsVisible} onChange={event => setCountryLabelsVisible(event.target.checked)}/> Country names at close zoom</label>
            <label><input type="checkbox" checked={showRegions} onChange={event => { stopRefitting(); setShowRegions(event.target.checked); }}/> Administrative regions at close zoom</label>
          </>}
          <p>{projectionLabel} · Natural Earth</p>
        </> : <>
          {campaign ? <>
            {context === 'division' && <CampaignUnitList campaign={campaign} open={openUnits} onProvince={id => selectProvince(id, false, true)} onClose={dismissDrawer}/>}
            {context === 'country' && selectedCountry && <section><h3>{selectedCountry.name}</h3>
              <p>{selectedGeography?.subregion || selectedGeography?.continent} · {inspectedCampaignCountry ? 'Playable' : 'Unavailable for play'}</p>
              {inspectedCampaignCountry && <p>{campaign.state.regions.filter(region => region.ownerId === inspectedCampaignCountry.id).length} controlled provinces</p>}
              <details><summary>Advanced information</summary><code>{selectedCountry.id}</code></details>
              {inspectedCampaignCountry && <button onClick={() => { centerCountry(inspectedCampaignCountry.id); setDrawer(null); }}>Regions</button>}
              <button onClick={clearSelection}>Clear country selection</button>
            </section>}
            <ProvinceDetails campaign={campaign} selected={context === 'country' ? '' : provinceId} onProvince={id => selectProvince(id, true)} onCountry={centerCountry} />
            <p className="geo-selection-total">{selection.count} selected · {selection.strength.toLocaleString()} strength</p>
            {selection.count > 0 && <button onClick={campaign.clearSelection}>Clear selection</button>}
            <p>Europe 2023 · {campaign.scenario.identity.version}</p>
            {campaign.markerStress && <p>Synthetic marker stress fixture · 90 formations</p>}
            {detailedCampaignView && orderOverlay && <OrdersKey fixtures={campaign.fixtures}/>}
          </> : <section>
            <h3>World atlas</h3>
            <p>Geographic reference · {projectionLabel} · Natural Earth</p>
            {setup && <p>{EUROPE_MILITARY_NOTICE}</p>}
            {selectedCountry && <p>{selectedCountry.name}{selectedGeography?.subregion && ` · ${selectedGeography.subregion}`}</p>}
            {inspectedRegion && <p>{regionName(inspectedRegion)}</p>}
            {setup && selectedCountry && <p>{inspectedCampaignCountry ? 'Playable' : 'Unavailable for play'}</p>}
            {selectedCountry && <details><summary>Advanced information</summary><code>{selectedCountry.id}</code></details>}
          </section>}
          {reviewCommit && <>
            <p className="geo-review-build">{reviewMilestone} owner review · {reviewCommit} · Saves disabled</p>
            <details><summary>Map diagnostics</summary>
              <p>{projectionLabel} · {Math.round(size.width)} × {Math.round(size.height)} CSS pixels · {view.zoom.toFixed(1)}×</p>
              <p>Center {view.focus[1].toFixed(3)}° latitude, {view.focus[0].toFixed(3)}° longitude</p>
            </details>
          </>}
          <AtlasInformation campaign={Boolean(campaign)} />
        </>}
      </aside>}
      {campaign?.markerStress && <span className="geo-stress-note">Synthetic · 90 formations</span>}
    </div>
    <nav className="geo-toolbar" aria-label="Map tools">
      <button aria-controls="geo-drawer" aria-expanded={drawer === 'layers'} onClick={() => setDrawer(drawer === 'layers' ? null : 'layers')}><span aria-hidden="true">▱</span>Map</button>
      <button aria-label={campaign ? undefined : 'Physical terrain'} aria-pressed={terrainVisible} onClick={() => setTerrainVisible(value => !value)}><span aria-hidden="true">△</span>Terrain</button>
      <button disabled={!detailedCampaignView} aria-label={detailedCampaignView && orderOverlay ? 'Hide orders' : 'Show orders'} aria-pressed={detailedCampaignView && orderOverlay} onClick={() => setOrderOverlay(value => !value)}><span aria-hidden="true">⇢</span>Orders</button>
      <button aria-label="Home territory" disabled={!campaign?.state.playerCountryId} onClick={() => { if (campaign?.state.playerCountryId) { setDrawer(null); centerCountry(campaign.state.playerCountryId); } }}><span aria-hidden="true">⌂</span>Home</button>
      <button ref={detailsButton} aria-controls="geo-drawer" aria-expanded={drawer === 'details'} onClick={() => setDrawer(drawer === 'details' ? null : 'details')}><span aria-hidden="true">ⓘ</span>Details</button>
    </nav>
    {campaignError && <p role="alert">{campaignError} <button onClick={retryCampaign}>Retry provinces</button></p>}
    {detailedCampaignView && !campaignMap && !campaignError && <p role="status">Loading province boundaries…</p>}
  </section>;
}

function AtlasInformation({ campaign }: { campaign: boolean }) {
  return <details id="atlas-information"><summary>About the world atlas</summary>
    {campaign ? <p>Europe 2023 uses the atlas for country inspection and its 46 playable provinces. Province shading follows current control. Use Details for country, province and formation information, including geographic identifiers.</p> : <><p>This is a geographic reference alongside the fictional scenario. Country colors identify Natural Earth geographic entities, not military ownership or alliances. These entities are not automatically playable sovereign countries.</p>
    <p>Tap or click a country to inspect its name, Natural Earth ID and geography. Use the panel's close button or Escape to clear it. With keyboard focus on the map, Enter or Space inspects the center. Zoom in to see smaller countries and islands. The playable roster will be chosen later.</p>
    <p>Choose Regions in the country card to fit its main territory and show mapped regions on the globe or flat map. Tap a region to inspect it. Pan or zoom to load more detail when coverage is partial. Turn the Regions layer off to pick countries at the same zoom. Some places have no usable region boundaries in the source.</p></>}
    <p>Drag east/west along parallels or north/south along meridians. Both views stay north-up. Latitude stops just short of each pole to prevent inversion; longitude wraps freely. Pinch or use the wheel to zoom. + and − zoom, arrows navigate (Shift for larger steps), and 0 or Home resets. Terrain preference is preserved between views.</p>
    <p>A brief fade connects the globe to the detailed map, keeping the same geographic focus, local scale and orientation. It is not a fully animated projection morph; features near the edges can change shape. The handoff adapts to screen shape and latitude. Near the poles, the globe remains active to avoid gaps in a flat polar cap.</p>
    <p>Borders use the same fine vector stroke on the globe and flat map. More source detail fades in as it loads; country-detail geometry appears after the projection handoff. The flat view uses local east/west scale correction and date-line wrapping. Zoom ranges from 1× to 128×; finite source detail cannot provide ground precision. Devices without usable 3D rendering fall back to the flat atlas.</p>
    <p>Made with Natural Earth, public-domain cartographic data. The source uses its documented de facto boundary treatment, including disputed and dependent territories; this does not settle future game ownership. Boundaries are a generalized source snapshot, not a current legal survey.</p>
    <p>Terrain blends real Natural Earth I land-cover coloring and shaded relief with the political colors, plus major source rivers and lakes. The globe uses overview terrain; more detail loads in the flat map. Terrain has no gameplay effects.</p>
    <p>The terrain raster is the publisher’s older quick-start snapshot (TIFF dated 2009, repository snapshot 2012), not current forest cover, a classified biome map or precise elevation. Plains and grasslands cannot be reliably distinguished as separate classes here. River/lake data use Natural Earth 5.0.0, with documented alignment gaps and seasonal omissions.</p>
  </details>;
}
