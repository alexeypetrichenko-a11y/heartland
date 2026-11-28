/**
 * MIL-00R / MIL-ECO design study: isolated war-economy scenarios on the europe-2023 1.0.0-draft.3 economy.
 *
 *   node --experimental-strip-types docs/military/tools/mileco_scenarios.ts \
 *     [--jobs N] [--out docs/military/MIL-00R-data/scenarios.json] [--md docs/military/MIL-00R-data/SCENARIOS.md]
 *
 * Review-only tool. It changes no production code, no economy engine file and no scenario package. It reads the
 * immutable draft.3 week-1 save and advances the UNCHANGED economy engine with effects and commands that already
 * exist (`set-mobilization`, `military-procurement`, `set-spending`, `set-sanction`, `stability-modifier`,
 * `occupy-zone`, `destroy-capacity`). A small integer manpower layer below stands in for the proposed MIL-00R
 * settlement step (planRecovery before the week, applyRecovery after land combat). Combat is a fixed attrition
 * fixture (engaged divisions lose a share of their strength each week and retreat at 80%), not the land resolver
 * and not a map campaign: the approved resolver is cross-checked separately by mil00r_engine_check.ts.
 *
 * Every number in P0 is an illustrative gameplay assumption for owner review, not an adopted rule.
 * Runs are deterministic; every economy week runs with the conservation audit, which throws on failure.
 * Internal: `--run <index>` runs one specification and prints its JSON (used by the job pool).
 */
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { resolve } from 'node:path';
import { advanceEconomy, autopilotCommands, cloneEconomy, hashEconomy } from '../../../economy-engine/src/index.ts';
import type { EconomyCommand, EconomyState, ExternalEffect, TurnReport } from '../../../economy-engine/src/index.ts';
import { loadEconomySession } from '../../../economy-engine/src/integration/index.ts';

const ROOT = resolve(import.meta.dirname, '../../..');
const PKG = resolve(ROOT, 'scenarios/europe-2023/1.0.0-draft.3');
const SELF = resolve(import.meta.dirname, 'mileco_scenarios.ts');
const LAST_WEEK = 156;
const CHECKPOINTS = [52, 104, 156] as const;
const PLAYABLE = ['fra', 'deu', 'gbr', 'ita', 'pol', 'tur'];
/** Illustrative small country: Czechia's economy with an army assumed by the median rule (not in the scenario). */
const SMALL = 'cze';
/** Countries on fixed fiscal policy in every run (no autopilot), so only the military inputs differ. */
const FIXED = [...PLAYABLE, SMALL];

// ---------------------------------------------------------------------------------------------------------
// P0: illustrative parameters (all gameplay assumptions unless stated). bp = basis points (1/10,000).
// ---------------------------------------------------------------------------------------------------------
type PolicyId = 'peacetime' | 'increased' | 'partial' | 'general';
interface Policy {
  /** Weekly training intake capacity, bp of the base establishment. */
  intakeBp: number;
  /** Multiplier on the one-time recruitment and training cost (compressed training, overtime). */
  costX: number;
  /** Cumulative recruits allowed from the civilian population, bp of the population. */
  poolBp: number;
  /** Trained replacements kept in the depot, bp of the base establishment. */
  depotBp: number;
  /** New divisions allowed above the base establishment, bp of the base division count. */
  expansionBp: number;
  /** Trained reservists called up (cumulative), bp of the base establishment. */
  callBp: number;
  /** Stability modifier applied while the policy is in force (engine `stability-modifier`). */
  stability: number;
}
interface Params {
  full: number; readinessBp: number; retreatBp: number; refitBp: number; trainingWeeks: number; startDepotBp: number;
  lossBp: number; recruitCostYears: number; callupCostYears: number; extraCostFactor: number; trainedReserveBp: number;
  callupWeeks: number; formingWeeks: number; demobWeeks: number; intakeX: number;
  labour: boolean; money: boolean; stability: boolean;
  policies: Record<PolicyId, Policy>;
}
const P0: Params = {
  full: 25000,            // approved M-2: personnel equivalents (PE) of a full-strength division
  readinessBp: 9000,      // proposed bar for a new attack under recovery rules (PR #42 R-3)
  retreatBp: 8000,        // approved MIL-00 retreat floor
  refitBp: 1000,          // refit per division per week, bp of its baseline (PR #42 R-2)
  trainingWeeks: 12,      // PR #42 R-4
  startDepotBp: 200,      // PR #42 R-5
  lossBp: 345,            // weekly loss of an engaged division at parity: min(600, floor(300 x 1.15)) (approved MIL-00 arithmetic)
  recruitCostYears: 1,    // one-time cost per recruit, years of the week-1 military budget per PE (PR #42 R-7)
  callupCostYears: 0.25,  // one-time cost per reservist called up (issue, transport, refresher)
  extraCostFactor: 0.6,   // recurring cost of personnel above funded strength, share of the per-PE military budget
  trainedReserveBp: 5000, // trained reservists available to call up, bp of the base establishment
  callupWeeks: 4,         // reservists arrive over this many weeks
  formingWeeks: 8,        // a new division forms over this many weeks from 25,000 trained PE in the depot
  demobWeeks: 20,         // demobilisation releases the excess over this many weeks
  intakeX: 1,             // sensitivity multiplier on every intake capacity
  labour: true, money: true, stability: true,
  policies: {
    peacetime: { intakeBp: 25, costX: 1.0, poolBp: 100, depotBp: 200, expansionBp: 0, callBp: 0, stability: 0 },
    increased: { intakeBp: 50, costX: 1.5, poolBp: 200, depotBp: 700, expansionBp: 0, callBp: 0, stability: 0 },
    partial: { intakeBp: 100, costX: 1.5, poolBp: 300, depotBp: 1000, expansionBp: 2000, callBp: 2000, stability: -2 },
    general: { intakeBp: 200, costX: 2.0, poolBp: 600, depotBp: 1500, expansionBp: 6000, callBp: 5000, stability: -6 },
  },
};
const MILITARY_GOODS = ['small_arms', 'munitions', 'military_vehicles', 'military_aircraft', 'naval_vessels'];
const OIL = ['crude_oil', 'natural_gas', 'fuels'];
const DUAL_USE = ['electronic_components', 'semiconductors', 'strategic_minerals'];

// ---------------------------------------------------------------------------------------------------------
// Scenarios: a weekly schedule of policy, engaged divisions and economic shocks for one focal country.
// ---------------------------------------------------------------------------------------------------------
interface Week {
  policy: PolicyId; engaged: number; lossBp?: number; milShareX?: number;
  embargoMilitary?: boolean; embargoDualUse?: boolean; embargoOil?: boolean; occupy?: boolean; destroy?: number;
  /** Personnel of planned expansion counted as funded inside the (raised) military budget. */
  fundedExpansion?: boolean; expansionBp?: number;
}
type Schedule = (week: number) => Week;
const war = (from: number, to: number, inWar: Week, peace: Week = { policy: 'peacetime', engaged: 0 }): Schedule =>
  week => week >= from && week <= to ? inWar : peace;
interface ScenarioDef { id: string; title: string; schedule: Schedule; text: string }
const SCENARIOS: ScenarioDef[] = [
  { id: 'peacetime', title: 'Peacetime economy', schedule: () => ({ policy: 'peacetime', engaged: 0 }),
    text: 'No war. Peacetime recruitment policy. This run is the baseline for every comparison.' },
  { id: 'limited', title: 'Limited military conflict', schedule: war(20, 31, { policy: 'peacetime', engaged: 2 }),
    text: 'Two divisions engaged for 12 weeks (weeks 20-31), then peace. Peacetime recruitment throughout.' },
  { id: 'prolonged', title: 'Prolonged conventional conflict', schedule: war(13, LAST_WEEK, { policy: 'increased', engaged: 3 }),
    text: 'Three divisions engaged continuously from week 13 to the end. Increased recruitment.' },
  { id: 'attrition', title: 'High military attrition', schedule: war(13, LAST_WEEK, { policy: 'increased', engaged: 3, lossBp: 600 }),
    text: 'As prolonged, at the approved 6% weekly loss cap instead of 3.45%.' },
  { id: 'partial', title: 'Partial mobilisation', schedule: war(13, LAST_WEEK, { policy: 'partial', engaged: 5 }),
    text: 'Five divisions engaged from week 13. Partial mobilisation: reservists called, new divisions allowed.' },
  { id: 'general', title: 'General mobilisation', schedule: war(13, LAST_WEEK, { policy: 'general', engaged: 8 }),
    text: 'Eight divisions engaged from week 13. General mobilisation.' },
  { id: 'embargo', title: 'Military import restrictions', schedule: war(13, LAST_WEEK, { policy: 'increased', engaged: 3, embargoMilitary: true }),
    text: 'As prolonged, and from week 13 every other country refuses to sell the five military goods to the focal country.' },
  { id: 'expansion', title: 'Debt-financed military expansion', schedule: week => ({
      policy: 'increased', engaged: 0, milShareX: week < 13 ? 1 : Math.min(2, 1 + (week - 12) / 26),
      fundedExpansion: true, expansionBp: 2500,
    }),
    text: 'No war. From week 13 the military budget share doubles over 26 weeks with taxes unchanged (deficit-financed); the army adds 25% more divisions, recruited at the increased intake and paid inside the larger budget.' },
  { id: 'demobilisation', title: 'Recovery after demobilisation', schedule: war(13, 64, { policy: 'general', engaged: 8 }),
    text: 'General mobilisation war in weeks 13-64, ceasefire in week 65, then peacetime recruitment and demobilisation of everything above the peacetime strength over 20 weeks.' },
];
const EXTRAS: ScenarioDef[] = [
  { id: 'occupation', title: 'Prolonged conflict, frontier province occupied', schedule: week => ({ policy: week >= 13 ? 'increased' : 'peacetime', engaged: week >= 13 ? 3 : 0, occupy: week >= 40 }),
    text: 'As prolonged; from week 40 Germany occupies Nord-Est (moderate policy).' },
  { id: 'damage', title: 'High attrition with infrastructure destruction', schedule: week => ({ policy: week >= 13 ? 'increased' : 'peacetime', engaged: week >= 13 ? 3 : 0, lossBp: 600, destroy: week >= 13 && week <= 38 ? 0.01 : 0 }),
    text: 'As high attrition; 1% of every plant in Nord-Est destroyed each week in weeks 13-38.' },
  { id: 'dual-use', title: 'Military and dual-use import restrictions', schedule: war(13, LAST_WEEK, { policy: 'increased', engaged: 3, embargoMilitary: true, embargoDualUse: true }),
    text: 'As military import restrictions, and every other country also refuses to sell electronic components, semiconductors and strategic minerals.' },
  { id: 'oil', title: 'Prolonged conflict with an energy embargo', schedule: week => ({ policy: week >= 13 ? 'increased' : 'peacetime', engaged: week >= 13 ? 3 : 0, embargoOil: week >= 26 && week <= 78 }),
    text: 'As prolonged; every other country refuses to sell crude oil, natural gas and refined fuels in weeks 26-78.' },
];

// ---------------------------------------------------------------------------------------------------------
// Run specifications.
// ---------------------------------------------------------------------------------------------------------
interface Spec { key: string; scenario: string; country: string; params: Params; note?: string; small?: number }
const variant = (patch: Partial<Params>): Params => ({ ...P0, ...patch });
function specs(): Spec[] {
  const out: Spec[] = [{ key: 'baseline', scenario: 'peacetime', country: 'fra', params: P0 }];
  for (const s of SCENARIOS.slice(1)) for (const c of PLAYABLE) out.push({ key: `${s.id}:${c}`, scenario: s.id, country: c, params: P0 });
  // The small country fights smaller wars: one division engaged (prolonged), two (general mobilisation).
  out.push({ key: `prolonged:${SMALL}`, scenario: 'prolonged', country: SMALL, params: P0, small: 1 });
  out.push({ key: `general:${SMALL}`, scenario: 'general', country: SMALL, params: P0, small: 2 });
  out.push({ key: `embargo:${SMALL}`, scenario: 'embargo', country: SMALL, params: P0, small: 1 });
  out.push({ key: `dual-use:${SMALL}`, scenario: 'dual-use', country: SMALL, params: P0, small: 1 });
  for (const s of EXTRAS) out.push({ key: `${s.id}:fra`, scenario: s.id, country: 'fra', params: P0 });
  const sens: [string, string, Partial<Params>][] = [
    ['training 6 weeks', 'prolonged', { trainingWeeks: 6 }],
    ['training 26 weeks', 'prolonged', { trainingWeeks: 26 }],
    ['intake x0.5', 'prolonged', { intakeX: 0.5 }],
    ['intake x2', 'prolonged', { intakeX: 2 }],
    ['recruit cost 0.5 year', 'prolonged', { recruitCostYears: 0.5 }],
    ['recruit cost 2 years', 'prolonged', { recruitCostYears: 2 }],
    ['readiness bar 80%', 'prolonged', { readinessBp: 8001 }],
    ['readiness bar 95%', 'prolonged', { readinessBp: 9500 }],
    ['refit 5% a week', 'prolonged', { refitBp: 500 }],
    ['no starting depot', 'prolonged', { startDepotBp: 0 }],
    ['labour withdrawal off', 'prolonged', { labour: false }],
    ['money off', 'prolonged', { money: false }],
    ['extra personnel cost 0.35', 'general', { extraCostFactor: 0.35 }],
    ['extra personnel cost 1.0', 'general', { extraCostFactor: 1 }],
    ['no stability modifier', 'general', { stability: false }],
    ['pool x0.25', 'general', {
      policies: Object.fromEntries(Object.entries(P0.policies).map(([k, v]) => [k, { ...v, poolBp: v.poolBp / 4 }])) as Record<PolicyId, Policy>,
    }],
    ['no reservists', 'general', { trainedReserveBp: 0 }],
  ];
  for (const [note, scenario, patch] of sens) out.push({ key: `sensitivity:${note}`, scenario, country: 'fra', params: variant(patch), note });
  out.push({ key: 'determinism', scenario: 'general', country: 'fra', params: P0, note: 'repeat of general:fra' });
  return out;
}

// ---------------------------------------------------------------------------------------------------------
// Manpower layer (prototype of the proposed MIL-00R settlement). Integer PE throughout.
// ---------------------------------------------------------------------------------------------------------
interface Division { m: number; base: number; eligible: number; refitFrom: number; engaged: boolean; expansion: boolean; retreat: number | null }
interface Military {
  baseDivs: number; est: number; funded0: number; population: number;
  divs: Division[]; forming: number[]; depot: number; pipeline: number[];
  poolUsed: number; reserveLeft: number; callTarget: number; callQueue: number; callPerWeek: number;
  recruits: number; called: number; released: number; losses: number; replenished: number;
  lastIntake: number; demobilising: boolean; demobPerWeek: number; policy: PolicyId;
  recoveries: number[]; demand: number; met: number; engagedWeeks: number; engagedLoss: number;
}
const held = (k: Military) => k.divs.reduce((n, d) => n + d.m, 0) + k.depot + k.pipeline.reduce((n, x) => n + x, 0) + k.forming.length * P0.full;
const mobilized = (k: Military) => k.recruits + k.called - k.released;
const floorDiv = (a: number, b: number) => Math.floor(a / b);

function startMilitary(divisions: number, population: number, p: Params): Military {
  const est = divisions * p.full;
  const depot = floorDiv(est * p.startDepotBp, 10000);
  return {
    baseDivs: divisions, est, funded0: est + depot, population,
    divs: Array.from({ length: divisions }, () => ({ m: p.full, base: p.full, eligible: 1, refitFrom: 1, engaged: false, expansion: false, retreat: null })),
    forming: [], depot, pipeline: new Array(p.trainingWeeks).fill(0),
    poolUsed: 0, reserveLeft: floorDiv(est * p.trainedReserveBp, 10000), callTarget: 0, callQueue: 0, callPerWeek: 0,
    recruits: 0, called: 0, released: 0, losses: 0, replenished: 0, lastIntake: 0, demobilising: false, demobPerWeek: 0, policy: 'peacetime',
    recoveries: [], demand: 0, met: 0, engagedWeeks: 0, engagedLoss: 0,
  };
}

const expansionDivs = (k: Military, policy: Policy, wk: Week) => floorDiv(k.baseDivs * (wk.expansionBp ?? policy.expansionBp), 10000);
const depotTarget = (k: Military, policy: Policy) => floorDiv(k.est * policy.depotBp, 10000);
/** Personnel the existing military budget already pays for: the starting force, plus a budget-funded expansion. */
const fundedStrength = (k: Military, policy: Policy, wk: Week) => k.funded0 + (wk.fundedExpansion ? expansionDivs(k, policy, wk) * P0.full : 0);

/** planRecovery: this week's call-up arrivals and training intake, before the economy and land settle. */
function planRecovery(k: Military, p: Params, wk: Week) {
  const policy = p.policies[wk.policy];
  // Policy change: schedule reservist call-ups; a step down to peacetime with excess starts demobilisation.
  if (wk.policy !== k.policy) {
    const before = k.policy;
    k.policy = wk.policy;
    if (wk.policy === 'peacetime' && before !== 'peacetime') {
      // Calls not yet answered are cancelled; everything the peacetime force does not need is released
      // over demobWeeks: the depot above its peacetime level, new divisions, and recruits still training.
      k.callQueue = 0;
      const releasable = held(k) - k.baseDivs * p.full - depotTarget(k, p.policies.peacetime);
      k.demobilising = releasable > 0;
      k.demobPerWeek = Math.max(1, Math.ceil(releasable / p.demobWeeks));
    }
  }
  const callGoal = Math.min(floorDiv(k.est * policy.callBp, 10000), k.callTarget + k.reserveLeft - k.callQueue);
  if (callGoal > k.callTarget) {
    k.callQueue += callGoal - k.callTarget;
    k.callTarget = callGoal;
    k.callPerWeek = Math.ceil(k.callQueue / p.callupWeeks);
  }
  const arrivals = Math.min(k.callQueue, k.callPerWeek, k.reserveLeft);
  k.callQueue -= arrivals;
  k.reserveLeft -= arrivals;
  k.called += arrivals;
  const target = (k.baseDivs + expansionDivs(k, policy, wk)) * p.full + depotTarget(k, policy);
  const need = Math.max(0, target - held(k) - arrivals - k.callQueue);
  const capacity = Math.floor(floorDiv(k.est * policy.intakeBp, 10000) * p.intakeX);
  const poolLeft = Math.max(0, floorDiv(Math.floor(k.population) * policy.poolBp, 10000) - k.poolUsed);
  const intake = k.demobilising ? 0 : Math.min(need, capacity, poolLeft);
  k.recruits += intake;
  k.poolUsed += intake;
  k.lastIntake = intake;
  return { intake, arrivals, policy };
}

/** The economy paid only part of planned spending: shrink last week's cohort by the same share. */
function correctCohort(k: Military, funded: number) {
  if (!(funded < 1) || k.lastIntake === 0) return 0;
  const keep = Math.floor(k.lastIntake * funded);
  const cut = k.lastIntake - keep;
  k.pipeline[k.pipeline.length - 1] -= cut;
  k.recruits -= cut;
  k.poolUsed -= cut;
  return cut;
}

/** Land combat fixture: fill the engaged slots, apply weekly losses, retreat at the floor. */
function settleCombat(k: Military, p: Params, wk: Week, week: number) {
  const lossBp = wk.lossBp ?? p.lossBp;
  const engagedNow = () => k.divs.filter(d => d.engaged);
  let engaged = engagedNow();
  if (engaged.length > wk.engaged) {
    const leave = [...engaged].sort((a, b) => a.m - b.m).slice(0, engaged.length - wk.engaged);
    for (const d of leave) { d.engaged = false; d.eligible = week + 2; d.refitFrom = week + 1; }
  }
  engaged = engagedNow();
  if (engaged.length < wk.engaged) {
    const ready = k.divs.map((d, i) => ({ d, i }))
      .filter(({ d }) => !d.engaged && d.eligible <= week && d.m * 10000 >= d.base * p.readinessBp)
      .sort((a, b) => (b.d.m - a.d.m) || (a.i - b.i));
    for (const { d } of ready.slice(0, wk.engaged - engaged.length)) d.engaged = true;
  }
  engaged = engagedNow();
  k.demand += wk.engaged;
  k.met += engaged.length;
  for (const d of engaged) {
    const loss = floorDiv(d.m * lossBp, 10000);
    d.m -= loss;
    k.losses += loss;
    k.engagedLoss += loss;
    k.engagedWeeks += 1;
    if (d.m * 10000 <= d.base * p.retreatBp) { d.engaged = false; d.eligible = week + 2; d.refitFrom = week + 1; d.retreat = week; }
  }
}

/** applyRecovery: graduates, call-up arrivals, refits, new divisions and demobilisation, after land combat. */
function applyRecovery(k: Military, p: Params, wk: Week, week: number, intake: number, arrivals: number) {
  const policy = p.policies[wk.policy];
  k.depot += k.pipeline.shift()! + arrivals;
  k.pipeline.push(intake);
  // Divisions finishing formation join at full strength.
  k.forming = k.forming.map(x => x - 1);
  while (k.forming.length && k.forming[0] <= 0) {
    k.forming.shift();
    k.divs.push({ m: p.full, base: p.full, eligible: week + 1, refitFrom: week + 1, engaged: false, expansion: true, retreat: null });
  }
  // Refit: divisions out of combat since an earlier settlement, at most refitBp of baseline each, shared by shortfall.
  const cap = floorDiv(p.full * p.refitBp, 10000);
  const wants = k.divs.map(d => !d.engaged && d.refitFrom <= week && d.m < d.base ? Math.min(cap, d.base - d.m) : 0);
  const total = wants.reduce((n, x) => n + x, 0);
  if (total > 0) {
    const give = total <= k.depot ? wants : wants.map(x => floorDiv(k.depot * x, total));
    k.divs.forEach((d, i) => { d.m += give[i]; k.depot -= give[i]; k.replenished += give[i]; });
  }
  // New divisions from trained surplus beyond every division's shortfall, up to the allowed expansion.
  const maxDivs = k.baseDivs + (k.demobilising ? 0 : expansionDivs(k, policy, wk));
  const shortfall = () => k.divs.reduce((n, d) => n + (d.base - d.m), 0);
  while (k.divs.length + k.forming.length < maxDivs && k.depot - shortfall() >= p.full) {
    k.depot -= p.full;
    k.forming.push(p.formingWeeks);
  }
  // Demobilisation: new divisions disband into the depot (their veterans refill the base divisions first),
  // then at most demobPerWeek PE leave the depot for civilian life and the trained reserve.
  if (k.demobilising) {
    k.depot += k.forming.length * p.full;
    k.forming = [];
    for (let i = k.divs.length - 1; i >= 0; i--) {
      if (k.divs[i].expansion && !k.divs[i].engaged) { k.depot += k.divs[i].m; k.divs.splice(i, 1); }
    }
    const keep = depotTarget(k, p.policies.peacetime) + shortfall();
    const release = Math.min(k.demobPerWeek, Math.max(0, k.depot - keep));
    k.depot -= release; k.released += release; k.reserveLeft += release;
    const training = k.pipeline.reduce((n, x) => n + x, 0);
    if (!k.divs.some(d => d.expansion) && k.depot <= keep && training === 0) k.demobilising = false;
  }
  // Recovery duration: from a retreat to the first week the division would be accepted for a new attack.
  for (const d of k.divs) {
    if (d.retreat !== null && !d.engaged && d.eligible <= week + 1 && d.m * 10000 >= d.base * p.readinessBp) {
      k.recoveries.push(week + 1 - d.retreat);
      d.retreat = null;
    }
  }
  // Identity: everyone the economy withdrew is held by the forces or was lost.
  if (held(k) + k.losses - k.funded0 !== mobilized(k)) throw new Error(`Manpower identity failed in week ${week}`);
}

// ---------------------------------------------------------------------------------------------------------
// One run: the manpower layer and the economy, week by week.
// ---------------------------------------------------------------------------------------------------------
const scenario = JSON.parse(readFileSync(resolve(PKG, 'scenario.json'), 'utf8'));
const opening = loadEconomySession(readFileSync(resolve(PKG, 'week1.session.json'), 'utf8'));
const first: EconomyState = opening.state;
const goodIndex = (id: string) => first.config.goods.findIndex(g => g.id === id);
const basePrice = first.config.goods.map(g => g.basePrice);
const sectorOf = first.config.goods.map(g => g.sectorId);
const MILITARY_MIX = (() => {
  const total = first.config.goods.reduce((n, g) => n + g.militaryShare, 0);
  return first.config.goods.map(g => g.militaryShare / total);
})();
const INDUSTRY = new Set(['heavy_industry', 'manufacturing', 'military_industry']);

function countryInputs(id: string) {
  const c = first.countries.findIndex(x => x.id === id);
  const zones = first.zones.map((z, i) => ({ id: z.id, i })).filter(z => first.zone.sovereign[z.i] === c);
  const population = zones.reduce((n, z) => n + first.zone.population[z.i], 0) * 1e6;
  let divisions: number;
  let source: string;
  const data = scenario.military.countries[id];
  if (data) { divisions = data.divisions; source = data.status === 'data' ? 'derived (Rule W, draft.3)' : 'assumption (draft.3)'; } else {
    // Median personnel equivalents per inhabitant of the five data countries (the draft.3 rule for Türkiye).
    const rates = ['fra', 'deu', 'gbr', 'ita', 'pol'].map(x => scenario.military.countries[x].personnel_equivalents / countryPopulation(x)).sort((a, b) => a - b);
    divisions = Math.floor(rates[2] * population / P0.full);
    source = 'assumption (median rule, illustration only)';
  }
  const militaryYear = 52 * first.country.spendMilitary[c] * first.country.spendingBase[c];
  return { c, zones, population, divisions, source, militaryShare: first.country.spendMilitary[c], militaryYear,
    gdpYear: 52 * first.country.gdp[c], labourForce: population * first.config.params.laborParticipation };
}
function countryPopulation(id: string) {
  const c = first.countries.findIndex(x => x.id === id);
  return first.zones.reduce((n, _z, i) => n + (first.zone.sovereign[i] === c ? first.zone.population[i] : 0), 0) * 1e6;
}

const round = (x: number, d = 3) => Number.isFinite(x) ? Number(x.toFixed(d)) : x;

/** Economic indicators of one country for one week (from the engine's own report). */
function economyOf(r: TurnReport['countries'][number]) {
  const value = (xs: number[], pick: (g: number) => boolean) => xs.reduce((n, x, g) => n + (pick(g) ? x * basePrice[g] : 0), 0);
  let equipmentFill = 0;
  for (let g = 0; g < MILITARY_MIX.length; g++) equipmentFill += MILITARY_MIX[g] * r.governmentFill[g];
  return {
    realGdp: r.gdpReal, nominalGdp: r.gdpNominal, unemployment: r.unemployment, deficitPctGdp: round(100 * -r.budget.balance / r.gdpNominal, 3),
    debtPctGdp: round(100 * r.debtToGdp, 2), marketRatePct: round(100 * r.marketRate, 3), inflationPct: round(100 * r.inflation, 3),
    stability: round(r.stability, 2), consumptionPerCapita: r.consumptionPerCapita, militaryPctGdp: round(100 * r.budget.military / r.gdpNominal, 3),
    civilianOutput: value(r.output, g => sectorOf[g] !== 'military_industry'),
    industrialCapacity: value(r.capacity, g => INDUSTRY.has(sectorOf[g])),
    militaryCapacity: value(r.capacity, g => sectorOf[g] === 'military_industry'),
    militaryOutput: value(r.output, g => sectorOf[g] === 'military_industry'),
    equipmentFill: round(equipmentFill, 4), fuelFill: round(r.governmentFill[goodIndex('fuels')], 4),
  };
}

function runSpec(spec: Spec) {
  const def = [...SCENARIOS, ...EXTRAS].find(s => s.id === spec.scenario)!;
  const p = spec.params;
  const k0 = countryInputs(spec.country);
  const { c, zones } = k0;
  const k = startMilitary(k0.divisions, k0.population, p);
  const perPe = k0.militaryYear / k.est;                 // week-1 annual military budget per PE
  const auto = first.countries.map(x => x.id).filter(x => !FIXED.includes(x));
  const others = first.countries.map(x => x.id).filter(x => x !== spec.country);
  const frontier = 'fra-ne';
  let state = cloneEconomy(first);
  let last: TurnReport['countries'][number] | null = null;
  // Price level of week 1 (nominal / real GDP of the opening week): costs are indexed to it.
  const view = opening.summary.countries.find(x => x.countryId === spec.country)!;
  const deflator0 = view.gdpNominal / view.gdpReal;
  let backlog = 0;
  let oneTime = 0;
  let recurring = 0;
  let undelivered = 0;
  let fundedMin = 1;
  let fillMin = 1;
  let embargoOn = false;
  let oilOn = false;
  let dualOn = false;
  let occupied = false;
  let stabilitySent = 0;
  let cohortCuts = 0;
  let worstAudit = 0;
  // The baseline records every fixed-policy country, so each focal country is compared with its own baseline.
  const tracked = spec.key === 'baseline' ? FIXED : [spec.country];
  const weekly: Record<string, { week: number; realGdp: number }[]> = Object.fromEntries(tracked.map(id => [id, []]));
  const checkpoints: Record<string, unknown> = {};
  for (let week = 2; week <= LAST_WEEK; week++) {
    const raw = def.schedule(week);
    const wk: Week = spec.small !== undefined && raw.engaged > 0 ? { ...raw, engaged: spec.small } : raw;
    if (last) cohortCuts += correctCohort(k, last.budget.fundedShare);
    const plan = planRecovery(k, p, wk);
    const effects: ExternalEffect[] = [];
    const commands: EconomyCommand[] = autopilotCommands(state, auto);
    // Labour: everyone recruited or called up, net of releases, leaves the civilian labour force,
    // spread over the country's own provinces it still controls, by population.
    if (p.labour) {
      const controlled = zones.filter(z => state.zone.owner[z.i] === c);
      const pop = controlled.reduce((n, z) => n + state.zone.population[z.i], 0);
      for (const z of zones) {
        const share = state.zone.owner[z.i] === c && pop > 0 ? state.zone.population[z.i] / pop : 0;
        effects.push({ type: 'set-mobilization', zoneId: z.id, personnel: mobilized(k) / 1e6 * share });
      }
    }
    // Money: one-time costs bought as the military goods mix (plus last week's undelivered backlog);
    // recurring pay and upkeep of personnel above funded strength through the military spending line.
    const priceIndex = last ? last.gdpNominal / last.gdpReal / deflator0 : 1;
    const fresh = (plan.intake * p.recruitCostYears * plan.policy.costX + plan.arrivals * p.callupCostYears) * perPe * priceIndex;
    const order = p.money ? fresh + backlog : 0;
    if (order > 0 && last) {
      for (let g = 0; g < MILITARY_MIX.length; g++) {
        if (MILITARY_MIX[g] > 0) effects.push({ type: 'military-procurement', countryId: spec.country, goodId: first.config.goods[g].id, quantity: order * MILITARY_MIX[g] / last.buyPrices[g] });
      }
    }
    const extra = Math.max(0, held(k) - fundedStrength(k, plan.policy, wk));
    const extraWeekly = p.money ? extra * perPe / 52 * p.extraCostFactor * priceIndex : 0;
    const share = k0.militaryShare * (wk.milShareX ?? 1) + extraWeekly / state.country.spendingBase[c];
    commands.push({ type: 'set-spending', countryId: spec.country, category: 'military', share });
    const stabilityValue = p.stability ? plan.policy.stability : 0;
    if (stabilityValue !== stabilitySent) { effects.push({ type: 'stability-modifier', countryId: spec.country, value: stabilityValue }); stabilitySent = stabilityValue; }
    if (Boolean(wk.embargoMilitary) !== embargoOn) {
      embargoOn = Boolean(wk.embargoMilitary);
      for (const o of others) commands.push({ type: 'set-sanction', countryId: o, targetId: spec.country, goodIds: MILITARY_GOODS, imports: false, exports: embargoOn });
    }
    if (Boolean(wk.embargoDualUse) !== dualOn) {
      dualOn = Boolean(wk.embargoDualUse);
      for (const o of others) commands.push({ type: 'set-sanction', countryId: o, targetId: spec.country, goodIds: DUAL_USE, imports: false, exports: dualOn });
    }
    if (Boolean(wk.embargoOil) !== oilOn) {
      oilOn = Boolean(wk.embargoOil);
      for (const o of others) commands.push({ type: 'set-sanction', countryId: o, targetId: spec.country, goodIds: OIL, imports: false, exports: oilOn });
    }
    if (wk.occupy && !occupied) { occupied = true; effects.push({ type: 'occupy-zone', zoneId: frontier, occupierId: 'deu', policy: 'moderate' }); }
    if (wk.destroy) effects.push({ type: 'destroy-capacity', zoneId: frontier, goodId: 'all', fraction: wk.destroy });

    const result = advanceEconomy(state, { commands, effects }, { audit: true, report: 'full' });
    state = result.state;
    worstAudit = Math.max(worstAudit, Math.abs(result.report.audit.moneyError), Math.abs(result.report.audit.bondError));
    const r = result.report.countries[c];
    // Delivery: the government pays only for goods it obtains; the rest of the order stays as a backlog.
    if (order > 0 && last) {
      let fill = 0;
      for (let g = 0; g < MILITARY_MIX.length; g++) fill += MILITARY_MIX[g] * r.governmentFill[g];
      const paid = order * r.budget.fundedShare * fill;
      backlog = order * r.budget.fundedShare - paid;
      if (backlog < 1e-12 * order) backlog = 0;
      undelivered += order * (1 - r.budget.fundedShare);
      oneTime += paid;
      fillMin = Math.min(fillMin, fill);
    } else backlog = order;   // no prices observed yet (week 2): the order waits one week
    recurring += extraWeekly * r.budget.fundedShare;
    fundedMin = Math.min(fundedMin, r.budget.fundedShare);
    last = r;
    for (const id of tracked) weekly[id].push({ week, realGdp: result.report.countries[first.countries.findIndex(x => x.id === id)].gdpReal });
    settleCombat(k, p, wk, week);
    applyRecovery(k, p, wk, week, plan.intake, plan.arrivals);

    if ((CHECKPOINTS as readonly number[]).includes(week)) {
      const ready = k.divs.filter(d => !d.engaged && d.eligible <= week + 1 && d.m * 10000 >= d.base * p.readinessBp).length;
      const engaged = k.divs.filter(d => d.engaged).length;
      checkpoints[`w${week}`] = {
        military: {
          divisions: k.divs.length, forming: k.forming.length, engaged, ready, operational: engaged + ready,
          refitting: k.divs.filter(d => !d.engaged && d.m * 10000 < d.base * p.readinessBp).length,
          avgStrengthPct: round(100 * k.divs.reduce((n, d) => n + d.m, 0) / Math.max(1, k.divs.length * p.full), 1),
          depot: k.depot, inTraining: k.pipeline.reduce((n, x) => n + x, 0),
          poolLeft: Math.max(0, floorDiv(Math.floor(k.population) * p.policies[wk.policy].poolBp, 10000) - k.poolUsed),
          trainedReserveLeft: k.reserveLeft, losses: k.losses, recruits: k.recruits, calledUp: k.called, released: k.released,
          replenished: k.replenished, mobilized: mobilized(k),
          labourWithdrawnPct: round(100 * mobilized(k) / k0.labourForce, 3),
          lossesPctPopulation: round(100 * k.losses / k0.population, 3),
          commitmentMetPct: k.demand ? round(100 * k.met / k.demand, 1) : null,
          lossesReplacedPct: k.losses ? round(100 * k.replenished / k.losses, 1) : null,
          recoveries: k.recoveries.length,
          recoveryMeanWeeks: k.recoveries.length ? round(k.recoveries.reduce((n, x) => n + x, 0) / k.recoveries.length, 1) : null,
          recoveryMaxWeeks: k.recoveries.length ? Math.max(...k.recoveries) : null,
        },
        costs: {
          oneTimePctGdpYear: round(100 * oneTime / k0.gdpYear, 3), recurringPctGdpYear: round(100 * recurring / k0.gdpYear, 3),
          backlogPctGdpYear: round(100 * backlog / k0.gdpYear, 4), militaryPctGdp: round(100 * r.budget.military / r.gdpNominal, 3),
          militaryYearPctGdp: round(100 * k0.militaryYear / k0.gdpYear, 3),
        },
        economy: { ...economyOf(r), fundedShareMin: round(fundedMin, 4), equipmentFillMin: round(fillMin, 4) },
        byCountry: spec.key === 'baseline'
          ? Object.fromEntries(FIXED.map(id => [id, economyOf(result.report.countries[first.countries.findIndex(x => x.id === id)])])) : undefined,
      };
    }
  }
  return {
    key: spec.key, scenario: spec.scenario, country: spec.country, note: spec.note ?? null,
    inputs: { divisions: k0.divisions, source: k0.source, establishment: k.est, population: Math.round(k0.population), labourForce: Math.round(k0.labourForce),
      militarySharePct: round(100 * k0.militaryShare, 3), perPePctGdp: k0.militaryYear / k.est / k0.gdpYear * 100 },
    checkpoints, weekly, cohortCuts, undeliveredUnfunded: undelivered, audit: worstAudit,
    hash: `${hashEconomy(state)}:${JSON.stringify([k.divs.map(d => d.m), k.depot, k.pipeline, k.recruits, k.losses])}`,
  };
}

// ---------------------------------------------------------------------------------------------------------
// Driver: job pool, comparison with the baseline, JSON and Markdown.
// ---------------------------------------------------------------------------------------------------------
type Run = ReturnType<typeof runSpec>;
function runChild(index: number): Promise<Run> {
  return new Promise((ok, fail) => {
    const child = spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', SELF, '--run', String(index)], { stdio: ['ignore', 'pipe', 'inherit'] });
    let text = '';
    child.stdout.on('data', chunk => { text += chunk; });
    child.on('close', code => code === 0 ? ok(JSON.parse(text) as Run) : fail(new Error(`Run ${index} failed (${code})`)));
  });
}

function parameterTable() {
  return [...PLAYABLE, SMALL].map(id => {
    const x = countryInputs(id);
    const est = x.divisions * P0.full;
    const perDivisionPctGdp = 100 * P0.full * x.militaryYear / est / x.gdpYear;
    const policy = (name: PolicyId) => {
      const pol = P0.policies[name];
      const intake = floorDiv(est * pol.intakeBp, 10000);
      return {
        intakePerWeek: intake, sustainableEngaged: round(intake / (P0.lossBp * 0.9 * P0.full / 10000), 2),
        pool: floorDiv(Math.floor(x.population) * pol.poolBp, 10000), callUp: floorDiv(est * pol.callBp, 10000),
        newDivisions: floorDiv(x.divisions * pol.expansionBp, 10000), depotTarget: floorDiv(est * pol.depotBp, 10000),
        replaceDivisionPctGdp: round(perDivisionPctGdp * P0.recruitCostYears * pol.costX, 3),
      };
    };
    return {
      country: id, source: x.source, population: Math.round(x.population), labourForce: Math.round(x.labourForce), divisions: x.divisions,
      establishment: est, pePer1000: round(1000 * est / x.population, 2), militarySharePct: round(100 * x.militaryShare, 2),
      startDepot: floorDiv(est * P0.startDepotBp, 10000), trainedReserve: floorDiv(est * P0.trainedReserveBp, 10000),
      policies: { peacetime: policy('peacetime'), increased: policy('increased'), partial: policy('partial'), general: policy('general') },
    };
  });
}

function compare(run: Run, base: Run) {
  const out: Record<string, unknown> = {};
  for (const w of CHECKPOINTS) {
    const a = (run.checkpoints as any)[`w${w}`].economy;
    const b = (base.checkpoints as any)[`w${w}`].byCountry[run.country];
    const pct = (x: number, y: number) => round(100 * (x / y - 1), 3);
    out[`w${w}`] = {
      realGdpPct: pct(a.realGdp, b.realGdp), civilianOutputPct: pct(a.civilianOutput, b.civilianOutput),
      consumptionPct: pct(a.consumptionPerCapita, b.consumptionPerCapita), unemploymentPp: round(100 * (a.unemployment - b.unemployment), 3),
      deficitPp: round(a.deficitPctGdp - b.deficitPctGdp, 3), debtPp: round(a.debtPctGdp - b.debtPctGdp, 2),
      marketRatePp: round(a.marketRatePct - b.marketRatePct, 3), inflationPp: round(a.inflationPct - b.inflationPct, 3),
      stabilityDiff: round(a.stability - b.stability, 2), industrialCapacityPct: pct(a.industrialCapacity, b.industrialCapacity),
      militaryCapacityPct: pct(a.militaryCapacity, b.militaryCapacity), militaryOutputPct: pct(a.militaryOutput, b.militaryOutput),
    };
  }
  return out;
}

/** Weeks after a ceasefire until real GDP stays within `band` of the baseline (null if never). */
function recoveryAfter(run: Run, base: Run, from: number, band: number) {
  const b = new Map(base.weekly[run.country].map(x => [x.week, x]));
  let since: number | null = null;
  for (const x of run.weekly[run.country]) {
    if (x.week < from) continue;
    const ok = Math.abs(x.realGdp / b.get(x.week)!.realGdp - 1) <= band;
    if (ok && since === null) since = x.week;
    if (!ok) since = null;
  }
  return since === null ? null : since - from;
}

function markdown(result: any) {
  const L: string[] = [];
  const t = (xs: (string | number | null)[]) => `| ${xs.map(x => x === null ? '–' : String(x)).join(' | ')} |`;
  const trio = (r: any, f: (w: any) => any) => CHECKPOINTS.map(w => f(r[`w${w}`]) ?? '–').join(' / ');
  L.push('# MIL-00R / MIL-ECO scenario results (generated)', '');
  L.push('Generated by `docs/military/tools/mileco_scenarios.ts` on the unchanged economy engine and the immutable europe-2023 1.0.0-draft.3 week-1 save. Do not edit by hand. Every parameter is an illustrative P0 gameplay assumption for owner review. Values at weeks 52 / 104 / 156 unless stated. Economic changes compare each run with the shared peacetime baseline (the seven focal-capable countries on fixed fiscal policy, every other country on the autopilot).', '');
  L.push(`Audit: worst money or bond error over all runs and weeks ${result.audit.toExponential(2)}. Determinism: repeat of general:fra ${result.deterministic ? 'identical' : 'DIFFERENT'}.`, '');
  L.push('## Country inputs and P0 parameters', '');
  L.push(t(['Country', 'Divisions (source)', 'Establishment PE', 'PE per 1,000', 'Military % GDP', 'Start depot', 'Trained reserve', 'Intake/wk P / I / Pm / Gm', 'Sustainable engaged P / I / Pm / Gm', 'Replace 1 division, % GDP (P)', 'New divisions Pm / Gm']));
  L.push(t(Array(11).fill('---')));
  for (const x of result.parameters) {
    const p = x.policies;
    L.push(t([x.country, `${x.divisions} (${x.source})`, x.establishment, x.pePer1000, x.militarySharePct, x.startDepot, x.trainedReserve,
      `${p.peacetime.intakePerWeek} / ${p.increased.intakePerWeek} / ${p.partial.intakePerWeek} / ${p.general.intakePerWeek}`,
      `${p.peacetime.sustainableEngaged} / ${p.increased.sustainableEngaged} / ${p.partial.sustainableEngaged} / ${p.general.sustainableEngaged}`,
      p.peacetime.replaceDivisionPctGdp, `${p.partial.newDivisions} / ${p.general.newDivisions}`]));
  }
  L.push('', 'P = peacetime, I = increased, Pm = partial mobilisation, Gm = general mobilisation. Sustainable engaged divisions = weekly intake ÷ the weekly loss of one engaged division at 90% average strength.', '');
  L.push('## Scenario definitions', '');
  for (const s of [...SCENARIOS, ...EXTRAS]) L.push(`- **${s.title}** (\`${s.id}\`): ${s.text}`);
  L.push('');
  const sections: [string, (r: any) => boolean][] = [
    ['Main scenarios', r => !r.note && r.key !== 'baseline' && !EXTRAS.some(e => e.id === r.scenario)],
    ['Additional transmission cases (France)', r => !r.note && EXTRAS.some(e => e.id === r.scenario)],
    ['Sensitivity (France)', r => Boolean(r.note) && r.key !== 'determinism'],
  ];
  for (const [title, pick] of sections) {
    const runs = result.runs.filter(pick);
    L.push(`## ${title}: military`, '');
    L.push(t(['Run', 'Divisions', 'Operational', 'Commitment met %', 'Recovery mean / max wk', 'Depot + training', 'Trained reserve + pool left (156)', 'Losses', 'Recruits + called', 'Labour withdrawn %', 'Losses replaced %']));
    L.push(t(Array(11).fill('---')));
    for (const r of runs) {
      const m = (w: any) => w.military;
      const c = r.checkpoints;
      const last = c.w156.military;
      L.push(t([r.key, trio(c, w => m(w).divisions + (m(w).forming ? `+${m(w).forming}` : '')), trio(c, w => m(w).operational),
        trio(c, w => m(w).commitmentMetPct), `${last.recoveryMeanWeeks ?? '–'} / ${last.recoveryMaxWeeks ?? '–'}`,
        trio(c, w => m(w).depot + m(w).inTraining), `${last.trainedReserveLeft} + ${last.poolLeft}`, last.losses, last.recruits + last.calledUp, trio(c, w => m(w).labourWithdrawnPct),
        last.lossesReplacedPct]));
    }
    L.push('', `## ${title}: economy`, '');
    L.push(t(['Run', 'Real GDP %', 'Civilian output %', 'Consumption/cap %', 'Unemployment pp', 'Deficit pp', 'Debt pp', 'Military % GDP (wk 156)', 'One-time + recurring cost, % of a year\'s GDP', 'Industrial capacity %', 'Military industry capacity %', 'Equipment fill min', 'Stability']));
    L.push(t(Array(13).fill('---')));
    for (const r of runs) {
      const d = r.vsBaseline;
      const last = r.checkpoints.w156;
      L.push(t([r.key, trio(d, w => w.realGdpPct), trio(d, w => w.civilianOutputPct), trio(d, w => w.consumptionPct), trio(d, w => w.unemploymentPp),
        trio(d, w => w.deficitPp), trio(d, w => w.debtPp), last.costs.militaryPctGdp,
        `${round(last.costs.oneTimePctGdpYear + last.costs.recurringPctGdpYear, 2)} (${last.costs.oneTimePctGdpYear} + ${last.costs.recurringPctGdpYear})`,
        trio(d, w => w.industrialCapacityPct), trio(d, w => w.militaryCapacityPct), last.economy.equipmentFillMin, trio(d, w => w.stabilityDiff)]));
    }
    L.push('');
  }
  const demob = result.runs.filter((r: any) => r.scenario === 'demobilisation' && !r.note);
  L.push('## Recovery after demobilisation', '');
  L.push(t(['Country', 'Weeks after the ceasefire (week 65) until real GDP stays within 1% / 0.5% of baseline', 'Real GDP % at 104 / 156', 'Unemployment pp at 104 / 156', 'Debt pp at 156', 'Labour still withdrawn % at 156 (casualties)']));
  L.push(t(Array(6).fill('---')));
  for (const r of demob) L.push(t([r.country, `${r.recoveryWeeks.within1 ?? 'not by 156'} / ${r.recoveryWeeks.within05 ?? 'not by 156'}`, `${r.vsBaseline.w104.realGdpPct} / ${r.vsBaseline.w156.realGdpPct}`, `${r.vsBaseline.w104.unemploymentPp} / ${r.vsBaseline.w156.unemploymentPp}`, r.vsBaseline.w156.debtPp, r.checkpoints.w156.military.labourWithdrawnPct]));
  L.push('', '## Peacetime baseline (fixed fiscal policy, no war)', '');
  const b = result.runs.find((r: any) => r.key === 'baseline').checkpoints;
  L.push(t(['Country', 'Unemployment %', 'Deficit % GDP', 'Debt % GDP', 'Military % GDP', 'Stability']));
  L.push(t(Array(6).fill('---')));
  for (const id of FIXED) {
    const e = (w: number) => b[`w${w}`].byCountry[id];
    L.push(t([id, CHECKPOINTS.map(w => round(100 * e(w).unemployment, 2)).join(' / '), CHECKPOINTS.map(w => e(w).deficitPctGdp).join(' / '),
      CHECKPOINTS.map(w => e(w).debtPctGdp).join(' / '), CHECKPOINTS.map(w => e(w).militaryPctGdp).join(' / '), CHECKPOINTS.map(w => e(w).stability).join(' / ')]));
  }
  L.push('');
  return L.join('\n');
}

async function main() {
  const args = process.argv.slice(2);
  const all = specs();
  const runAt = args.indexOf('--run');
  if (runAt >= 0) {
    process.stdout.write(JSON.stringify(runSpec(all[Number(args[runAt + 1])])));
    return;
  }
  const opt = (name: string, fallback: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
  const jobs = Math.max(1, Number(opt('--jobs', String(Math.min(4, cpus().length)))));
  const started = Date.now();
  const runs: Run[] = new Array(all.length);
  let next = 0;
  await Promise.all(Array.from({ length: jobs }, async () => {
    while (next < all.length) {
      const i = next++;
      runs[i] = await runChild(i);
      process.stderr.write(`  ${all[i].key} done (${((Date.now() - started) / 1000).toFixed(0)} s)\n`);
    }
  }));
  const base = runs[0];
  const audit = Math.max(...runs.map(r => r.audit));
  if (audit > 1e-6) throw new Error(`Audit error ${audit}`);
  const general = runs.find(r => r.key === 'general:fra')!;
  const repeat = runs.find(r => r.key === 'determinism')!;
  const deterministic = general.hash === repeat.hash;
  if (!deterministic) throw new Error('Non-deterministic run.');
  const result = {
    package: '1.0.0-draft.3', params: P0, fixedCountries: FIXED, audit, deterministic, parameters: parameterTable(),
    runs: runs.map(r => ({ ...r, weekly: undefined, vsBaseline: compare(r, base),
      recoveryWeeks: r.scenario === 'demobilisation' ? { within05: recoveryAfter(r, base, 65, 0.005), within1: recoveryAfter(r, base, 65, 0.01) } : undefined })),
  };
  const out = opt('--out', '');
  const md = opt('--md', '');
  if (out) writeFileSync(out, JSON.stringify(result, null, 1) + '\n');
  if (md) writeFileSync(md, markdown(result));
  if (!out && !md) console.log(markdown(result));
  process.stderr.write(`Scenario study passed: ${runs.length} runs, audits clean, deterministic (${((Date.now() - started) / 1000).toFixed(0)} s).\n`);
}

await main();
