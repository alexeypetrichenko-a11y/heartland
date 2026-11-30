import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ReviewDiagnostics, recordBoundaryError } from '../ui/ReviewDiagnostics';
import { createPortal } from 'react-dom';
import { createInitialState } from '../game/initialState';
import { selectCountry } from '../game/selectCountry';
import { advanceGameWeek, startEconomy, type EconomyCommand, type LoadedEconomy } from '../game/economyBridge';
import type { createLocalSaves, SaveAvailability, SaveStatus } from '../game/localSaves';
import type { CountryId, TurnCommand } from '../game/models';
import { emptyDrafts, type PlayerDrafts } from '../game/playerDrafts';
import type { EuropeScenario } from '../game/europeScenario';
import type { WeeklyReport } from '../ui/weeklyReport';
import type { PlayableSession } from '../game/saveFormat';

const AtlasMap = lazy(() => import('../ui/AtlasMap'));
const PrototypePage = lazy(() => import('../ui/PrototypePage').then(module => ({ default: module.PrototypePage })));
const CountrySetup = lazy(() => import('../ui/PrototypePage').then(module => ({ default: module.CountrySetup })));
const strategicReview = import.meta.env.PROD && import.meta.env.MODE === 'mil00-ux-local';
const isolatedReview = strategicReview || (import.meta.env.PROD && import.meta.env.MODE === 'geo01-local');
const europeEnabled = import.meta.env.PROD && (import.meta.env.MODE === 'world04-local' || isolatedReview);
const storageUnavailable = { kind: 'unavailable', message: 'Local storage is unavailable.' } as const;

class ScreenBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error) { if (isolatedReview) recordBoundaryError(error); }
  render() {
    return this.state.failed ? <div className="atlas-startup" role="alert"><p>This screen could not load. Check your connection and reload the app.</p></div> : this.props.children;
  }
}

export function App() {
  const diagnostics = useRef<{ open(): void }>(null);
  const diagnosticTrigger = isolatedReview && new URLSearchParams(location.search).has('diagnostics') &&
    <button type="button" className="geo-review-trigger" onClick={() => diagnostics.current?.open()}>Diagnostics</button>;
  const [atlasHost] = useState(() => {
    const host = document.createElement('div');
    host.className = 'atlas-host';
    return host;
  });
  const atlasSlot = useCallback((element: HTMLDivElement | null) => {
    if (element && atlasHost.parentElement !== element) element.append(atlasHost);
  }, [atlasHost]);
  const [gameAtlasVisible, setGameAtlasVisible] = useState(false);
  const [europeChoice, setEuropeChoice] = useState('');
  const [selectedUnits, setSelectedUnits] = useState<string[]>([]);
  const [checkpoint, setCheckpoint] = useState<{ record: string; selected: string[]; week: number; history: WeeklyReport[] } | null>(null);
  const [restoredReports, setRestoredReports] = useState<WeeklyReport[]>([]);
  const [checkpointNote, setCheckpointNote] = useState('');
  const checkpointBusy = useRef(false);
  const [locate, setLocate] = useState<{ id: string; unitId?: string } | null>(null);
  const toggleUnit = useCallback((id: string) => setSelectedUnits(ids => ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id]), []);
  const requestLocate = useCallback((id: string, unitId?: string) => setLocate({ id, unitId }), []);
  const [view, setView] = useState<'atlas' | 'setup' | 'game'>('atlas');
  const [setupEurope, setSetupEurope] = useState<EuropeScenario | null>(null);
  const [scenarioChoice, setScenarioChoice] = useState<'fictional' | 'europe-2023'>('fictional');
  const [playing, setPlaying] = useState<PlayableSession | null>(null);
  const [gameKey, setGameKey] = useState(0);
  const [turnError, setTurnError] = useState<string | null>(null);
  const [availability, setAvailability] = useState<SaveAvailability | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus | null>(null);
  const [lastSaved, setLastSaved] = useState<Extract<SaveStatus, { kind: 'saved' }> | null>(null);

  const reportSaveStatus = useCallback((status: SaveStatus) => {
    setSaveStatus(status);
    if (status.kind === 'saved') setLastSaved(status);
  }, []);
  const [busy, setBusy] = useState(false);
  const [openingError, setOpeningError] = useState<string | null>(null);
  const sessionRef = useRef<PlayableSession | null>(null);
  const runtimeRef = useRef<LoadedEconomy | null>(null);
  const managerRef = useRef<ReturnType<typeof createLocalSaves> | null>(null);
  const probeRef = useRef<Promise<SaveAvailability> | null>(null);
  const opening = useRef(0);
  const mainRef = useRef<HTMLElement>(null);

  const inspectSave = useCallback(() => {
    if (isolatedReview) return Promise.resolve({ kind: 'empty' as const });
    probeRef.current ??= import('../game/localSaves').then(async ({ createLocalSaves }) => {
      managerRef.current = createLocalSaves(reportSaveStatus, europeEnabled ? async () => {
        const { loadEuropeRuntime } = await import('../game/economyRuntime');
        return (await loadEuropeRuntime()).europe;
      } : undefined);
      const result = await managerRef.current.lookup();
      return result.kind === 'found' ? { kind: 'found' as const } : result;
    }).catch(() => storageUnavailable).then(result => {
      setAvailability(result);
      return result;
    });
    return probeRef.current;
  }, [reportSaveStatus]);
  const atlasSettled = useCallback(() => { void inspectSave(); }, [inspectSave]);

  useEffect(() => {
    mainRef.current?.focus({ preventScroll: true });
  }, [view]);

  useEffect(() => {
    // A restored document opens on exploration without discarding its game.
    const restored = (event: PageTransitionEvent) => { if (event.persisted && !(isolatedReview && sessionRef.current)) setView('atlas'); };
    const flush = () => managerRef.current?.flush();
    const resumed = () => {
      if (document.visibilityState === 'hidden') flush();
      const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia('(display-mode: standalone)').matches;
      if (document.visibilityState === 'visible' && standalone && !(isolatedReview && sessionRef.current)) setView('atlas');
    };
    window.addEventListener('pageshow', restored);
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', resumed);
    return () => {
      window.removeEventListener('pageshow', restored);
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', resumed);
    };
  }, []);

  useEffect(() => {
    const visual = window.visualViewport;
    if (!visual) return;
    const root = document.documentElement;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const metrics = { height: visual.height, width: visual.width, top: visual.offsetTop, left: visual.offsetLeft };
      if (!(metrics.width > 0 && metrics.height > 0)) return;
      for (const [key, value] of Object.entries(metrics)) {
        const name = '--geo-visible-' + key;
        const rounded = Math.round(value) + 'px';
        if (root.style.getPropertyValue(name) !== rounded) root.style.setProperty(name, rounded);
      }
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure); };
    measure();
    visual.addEventListener('scroll', schedule);
    visual.addEventListener('resize', schedule);
    window.addEventListener('pageshow', schedule);
    return () => {
      cancelAnimationFrame(frame);
      visual.removeEventListener('scroll', schedule);
      visual.removeEventListener('resize', schedule);
      window.removeEventListener('pageshow', schedule);
      for (const key of ['height', 'width', 'top', 'left']) root.style.removeProperty('--geo-visible-' + key);
    };
  }, []);

  function commit(session: PlayableSession) {
    sessionRef.current = session;
    setPlaying(session);
  }

  function save(session: PlayableSession, delay = 0) {
    if (isolatedReview) return;
    if (managerRef.current && runtimeRef.current) managerRef.current.schedule(runtimeRef.current, session, delay);
    else setSaveStatus({ kind: 'failed', message: storageUnavailable.message });
  }

  function openGame(runtime: LoadedEconomy, session: PlayableSession) {
    runtimeRef.current = runtime;
    commit(session);
    setGameKey(key => key + 1);
    setSelectedUnits([]);
    setLocate(null);
    setTurnError(null);
    setView('game');
  }

  async function openSetup() {
    const known = availability ?? await inspectSave();
    if (!availability && known.kind === 'found') return;
    if ((sessionRef.current || known.kind === 'found' || known.kind === 'unreadable')
      && !window.confirm('Start a new game and replace the local save when the game starts?')) return;
    setOpeningError(null);
    setScenarioChoice(isolatedReview ? 'europe-2023' : 'fictional');
    setEuropeChoice('');
    if (isolatedReview) void chooseScenario('europe-2023');
    setView('setup');
  }

  async function chooseScenario(choice: 'fictional' | 'europe-2023') {
    setScenarioChoice(choice);
    setEuropeChoice('');
    setOpeningError(null);
    if (choice === 'fictional' || setupEurope) return;
    const token = ++opening.current;
    setBusy(true);
    try {
      const { loadEuropeRuntime } = await import('../game/economyRuntime');
      const runtime = await loadEuropeRuntime();
      if (token === opening.current) setSetupEurope(runtime.europe);
    } catch (error) {
      if (token === opening.current) setOpeningError(error instanceof Error ? error.message : 'Europe 2023 could not load.');
    } finally {
      if (token === opening.current) setBusy(false);
    }
  }

  async function beginNewGame(countryId: CountryId) {
    const token = ++opening.current;
    setBusy(true);
    setOpeningError(null);
    try {
      const { loadEconomyRuntime, loadEuropeRuntime } = await import('../game/economyRuntime');
      const start = async () => {
        if (scenarioChoice === 'europe-2023') {
          const [runtime, { startEuropeGame }] = await Promise.all([loadEuropeRuntime(), import('../game/europeScenario')]);
          const opening = startEuropeGame(runtime, countryId);
          if (strategicReview) {
            const { startStrategicLand } = await import('../game/strategicLand');
            return { runtime, ...opening, game: startStrategicLand(opening.game) };
          }
          return { runtime, ...opening };
        }
        const runtime = await loadEconomyRuntime();
        const game = selectCountry(createInitialState(), countryId);
        return { runtime, game, economy: startEconomy(runtime, game) };
      };
      const { runtime, game, economy } = await start();
      if (token !== opening.current) return;
      const session = { game, economy, drafts: emptyDrafts() };
      setRestoredReports([]);
      setCheckpoint(null);
      setCheckpointNote('');
      openGame(runtime, session);
      save(session);
    } catch (error) {
      if (token === opening.current) setOpeningError(scenarioChoice === 'europe-2023' && error instanceof Error ? error.message
        : 'The local game could not start. Check your connection and try again.');
    } finally {
      if (token === opening.current) setBusy(false);
    }
  }

  async function resumeGame() {
    if (sessionRef.current) {
      setView('game');
      return;
    }
    setBusy(true);
    setOpeningError(null);
    try {
      const found = await managerRef.current?.lookup();
      if (found?.kind !== 'found') {
        setAvailability(found ?? storageUnavailable);
        if (found?.kind === 'empty') setOpeningError('The local save is no longer available.');
        return;
      }
      const [{ loadEconomyApi, loadEuropeRuntime }, { restoreGameSave }] = await Promise.all([
        import('../game/economyRuntime'),
        import('../game/saveFormat'),
      ]);
      const runtime = found.save.scenario ? await loadEuropeRuntime() : { api: await loadEconomyApi() };
      try {
        openGame(runtime, restoreGameSave(runtime, found.save));
        reportSaveStatus({ kind: 'saved', week: found.save.game.week, savedAt: found.save.savedAt });
      } catch (error) {
        setAvailability({ kind: 'unreadable', message: error instanceof Error ? error.message : 'The local save could not be restored.' });
      }
    } catch {
      setOpeningError('The economy could not load. Check your connection and try Resume game again.');
    } finally {
      setBusy(false);
    }
  }

  async function reviewCheckpoint(operation: 'save' | 'restore', history: readonly WeeklyReport[] = []) {
    const session = sessionRef.current;
    const runtime = runtimeRef.current;
    if (!strategicReview || !session?.game.strategicLand || !runtime?.europe || checkpointBusy.current) return;
    if (operation === 'restore' && (!checkpoint || !window.confirm('Restore this checkpoint and replace the current review turn and drafts?'))) return;
    checkpointBusy.current = true;
    setCheckpointNote(operation === 'save' ? 'Saving checkpoint…' : 'Restoring checkpoint…');
    try {
      const { encodeGameSave, decodeGameSave, restoreGameSave } = await import('../game/saveFormat');
      if (operation === 'save') {
        const record = await encodeGameSave(runtime, session);
        if (sessionRef.current !== session) throw new Error('Review state changed while saving. Save the current turn again.');
        setCheckpoint({ record, selected: [...selectedUnits], week: session.game.week, history: structuredClone([...history]) });
        setCheckpointNote('Week ' + session.game.week + ' checkpoint saved for this tab.');
      } else if (checkpoint) {
        const europe = runtime.europe;
        const saved = await decodeGameSave(checkpoint.record, async () => europe);
        const restored = restoreGameSave(runtime, saved);
        if (sessionRef.current !== session) throw new Error('Review state changed while restoring. Restore again to confirm.');
        setRestoredReports(structuredClone(checkpoint.history));
        openGame(runtime, restored);
        const owned = new Set(restored.game.divisions.filter(d => d.ownerId === restored.game.playerCountryId).map(d => d.id));
        setSelectedUnits(checkpoint.selected.filter(id => owned.has(id)));
        setCheckpointNote('Week ' + restored.game.week + ' checkpoint restored.');
      }
    } catch (error) {
      setCheckpointNote(error instanceof Error ? error.message : 'Checkpoint operation failed.');
    } finally {
      checkpointBusy.current = false;
    }
  }

  function changeDrafts(drafts: PlayerDrafts) {
    const current = sessionRef.current;
    if (!current) return;
    const next = { ...current, drafts };
    commit(next);
    save(next, 180);
  }

  function handleAdvanceTurn(commands: readonly TurnCommand[], economyCommands: readonly EconomyCommand[]) {
    const runtime = runtimeRef.current;
    const current = sessionRef.current;
    if (!current || !runtime) return false;
    try {
      const next = { ...advanceGameWeek(runtime, current.game, current.economy, commands, economyCommands, current.drafts.collective), drafts: emptyDrafts() };
      commit(next);
      save(next);
      setTurnError(null);
      return true;
    } catch (error) {
      setTurnError(error instanceof Error ? error.message : 'Unable to advance this week.');
      return false;
    }
  }

  function returnToGlobe() {
    ++opening.current;
    setBusy(false);
    setOpeningError(null);
    if (view === 'game' && sessionRef.current) save(sessionRef.current);
    setView('atlas');
  }

  const canResume = playing !== null || availability?.kind === 'found';
  const saveProblem = availability?.kind === 'unreadable' || availability?.kind === 'unavailable';
  const atlasError = openingError ?? (playing && saveStatus?.kind === 'failed' ? saveStatus.message
    : !playing && saveProblem ? availability.message : null);
  const runtime = runtimeRef.current;

  const setupAtlas = view === 'setup' && scenarioChoice === 'europe-2023' && setupEurope;
  const campaign = view === 'game' && playing && runtime?.europe ? {
    scenario: runtime.europe, state: playing.game, drafts: playing.drafts, selectedUnits, toggleUnit,
    selectUnits: (ids: string[]) => setSelectedUnits(current => [...new Set([...current, ...ids])]),
    clearSelection: () => setSelectedUnits([]), locate, matchKey: gameKey, fixtures: isolatedReview && !strategicReview && new URLSearchParams(window.location.search).get('orders') !== 'live',
    markerStress: isolatedReview && !strategicReview && new URLSearchParams(window.location.search).get('marker-stress') === '90',
  } : undefined;
  return (
    <main
      ref={mainRef}
      tabIndex={-1}
      aria-labelledby={view === 'atlas' ? 'atlas-home-title' : view === 'setup' ? 'country-setup-title' : 'view-title'}
      className="prototype"
    >
      {/* One atlas stays mounted across game navigation, retaining its camera. */}
      <div className="game-shell geographic-game atlas-home" hidden={view !== 'atlas'}>
        <header className="game-topbar">
          <div className="game-title"><p className="brand">Heartland</p><h1 className="sr-only" id="atlas-home-title">World</h1>{isolatedReview && <small>Owner review · Saves disabled</small>}{diagnosticTrigger}</div>
          {canResume && <button type="button" disabled={busy} onClick={() => void resumeGame()}>{busy ? 'Resuming…' : 'Resume game'}</button>}
          <button type="button" disabled={busy} onClick={() => void openSetup()}>
            {europeEnabled || canResume || availability?.kind === 'unreadable' ? 'New game' : 'Fictional game'}
          </button>
        </header>
        <div className="game-main">
          {atlasError && <p className="turn-error" role="alert">{atlasError}</p>}
          <div className="atlas-slot" ref={view === 'atlas' ? atlasSlot : undefined} />
        </div>
      </div>
      {view === 'setup' && <ScreenBoundary><Suspense fallback={<div className="atlas-startup" role="status">Opening local game…</div>}>
        <CountrySetup strategicReview={strategicReview} diagnosticTrigger={diagnosticTrigger} busy={busy} error={openingError} onSelectCountry={id => void beginNewGame(id)} onBack={returnToGlobe}
          europeEnabled={europeEnabled} scenarioChoice={scenarioChoice} europe={setupEurope} onScenarioChoice={choice => void chooseScenario(choice)}
          atlasSlot={atlasSlot} europeChoice={europeChoice} onEuropeChoice={setEuropeChoice} />
      </Suspense></ScreenBoundary>}
      {/* Mount gameplay only on request, then retain all state and drafts. */}
      {playing && runtime && <div key={gameKey} hidden={view !== 'game'}>
        <ScreenBoundary><Suspense fallback={<div className="atlas-startup" role="status">Opening local game…</div>}><PrototypePage
          diagnosticTrigger={diagnosticTrigger} europe={runtime.europe}
          active={view === 'game'}
          state={playing.game}
          drafts={playing.drafts}
          onChangeDrafts={changeDrafts}
          onAdvanceTurn={handleAdvanceTurn}
          turnError={turnError}
          economy={playing.economy}
          fiscalApi={runtime.api}
          saveStatus={saveStatus}
          lastSaved={lastSaved}
          onSave={isolatedReview ? undefined : () => { if (sessionRef.current) save(sessionRef.current); }}
          atlasSlot={atlasSlot} onAtlasVisible={setGameAtlasVisible} onLocate={requestLocate}
          initialReports={restoredReports} onSetSelected={setSelectedUnits}
          checkpoint={strategicReview && playing.game.strategicLand ? { week: checkpoint?.week, note: checkpointNote, operate: reviewCheckpoint } : undefined}
          selectedUnits={selectedUnits} onToggleUnit={toggleUnit} onClearSelection={() => setSelectedUnits([])}
          onBack={returnToGlobe}
        /></Suspense></ScreenBoundary>
      </div>}
      {diagnosticTrigger &&
        <ReviewDiagnostics controls={diagnostics} build={import.meta.env.VITE_GEO_REVIEW_COMMIT ?? 'local build'} view={view}
          state={playing?.game} selected={selectedUnits.length} busy={busy} />}
      {createPortal(<ScreenBoundary><Suspense fallback={<div className="atlas-startup" role="status">Loading Earth…</div>}>
        <AtlasMap active={view === 'atlas' || (view === 'setup' && scenarioChoice === 'europe-2023') || Boolean(campaign && gameAtlasVisible)}
          reviewMilestone={strategicReview ? 'MIL-00-UX' : undefined}
          reviewCommit={isolatedReview ? import.meta.env.VITE_GEO_REVIEW_COMMIT ?? 'local build' : undefined}
          onSettled={atlasSettled} campaign={campaign} terrainStorage={!isolatedReview}
          setup={setupAtlas ? { scenario: setupAtlas, choice: europeChoice, onChoose: setEuropeChoice } : undefined} />
      </Suspense></ScreenBoundary>, atlasHost)}
    </main>
  );
}
