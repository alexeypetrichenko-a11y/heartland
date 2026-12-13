/**
 * MIL-00R-ECONOMY compatibility check against Codex's recovery adapter (MIL-00R-ENGINE-A, PR #51).
 *
 *   node --experimental-strip-types docs/military/tools/mil00r_adapter_compat.ts [--patch-d1] [--root DIR] [--only PREFIX]
 *
 * A diagnostic, not the ENGINE-B integration. It drives the adapter's own planRecovery, applyRecovery and
 * settleRecoveryWeek through the economy's advanceWeekTogether with real receipts. The fictional world is the adapter
 * fixtures' world. Every country plans recovery, and Alden is human. The mapping from economy views to the adapter's
 * inputs is the one in MIL-00R-ECONOMY.md section 4 (accepted resolutions D2, D3 and D5).
 *
 * Every week it also checks, for every country:
 * - the treasury is never negative, and its change equals borrowed - repaid + budget balance (every payment counted once);
 * - the personnel cost's cash pay equals planned x military pay share x funded share;
 * - in weeks when the personnel cost was paid above planned x funded share, debt changed by exactly borrowed - repaid;
 * - the adapter's ledger (stock + issued sets) grew by exactly the receipted land deliveries, rounded down to
 *   nanounits: nothing else (armsStock, government purchases, personnel or support goods) is credited.
 *
 * On the immutable draft.3 package it checks the adapter's start conditions (week-1 funded share exactly 1 everywhere;
 * openingBasis accepts every country with divisions) and reports the ledger precision of one PE's equipment set.
 *
 * `--patch-d1` runs a temporary copy of the game code in which only the adapter's personnel-cost check is changed as
 * proposed for D1 (MIL-00R-ECONOMY.md section 10.2). The checkout itself is never modified; the copy is deleted on exit.
 * `--root DIR` runs against another checkout. The economy, scenarios and fictional save are read from the same root.
 *
 * Exit status 0: every scenario settled every week and every check held. Otherwise 1.
 */
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
const option = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const SOURCE = resolve(option('--root') ?? resolve(dirname(fileURLToPath(import.meta.url)), '../../..'));
const ONLY = option('--only');
const PATCH_D1 = args.includes('--patch-d1');

/** The adapter's personnel-cost check as merged (PR #51), and the change proposed for D1: check the cash pay. */
const D1_MERGED = '(cost.paid <= cost.planned * share || near(cost.paid, cost.planned * share))';
const D1_PROPOSED = '(cost.pay <= cost.planned * share || near(cost.pay, cost.planned * share))';

/** A temporary root: `src` copied with the D1 change, everything else linked to the source checkout. */
function patchedRoot(source: string): string {
  const root = mkdtempSync(join(tmpdir(), 'mil00r-compat-'));
  process.on('exit', () => rmSync(root, { recursive: true, force: true }));
  cpSync(join(source, 'src'), join(root, 'src'), { recursive: true });
  for (const name of ['economy-engine', 'scenarios', 'node_modules', 'package.json']) {
    if (existsSync(join(source, name))) symlinkSync(join(source, name), join(root, name));
  }
  const file = join(root, 'src/game/recovery/equipment.ts');
  const text = readFileSync(file, 'utf8');
  if (text.split(D1_MERGED).length !== 2) {
    throw new Error(text.includes(D1_PROPOSED) ? '--patch-d1: the adapter already has the D1 change; run without --patch-d1.'
      : '--patch-d1: the adapter\'s personnel-cost check is no longer the merged one; run without --patch-d1.');
  }
  writeFileSync(file, text.replace(D1_MERGED, D1_PROPOSED));
  return root;
}
// ESM resolves URLs, including on Windows. Keep filesystem reads on native paths.
const ROOT = pathToFileURL(PATCH_D1 ? patchedRoot(SOURCE) : SOURCE).href;

const { advanceTurn } = await import(`${ROOT}/src/game/advanceTurn.ts`);
const { createInitialState } = await import(`${ROOT}/src/game/initialState.ts`);
const { selectCountry } = await import(`${ROOT}/src/game/selectCountry.ts`);
const { startStrategicLand, STRATEGIC_LAND_V2 } = await import(`${ROOT}/src/game/strategicLand.ts`);
const { applyRecovery, planRecovery, recoveryState, settleRecoveryWeek, startRecoveryFixture } = await import(`${ROOT}/src/game/recovery/adapter.ts`);
const { openingBasis } = await import(`${ROOT}/src/game/recovery/equipment.ts`);
const rules = await import(`${ROOT}/src/game/recovery/rules.ts`);
const historicalMicrounits = Boolean(option('--root')) && rules.QUANTITY === undefined;
const QUANTITY = historicalMicrounits ? 1_000_000 : rules.QUANTITY;
if (!Number.isSafeInteger(QUANTITY)) throw new Error('Missing recovery equipment scale.');
const { scale } = rules;
const api = await import(`${ROOT}/economy-engine/src/integration/index.ts`);
const { cloneEconomy } = await import(`${ROOT}/economy-engine/src/index.ts`);

const LAND = ['small_arms', 'munitions', 'military_vehicles'];
const FICTIONAL = readFileSync(join(SOURCE, 'economy-engine/scenarios/fictional-week1.economy.json'), 'utf8');

interface Scenario {
  name: string;
  weeks: number;
  /** Every division at 25,000 PE (as in the adapter's own fixtures), so Increased exceeds funded strength. */
  full?: boolean;
  policy: 'Peacetime' | 'Increased';
  atWar?: boolean;
  effects?: (week: number, session: any) => unknown[];
  commands?: (week: number) => unknown[];
  edit?: (week: number, session: any) => any;
  /** Multiplies Alden's opening reference prices (to put a reservation price just above the market). */
  reference?: Record<string, number>;
}

/** Adapter inputs from the economy views (MIL-00R-ECONOMY.md section 10). */
function weeklyResources(session: any, ids: string[], deflator0: Record<string, number>, atWar: boolean) {
  return Object.fromEntries(ids.map(id => {
    const view = api.getMilitaryResources(session, id);
    return [id, { week: view.week, fundedShareLastWeek: view.fundedShareLastWeek, priceIndex: view.gdpDeflator / deflator0[id],
      buyPrices: view.buyPrices, atWar, marketAccess: api.getCountryEconomy(session, id).marketAccess }];
  }));
}

function run(scenario: Scenario) {
  const base = selectCountry(createInitialState(), 'alden');
  if (scenario.full) base.divisions.forEach((division: any) => { division.manpower = 25_000; });
  const land = startStrategicLand(base, STRATEGIC_LAND_V2);
  let session = api.startEconomyFromSave(FICTIONAL, land);
  const ids: string[] = [...new Set<string>(land.divisions.map((division: any) => division.ownerId))].sort();
  const deflator0: Record<string, number> = {};
  const opening = ids.map(id => {
    const view = api.getMilitaryResources(session, id);
    deflator0[id] = view.gdpDeflator;
    const buyPrices = { ...view.buyPrices };
    if (id === 'alden') for (const [goodId, factor] of Object.entries(scenario.reference ?? {})) buyPrices[goodId] *= factor;
    return {
      countryId: id, openingDeflator: view.gdpDeflator, militaryPayShare: session.state.config.params.militaryPayShare, annualMilitaryBudget: view.annualMilitaryBudget, militaryMix: view.militaryMix, buyPrices,
      provinces: land.regions.filter((region: any) => region.ownerId === id).map((region: any) => ({
        regionId: region.id, zoneId: region.id, populationPE: Math.round(api.getRegionEconomy(session, region.id).population * 1e6) })),
    };
  });
  let game = startRecoveryFixture(land, opening);
  const out = { scenario: scenario.name, weeksSettled: 0, receipts: 0, lines: 0, partial: 0, refused: 0, partlyFunded: 0,
    personnelWithReceipt: 0, personnelOnly: 0, personnelAbovePlan: 0, personnelRatioMin: Infinity, personnelRatioMax: 0,
    aiHoldWeeks: 0, refusedWeek: '',
    // Weekly checks (see the header): counts of failures, and the extreme values observed.
    countryWeeks: 0, lowestTreasury: Infinity, stockFlowGap: 0, payError: 0, debtMismatch: 0, ledgerMismatch: 0,
    credited: 0, deliveredTicks: 0 };
  const credited = (current: any, id: string) => {
    const country = recoveryState(current).countries[id];
    return Object.fromEntries(LAND.map(goodId => [goodId, country.stock[goodId] + country.issued * country.basis.setQty[goodId]]));
  };
  for (let week = 1; week <= scenario.weeks; week++) {
    if (scenario.edit) session = scenario.edit(week, session);
    try {
      const plan = planRecovery(game, weeklyResources(session, ids, deflator0, Boolean(scenario.atWar)), { policy: scenario.policy });
      const before = Object.fromEntries(ids.map(id => [id, credited(game, id)]));
      let applied: any = null;
      const next = api.advanceWeekTogether({
        game, session, economyCommands: scenario.commands?.(week) ?? [],
        effects: [...(scenario.effects?.(week, session) ?? []), ...plan.effects],
        advanceGame: (current: any) => { applied = applyRecovery(advanceTurn(current, [], false), plan); return applied.afterRefits; },
      });
      const summary = next.session.summary;
      const receipts = new Map<string, any>((summary.replacementReceipts ?? []).map((receipt: any) => [receipt.countryId, receipt]));
      for (const id of ids) if (plan.countries[id].personnelCost > 0 && plan.countries[id].lines.length === 0) out.personnelOnly++;
      for (const receipt of receipts.values()) {
        out.receipts++;
        if (receipt.fundedShare < 1) out.partlyFunded++;
        for (const line of receipt.lines) {
          out.lines++;
          if (line.rejected > 0) out.refused++;
          else if (line.delivered < line.funded * (1 - 1e-12)) out.partial++;
        }
        if (receipt.personnelCost) {
          out.personnelWithReceipt++;
          const ratio = receipt.personnelCost.paid / (receipt.personnelCost.planned * receipt.fundedShare);
          out.personnelRatioMin = Math.min(out.personnelRatioMin, ratio);
          out.personnelRatioMax = Math.max(out.personnelRatioMax, ratio);
          if (ratio > 1) out.personnelAbovePlan++;
        }
      }
      // Treasury and funding: every country, every week.
      const payShare = next.session.state.config.params.militaryPayShare;
      for (const id of ids) {
        const c = session.state.countries.findIndex((country: any) => country.id === id);
        const view = api.getCountryEconomy(next.session, id);
        const budget = view.budget;
        const after = next.session.state.country.treasury[c];
        const change = after - session.state.country.treasury[c];
        out.countryWeeks++;
        out.lowestTreasury = Math.min(out.lowestTreasury, after);
        out.stockFlowGap = Math.max(out.stockFlowGap, Math.abs(change - (budget.borrowed - budget.repaid + budget.balance))
          / Math.max(1, budget.expenditure, Math.abs(change)));
        const cost = receipts.get(id)?.personnelCost;
        if (cost) {
          const share = receipts.get(id).fundedShare;
          const pay = cost.planned * payShare * share;
          out.payError = Math.max(out.payError, pay > 0 ? Math.abs(cost.pay - pay) / pay : cost.pay);
          if (cost.paid > cost.planned * share) {
            const debt = (state: any) => state.country.debt[c] + state.country.cbStateLoans[c];
            const debtChange = debt(next.session.state) - debt(session.state);
            const expected = budget.borrowed - budget.repaid + budget.detail.unpaidInterest;
            if (Math.abs(debtChange - expected) > 1e-12 * Math.max(1, debt(session.state))) out.debtMismatch++;
          }
        }
      }
      game = settleRecoveryWeek(applied, {
        week: summary.week - 1, // the settled week: the economy's summary carries the new session week (D2)
        fundedShare: Object.fromEntries(ids.map(id => [id, api.getCountryEconomy(next.session, id).budget.fundedShare])),
        replacementReceipts: summary.replacementReceipts,
      });
      // The ledger: stock + issued sets grows by exactly the receipted land deliveries, rounded down to nanounits.
      for (const id of ids) {
        const now = credited(game, id);
        const lines = new Map<string, any>((receipts.get(id)?.lines ?? []).map((line: any) => [line.goodId, line]));
        for (const goodId of LAND) {
          const delivered = lines.get(goodId)?.delivered ?? 0;
          const expected = scale(delivered, QUANTITY);
          if (now[goodId] - before[id][goodId] !== expected) out.ledgerMismatch++;
          out.credited += now[goodId] - before[id][goodId];
          out.deliveredTicks += delivered * QUANTITY;
        }
      }
      session = next.session;
      for (const id of ids) if (id !== 'alden' && recoveryState(game).countries[id].policy === 'Hold') out.aiHoldWeeks++;
      out.weeksSettled++;
    } catch (error) {
      out.refusedWeek = `week ${week}: ${(error as Error).message}`;
      break;
    }
  }
  return out;
}

const destroy = (fraction: number, from: number, to: number) => (week: number, session: any) => week < from || week > to ? []
  : session.summary.regions.flatMap((region: any) => LAND.map(goodId => ({ type: 'destroy-stock', zoneId: region.regionId, goodId, fraction })));
const lowTreasury = (from: number, to: number) => (week: number, session: any) => {
  if (week < from || week > to) return session;
  const state = cloneEconomy(session.state);
  const c = state.countries.findIndex((country: any) => country.id === 'alden');
  const target = 0.05 * state.country.spendingBase[c];
  state.country.cbIssued[c] -= state.country.treasury[c] - target;
  state.country.treasury[c] = target;
  return { ...session, state };
};
const noBorrowing = (week: number) => week === 3 ? [{ type: 'set-borrowing', countryId: 'alden', enabled: false }] : [];
const priority = (week: number) => week === 2 ? [{ type: 'set-procurement-priority', countryId: 'alden', enabled: true }] : [];

const SCENARIOS: Scenario[] = [
  { name: 'normal supply', weeks: 60, policy: 'Increased' },
  { name: 'partial funding, weeks 5-12', weeks: 40, policy: 'Increased', commands: noBorrowing, edit: lowTreasury(5, 12) },
  { name: 'shortage, weeks 5-25, then recovery', weeks: 60, policy: 'Increased', effects: destroy(0.9, 5, 25) },
  { name: 'shortage with procurement priority', weeks: 60, policy: 'Increased', commands: priority, effects: destroy(0.9, 5, 25) },
  { name: 'reservation price just above the market', weeks: 40, policy: 'Increased', reference: { military_vehicles: 0.25 * 1.00001 }, effects: destroy(0.9, 5, 25) },
  { name: 'AI at war, shortage', weeks: 60, policy: 'Peacetime', atWar: true, effects: destroy(0.95, 5, 25) },
  { name: 'full strength: normal supply', weeks: 60, full: true, policy: 'Increased' },
  { name: 'full strength: partial funding', weeks: 40, full: true, policy: 'Increased', commands: noBorrowing, edit: lowTreasury(5, 12) },
  { name: 'full strength: shortage', weeks: 60, full: true, policy: 'Increased', effects: destroy(0.9, 5, 25) },
  { name: 'full strength: shortage with priority', weeks: 60, full: true, policy: 'Increased', commands: priority, effects: destroy(0.9, 5, 25) },
];

console.log(`# Adapter compatibility (adapter: ${PATCH_D1 ? 'with the proposed D1 change, in a temporary copy' : 'as in this checkout'})\n`);
console.log('| Scenario | Weeks settled | Receipts | Lines | Partial | Refused | Partly funded | Personnel cost: with receipt / alone | Personnel paid ÷ (planned × funded share) | AI Hold weeks | Refused week |');
console.log('|---|---:|---:|---:|---:|---:|---:|---|---|---:|---|');
const results = [];
for (const scenario of SCENARIOS) {
  if (ONLY && !scenario.name.startsWith(ONLY)) continue;
  const r = run(scenario);
  results.push(r);
  const ratio = r.personnelWithReceipt ? `${r.personnelRatioMin.toFixed(4)}–${r.personnelRatioMax.toFixed(4)} (above 1 in ${r.personnelAbovePlan})` : '—';
  console.log(`| ${r.scenario} | ${r.weeksSettled} of ${scenario.weeks} | ${r.receipts} | ${r.lines} | ${r.partial} | ${r.refused} | ${r.partlyFunded} | ${r.personnelWithReceipt} / ${r.personnelOnly} | ${ratio} | ${r.aiHoldWeeks} | ${r.refusedWeek || 'none'} |`);
}
console.log('\n# Weekly checks (every country, every settled week)\n');
console.log('| Scenario | Country-weeks | Lowest treasury | Largest stock-flow gap | Largest pay error | Debt ≠ borrowed − repaid (weeks paid above plan) | Ledger ≠ receipts | Credited ÷ delivered |');
console.log('|---|---:|---:|---:|---:|---:|---:|---:|');
let failures = 0;
for (const r of results) {
  const bad = r.refusedWeek !== '' || r.lowestTreasury < 0 || r.stockFlowGap > 1e-12 || r.payError > 1e-12 || r.debtMismatch > 0 || r.ledgerMismatch > 0;
  if (bad) failures++;
  const share = r.deliveredTicks > 0 ? (r.credited / r.deliveredTicks).toFixed(9) : '—';
  console.log(`| ${r.scenario} | ${r.countryWeeks} | ${r.lowestTreasury.toFixed(3)} | ${r.stockFlowGap.toExponential(1)} | ${r.payError.toExponential(1)} | ${r.debtMismatch} | ${r.ledgerMismatch} | ${share} |`);
}
console.log(`\nResult: ${results.length - failures} of ${results.length} scenarios settled every week with every check holding.`);
if (failures) process.exitCode = 1;

// Draft.3: the adapter's start conditions on the immutable package.
const dir = join(SOURCE, 'scenarios/europe-2023/1.0.0-draft.3');
const pack = JSON.parse(readFileSync(`${dir}/scenario.json`, 'utf8'));
const draft = api.loadEconomySession(readFileSync(`${dir}/week1.session.json`, 'utf8'));
const unfunded = draft.summary.countries.filter((country: any) => country.budget.fundedShare !== 1).map((country: any) => country.countryId);
console.log(`\n# draft.3 week 1\n\nCountries: ${draft.summary.countries.length}; week-1 funded share not exactly 1: ${unfunded.length ? unfunded.join(', ') : 'none'}.\n`);
console.log(`| Country | Divisions | Annual military budget | One PE's set (${historicalMicrounits ? 'microunits' : 'nanounits'}): small arms / munitions / vehicles | Relative set-value errors: arms / munitions / vehicles |`);
console.log('|---|---:|---:|---|---:|');
for (const [id, entry] of Object.entries<any>(pack.military.countries)) {
  if (!entry.divisions) continue;
  const view = api.getMilitaryResources(draft, id);
  const establishment = entry.divisions * 25_000;
  try {
    const basis = openingBasis({ countryId: id, openingDeflator: view.gdpDeflator, militaryPayShare: draft.state.config.params.militaryPayShare, annualMilitaryBudget: view.annualMilitaryBudget, militaryMix: view.militaryMix, buyPrices: view.buyPrices,
      provinces: draft.summary.regions.filter((region: any) => region.controllerId === id)
        .map((region: any) => ({ regionId: region.regionId, zoneId: region.regionId, populationPE: Math.round(region.population * 1e6) })) }, establishment);
    const weight: Record<string, number> = { small_arms: 6, munitions: 12, military_vehicles: 15 };
    const equipment = view.militaryMix.filter((entry: any) => entry.sector === 'military_industry').reduce((total: number, entry: any) => total + entry.share, 0);
    const exact = (goodId: string) => view.annualMilitaryBudget * QUANTITY * equipment * weight[goodId] / 33 / establishment / view.buyPrices[goodId];
    const errors = LAND.map(goodId => Math.abs(basis.setQty[goodId] - exact(goodId)) / exact(goodId));
    if (!historicalMicrounits && errors.some(error => !(error < 0.001))) throw new Error('category precision target missed');
    console.log(`| ${id} | ${entry.divisions} | ${view.annualMilitaryBudget.toFixed(3)} | ${basis.setQty.small_arms} / ${basis.setQty.munitions} / ${basis.setQty.military_vehicles} | ${errors.map(e => (100 * e).toFixed(5) + '%').join(' / ')} |`);
  } catch (error) {
    process.exitCode = 1;
    console.log(`| ${id} | ${entry.divisions} | ${view.annualMilitaryBudget.toFixed(3)} | refused: ${(error as Error).message} | — |`);
  }
}
