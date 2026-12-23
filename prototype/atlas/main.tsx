import { localNotice } from './notices';
import { useState, useEffect, useRef, useLayoutEffect, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import { Crest, Flag, I } from './Symbols';
import { Globe, type View, type Quality } from './globe';
import { type Country, type District, detailed } from './cartography';
import { begin, initial, step, type Match } from './session';
import { loadEconomyRuntime } from '../../src/game/economyRuntime';
import { reviewFiscalDraft } from '../../src/ui/fiscalDraft';
import type { PlayerDrafts } from '../../src/game/playerDrafts';
import { num, modes, mapAreas } from './layers';
import { greatCircle } from './measure';
import { Reports, fieldNames, labels as sectors } from './Reports';
import { Military, demoUnits } from './Military';
import { Territory } from './Territory';
import { External } from './External';

const sections = [
  ['world', 'Monde', 'world'],
  ['politics', 'Politique', 'parliament'],
  ['economy', 'Économie', 'graph'],
  ['diplomacy', 'Diplomatie', 'laurel'],
  ['military', 'Armée', 'shield'],
  ['logistics', 'Logistique', 'route'],
  ['research', 'Recherche', 'research'],
] as const;
type Section = (typeof sections)[number][0];
type Panel = Section | 'territory' | 'country' | 'setup' | null;
type Pop = 'orders' | 'alerts' | 'settings' | 'search' | 'restart' | null;
const names = {
  setup: 'Nouvelle partie',
  country: 'Atlas mondial',
  territory: 'Territoire',
  ...Object.fromEntries(sections.map((s) => [s[0], s[1]])),
} as Record<NonNullable<Panel>, string>;
const title = {
  orders: 'Ordres en attente',
  alerts: 'Journal',
  settings: 'Préférences',
  search: 'Rechercher',
  restart: 'Remplacer la session ?',
};
const labels = ['Calme', 'Manifestations', 'Troubles de masse', 'Risque de renversement'];
const sev = { critical: 'Critique', warning: 'Alerte', info: 'Information', defeat: 'Défaite' };
const toggle = (ids: string[], id: string) => (ids.includes(id) ? ids.filter((k) => k !== id) : [...ids, id]);
const delta = (x: number) => (x > 0 ? '+' : '') + num(x);
function Icon({
  icon,
  label,
  click,
  id,
  children,
  muted = false,
}: {
  icon: string;
  label: string;
  click: () => void;
  id?: string;
  children?: ReactNode;
  muted?: boolean;
}) {
  return (
    <button
      id={id}
      type="button"
      className="icon"
      title={label}
      aria-label={label}
      onClick={click}
      disabled={muted}
    >
      <I name={icon} />
      {children}
    </button>
  );
}
function Line({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(...values),
    min = Math.min(...values);
  return values.length > 1 ? (
    <svg className="spark" viewBox="0 0 90 32" aria-label="Évolution des semaines clôturées">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2"
        points={values
          .map(
            (n, i) =>
              (i * 88) / (values.length - 1) + 1 + ',' + (max === min ? 16 : 29 - ((n - min) / (max - min)) * 26),
          )
          .join(' ')}
      />
    </svg>
  ) : null;
}
function Dashboard({
  m,
  open,
  territory,
  crisis,
  watch,
  compare,
}: {
  m: Match;
  open: (s: Section) => void;
  territory: (id: string) => void;
  crisis: () => void;
  watch: string[];
  compare: (ids: string[]) => void;
}) {
  const { game, economy, history } = m,
    p = economy.player;
  const prior = history.at(-2)?.countries.find((c) => c.countryId === p.countryId);
  const zones = economy.session.summary.regions.filter((r) => r.controllerId === p.countryId);
  return (
    <div className="national">
      <div className="nation">
        <Flag id={p.countryId} />
        <div>
          <h2>{game.countries.find((c) => c.id === p.countryId)!.name}</h2>
          <span>{zones.length} territoires contrôlés</span>
        </div>
      </div>
      <div className="subhead">Indicateurs nationaux</div>
      {(
        [
          ['gdpReal', 'PIB réel', 'economy'],
          ['treasury', 'Trésorerie', 'economy'],
          ['stability', 'Stabilité', 'politics'],
        ] as const
      ).map(([field, label, key]) => {
        const d = prior ? p[field] - prior[field] : null;
        return (
          <button className="stat" key={field} onClick={() => open(key)}>
            <span>
              {label}
              <strong>
                {num(p[field])}
                {field === 'stability' && <small> / 100</small>}
              </strong>
            </span>
            <Line
              values={history.slice(-16).map((h) => h.countries.find((c) => c.countryId === p.countryId)![field])}
              color={d != null && d < 0 ? '#f68c7f' : '#75d7b6'}
            />
            <span className={d == null ? '' : d < 0 ? 'bad' : 'good'}>
              {d === null ? (field === 'stability' ? labels[p.unrestTier] : 'S1 · base') : delta(d)}
            </span>
          </button>
        );
      })}
      <div className="subhead">
        Territoires{' '}
        <button onClick={() => compare(zones.map((z) => z.regionId))} disabled={!zones.length}>
          Comparer
        </button>
      </div>
      {zones.map((z) => (
        <button key={z.regionId} className="zone" onClick={() => territory(z.regionId)}>
          <I name={watch.includes(z.regionId) ? 'bookmark' : 'pin'} size={17} />
          <b>{z.name}</b>
          <span>{num(z.population)} M hab.</span>
        </button>
      ))}
      <button className="story" onClick={crisis}>
        <I name="warn" />
        <span>
          <b>Revendications locales</b>
          <small>Crise politique · Démonstration</small>
        </span>
      </button>
      <div className="note">
        Scénario fictif · Unités du moteur par semaine. Les écarts comparent deux semaines clôturées.
      </div>
    </div>
  );
}
function App() {
  const [page, setPage] = useState<View['page']>('home'),
    [panel, setPanel] = useState<Panel>('setup'),
    [pop, setPop] = useState<Pop>(null);
  const [measure, points] = useState<View['measure']>(null),
    [sector, inspect] = useState('heavy_industry');
  const [mode, setMode] = useState(0),
    [quality, setQuality] = useState<Quality>('medium'),
    [showLabels, setLabels] = useState(true);
  const [match, set] = useState<Match>(),
    [choice, choose] = useState('alden'),
    [busy, wait] = useState(false),
    [error, fail] = useState('');
  const [selection, select] = useState<string[]>([]),
    [watch, follow] = useState<string[]>([]),
    [units, mark] = useState<string[]>([]),
    [demo, exercise] = useState(false);
  const [atlas, catalog] = useState<Country[]>([]),
    [country, pick] = useState<Country>(),
    [districts, regions] = useState<District[]>([]),
    [district, reg] = useState<District>();
  const [filter, search] = useState(''),
    [story, storyOpen] = useState(false),
    [speed, rate] = useState(1),
    [running, run] = useState(false);
  const [msg, text] = useState(''),
    [read, seen] = useState(0),
    [serial, newKey] = useState(0),
    [mine, onlyMine] = useState(true);
  const scene = useRef<Globe | null>(null),
    stage = useRef<HTMLCanvasElement>(null),
    overlay = useRef<HTMLCanvasElement>(null),
    info = useRef<HTMLSpanElement>(null),
    tooltip = useRef<HTMLSpanElement>(null);
  const [, redraw] = useState(0);
  const drawer = useRef<HTMLElement>(null),
    scroll = useRef<HTMLDivElement>(null);
  const play = page === 'play',
    m = play ? match : undefined,
    p = m?.economy.player,
    week = m?.game.week ?? 1,
    defeated = !!m?.economy.defeated;
  const review = m ? reviewFiscalDraft(m.runtime.api, m.economy, m.drafts.fiscal) : null;
  const pending = m ? m.drafts.military.length + Number(!!m.drafts.diplomacy) + (review?.commands.length ?? 0) : 0;
  const alerts = m?.log.filter((n) => n.concernsPlayer && n.week > read && n.severity !== 'info').length ?? 0;
  const map = m ? mapAreas(m, mode, sector) : [];
  const crisis = map.find((a) => a.crisis);
  function menu(value: Pop) {
    setPop(pop === value ? null : value);
    search('');
    if (value === 'settings' || value === 'restart') run(false);
  }
  function show(key: Panel) {
    setPanel(key);
    setPop(null);
    search('');
    if (scroll.current) scroll.current.scrollTop = 0;
  }
  function open(key: Section) {
    show(key);
    if (['military', 'logistics', 'diplomacy', 'research'].includes(key))
      setMode(({ military: 1, logistics: 5, diplomacy: 4, research: 9 } as Record<string, number>)[key]);
  }
  function territory(id: string, multi = false, focus = true) {
    select(multi ? toggle(selection, id) : [id]);
    storyOpen(false);
    show('territory');
    if (focus) scene.current?.locate(id);
  }
  function showCrisis() {
    if (!crisis) return;
    territory(crisis.id);
    storyOpen(true);
    setMode(6);
  }
  function mapClick(id: string, multi: boolean, kind: Parameters<View['onClick']>[2]) {
    if (kind === 'area') {
      if (multi && selection.length === 1 && selection[0] === id) {
        select([]);
        show('world');
        return;
      }
      territory(id, multi, false);
    }
    if (kind === 'unit') {
      open('military');
      mark(multi ? toggle(units, id) : [id]);
    }
    if (kind === 'country') {
      const c = atlas.find((c) => c.id === id);
      if (!c) return;
      if (country?.code !== c.code) regions([]);
      pick(c);
      reg(undefined);
      show('country');
      scene.current?.fly(c.label, c.zoom);
    }
    if (kind === 'district') {
      const d = districts.find((d) => d.id === id);
      reg(d);
      show('country');
      if (d) scene.current?.fly(d.label, 26);
    }
  }
  function back() {
    run(false);
    points(null);
    setPop(null);
    setPage('home');
    fail('');
  }
  async function start() {
    if (busy) return;
    wait(true);
    fail('');
    try {
      const runtime = await loadEconomyRuntime();
      const fresh = begin(choice, runtime);
      points(null);
      set(fresh);
      select([]);
      mark([]);
      exercise(false);
      follow([]);
      pick(undefined);
      regions([]);
      reg(undefined);
      setMode(0);
      run(false);
      seen(0);
      rate(1);
      newKey((k) => k + 1);
      setPage('play');
      show('world');
    } catch (e) {
      fail(String(e));
    } finally {
      wait(false);
    }
  }
  function edit(part: Partial<PlayerDrafts>) {
    run(false);
    fail('');
    set((old) => (old ? { ...old, drafts: { ...old.drafts, ...part } } : old));
  }
  function advance() {
    if (!m || defeated) return;
    try {
      const next = step(m);
      set(next);
      fail('');
      const critical = next.economy.notices.find(
        (n) => n.concernsPlayer && ['critical', 'defeat'].includes(n.severity),
      );
      if (critical || next.economy.defeated) {
        run(false);
        setPop('alerts');
      } else if (pending) text('Ordres traités · Semaine ' + next.game.week);
    } catch (e) {
      fail(e instanceof Error ? e.message : String(e));
      run(false);
    }
  }
  const military = !!m && (mode === 1 || panel === 'military'),
    demoActive = !!m && demo && panel === 'military';
  const formations =
    !m || !military
      ? []
      : demoActive
        ? demoUnits(m.game)
        : m.game.divisions
            .filter((u) => u.ownerId === m.game.playerCountryId)
            .map((u) => {
              const order = m.drafts.military.find((c) => c.divisionId === u.id)?.order ?? u.order;
              return {
                id: u.id,
                regionId: u.regionId,
                name: u.name,
                target: order.kind === 'defend' ? undefined : order.targetRegionId,
              };
            });
  const view: View = {
    page,
    mode,
    measure,
    onMeasure: points,
    quality,
    areas: demoActive && mode === 1 ? map.map((row) => ({ ...row, text: '', color: '#547284' })) : map,
    selected: selection,
    watch,
    units: formations,
    unitIds: units,
    labels: showLabels,
    inset: 0,
    country,
    district,
    demo: demoActive,
    linked: mode === 5,
    routes: m
      ? m.game.regions.flatMap((r) =>
          r.adjacentRegionIds.filter((id) => id < r.id).map((id) => [id, r.id] as [string, string]),
        )
      : [],
    onClick: mapClick,
    onAtlas: catalog,
    onDistricts: regions,
    onStatus: text,
  };
  useLayoutEffect(() => {
    scene.current = new Globe(stage.current!, overlay.current!, info.current!, tooltip.current!, view);
    return () => scene.current?.dispose();
  }, []);
  useLayoutEffect(() => {
    view.inset = drawer.current?.offsetWidth ?? 0;
    scene.current?.set(view);
  });
  useEffect(() => {
    const onSize = () => redraw((i) => i + 1);
    window.addEventListener('resize', onSize);
    return () => window.removeEventListener('resize', onSize);
  }, []);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => text(''), 3700);
    return () => clearTimeout(t);
  }, [msg]);
  useEffect(() => {
    if (!running || !play || defeated) return;
    const timer = setTimeout(advance, 8000 / speed);
    return () => clearTimeout(timer);
  }, [running, speed, match, play, defeated]);
  useEffect(() => {
    const pause = () => {
      if (document.hidden) run(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pop) menu(null);
        else if (measure) points(null);
        else if (page === 'setup' && panel === 'setup') back();
        else show(page === 'setup' ? 'setup' : null);
        return;
      }
      if (
        page === 'home' ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        /INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement).tagName)
      )
        return;
      if (e.key === '/' || e.key === '?') {
        e.preventDefault();
        menu(e.key === '/' ? 'search' : 'settings');
        return;
      }
      if (pop) return;
      if (e.code === 'Space' && play && !defeated) {
        e.preventDefault();
        if (!e.repeat) run((r) => !r);
      }
      if (e.key === '+' || e.key === '=') scene.current?.zoom(1.33);
      if (e.key === '-') scene.current?.zoom(0.75);
      if (e.key.toLowerCase() === 'r') points(measure ? null : []);
      if (e.key === 'Home') play ? scene.current?.locate() : scene.current?.world();
      if (e.key.startsWith('Arrow')) {
        e.preventDefault();
        scene.current?.pan(
          e.key === 'ArrowRight' ? -63 : e.key === 'ArrowLeft' ? 63 : 0,
          e.key === 'ArrowDown' ? -63 : e.key === 'ArrowUp' ? 63 : 0,
        );
      }
      if (!play) return;
      if (/^Digit\d$/.test(e.code)) setMode((+e.code.at(-1)! + 9) % 10);
      if (/^F[1-7]$/.test(e.key)) {
        e.preventDefault();
        open(sections[Number(e.key[1]) - 1][0]);
      }
    };
    window.addEventListener('keydown', key);
    document.addEventListener('visibilitychange', pause);
    return () => {
      window.removeEventListener('keydown', key);
      document.removeEventListener('visibilitychange', pause);
    };
  });
  function onRegion(id: string) {
    territory(id);
  }
  const matches = (a: string) =>
    a
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .includes(
        filter
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .trim()
          .toLowerCase(),
      );
  const sideClass =
    panel === 'economy' || panel === 'politics'
      ? 'wide'
      : panel === 'world' || panel === 'setup' || panel === 'country'
        ? 'narrow'
        : '';
  const current = panel === 'territory' || panel === 'country' ? 'world' : panel;
  const upper = page !== 'home';
  function searchBar() {
    return (
      <label className="searchbox">
        <I name="search" size={17} />
        <input
          autoFocus
          value={filter}
          onChange={(e) => search(e.target.value)}
          placeholder="Pays ou territoire"
          aria-label="Pays ou territoire"
        />
      </label>
    );
  }
  return (
    <main className={page}>
      <canvas id="globe" ref={stage} aria-label="Globe interactif. Glisser pour tourner, molette pour zoomer." />
      <canvas className="glyphs" ref={overlay} aria-hidden="true" />
      <span ref={tooltip} className="tip" hidden />
      <span ref={info} className="coordinates" hidden={!upper} />
      {page === 'home' && (
        <div className="splash">
          <div className="mark">
            <span />
            <Crest />
            <span />
          </div>
          <h1>HEARTLAND</h1>
          <div className="start-actions">
            <button
              id="start"
              className="primary"
              onClick={() => {
                setPage('setup');
                show('setup');
                pick(undefined);
                reg(undefined);
                regions([]);
                setMode(0);
              }}
            >
              <I name="play" size={17} />
              Nouvelle partie
            </button>
            <button
              id="resume"
              className="secondary"
              disabled={!match}
              title={
                match
                  ? 'Reprendre cette session · Semaine ' + match.game.week
                  : 'Aucune partie ouverte dans cet onglet'
              }
              onClick={() => {
                setPage('play');
                show('world');
              }}
            >
              <I name="resume" size={18} />
              Reprendre
            </button>
          </div>
        </div>
      )}
      {upper && (
        <>
          <header className="top">
            <button id="home" title="Menu principal · La session reste ouverte dans cet onglet" onClick={back}>
              <Crest />
              <span>HEARTLAND</span>
            </button>
            {play ? (
              <nav aria-label="Sections">
                {sections.map(([key, label, icon], i) => (
                  <button
                    key={key}
                    data-section={key}
                    title={label + ' · F' + (i + 1)}
                    className={current === key ? 'on' : ''}
                    onClick={() => (panel === key ? show(null) : open(key))}
                  >
                    <I name={icon} />
                    <span>{label}</span>
                  </button>
                ))}
              </nav>
            ) : (
              <div className="setup-title">Atlas mondial</div>
            )}
            <div className="tools">
              <Icon icon="search" click={() => menu('search')} label="Rechercher un pays ou territoire (/)" />
              {m && (
                <Icon icon="bell" click={() => menu('alerts')} label="Journal des événements">
                  {alerts > 0 && <em>{alerts}</em>}
                </Icon>
              )}
              <Icon
                id="settings"
                icon="gear"
                click={() => menu('settings')}
                label="Préférences et raccourcis (?)"
              />
            </div>
          </header>
          {m && p && (
            <div className="status">
              <button className="power" onClick={() => open('world')}>
                <Flag id={p.countryId} />
                {p.name}
              </button>
              <button onClick={() => open('economy')} title="PIB réel de la semaine à prix constants">
                <I name="graph" size={17} />
                <span>PIB réel</span>
                <b>{num(p.gdpReal)}</b>
              </button>
              <button onClick={() => open('economy')} title="Trésorerie en unités du moteur">
                <I name="coin" size={17} />
                <span>Trésorerie</span>
                <b>{num(p.treasury)}</b>
              </button>
              <button onClick={() => open('politics')} title="Stabilité politique sur 100">
                <I name="parliament" size={17} />
                <span>Stabilité</span>
                <b>{num(p.stability)}</b>
              </button>
              <button className="orderCount" onClick={() => menu('orders')}>
                <I name="list" size={17} />
                Ordres <b>{pending}</b>
              </button>
              <div className="clock">
                <strong>Semaine {week}</strong>
                <button
                  disabled={defeated}
                  title={running ? 'Pause (Espace)' : 'Lancer le temps (Espace)'}
                  aria-label={running ? 'Pause' : 'Lecture'}
                  className="clockplay"
                  onClick={() => run(!running)}
                >
                  <I name={running ? 'pause' : 'play'} size={15} />
                </button>
                {[1, 2, 4].map((v) => (
                  <button
                    key={v}
                    title={'Une semaine toutes les ' + 8 / v + ' s · cadence de démonstration'}
                    onClick={() => rate(v)}
                    className={speed === v ? 'on' : ''}
                  >
                    {v}×
                  </button>
                ))}
                <button
                  id="next"
                  data-week={week}
                  title="Résoudre une seule semaine"
                  aria-label="Avancer d’une semaine"
                  disabled={defeated}
                  onClick={() => {
                    run(false);
                    advance();
                  }}
                >
                  <I name="next" size={17} />
                </button>
              </div>
            </div>
          )}
          {panel && (
            <aside ref={drawer} className={'drawer ' + sideClass}>
              <div className="drawtitle">
                <h2>{panel === 'world' ? 'Tableau de bord' : names[panel]}</h2>
                <Icon icon="close" label="Réduire le panneau" click={() => show(null)} />
              </div>
              <div ref={scroll} className="scroll">
                {panel === 'setup' && (
                  <>
                    <div className="eyebrow">Scénario fictif · Solo</div>
                    <h3>Choisir une puissance</h3>
                    <p className="note">
                      Trois puissances, six territoires et deux adversaires IA sur une île imaginaire. Les pays du
                      globe sont consultables dans l’atlas.
                    </p>
                    {initial.countries.map((c) => (
                      <button
                        key={c.id}
                        onClick={() => choose(c.id)}
                        className={'choice ' + (choice === c.id ? 'on' : '')}
                      >
                        <Flag id={c.id} />
                        <span>
                          <b>{c.name}</b>
                          <small>
                            {initial.regions
                              .filter((r) => r.ownerId === c.id)
                              .map((r) => r.name)
                              .join(' · ')}
                          </small>
                        </span>
                        {choice === c.id && <I name="check" />}
                      </button>
                    ))}
                    <button
                      id="launch"
                      className="primary"
                      disabled={busy}
                      onClick={() => (match ? menu('restart') : start())}
                    >
                      <I name="play" size={16} />
                      {busy
                        ? 'Initialisation…'
                        : 'Jouer avec ' + initial.countries.find((c) => c.id === choice)?.name}
                    </button>
                    <p className="note">
                      Vous pouvez reprendre la partie tant que cet onglet reste ouvert. Recharger la page
                      réinitialise la session.
                    </p>
                  </>
                )}
                {panel === 'country' && country && (
                  <>
                    <div className="eyebrow">Natural Earth · Géographie</div>
                    <h3>{country.name}</h3>
                    <p className="note">
                      {country.continent} · {country.region}
                    </p>
                    <div className="datum">
                      <b>Latitude de référence</b>
                      <span>{num(country.label[1])}°</span>
                    </div>
                    <div className="datum">
                      <b>Longitude de référence</b>
                      <span>{num(country.label[0])}°</span>
                    </div>
                    {district && (
                      <div className="notice">
                        <b>{district.name}</b>
                        <p className="note">Unité administrative · Natural Earth</p>
                      </div>
                    )}
                    <p className="note">
                      Ces frontières documentent le fond géographique. Aucun chiffre de la campagne fictive ne
                      s’applique à ce pays.
                    </p>
                    <button
                      className="secondary"
                      onClick={() => {
                        if (play) scene.current?.locate();
                        else scene.current?.world();
                        show(play ? 'world' : 'setup');
                      }}
                    >
                      {play ? 'Retour à la campagne' : 'Choisir une puissance'}
                    </button>
                    {detailed.includes(country.code) ? (
                      <>
                        <div className="subhead">Découpages · {districts.length}</div>
                        {districts.length > 0 && (
                          <input
                            className="find"
                            aria-label="Filtrer les divisions administratives"
                            placeholder="Filtrer les territoires"
                            value={filter}
                            onChange={(e) => search(e.target.value)}
                          />
                        )}
                        {districts
                          .filter((d) => matches(d.name))
                          .map((d) => (
                            <button key={d.id} className="zone" onClick={() => mapClick(d.id, false, 'district')}>
                              <I name="pin" size={16} />
                              {d.name}
                            </button>
                          ))}
                      </>
                    ) : (
                      <p className="note">
                        Découpage détaillé disponible pour la France, l’Allemagne, le Royaume-Uni, l’Italie, la
                        Pologne et la Turquie.
                      </p>
                    )}
                  </>
                )}
                {m && (
                  <>
                    {panel === 'world' && (
                      <Dashboard
                        m={m}
                        open={open}
                        territory={onRegion}
                        crisis={showCrisis}
                        watch={watch}
                        compare={(ids) => {
                          select(ids);
                          show('territory');
                          scene.current?.locate();
                        }}
                      />
                    )}
                    {panel === 'territory' && (
                      <Territory
                        match={m}
                        ids={selection}
                        onSelect={select}
                        onMode={setMode}
                        watch={watch}
                        onWatch={(ids, add) =>
                          follow(add ? [...new Set([...watch, ...ids])] : watch.filter((i) => !ids.includes(i)))
                        }
                        crisisOpen={story}
                        onCrisis={storyOpen}
                      />
                    )}
                    {panel === 'politics' && (
                      <button className="story first" onClick={showCrisis}>
                        <I name="warn" />
                        <span>
                          <b>Revendications locales · {crisis?.name}</b>
                          <small>Démonstration · Population et élites</small>
                        </span>
                      </button>
                    )}
                    {(panel === 'economy' || panel === 'politics') && (
                      <Reports
                        mode={panel}
                        game={m.game}
                        economy={m.economy}
                        runtime={m.runtime}
                        history={m.history}
                        fiscal={m.drafts.fiscal}
                        onFiscal={(fiscal) => edit({ fiscal })}
                        onRegion={onRegion}
                      />
                    )}
                    {(['diplomacy', 'logistics', 'research'] as Panel[]).includes(panel) && (
                      <External
                        mode={panel as 'diplomacy' | 'logistics' | 'research'}
                        game={m.game}
                        economy={m.economy}
                        order={m.drafts.diplomacy}
                        onOrder={(diplomacy) => edit({ diplomacy })}
                        onRegion={onRegion}
                      />
                    )}
                  </>
                )}
              </div>
            </aside>
          )}
          {m && (
            <div key={serial} className="mil-shell" hidden={panel !== 'military'}>
              <Military
                game={m.game}
                order={m.drafts.military[0] ?? null}
                onOrder={(order) => edit({ military: order ? [order] : [] })}
                onRegion={(id) => {
                  select([id]);
                  scene.current?.locate(id);
                }}
                selected={units}
                onSelect={mark}
                demo={demo}
                onDemo={(v) => {
                  exercise(v);
                  mark([]);
                  setMode(1);
                  scene.current?.locate();
                }}
              />
            </div>
          )}
          {!panel && (
            <button className="restore" onClick={() => show(play ? 'world' : 'setup')}>
              <I name="menu" />
              {play ? 'Tableau de bord' : 'Nouvelle partie'}
            </button>
          )}
          <div className="zoom">
            <Icon icon="plus" label="Zoom avant (+)" click={() => scene.current?.zoom(1.48)} />
            <Icon icon="minus" label="Zoom arrière (−)" click={() => scene.current?.zoom(0.68)} />
            <button
              className={'icon ruler ' + (measure ? 'on' : '')}
              aria-pressed={!!measure}
              title="Distance à vol d’oiseau (R)"
              aria-label="Mesurer une distance"
              onClick={() => points(measure ? null : [])}
            >
              <I name="ruler" />
            </button>
            <Icon icon="world" label="Globe entier" click={() => scene.current?.world()} />
            {play && (
              <Icon
                icon="locate"
                label="Recentrer la campagne (Début)"
                click={() => {
                  scene.current?.locate();
                  if (panel === 'country') show('world');
                }}
              />
            )}
          </div>
          {measure && (
            <div className="distance">
              <b>
                {measure.length < 2
                  ? 'Choisissez le point ' + (measure.length === 0 ? 'A' : 'B')
                  : 'A – B · ≈ ' + greatCircle(measure[0], measure[1]).km.toLocaleString('fr-FR') + ' km'}
              </b>
              <span>À vol d’oiseau · Repère visuel</span>
              <button aria-label="Fermer la mesure" onClick={() => points(null)}>
                <I name="close" />
              </button>
            </div>
          )}
          {play ? (
            <div className="dock">
              <div className="caption">
                <strong>{modes[mode][0]}</strong>
                {mode === 9 && m && (
                  <select
                    aria-label="Ressource ou filière"
                    value={sector}
                    onChange={(e) => inspect(e.target.value)}
                  >
                    {m.economy.player.sectors.map((s) => (
                      <option key={s.sectorId} value={s.sectorId}>
                        {sectors[s.sectorId] || s.name}
                      </option>
                    ))}
                  </select>
                )}
                <span>
                  {demoActive ? 'Exercice collectif fictif' : modes[mode][2]}
                  {mode === 6 || mode === 7 ? ' · Démo' : mode === 5 ? ' · Traits de voisinage' : ''}
                </span>
              </div>
              <div className="layers">
                {modes.map(([label, icon, hint], i) => (
                  <button
                    data-layer={i}
                    data-hint={label}
                    key={label}
                    aria-label={label}
                    title={label + ' · ' + hint + ' (' + ((i + 1) % 10) + ')'}
                    aria-pressed={mode === i}
                    className={mode === i ? 'on' : ''}
                    onClick={() => setMode(i)}
                  >
                    <I name={icon} size={20} />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="guidance">
              Glisser pour tourner <span>·</span> Molette pour zoomer <span>·</span> Cliquer pour explorer
            </div>
          )}
          {play && (
            <div className="stage-note">
              Scénario fictif · {defeated ? 'Partie terminée' : running ? 'En cours' : 'En pause'}
            </div>
          )}
          {pop && (
            <>
              <button className="scrim" aria-label="Fermer" onClick={() => menu(null)} />
              <section className="popup" role="dialog" aria-label={title[pop]}>
                <div className="drawtitle">
                  <h2>{title[pop]}</h2>
                  <Icon icon="close" label="Fermer" click={() => menu(null)} />
                </div>
                <div className="scroll">
                  {pop === 'restart' && (
                    <>
                      <p>
                        La session de {match?.economy.player.name} à la semaine {match?.game.week} sera remplacée.
                      </p>
                      <button className="primary" disabled={busy} onClick={start}>
                        Confirmer la nouvelle partie
                      </button>
                      <button className="secondary" onClick={() => menu(null)}>
                        Annuler
                      </button>
                    </>
                  )}
                  {pop === 'settings' && (
                    <>
                      <div className="subhead">Qualité du rendu</div>
                      <div className="switch">
                        {(['low', 'medium', 'high'] as const).map((q, i) => (
                          <button
                            key={q}
                            className={quality === q ? 'on' : ''}
                            data-quality={q}
                            onClick={() => setQuality(q)}
                          >
                            {['Éco', 'Standard', 'Haute'][i]}
                          </button>
                        ))}
                      </div>
                      <label className="zone">
                        <input type="checkbox" checked={showLabels} onChange={(e) => setLabels(e.target.checked)} />{' '}
                        Afficher les noms
                      </label>
                      <div className="subhead">Commandes</div>
                      {[
                        ['Déplacer la carte', 'Glisser / flèches'],
                        ['Zoom', 'Molette / + et −'],
                        ['Recentrer', 'Début'],
                        ['Mesurer sur le globe', 'R'],
                        ['Sélection multiple', 'Maj + clic'],
                        ['Pause ou lecture', 'Espace'],
                        ['Sections', 'F1 à F7'],
                        ['Cartes', '1 à 0'],
                        ['Recherche', '/'],
                        ['Fermer', 'Échap'],
                      ].map(([key, b]) => (
                        <div key={key} className="datum">
                          {key}
                          <kbd>{b}</kbd>
                        </div>
                      ))}
                      <p className="note">
                        Prototype 2.0 ·{' '}
                        {stage.current?.dataset.renderer === 'webgl2' ? 'WebGL 2' : 'Rendu logiciel'}
                        <br />
                        L’horloge enchaîne les semaines du moteur à une cadence de démonstration (8, 4 ou 2
                        secondes). Les brouillons en attente sont appliqués au passage suivant.
                      </p>
                      <p className="note">
                        Les mesures suivent le grand cercle sur une Terre sphérique. Elles ne fixent aucun temps de
                        trajet. L’île et ses reliefs sont fictifs.
                      </p>
                      <a href="./geography/NATURAL-EARTH.txt" target="_blank" rel="noreferrer">
                        Atlas et ombrage · Natural Earth
                      </a>
                    </>
                  )}
                  {pop === 'search' && (
                    <>
                      {searchBar()}
                      {map
                        .filter((a) => matches(a.name))
                        .map((a) => (
                          <button className="zone" key={a.id} onClick={() => territory(a.id)}>
                            <I name="pin" />
                            <b>{a.name}</b>
                            <span>Fictif</span>
                          </button>
                        ))}
                      {atlas
                        .filter((c) => matches(c.name + ' ' + c.code))
                        .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
                        .map((c) => (
                          <button className="zone" key={c.id} onClick={() => mapClick(c.id, false, 'country')}>
                            <I name="world" size={15} />
                            {c.name}
                          </button>
                        ))}
                    </>
                  )}
                  {pop === 'orders' && m && (
                    <>
                      <p>Les ordres sont exécutés ensemble au prochain changement de semaine.</p>
                      {review?.groups.flatMap((g) =>
                        g.fields
                          .filter((f) => f.pending)
                          .map((f) => (
                            <div key={f.key} className="datum">
                              <span>{fieldNames[f.key]}</span>
                              <b>
                                {num(100 * f.current)} % → {f.proposed} %
                              </b>
                            </div>
                          )),
                      )}
                      {m.drafts.military.map((d) => (
                        <div key={d.divisionId} className="datum">
                          <span>{m.game.divisions.find((a) => a.id === d.divisionId)?.name}</span>
                          <b>
                            {d.order.kind === 'defend'
                              ? 'Défense'
                              : (d.order.kind === 'move' ? 'Mouvement' : 'Attaque') +
                                ' · ' +
                                m.game.regions.find(
                                  (a) => a.id === ('targetRegionId' in d.order ? d.order.targetRegionId : ''),
                                )?.name}
                          </b>
                        </div>
                      ))}
                      {review?.error && <p className="bad">{review.error}</p>}
                      {[
                        ['economy', 'Budget', review?.commands.length],
                        ['military', 'Armée', m.drafts.military.length],
                        ['diplomacy', 'Diplomatie', Number(!!m.drafts.diplomacy)],
                      ].map(([id, name, count]) => (
                        <button className="zone" key={id} onClick={() => open(id as Section)}>
                          {name}
                          <span>{count} en attente</span>
                        </button>
                      ))}
                      <button
                        className="secondary"
                        disabled={!pending}
                        onClick={() => edit({ military: [], diplomacy: null, fiscal: {} })}
                      >
                        Effacer les brouillons
                      </button>
                    </>
                  )}
                  {pop === 'alerts' && m && (
                    <>
                      <button className="story first" onClick={showCrisis}>
                        <I name="warn" />
                        <span>
                          <b>{crisis?.name} · Revendications locales</b>
                          <small>Démonstration indépendante du moteur</small>
                        </span>
                      </button>
                      <div className="datum">
                        <label>
                          <input type="checkbox" checked={mine} onChange={(e) => onlyMine(e.target.checked)} /> Ma
                          puissance
                        </label>
                        <button onClick={() => seen(week)}>Tout marquer lu</button>
                      </div>
                      {!m.log.some((n) => !mine || n.concernsPlayer) && (
                        <p className="note">Aucune notification économique pour cette sélection.</p>
                      )}
                      {m.log
                        .filter((n) => !mine || n.concernsPlayer)
                        .map((n, i) => (
                          <div className={'notice ' + n.severity} key={i}>
                            <small>
                              S{n.week} · {sev[n.severity]} {n.week > read ? '· Nouveau' : ''}
                            </small>
                            <b>{localNotice(n, m.game)[0]}</b>
                            <p>{localNotice(n, m.game)[1]}</p>
                            <details>
                              <summary>Texte source du moteur</summary>
                              {n.message}
                            </details>
                            <button onClick={() => (n.regionId ? territory(n.regionId) : open('economy'))}>
                              Examiner
                            </button>
                          </div>
                        ))}
                    </>
                  )}
                </div>
              </section>
            </>
          )}
        </>
      )}
      {(error || msg) && (
        <button
          role="status"
          className={'toast ' + (error ? 'error' : '')}
          onClick={() => {
            fail('');
            text('');
          }}
        >
          {error || msg} <I name="close" size={16} />
        </button>
      )}
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
