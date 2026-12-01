import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode, type RefCallback } from 'react';
import type { CountryId, GameState, RegionId, TurnCommand } from '../game/models';
import type { EconomyCommand, EconomySnapshot } from '../game/economyBridge';
import { EUROPE_MILITARY_NOTICE, type EuropeScenario } from '../game/europeScenario';
import { campaignUnits, openingNumbers, selectedFormations } from './formationSelection';
import { NationalFlag } from './NationalFlag';
import { DivisionFlag } from './EuropeMap';
import { createInitialState } from '../game/initialState';
import type { SaveStatus } from '../game/localSaves';
import type { PlayerDrafts } from '../game/playerDrafts';
import { EconomyPanel } from './EconomyPanel';
import { formatMoney, headlineNotice } from './economyDashboard';
import { reviewFiscalDraft, type FiscalApi } from './fiscalDraft';
import { DetailPanel } from './DetailPanel';
import { RegionMap } from './RegionMap';
import { StrategicMilitaryPanel, type ReviewCheckpoint } from './StrategicMilitaryPanel';
import { MilitaryPanel } from './MilitaryPanel';
import { DiplomacyPanel } from './DiplomacyPanel';
import { AI_PRIORITIES } from '../game/ai';
import { WeeklyReportPanel } from './WeeklyReportPanel';
import { readWeeklyReport, type WeeklyReport } from './weeklyReport';

type PrototypePageProps = {
  diagnosticTrigger?: ReactNode;
  active: boolean;
  europe?: EuropeScenario;
  state: GameState;
  drafts: PlayerDrafts;
  onChangeDrafts: (drafts: PlayerDrafts) => void;
  onAdvanceTurn: (commands: readonly TurnCommand[], economyCommands: readonly EconomyCommand[]) => boolean;
  turnError: string | null;
  onBack: () => void;
  economy: EconomySnapshot;
  fiscalApi: FiscalApi;
  saveStatus: SaveStatus | null;
  lastSaved: Extract<SaveStatus, { kind: 'saved' }> | null;
  onSave?: () => void;
  atlasSlot?: RefCallback<HTMLDivElement>;
  onAtlasVisible: (visible: boolean) => void;
  onClearSelection: () => void;
  onSetSelected: (ids: string[]) => void;
  checkpoint?: ReviewCheckpoint;
  initialReports: WeeklyReport[];
  onLocate: (id: RegionId, unitId?: string) => void;
  selectedUnits: readonly string[];
  onToggleUnit: (id: string) => void;
};

export function CountrySetup({ strategicReview, diagnosticTrigger, busy, error, onSelectCountry, onBack, europeEnabled, scenarioChoice, europe, onScenarioChoice, atlasSlot, europeChoice, onEuropeChoice }: {
  diagnosticTrigger?: ReactNode;
  strategicReview: boolean;
  busy: boolean; error: string | null; onSelectCountry: (id: CountryId) => void; onBack: () => void;
  europeEnabled: boolean; scenarioChoice: 'fictional' | 'europe-2023'; europe: EuropeScenario | null;
  onScenarioChoice: (choice: 'fictional' | 'europe-2023') => void;
  atlasSlot: RefCallback<HTMLDivElement>;
  europeChoice: string;
  onEuropeChoice: (id: string) => void;
}) {
  const [state] = useState(createInitialState);
  const [fictionalChoice, setFictionalChoice] = useState('');
  const isEurope = scenarioChoice === 'europe-2023';
  const choice = isEurope ? europeChoice : fictionalChoice;
  const setChoice = isEurope ? onEuropeChoice : setFictionalChoice;
  const roster = isEurope ? europe?.countries ?? [] : state.countries;
  const scenarioPicker = europeEnabled && <div>
    <label htmlFor="scenario-choice">Scenario</label>
    <select id="scenario-choice" value={scenarioChoice} disabled={busy} onChange={event => {
      setChoice('');
      onScenarioChoice(event.target.value === 'europe-2023' ? 'europe-2023' : 'fictional');
    }}>
      <option value="fictional">Fictional World</option>
      <option value="europe-2023">Europe 2023 {strategicReview ? '· strategic-land-v1 review' : '(experimental)'}</option>
    </select>
  </div>;
  const countryPicker = <>
    <label htmlFor="player-country">Player country</label>
    <select id="player-country" value={choice} onChange={event => setChoice(event.target.value)} disabled={busy} required>
      <option value="" disabled>Select a country</option>
      {roster.map(country => <option key={country.id} value={country.id}>{country.name}</option>)}
    </select>
  </>;
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (choice && !busy) onSelectCountry(choice);
  };

  if (isEurope) return <div className="game-shell geographic-game atlas-setup">
    <header className="game-topbar">
      <div className="game-title"><h1 className="brand" id="country-setup-title">Choose your country</h1>{diagnosticTrigger}</div>
      <button type="button" aria-label="Back to globe" onClick={onBack}>Back</button>
      <button type="submit" form="atlas-country-form" aria-label={strategicReview ? 'Start strategic review match' : 'Start local scenario'} disabled={!choice || busy}>{strategicReview ? 'Start strategic review match' : 'Start game'}</button>
    </header>
    <div className="game-main">
      <form id="atlas-country-form" className="atlas-pickers" onSubmit={submit}>
        {scenarioPicker}<div>{countryPicker}</div>
      </form>
      {busy && <p className="turn-status" role="status">Preparing the economy…</p>}
      {error && <p className="turn-error" role="alert">{error} {!europe && <button disabled={busy} onClick={() => onScenarioChoice('europe-2023')}>Retry Europe 2023</button>}</p>}
      <div className="atlas-slot" ref={atlasSlot} />
    </div>
  </div>;

  return (
    <div className="prototype-content country-setup">
      <h1 id="country-setup-title">Local prototype</h1>
      {scenarioPicker}
      <p>Explore a small illustrative, fictional test world in a local single-player scenario.</p>
      <section className="hud" aria-labelledby="country-choice-title">
        <h2 id="country-choice-title">Choose your country</h2>
        <p>Choose one country to control. The other two make one autonomous diplomatic decision each week.</p>
        <form onSubmit={submit}>
          {countryPicker}
          <button type="submit" disabled={!choice || busy}>Start local scenario</button>
        </form>
        {busy && <p role="status">Preparing the economy…</p>}
        {error && <p className="turn-error" role="alert">{error}</p>}
      </section>
      <RegionMap state={state} />
      <button type="button" onClick={onBack}>Back to globe</button>
    </div>
  );
}

const sections = [
  { id: 'world', label: 'World', icon: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18Z M3 12h18 M12 3c3 3 3 15 0 18 M12 3c-3 3-3 15 0 18' },
  { id: 'politics', label: 'Politics', icon: 'M3 9l9-5 9 5 M5 10v8 M9.5 10v8 M14.5 10v8 M19 10v8 M3 20h18' },
  { id: 'economy', label: 'Economy', icon: 'M5 20V11 M12 20V5 M19 20v-7 M3 20h18' },
  { id: 'diplomacy', label: 'Diplomacy', icon: 'M9 7.5a4.5 4.5 0 1 0 0 9a4.5 4.5 0 0 0 0-9Z M15 7.5a4.5 4.5 0 1 0 0 9a4.5 4.5 0 0 0 0-9Z' },
  { id: 'military', label: 'Military', icon: 'M12 3l7 3v5c0 4.5-3 8-7 10c-4-2-7-5.5-7-10V6l7-3Z' },
] as const;
type Section = typeof sections[number]['id'];
const RECENT_REPORT_LIMIT = 4;

export function PrototypePage({ diagnosticTrigger, active, europe, state, drafts, onChangeDrafts, onAdvanceTurn, turnError, onBack, economy, fiscalApi, saveStatus, lastSaved, onSave, atlasSlot, onAtlasVisible, onLocate, selectedUnits, onToggleUnit, onClearSelection, onSetSelected, checkpoint, initialReports }: PrototypePageProps) {
  const [inspectFront, setInspectFront] = useState<string | undefined>();
  const [menuOpen, setMenuOpen] = useState(false);
  const roster = useMemo(() => europe ? campaignUnits(state) : [], [state, europe]);
  const numbers = useMemo(() => europe ? openingNumbers(europe.fixture.divisions) : new Map<string, number>(), [europe]);
  const selection = selectedFormations(roster, selectedUnits);
  const [showScenario, setShowScenario] = useState(false);
  const [activeSection, setActiveSection] = useState<Section>('world');
  const [reportWeek, setReportWeek] = useState<number | 'latest' | null>(null);
  const [earlierReports, setEarlierReports] = useState<WeeklyReport[]>(initialReports);
  const [regionInspection, setRegionInspection] = useState<{ id: RegionId } | null>(null);
  const latestReport = useMemo(() => readWeeklyReport(state, economy), [state, economy]);
  const report = reportWeek === 'latest' || latestReport?.week === reportWeek
    ? latestReport : earlierReports.find(entry => entry.week === reportWeek);
  const { military, diplomacy, fiscal: proposedFiscal } = drafts;
  const dashboardRef = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const country = state.countries.find(country => country.id === state.playerCountryId);
  const regions = state.regions.filter(region => region.ownerId === country?.id);
  const fiscal = reviewFiscalDraft(fiscalApi, economy, proposedFiscal);
  const fiscalCount = fiscal?.commands.length ?? 0;
  const draftSummary = [
    drafts.collective?.length ? drafts.collective.length + ' collective military' : '',
    military.length > 0 ? `${military.length} military` : '',
    diplomacy ? '1 diplomacy' : '',
    fiscalCount ? `${fiscalCount} fiscal` : '',
  ].filter(Boolean).join(' · ');
  const defeated = economy.defeated;
  const headline = headlineNotice(economy.notices);

  function advanceWeek() {
    if (defeated || !fiscal) return;
    const commands: TurnCommand[] = [...military];
    if (diplomacy) commands.push(diplomacy);
    if (onAdvanceTurn(commands, fiscal.commands)) {
      if (latestReport) setEarlierReports(earlier =>
        [latestReport, ...earlier.filter(entry => entry.week !== latestReport.week)].slice(0, RECENT_REPORT_LIMIT - 1));
      setShowScenario(false);
      setReportWeek('latest');
    } else {
      // Bring the shared error into view even when the current section is scrolled.
      requestAnimationFrame(() => errorRef.current?.focus());
    }
  }

  function openLatestReport() {
    if (!latestReport) return;
    setShowScenario(false);
    setReportWeek('latest');
  }

  useEffect(() => {
    if (active) dashboardRef.current?.focus({ preventScroll: true });
  }, [state.playerCountryId, activeSection, active]);

  const showAtlas = Boolean(active && europe && activeSection === 'world' && !showScenario && !report);
  useEffect(() => { onAtlasVisible(showAtlas); }, [showAtlas, onAtlasVisible]);

  if (!country || !fiscal) throw new Error('The game has no matching player economy.');

  function formationRow(unit: typeof roster[number]) {
    const division = state.divisions.find(division => division.id === unit.id)!;
    return <li key={unit.id} data-selected={selectedUnits.includes(unit.id)}>
      <label><input type="checkbox" value={unit.id} checked={selectedUnits.includes(unit.id)} onChange={() => onToggleUnit(unit.id)}/>
        <DivisionFlag country={division.ownerId} number={numbers.get(unit.id)}/>
        <span><strong>Division {numbers.get(unit.id)}</strong><br/>{state.regions.find(region => region.id === unit.regionId)?.name} · {unit.strength.toLocaleString()}</span>
      </label>
      {unit.regionId && <button type="button" aria-label={'Locate ' + division.name} onClick={() => {
        onLocate(unit.regionId!, unit.id);
        setActiveSection('world');
      }}>Locate</button>}
    </li>;
  }

  return (
    <div className={europe ? "game-shell geographic-game" : "game-shell"}>
      <header className="game-topbar">
        <div className="game-title">
          <p className="brand">{europe ? <NationalFlag country={country.id}/> : <span className="brand-name">Heartland · </span>}{country.name}</p>
          <h1 className={europe ? "sr-only" : undefined} id="view-title" ref={dashboardRef} tabIndex={-1}>{sections.find(section => section.id === activeSection)!.label}</h1>
          {diagnosticTrigger}
        </div>
        <dl className="game-meta" aria-label={`${country.name} status`}>
          <div><dt className="sr-only">Week</dt><dd aria-live="polite" aria-atomic="true">Week {state.week}</dd></div>
          <div><dt className="sr-only">Treasury</dt><dd><span aria-hidden="true">¤ </span>{formatMoney(economy.player.treasury)}</dd></div>
        </dl>
        <button className="next-week" type="button" onClick={advanceWeek} disabled={defeated}
          title={defeated ? 'The game is over' : undefined}>Next week</button>
        <button className="icon-button" type="button" onClick={() => { setMenuOpen(false); setReportWeek(null); setShowScenario(value => !value); }}
          aria-label="Scenario menu" aria-controls="scenario-details" aria-expanded={showScenario}>
          {europe ? <span aria-hidden="true">ⓘ</span> : <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>}
        </button>
        {europe && <button className="icon-button" aria-label="Main menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(value => !value)}>☰</button>}
        {menuOpen && <div className="campaign-menu">
          <strong>{country.name} · Week {state.week}</strong>
          <p>Treasury · {formatMoney(economy.player.treasury)}</p>
          {latestReport && <button onClick={() => { setMenuOpen(false); openLatestReport(); }}>Weekly report</button>}
          {onSave && <button onClick={() => { setMenuOpen(false); onSave(); }}>Save now</button>}
          <button onClick={() => { setMenuOpen(false); onBack(); }}>Return to globe</button>
          <button onClick={() => setMenuOpen(false)}>Close menu</button>
        </div>}
      </header>

      <div className="save-indicator" role="status" aria-atomic="true">
        {saveStatus?.kind === 'saving' && <span>Saving locally…</span>}
        {saveStatus?.kind === 'failed' && <span className="save-failed" role="alert">Save failed. {saveStatus.message}</span>}
        {lastSaved && <span className="save-receipt">
          <span>{saveStatus?.kind === 'saved' ? 'Saved locally' : 'Last saved'} · Week {lastSaved.week}</span>
          {lastSaved.savedAt !== undefined
            ? <time dateTime={new Date(lastSaved.savedAt).toISOString()}>
              {new Date(lastSaved.savedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' })}
            </time>
            : <span>Time unavailable for this save</span>}
        </span>}
      </div>
      <div className="game-main">
        {defeated && !report?.defeated && <p className="turn-error" role="alert">
          <b>Your regime has been overthrown. The game is over.</b> {headline?.severity === 'defeat' ? headline.message : ''} You can still review the final state.
        </p>}
        {!defeated && !report && headline && <p className="turn-status" role="status"><b>{headline.title}.</b> {headline.message}</p>}
        {!report && draftSummary && <p className="turn-status" role="status">Drafts · {draftSummary}</p>}
        {turnError && <p className="turn-error" ref={errorRef} tabIndex={-1} role="alert">
          {turnError} Week not advanced. Your drafts are retained; review your orders, then try again.
        </p>}

        {/* Mounted, hidden views retain map selection, unfinished forms and staged commands. */}
        <div className="game-workspace" hidden={showScenario || Boolean(report)}>
          <div id="section-world" className="section-view" hidden={activeSection !== 'world'}>
            {europe ? <div className="atlas-slot campaign-atlas-slot" ref={showAtlas ? atlasSlot : undefined} /> : <RegionMap state={state} inspect={regionInspection} />}
          </div>
          <div id="section-politics" className="section-view" hidden={activeSection !== 'politics'}>
            <section className="overview" aria-labelledby="politics-title">
              <h2 id="politics-title" className="sr-only">Politics</h2>
              <div className="group"><h3>Domestic affairs</h3><div className="card placeholder">
                <b>Domestic stability and regime management</b><p>Planned for a future update. Political mechanics are not implemented yet.</p>
              </div></div>
            </section>
          </div>
          <div id="section-economy" className="section-view" hidden={activeSection !== 'economy'}>
            <EconomyPanel week={state.week} economy={economy} onOpenReport={openLatestReport}
              fiscal={fiscal} onFiscalChange={(field, value) => onChangeDrafts({ ...drafts, fiscal: { ...proposedFiscal, [field]: value } })} />
          </div>
          <div id="section-diplomacy" className="section-view" hidden={activeSection !== 'diplomacy'}>
            <DiplomacyPanel europe={Boolean(europe)} state={state} pendingAction={diplomacy} onStageAction={action => onChangeDrafts({ ...drafts, diplomacy: action })} />
          </div>
          <div id="section-military" className="section-view" hidden={activeSection !== 'military'}>
            {state.strategicLand ? <StrategicMilitaryPanel key={state.week} state={state} drafts={drafts} numbers={numbers}
              selected={selectedUnits} setSelected={onSetSelected} onDrafts={onChangeDrafts} checkpoint={checkpoint} recentReports={earlierReports}
              inspectFront={inspectFront} active={active && activeSection === 'military' && !report && !showScenario}
              locate={(region, unit) => { setActiveSection('world'); onLocate(region, unit); }} />
              : <MilitaryPanel showMapSelection={Boolean(europe && activeSection === 'military' && selection.count)} mapSelection={europe && (
              <section className="card geo-military-selection" aria-label="Map selection">
                <h3>Map selection</h3>
                <p role="status">{selection.count} selected · {selection.strength.toLocaleString()} strength</p>
                <div className="geo-selection-actions">
                  <button type="button" onClick={() => setActiveSection('world')}>Return to map</button>
                  <button type="button" onClick={onClearSelection} disabled={!selection.count}>Clear selection</button>
                </div>
                <details><summary aria-controls="military-formations">Other divisions ({roster.length - selection.count})</summary></details>
                <ul id="military-formations">{[...selection.roster, ...roster.filter(unit => !selectedUnits.includes(unit.id))].map(formationRow)}</ul>
              </section>
            )} state={state} pendingOrders={military} forceNote={europe ? EUROPE_MILITARY_NOTICE : undefined}
              onStageOrder={command => onChangeDrafts({ ...drafts, military: [...military.filter(order => order.divisionId !== command.divisionId), command] })}
              onRemoveOrder={id => onChangeDrafts({ ...drafts, military: military.filter(order => order.divisionId !== id) })}
              onDiscardOrders={() => onChangeDrafts({ ...drafts, military: [] })} />}
          </div>
        </div>
        {report && latestReport && <WeeklyReportPanel key={report.week} active={active} report={report}
          availableWeeks={[latestReport.week, ...earlierReports.map(entry => entry.week)]}
          onSelectWeek={setReportWeek} onClose={() => { setReportWeek(null); if (state.strategicLand && report.militaryEvents.length) setActiveSection('military'); }}
          onInspectEngagement={state.strategicLand && report.week === latestReport.week ? id => { setInspectFront(id); setActiveSection('military'); setReportWeek(null); } : undefined}
          onOpenRegion={id => { setActiveSection('world'); if (europe) onLocate(id); else setRegionInspection({ id }); setReportWeek(null); }} />}
        <DetailPanel id="scenario-details" title="Scenario information" open={showScenario} onClose={() => setShowScenario(false)}>
          {latestReport && <button type="button" onClick={openLatestReport}>Open weekly report</button>}
          <p>{europe ? 'Europe 2023 · Licensed local review · ' + europe.identity.version
            : 'Local single-player prototype · Fictional test world. Temporary statistics and provisional rules, not balanced game values.'}</p>
          {europe && <>
            <p>{EUROPE_MILITARY_NOTICE}</p>
            <details>
              <summary>Sources and Licences</summary>
              <p>Heartland transformed and calibrated source data for the game. Source publishers do not endorse the game.</p>
              <ul>{[...europe.attribution.publishers, ...europe.attribution.other].filter(credit => credit.attribution).map(credit => (
                <li key={credit.publisher}>{credit.attribution}{credit.url && <> · <a href={credit.url}>Licence terms</a></>}</li>
              ))}</ul>
              <h3>OECD dataset citations</h3>
              <ul>{europe.attribution.oecdDatasets.map(dataset => <li key={dataset.dataflow}>
                OECD Data Explorer, {dataset.title} ({dataset.dataflow}, version {dataset.version})
              </li>)}</ul>
              <p>Credit the OECD using the applicable dataset citation when reusing these data or adaptations. Require downstream users to acknowledge the OECD as the source.</p>
              <ul>{['NOTICE.md', 'ATTRIBUTION.json', 'provenance.json'].map(file => <li key={file}>
                <a href={`${import.meta.env.BASE_URL}review/${europe.identity.id}/${europe.identity.version}/${file}`}>{file}</a>
              </li>)}</ul>
            </details>
          </>}
          <p>Next week resolves diplomacy and military orders, then applies fiscal drafts and advances the economy for the same week. Captured regions enter economic occupation and retain their legal owner. An invalid order rejects the entire week and retains every draft.</p>
          <p>{onSave ? "Heartland saves this game and its drafts in this browser. Clearing website data or Safari removing stored data can erase the save." : "Owner review · Local saves disabled."}</p>
          <h3>Country control</h3>
          <ul>{state.countries.map(country => <li key={country.id}>{country.name}: {country.controller === 'player' ? 'Player-controlled (you)' : europe ? 'AI-controlled' : `AI-controlled — ${AI_PRIORITIES[country.id].label}`}</li>)}</ul>
          <h3>Your regions</h3><ul>{regions.map(region => <li key={region.id}>{region.name}</li>)}</ul>
          <div className="scenario-save-actions">
            {onSave && <button type="button" onClick={onSave}>Save now</button>}
            <button type="button" onClick={() => { setShowScenario(false); onBack(); }}>Return to globe</button>
          </div>
        </DetailPanel>
      </div>

      <nav className="game-nav" aria-label="Game sections">
        {sections.map(section => <button key={section.id} type="button" aria-current={activeSection === section.id ? 'page' : undefined}
          aria-controls={`section-${section.id}`} onClick={() => { setMenuOpen(false); setActiveSection(section.id); setShowScenario(false); setReportWeek(null); }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={section.icon} /></svg>
          <span className="nav-label">{section.label}</span>
        </button>)}
      </nav>
    </div>
  );
}
