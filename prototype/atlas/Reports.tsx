import { useId, useState, type ReactNode } from 'react';
import type { CountryEconomyView, EconomySnapshot, EconomyRuntime } from '../../src/game/economyBridge.ts';
import type { GameState } from '../../src/game/models.ts';
import type { FiscalDraft } from '../../src/game/playerDrafts.ts';
import { reviewFiscalDraft } from '../../src/ui/fiscalDraft.ts';
import './reports.css';

type Summary = EconomySnapshot['session']['summary'];
type Nation = CountryEconomyView;
type ReportProps = {
  mode: 'economy' | 'politics';
  game: GameState;
  economy: EconomySnapshot;
  runtime: EconomyRuntime;
  history: Summary[];
  fiscal: FiscalDraft;
  onFiscal: (draft: FiscalDraft) => void;
  onRegion: (id: string) => void;
};
type Focus = {
  week: Summary;
  baseline?: Summary;
  nation: Nation;
  prior?: Nation;
  onRegion: ReportProps['onRegion'];
};

const unrest = ['Calme', 'Manifestations', 'Troubles de masse', 'Risque de renversement'];
export const labels: Record<string, string> = {
  agriculture: 'Agriculture',
  mining: 'Mines',
  hydrocarbons: 'Hydrocarbures',
  electricity: 'Électricité',
  heavy_industry: 'Industrie lourde',
  manufacturing: 'Fabrication',
  consumer_goods: 'Biens de consommation',
  military_industry: 'Industrie militaire',
  construction: 'Construction',
  services: 'Services',
  cereals: 'céréales',
  other_agri: 'autres produits agricoles',
  iron_ore: 'minerai de fer',
  nonferrous_ore: 'minerais non ferreux',
  strategic_minerals: 'minéraux stratégiques',
  uranium: 'uranium',
  coal: 'charbon',
  crude_oil: 'pétrole brut',
  natural_gas: 'gaz naturel',
  fuels: 'carburants',
  steel: 'acier',
  aluminium: 'aluminium',
  chemicals: 'produits chimiques',
  cement: 'ciment',
  machinery: 'machines',
  electronic_components: 'composants électroniques',
  semiconductors: 'semi-conducteurs',
  vehicles: 'véhicules',
  processed_food: 'aliments transformés',
  everyday_goods: 'biens courants',
  durable_goods: 'biens durables',
  small_arms: 'armes légères',
  munitions: 'munitions',
  military_vehicles: 'véhicules militaires',
  military_aircraft: 'avions militaires',
  naval_vessels: 'navires militaires',
  construction_materials: 'matériaux de construction',
  construction_services: 'travaux',
  general_services: 'services généraux',
  tech_services: 'technologie, finance et services aux entreprises',
};
export const fieldNames: Record<keyof FiscalDraft, string> = {
  income: 'Revenus',
  consumption: 'Consommation',
  corporate: 'Bénéfices des sociétés',
  administration: 'Administration',
  social: 'Protection sociale',
  infrastructure: 'Infrastructures',
  military: 'Défense',
};
type Value = number | string | null;
type Unit = 'amount' | 'rate' | 'score' | 'people' | 'count';
const suffix = { amount: '', rate: ' %', score: ' / 100', people: ' M', count: '' };
const decimal = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const precise = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 4 });
function show(value: Value, unit: Unit = 'amount', delta = false, expanded = false) {
  if (typeof value !== 'number') return value ?? '—';
  const n = unit === 'rate' ? value * 100 : value;
  const end = delta && unit === 'rate' ? ' pp' : delta && unit === 'score' ? ' pts' : suffix[unit];
  const sign = n < 0 ? '−' : n > 0 && delta ? '+' : '';
  const mag = Math.abs(n);
  if (mag > 0 && mag < 0.00005) return '≈ 0' + end;
  return (
    sign +
    (expanded || (mag > 0 && mag < 0.05)
      ? precise.format(mag)
      : unit === 'count'
        ? String(mag)
        : decimal.format(mag)) +
    end
  );
}
function difference(value: number | null, old?: number | null) {
  return value == null || old == null ? null : value - old;
}
function csv(file: string, rows: Value[][]) {
  const quote = (v: Value) =>
    typeof v === 'number' ? String(v).replace('.', ',') : '"' + (v ?? '').replaceAll('"', '""') + '"';
  const data = rows.map((row) => row.map(quote).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF', data], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'heartland-' + file + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function Export({ file, rows }: { file: string; rows: Value[][] }) {
  return (
    <button
      type="button"
      className="hrp-action"
      disabled={rows.length < 2}
      title="Exporter les lignes en CSV"
      onClick={() => csv(file, rows)}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        width="14"
        height="14"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      >
        <path d="M8 1v9M4 6l4 4 4-4M2 10v4h12v-4" />
      </svg>
      CSV
    </button>
  );
}

type Row = { name: string; values: Value[]; units?: Unit[]; note?: string; onClick?: () => void; more?: ReactNode };
function Sheet({
  file,
  title,
  columns,
  rows,
  order = -1,
  controls,
}: {
  file: string;
  title: string;
  columns: string[];
  rows: Row[];
  order?: number;
  controls?: ReactNode;
}) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState({ col: order, desc: true });
  const [expanded, setExpanded] = useState(false);
  const norm = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const matches = rows.filter((row) => norm(row.name + ' ' + (row.note ?? '')).includes(norm(query.trim())));
  const at = (row: Row) => (sort.col === 0 ? row.name : row.values[sort.col - 1]);
  if (sort.col >= 0)
    matches.sort((a, b) => {
      const x = at(a),
        y = at(b);
      if (x == null || y == null) return Number(x == null) - Number(y == null);
      const cmp = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'fr');
      return sort.desc ? -cmp : cmp;
    });
  const units = {
    amount: 'unités illustratives',
    rate: '%',
    people: 'millions',
    score: 'points / 100',
    count: 'nombre',
  };
  const data: Value[][] = [
    [columns[0], ...columns.slice(1).flatMap((c) => [c, 'Unité']), 'Précision'],
    ...matches.map((r) => [
      r.name,
      ...r.values.flatMap((v, i) => {
        const unit = r.units?.[i] ?? 'amount';
        const delta = columns[i + 1].startsWith('Δ');
        return [
          unit === 'rate' && typeof v === 'number' ? v * 100 : v,
          typeof v === 'string'
            ? ''
            : delta && unit === 'rate'
              ? 'pp'
              : delta && unit === 'score'
                ? 'points'
                : units[unit],
        ];
      }),
      r.note ?? '',
    ]),
  ];
  return (
    <section className="hrp-sheet" aria-label={title}>
      <div className="hrp-line">
        <h3>{title}</h3>
        <div className="hrp-time">
          <button
            type="button"
            className="hrp-digits"
            aria-pressed={expanded}
            title="Afficher jusqu’à quatre décimales"
            aria-label="Afficher jusqu’à quatre décimales"
            onClick={() => setExpanded(!expanded)}
          >
            0,0000
          </button>
          <Export file={file} rows={data} />
        </div>
      </div>
      <div className="hrp-line hrp-filter">
        <input
          type="search"
          aria-label={'Filtrer • ' + title}
          value={query}
          onChange={(e) => setQuery(e.currentTarget.value)}
          placeholder={'Filtrer • ' + matches.length + ' / ' + rows.length}
        />
        {controls}
      </div>
      <div className="hrp-wrap">
        <table aria-label={title}>
          <thead>
            <tr>
              {columns.map((col, i) => (
                <th
                  key={i}
                  scope="col"
                  aria-sort={sort.col !== i ? 'none' : sort.desc ? 'descending' : 'ascending'}
                >
                  <button
                    type="button"
                    onClick={() => setSort({ col: i, desc: sort.col === i ? !sort.desc : i > 0 })}
                  >
                    {col} <span aria-hidden="true">{i !== sort.col ? '↕' : sort.desc ? '↓' : '↑'}</span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          {matches.map((row) => (
            <tbody key={row.name}>
              <tr>
                <th scope="row">
                  {row.onClick ? (
                    <button
                      type="button"
                      className="hrp-link"
                      onClick={row.onClick}
                      aria-expanded={row.more === undefined ? undefined : !!row.more}
                    >
                      {row.name} {row.more ? '−' : '›'}
                    </button>
                  ) : (
                    row.name
                  )}
                  {row.note && <small>{row.note}</small>}
                </th>
                {row.values.map((v, i) => (
                  <td
                    key={i}
                    title={
                      typeof v === 'number' ? precise.format(v * (row.units?.[i] === 'rate' ? 100 : 1)) : undefined
                    }
                  >
                    {show(v, row.units?.[i], columns[i + 1].startsWith('Δ'), expanded)}
                  </td>
                ))}
              </tr>
              {row.more && (
                <tr>
                  <td className="hrp-more" colSpan={columns.length}>
                    {row.more}
                  </td>
                </tr>
              )}
            </tbody>
          ))}
        </table>
      </div>
      {!matches.length && <p className="hrp-note">Aucune ligne à afficher.</p>}
    </section>
  );
}

type Measure = [string, Unit, (n: Nation) => number | null];
const social: Measure[] = [
  ['Stabilité politique', 'score', (n) => n.stability],
  ['Chômage', 'rate', (n) => n.unemployment],
  ['Inflation annualisée', 'rate', (n) => n.inflation],
  ['Population', 'people', (n) => n.population],
  ['Dépenses sociales', 'amount', (n) => n.budget.detail.social],
];
const indicators: Measure[] = [
  ['PIB réel hebdomadaire', 'amount', (n) => n.gdpReal],
  ['PIB nominal hebdomadaire', 'amount', (n) => n.gdpNominal],
  ['Croissance réelle annualisée', 'rate', (n) => n.gdpGrowth],
  ...social,
  ['Solde budgétaire', 'amount', (n) => n.budget.balance],
  ['Trésorerie', 'amount', (n) => n.treasury],
  ['Dette publique', 'amount', (n) => n.debt],
  ['Dette / PIB annuel', 'rate', (n) => n.debtToGdp],
  ['Taux du marché', 'rate', (n) => n.marketRate],
  ['Taux directeur', 'rate', (n) => n.centralBank.policyRate],
];
const publicFinance: Measure[] = [
  ['Solde budgétaire', 'amount', (n) => n.budget.balance],
  ['Recettes', 'amount', (n) => n.budget.revenue],
  ['Dépenses', 'amount', (n) => n.budget.expenditure],
];
function metrics(measures: Measure[], { nation, prior }: Focus) {
  return measures.map(([name, unit, get]): Row => {
    const value = get(nation),
      old = prior ? get(prior) : null;
    return { name, values: [value, old, difference(value, old)], units: [unit, unit, unit] };
  });
}
function columns(f: Focus) {
  return ['Indicateur', 'S' + f.week.week, f.baseline ? 'S' + f.baseline.week : 'Avant', 'Δ'];
}
function filename(f: Focus, tab: string) {
  return [tab, f.nation.countryId, 's' + f.week.week, f.baseline ? 'vs-s' + f.baseline.week : '']
    .filter(Boolean)
    .join('-');
}

function Comparison({
  focus: f,
  measures,
  history,
  onNation,
}: {
  focus: Focus;
  measures: Measure[];
  history: Summary[];
  onNation: (id: string) => void;
}) {
  const [index, setIndex] = useState(0);
  const [label, unit, get] = measures[index];
  const [hover, setHover] = useState<number | null>(null);
  const gradient = useId();
  const series = history.flatMap((s) => {
    const n = s.countries.find((t) => t.countryId === f.nation.countryId);
    const value = n ? get(n) : null;
    return value == null ? [] : [{ week: s.week, value }];
  });
  const point = series.find((s) => s.week === hover) ?? series.at(-1);
  const lo = Math.min(...series.map((s) => s.value)),
    hi = Math.max(...series.map((s) => s.value));
  const x = (w: number) => 4 + (392 * (w - series[0].week)) / Math.max(1, series.at(-1)!.week - series[0].week);
  const y = (v: number) => (hi === lo ? 37 : 66 - (58 * (v - lo)) / (hi - lo));
  const line = series.map((p) => x(p.week) + ',' + y(p.value)).join(' ');
  const cap = Math.max(...f.week.countries.map((n) => Math.abs(get(n) ?? 0)));
  const current = get(f.nation);
  const delta = difference(current, f.prior ? get(f.prior) : null);
  return (
    <section className="hrp-compare">
      <div className="hrp-line">
        <select
          aria-label="Indicateur à comparer"
          value={index}
          onChange={(e) => setIndex(Number(e.currentTarget.value))}
        >
          {measures.map(([name], i) => (
            <option key={name} value={i}>
              {name}
            </option>
          ))}
        </select>
        <Export
          file={filename(f, 'historique')}
          rows={[
            [
              'Semaine',
              'Puissance',
              'Territoires contrôlés',
              ...measures.map(
                ([name, u]) =>
                  name +
                  {
                    rate: ' (%)',
                    people: ' (millions)',
                    score: ' (/100)',
                    count: '',
                    amount: ' (unités illustratives)',
                  }[u],
              ),
            ],
            ...history.flatMap((s) =>
              s.countries.map((n) => [
                s.week,
                n.name,
                n.regionIds.join(', '),
                ...measures.map(([, u, g]) => {
                  const v = g(n);
                  return u === 'rate' && v != null ? v * 100 : v;
                }),
              ]),
            ),
          ]}
        />
      </div>
      <div className="hrp-stat">
        <strong>{show(current, unit)}</strong>
        {delta != null && (
          <span>
            {show(delta, unit, true)} depuis S{f.baseline?.week}
          </span>
        )}
      </div>
      {series.length > 1 && point && (
        <>
          <svg
            className="hrp-plot"
            viewBox="0 0 400 74"
            preserveAspectRatio="none"
            role="img"
            aria-label={
              label +
              ' de la semaine ' +
              series[0].week +
              ' à ' +
              point.week +
              ', de ' +
              show(series[0].value, unit) +
              ' à ' +
              show(point.value, unit)
            }
            onPointerMove={(e) => {
              const b = e.currentTarget.getBoundingClientRect();
              const i = Math.round(((((e.clientX - b.x) / b.width) * 400 - 4) / 392) * (series.length - 1));
              setHover(series[Math.max(0, Math.min(i, series.length - 1))].week);
            }}
            onPointerLeave={() => setHover(null)}
          >
            <defs>
              <linearGradient id={gradient} x1="0%" x2="0%" y1="0%" y2="100%">
                <stop offset="0%" stopColor="currentColor" stopOpacity=".23" />
                <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d="M4 8H396M4 37H396M4 66H396" stroke="var(--line)" strokeDasharray="3,5" />
            <polygon points={'4,74 ' + line + ' 396,74'} fill={'url(#' + gradient + ')'} />
            <polyline points={line} fill="none" stroke="currentColor" strokeLinejoin="round" strokeWidth="2" />
            <path d={'M' + x(point.week) + ' 2v69'} stroke="currentColor" opacity=".6" strokeDasharray="2,2" />
            <circle cx={x(point.week)} cy={y(point.value)} r="3.5" fill="currentColor" />
          </svg>
          <small className="hrp-line">
            <span>
              S{series[0].week} · {precise.format(series[0].value * (unit === 'rate' ? 100 : 1))}
              {suffix[unit]}
            </span>
            <span>
              S{point.week} · {precise.format(point.value * (unit === 'rate' ? 100 : 1))}
              {suffix[unit]}
            </span>
          </small>
        </>
      )}
      {current == null && <p className="hrp-note">La croissance apparaît après 26 semaines d’observations.</p>}
      <div className="hrp-bars">
        {f.week.countries.map((n) => {
          const v = get(n);
          return (
            <button
              type="button"
              key={n.countryId}
              aria-pressed={n.countryId === f.nation.countryId}
              title={'Consulter ' + n.name}
              onClick={() => onNation(n.countryId)}
            >
              <span>{n.name}</span>
              <span className="hrp-track">
                <i
                  style={{
                    width: (cap ? (Math.abs(v ?? 0) / cap) * 100 : 0) + '%',
                    background: v != null && v < 0 ? 'var(--red)' : undefined,
                  }}
                />
              </span>
              <span>{show(v, unit)}</span>
            </button>
          );
        })}
      </div>
      {f.week.countries.some((n) => (get(n) ?? 0) < 0) && (
        <small>Longueur en valeur absolue. Les valeurs négatives sont en rouge.</small>
      )}
    </section>
  );
}

function Production({ focus: f }: { focus: Focus }) {
  const [region, setRegion] = useState('');
  const [onlyShort, setOnlyShort] = useState(false);
  const [detail, setDetail] = useState('');
  const zones = f.week.regions.filter((r) => r.controllerId === f.nation.countryId);
  const selected = zones.find((r) => r.regionId === region);
  const source = selected ?? f.nation;
  const previous = selected ? f.baseline?.regions.find((r) => r.regionId === region) : f.prior;
  const rows = source.sectors
    .filter((s) => !onlyShort || s.goodsShort.length)
    .map((s): Row => {
      const old = previous?.sectors.find((x) => x.sectorId === s.sectorId);
      const goods = s.goodsShort.map((g) => labels[g] ?? g);
      const opened = s.sectorId === detail;
      return {
        name: labels[s.sectorId] ?? s.name,
        values: [s.output, difference(s.output, old?.output), s.utilization, s.shortage],
        units: ['amount', 'amount', 'rate', 'rate'],
        note: goods.length ? 'En pénurie · ' + goods.join(', ') : undefined,
        onClick: () => setDetail(opened ? '' : s.sectorId),
        more: opened ? (
          <div>
            <div className="hrp-line">
              <strong>Capacité installée</strong>
              {precise.format(s.capacity)}
            </div>
            {zones.map((r) => {
              const part = r.sectors.find((x) => x.sectorId === s.sectorId);
              const base = f.baseline?.regions
                .find((t) => t.regionId === r.regionId)
                ?.sectors.find((x) => x.sectorId === s.sectorId);
              if (!part) return null;
              return (
                <div key={r.regionId} className="hrp-line">
                  <button type="button" className="hrp-link" onClick={() => f.onRegion(r.regionId)}>
                    {r.name} ›
                  </button>
                  <span>
                    {precise.format(part.output)}{' '}
                    {base && ' (' + show(part.output - base.output, 'amount', true) + ')'}
                  </span>
                </div>
              );
            })}
          </div>
        ) : null,
      };
    });
  return (
    <>
      <div className="hrp-line">
        <select
          aria-label="Périmètre de la production"
          value={selected?.regionId ?? ''}
          onChange={(e) => setRegion(e.currentTarget.value)}
        >
          <option value="">Tous les territoires contrôlés</option>
          {zones.map((r) => (
            <option key={r.regionId} value={r.regionId}>
              {r.name}
            </option>
          ))}
        </select>
      </div>
      <p className="hrp-note">
        Production brute à prix constants. Ouvrez un secteur pour comparer les territoires. Le moteur ne ventile pas
        le PIB par secteur.
      </p>
      <Sheet
        title={'Production · ' + source.name}
        file={filename(f, 'production-' + (selected?.regionId ?? 'total'))}
        columns={['Secteur', 'Prod.', 'Δ', 'Util.', 'Pénurie']}
        rows={rows}
        order={1}
        controls={
          <label>
            <input type="checkbox" checked={onlyShort} onChange={(e) => setOnlyShort(e.currentTarget.checked)} />
            Pénuries
          </label>
        }
      />
      <p className="hrp-note">
        Utilisation de la capacité et indice de pénurie du bien le moins disponible de chaque secteur. Le filtre
        retient les biens signalés par le moteur au-dessus de 5 %.
      </p>
    </>
  );
}

const budgetNames: Record<keyof Nation['budget']['detail'], string> = {
  incomeTax: 'Impôt sur le revenu',
  consumptionTax: 'Taxe sur la consommation',
  corporateTax: 'Impôt sur les sociétés',
  tariffs: 'Droits de douane',
  centralBankProfit: 'Bénéfice de la banque centrale',
  moneyCreation: 'Création monétaire',
  reserveSales: 'Ventes de réserves',
  fundsReceived: 'Transferts reçus',
  firmDividends: 'Dividendes',
  ownershipSales: 'Privatisations',
  occupationLevy: 'Prélèvements en zone occupée',
  revenue: 'Recettes totales',
  administration: 'Administration',
  social: 'Protection sociale',
  military: 'Défense',
  infrastructure: 'Infrastructures',
  reservePurchases: 'Achats et stockage des réserves',
  interest: 'Intérêts payés',
  fundsSent: 'Transferts versés',
  firmSupport: 'Soutien aux entreprises',
  ownershipPurchases: 'Acquisitions publiques',
  centralBankCapital: 'Capital versé à la banque centrale',
  occupationSecurity: 'Sécurité en zone occupée',
  transportRequisition: 'Réquisitions de transport',
  surplusReturned: 'Excédent reversé aux ménages',
  spending: 'Dépenses totales',
  balance: 'Solde',
  borrowed: 'Emprunts',
  borrowedFromCentralBank: 'Dont banque centrale',
  repaid: 'Remboursements',
  unpaidInterest: 'Intérêts impayés ajoutés à la dette',
  fundedShare: 'Part financée',
};
const bankNames: Record<keyof Nation['centralBank'], string> = {
  policyRate: 'Taux directeur',
  firmLoanRate: 'Taux aux entreprises',
  reserves: 'Réserves',
  loansToState: 'Prêts à l’État',
  loansToFirms: 'Prêts aux entreprises',
  moneyIssued: 'Monnaie émise',
  equity: 'Fonds propres',
  lendingCapacity: 'Capacité de prêt',
  exceptionalMoney: 'Création exceptionnelle cumulée',
  assetsHeld: 'Actifs détenus pour la vente',
};
function Budget({ focus: f }: { focus: Focus }) {
  const [bank, setBank] = useState(false);
  const lines: Measure[] = (Object.keys(budgetNames) as (keyof typeof budgetNames)[]).map((k) => [
    budgetNames[k],
    k === 'fundedShare' ? 'rate' : 'amount',
    (n) => n.budget.detail[k],
  ]);
  const monetary: Measure[] = (Object.keys(bankNames) as (keyof typeof bankNames)[]).map((k) => [
    bankNames[k],
    k.endsWith('Rate') ? 'rate' : 'amount',
    (n) => n.centralBank[k],
  ]);
  return (
    <>
      <div className="hrp-facts">
        {publicFinance.map(([label, unit, get]) => (
          <div key={label}>
            <small>{label}</small>
            <strong>{show(get(f.nation), unit)}</strong>
          </div>
        ))}
      </div>
      <p className="hrp-note">
        Accès au crédit {f.nation.marketAccess ? 'ouvert' : 'fermé'} · Dépenses financées à{' '}
        {show(f.nation.budget.fundedShare, 'rate')}
      </p>
      <Sheet
        key={String(bank)}
        title={bank ? 'Banque centrale' : 'Budget hebdomadaire'}
        file={filename(f, bank ? 'banque' : 'budget')}
        columns={columns(f)}
        rows={metrics(bank ? monetary : lines, f)}
        controls={
          <select
            aria-label="Rapport financier"
            value={bank ? 'bank' : 'budget'}
            onChange={(e) => setBank(e.currentTarget.value === 'bank')}
          >
            <option value="budget">Budget</option>
            <option value="bank">Banque centrale</option>
          </select>
        }
      />
    </>
  );
}

function Fiscal({ runtime, economy, fiscal, onFiscal }: ReportProps) {
  const draft = reviewFiscalDraft(runtime.api, economy, fiscal);
  if (!draft) return <p>Aucune puissance sélectionnée.</p>;
  return (
    <>
      <div className="hrp-line">
        <h3>{economy.player.name} · Projet de budget</h3>
        <button
          type="button"
          className="hrp-action"
          disabled={!Object.values(fiscal).some(Boolean)}
          onClick={() => onFiscal({})}
        >
          Réinitialiser
        </button>
      </div>
      <p className="hrp-note">
        Les nouveaux taux s’appliquent au prochain tour. Laissez une case vide pour conserver le taux actuel.
      </p>
      {draft.groups.map((group, i) => (
        <fieldset key={group.id} disabled={economy.defeated}>
          <legend>
            {i === 0 ? 'Fiscalité' : 'Dépenses en part du PIB'} · 0 à {precise.format(group.maximum * 100)} %
          </legend>
          {group.fields.map((field) => {
            const error = draft.fieldErrors[field.key];
            return (
              <label className="hrp-field" key={field.key}>
                <span>{fieldNames[field.key]}</span>
                <span>{precise.format(field.current * 100)} %</span>
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label={fieldNames[field.key] + ' en pourcentage'}
                  autoComplete="off"
                  placeholder="—"
                  value={field.proposed}
                  aria-invalid={Boolean(error)}
                  data-pending={field.pending}
                  onChange={(e) => onFiscal({ ...fiscal, [field.key]: e.currentTarget.value })}
                />
                %{error && <small>Saisissez un taux entre 0 et {precise.format(group.maximum * 100)} %.</small>}
              </label>
            );
          })}
        </fieldset>
      ))}
      <p role="status" className={draft.error ? 'hrp-error' : 'hrp-note'}>
        {draft.error
          ? 'Corrigez les taux avant de passer à la semaine suivante.'
          : draft.commands.length
            ? draft.commands.length +
              (draft.commands.length === 1 ? ' modification' : ' modifications') +
              ' en attente du prochain tour.'
            : 'Aucune modification en attente.'}
      </p>
    </>
  );
}

const politicalEvent: Record<string, string> = {
  'regime-change': 'Régime renversé',
  'regime-survived': 'Gouvernement maintenu malgré la crise',
  'unrest-started': 'Début des troubles',
  'unrest-escalated': 'Aggravation des troubles',
  'unrest-ended': 'Retour au calme',
};
function Politics({ focus: f, history }: { focus: Focus; history: Summary[] }) {
  const [all, setAll] = useState(false);
  const regions = f.week.regions.filter((r) => all || r.controllerId === f.nation.countryId);
  const rows = regions.map((r): Row => {
    const past = f.baseline?.regions.find((x) => x.regionId === r.regionId);
    const owner = f.week.countries.find((n) => n.countryId === r.controllerId)?.name;
    return {
      name: all && owner ? r.name + ' · ' + owner : r.name,
      values: [r.unemployment, r.inflation, r.deprivation, difference(r.deprivation, past?.deprivation)],
      note: r.occupied ? 'Occupation · Résistance ' + show(r.resistance, 'rate') : undefined,
      units: ['rate', 'rate', 'rate', 'rate'],
      onClick: () => f.onRegion(r.regionId),
    };
  });
  const events = history.flatMap((s) =>
    s.events.filter((e) => e.countryId === f.nation.countryId && politicalEvent[e.type]),
  );
  return (
    <>
      <div className="hrp-facts">
        <div>
          <small>Situation</small>
          <strong>{unrest[f.nation.unrestTier]}</strong>
        </div>
        <div>
          <small>Changements de régime</small>
          <strong>{f.nation.regime}</strong>
        </div>
      </div>
      {events.length > 0 && (
        <details>
          <summary>Crises politiques · {events.length}</summary>
          {events.map((event, i) => (
            <div className="hrp-line" key={i}>
              <span>S{event.turn}</span>
              <span>
                {politicalEvent[event.type]}
                {'tier' in event ? ' · ' + unrest[event.tier] : ''}
              </span>
            </div>
          ))}
        </details>
      )}
      <Sheet
        title="Conditions de vie"
        file={filename(f, all ? 'tous-territoires' : 'conditions')}
        columns={['Territoire', 'Chômage', 'Inflation', 'Privation', 'Δ priv.']}
        rows={rows}
        controls={
          <label>
            <input type="checkbox" checked={all} onChange={(e) => setAll(e.currentTarget.checked)} />
            Tous les pays
          </label>
        }
      />
      <p className="hrp-note">
        La privation mesure la part des besoins essentiels non satisfaits. L’inflation est annualisée.
      </p>
      <details>
        <summary>Comment évolue la stabilité ?</summary>
        <p>
          Le moteur tient compte du coût de la vie, du chômage, des privations, des pénuries, du niveau de vie, de
          la fiscalité, des dépenses sociales financées et des arriérés.
        </p>
        <p>
          Les conditions de vie des territoires occupés pèsent sur la résistance locale. Elles sont exclues du
          calcul de stabilité de l’occupant.
        </p>
        <p>Une crise persistante peut renverser le régime. Si cela vous arrive, la partie s’achève.</p>
      </details>
    </>
  );
}

const tabs = ['Synthèse', 'Production', 'Budget', 'Fiscalité'];
function ReportContent(props: ReportProps) {
  const { economy, history, mode, onRegion } = props;
  const [page, setPage] = useState(0);
  const [country, setCountry] = useState(economy.player.countryId);
  const [reference, setReference] = useState(0);
  const week = economy.session.summary;
  const earlier = history.filter((t) => t.week < week.week);
  const baseline = earlier.find((t) => t.week === reference) ?? earlier.at(-1);
  const nation = week.countries.find((n) => n.countryId === country) ?? economy.player;
  const prior = baseline?.countries.find((n) => n.countryId === nation.countryId);
  const focus = { week, baseline, nation, prior, onRegion };
  const changed = prior && prior.regionIds.join('|') !== nation.regionIds.join('|');
  const occupied = week.regions.some((r) => r.controllerId === nation.countryId && r.occupied);
  const politics = mode === 'politics';
  return (
    <div className="hrp">
      {!politics && (
        <div className="hrp-tabs">
          {tabs.map((tab, i) => (
            <button type="button" aria-pressed={i === page} key={tab} onClick={() => setPage(i)}>
              {tab}
            </button>
          ))}
        </div>
      )}
      {page === 3 ? (
        <Fiscal {...props} />
      ) : (
        <>
          <div className="hrp-line">
            <select
              aria-label="Puissance du rapport"
              value={nation.countryId}
              onChange={(e) => setCountry(e.currentTarget.value)}
            >
              {week.countries.map((n) => (
                <option key={n.countryId} value={n.countryId}>
                  {n.name}
                  {n.countryId === economy.player.countryId ? ' · vous' : ''}
                </option>
              ))}
            </select>
            <span className="hrp-time">
              S{week.week}
              {baseline && (
                <select
                  aria-label="Semaine de référence"
                  value={reference === baseline.week ? reference : 0}
                  onChange={(e) => setReference(Number(e.currentTarget.value))}
                >
                  <option value="0">vs S{earlier.at(-1)?.week} · auto</option>
                  {earlier.map((s) => (
                    <option key={s.week} value={s.week}>
                      vs S{s.week}
                    </option>
                  ))}
                </select>
              )}
            </span>
          </div>
          {(changed || occupied) && (
            <p className="hrp-caution">
              {changed ? 'Territoires contrôlés modifiés. ' : ''}
              {occupied ? 'Le PIB inclut les territoires occupés. ' : ''}Les évolutions peuvent refléter un
              changement de périmètre.
            </p>
          )}
          {page === 0 && (
            <Comparison
              focus={focus}
              measures={politics ? social : indicators}
              history={history}
              onNation={setCountry}
            />
          )}
          {politics ? (
            <Politics focus={focus} history={history} />
          ) : page === 1 ? (
            <Production key={nation.countryId} focus={focus} />
          ) : page === 2 ? (
            <Budget focus={focus} />
          ) : (
            <>
              <button type="button" className="hrp-action" onClick={() => setPage(1)}>
                Examiner la production par secteur ›
              </button>
              <Sheet
                title="Indicateurs nationaux"
                file={filename(focus, 'indicateurs')}
                columns={columns(focus)}
                rows={metrics(indicators, focus)}
              />
              {nation.gdpGrowth == null && (
                <p className="hrp-note">Croissance annualisée disponible après 26 semaines d’observations.</p>
              )}
            </>
          )}
          <p className="hrp-note">
            Montants en unités illustratives. Écarts calculés avant arrondi, en points de pourcentage (pp) pour les
            taux.
            {!baseline && ' Les variations et les courbes apparaîtront au prochain tour.'}
          </p>
        </>
      )}
    </div>
  );
}

export function Reports(props: ReportProps) {
  return <ReportContent key={props.mode + '-' + props.game.playerCountryId} {...props} />;
}
