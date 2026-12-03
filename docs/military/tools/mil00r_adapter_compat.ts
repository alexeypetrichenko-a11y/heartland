/**
 * MIL-00R-ECONOMY compatibility check against Codex's recovery adapter (MIL-00R-ENGINE-A, PR #51).
 *
 *   node --experimental-strip-types docs/military/tools/mil00r_adapter_compat.ts [--root DIR] [--only PREFIX]
 *
 * A diagnostic, not the ENGINE-B integration. It drives the adapter's own planRecovery, applyRecovery and
 * settleRecoveryWeek, unchanged, through the economy's advanceWeekTogether with real receipts. The fictional world is
 * the adapter fixtures' world. Every country plans recovery, and Alden is human. The mapping from economy views to
 * the adapter's inputs is the one proposed in MIL-00R-ECONOMY.md section 10.
 *
 * It also checks on the immutable draft.3 package that the adapter's start conditions hold:
 * - the week-1 funded share is exactly 1 in every country;
 * - openingBasis accepts every country with divisions.
 * It reports the ledger precision of one PE's equipment set.
 *
 * `--root DIR` runs against another checkout, for example a copy of the repository with a proposed adapter change.
 * The economy, scenarios and fictional save are read from the same root.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const option = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const ROOT = resolve(option('--root') ?? resolve(dirname(fileURLToPath(import.meta.url)), '../../..'));
const ONLY = option('--only');

const { advanceTurn } = await import(`${ROOT}/src/game/advanceTurn.ts`);
const { createInitialState } = await import(`${ROOT}/src/game/initialState.ts`);
const { selectCountry } = await import(`${ROOT}/src/game/selectCountry.ts`);
const { startStrategicLand, STRATEGIC_LAND_V2 } = await import(`${ROOT}/src/game/strategicLand.ts`);
const { applyRecovery, planRecovery, recoveryState, settleRecoveryWeek, startRecoveryFixture } = await import(`${ROOT}/src/game/recovery/adapter.ts`);
const { openingBasis } = await import(`${ROOT}/src/game/recovery/equipment.ts`);
const api = await import(`${ROOT}/economy-engine/src/integration/index.ts`);
const { cloneEconomy } = await import(`${ROOT}/economy-engine/src/index.ts`);

const LAND = ['small_arms', 'munitions', 'military_vehicles'];
const FICTIONAL = readFileSync(`${ROOT}/economy-engine/scenarios/fictional-week1.economy.json`, 'utf8');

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
      countryId: id, annualMilitaryBudget: view.annualMilitaryBudget, militaryMix: view.militaryMix, buyPrices,
      provinces: land.regions.filter((region: any) => region.ownerId === id).map((region: any) => ({
        regionId: region.id, zoneId: region.id, populationPE: Math.round(api.getRegionEconomy(session, region.id).population * 1e6) })),
    };
  });
  let game = startRecoveryFixture(land, opening);
  const out = { scenario: scenario.name, weeksSettled: 0, receipts: 0, lines: 0, partial: 0, refused: 0, partlyFunded: 0,
    personnelWithReceipt: 0, personnelOnly: 0, personnelAbovePlan: 0, personnelRatioMin: Infinity, personnelRatioMax: 0,
    aiHoldWeeks: 0, refusedWeek: '' };
  for (let week = 1; week <= scenario.weeks; week++) {
    if (scenario.edit) session = scenario.edit(week, session);
    try {
      const plan = planRecovery(game, weeklyResources(session, ids, deflator0, Boolean(scenario.atWar)), { policy: scenario.policy });
      let applied: any = null;
      const next = api.advanceWeekTogether({
        game, session, economyCommands: scenario.commands?.(week) ?? [],
        effects: [...(scenario.effects?.(week, session) ?? []), ...plan.effects],
        advanceGame: (current: any) => { applied = applyRecovery(advanceTurn(current, [], false), plan); return applied.afterRefits; },
      });
      const summary = next.session.summary;
      for (const id of ids) if (plan.countries[id].personnelCost > 0 && plan.countries[id].lines.length === 0) out.personnelOnly++;
      for (const receipt of summary.replacementReceipts ?? []) {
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
      game = settleRecoveryWeek(applied, {
        week: summary.week - 1, // the settled week: the economy's summary carries the new session week
        fundedShare: Object.fromEntries(ids.map(id => [id, api.getCountryEconomy(next.session, id).budget.fundedShare])),
        replacementReceipts: summary.replacementReceipts,
      });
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

console.log(`# Adapter compatibility (root ${ROOT})\n`);
console.log('| Scenario | Weeks settled | Receipts | Lines | Partial | Refused | Partly funded | Personnel cost: with receipt / alone | Personnel paid ÷ (planned × funded share) | AI Hold weeks | Refused week |');
console.log('|---|---:|---:|---:|---:|---:|---:|---|---|---:|---|');
for (const scenario of SCENARIOS) {
  if (ONLY && !scenario.name.startsWith(ONLY)) continue;
  const r = run(scenario);
  const ratio = r.personnelWithReceipt ? `${r.personnelRatioMin.toFixed(4)}–${r.personnelRatioMax.toFixed(4)} (above 1 in ${r.personnelAbovePlan})` : '—';
  console.log(`| ${r.scenario} | ${r.weeksSettled} of ${scenario.weeks} | ${r.receipts} | ${r.lines} | ${r.partial} | ${r.refused} | ${r.partlyFunded} | ${r.personnelWithReceipt} / ${r.personnelOnly} | ${ratio} | ${r.aiHoldWeeks} | ${r.refusedWeek || 'none'} |`);
}

// Draft.3: the adapter's start conditions on the immutable package.
const dir = `${ROOT}/scenarios/europe-2023/1.0.0-draft.3`;
const pack = JSON.parse(readFileSync(`${dir}/scenario.json`, 'utf8'));
const draft = api.loadEconomySession(readFileSync(`${dir}/week1.session.json`, 'utf8'));
const unfunded = draft.summary.countries.filter((country: any) => country.budget.fundedShare !== 1).map((country: any) => country.countryId);
console.log(`\n# draft.3 week 1\n\nCountries: ${draft.summary.countries.length}; week-1 funded share not exactly 1: ${unfunded.length ? unfunded.join(', ') : 'none'}.\n`);
console.log('| Country | Divisions | Annual military budget | One PE\'s set (micro-units): small arms / munitions / vehicles | Largest rounding against 6:12:15 |');
console.log('|---|---:|---:|---|---:|');
for (const [id, entry] of Object.entries<any>(pack.military.countries)) {
  if (!entry.divisions) continue;
  const view = api.getMilitaryResources(draft, id);
  const establishment = entry.divisions * 25_000;
  try {
    const basis = openingBasis({ countryId: id, annualMilitaryBudget: view.annualMilitaryBudget, militaryMix: view.militaryMix, buyPrices: view.buyPrices,
      provinces: draft.summary.regions.filter((region: any) => region.controllerId === id)
        .map((region: any) => ({ regionId: region.regionId, zoneId: region.regionId, populationPE: Math.round(region.population * 1e6) })) }, establishment);
    const weight: Record<string, number> = { small_arms: 6, munitions: 12, military_vehicles: 15 };
    const equipment = view.militaryMix.filter((entry: any) => entry.sector === 'military_industry').reduce((total: number, entry: any) => total + entry.share, 0);
    const exact = (goodId: string) => view.annualMilitaryBudget * 1e6 * equipment * weight[goodId] / 33 / establishment / view.buyPrices[goodId];
    const worst = Math.max(...LAND.map(goodId => Math.abs(basis.setQty[goodId] - exact(goodId)) / exact(goodId)));
    console.log(`| ${id} | ${entry.divisions} | ${view.annualMilitaryBudget.toFixed(3)} | ${basis.setQty.small_arms} / ${basis.setQty.munitions} / ${basis.setQty.military_vehicles} | ${(100 * worst).toFixed(2)}% |`);
  } catch (error) {
    console.log(`| ${id} | ${entry.divisions} | ${view.annualMilitaryBudget.toFixed(3)} | refused: ${(error as Error).message} | — |`);
  }
}
