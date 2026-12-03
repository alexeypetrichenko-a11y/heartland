import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { EconomyState, ExternalEffect, ReplacementReceipt, TurnInput, TurnReport } from '../src/index.ts';
import { advanceEconomy, advanceEconomyInPlace, autopilotCommands, cloneEconomy, hashEconomy } from '../src/index.ts';
import {
  advanceEconomyWeek, advanceWeekTogether, economyFingerprint, fictionalGameWorld, getMilitaryResources, loadEconomySession,
  saveEconomySession, startEconomyFromSave,
} from '../src/integration/index.ts';
import { goodIdx, idx, setTreasury, world, zoneIdx } from './helpers.ts';

/**
 * MIL-00R-ECONOMY: the economy side of replacement procurement (docs/military/MIL-00R-ECONOMY-DESIGN.md, section 8).
 * `replacement-procurement` and `military-personnel-cost` effects, attributable physical receipts, funding and payment,
 * the E-18 reservation price at clearing, and the read-only `getMilitaryResources` view.
 *
 * Most cases use the Meridian test world, where Ostmark, Khazir and Verdania each control a single zone: a receipt's
 * quantities and prices can then be compared exactly with that zone's market.
 */

const OST = 'ostmark';
const KHA = 'khazir';
const VER = 'verdania';

/** The test world after a few settled weeks (prices and stocks have moved off their opening values). */
function settled(): EconomyState {
  const state = world();
  for (let week = 1; week <= 4; week++) advanceEconomyInPlace(state, { commands: autopilotCommands(state) }, { audit: true, report: 'none' });
  return state;
}

function step(state: EconomyState, input?: TurnInput): TurnReport {
  return advanceEconomyInPlace(state, input, { audit: true, report: 'full' });
}

function request(countryId: string, lines: { goodId: string; quantity: number; maxUnitPrice: number | null }[], requestId = `${countryId}:test`): ExternalEffect {
  return { type: 'replacement-procurement', countryId, requestId, lines };
}

function receiptOf(report: TurnReport, countryId: string): ReplacementReceipt {
  const receipt = report.replacementReceipts?.find(entry => entry.countryId === countryId);
  assert.ok(receipt, `a receipt for ${countryId}`);
  return receipt;
}

function line(receipt: ReplacementReceipt, goodId: string) {
  const found = receipt.lines.find(entry => entry.goodId === goodId);
  assert.ok(found, `a receipt line for ${goodId}`);
  return found;
}

/** The identities of design section 4.5, checked exactly (no tolerance). */
function checkIdentities(receipt: ReplacementReceipt): void {
  const numbers: number[] = [receipt.fundedShare];
  assert.ok(receipt.fundedShare >= 0 && receipt.fundedShare <= 1);
  for (const entry of receipt.lines) {
    numbers.push(entry.ordered, entry.funded, entry.rejected, entry.delivered, entry.paid);
    assert.ok(entry.delivered <= entry.funded - entry.rejected, `${entry.goodId}: delivered <= funded - rejected`);
    if (entry.delivered === 0) assert.equal(entry.paid, 0, `${entry.goodId}: nothing paid for nothing delivered`);
    if (entry.maxUnitPrice === null) assert.equal(entry.rejected, 0, `${entry.goodId}: only lines with a maximum are rejected`);
    assert.equal(entry.funded, entry.ordered * receipt.fundedShare);
  }
  if (receipt.personnelCost) {
    const cost = receipt.personnelCost;
    numbers.push(cost.planned, cost.paid, cost.pay, cost.goods);
    assert.equal(cost.paid, cost.pay + cost.goods);
  }
  for (const value of numbers) assert.ok(Number.isFinite(value) && value >= 0, `finite and non-negative: ${value}`);
  const ids = receipt.lines.map(entry => entry.goodId);
  assert.deepEqual(ids, [...ids].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)), 'lines sorted by good identifier');
}

/** The single zone a test country controls, and its clearing (buying) price of a good after the week. */
function clearingPrice(state: EconomyState, countryId: string, goodId: string): number {
  return state.zoneGood.buyPrice[zoneIdx(state, countryId) * state.config.goods.length + goodIdx(state, goodId)];
}

/** Cash change must equal borrowing - repayment + budget balance: every payment is counted once in spending. */
function checkStockFlow(before: EconomyState, after: EconomyState, report: TurnReport): void {
  report.countries.forEach((view, c) => {
    const change = after.country.treasury[c] - before.country.treasury[c];
    const budget = view.budget;
    const gap = change - (budget.borrowed - budget.repaid + budget.balance);
    assert.ok(Math.abs(gap) <= 1e-12 * Math.max(1, budget.spending, Math.abs(change)), `${view.countryId}: stock-flow gap ${gap}`);
  });
}

/** Run the same week from copies of one state with different inputs. */
function variants(state: EconomyState, inputs: (TurnInput | undefined)[]): { state: EconomyState; report: TurnReport }[] {
  return inputs.map(input => {
    const copy = cloneEconomy(state);
    return { state: copy, report: step(copy, input) };
  });
}

/** Destroy a share of a good's stock in every zone (a world shortage this week). */
function shortage(state: EconomyState, goodId: string, fraction: number): ExternalEffect[] {
  return state.zones.map(zone => ({ type: 'destroy-stock', zoneId: zone.id, goodId, fraction }));
}

// ---------------------------------------------------------------------------------------------------------------------
// Neutrality and legacy behaviour

test('an empty replacement request and a zero personnel cost change nothing in the economy', () => {
  const start = settled();
  const [plain, empty] = variants(start, [
    { commands: autopilotCommands(start) },
    { commands: autopilotCommands(start), effects: [request(OST, []), { type: 'military-personnel-cost', countryId: OST, value: 0 }] },
  ]);
  assert.equal(hashEconomy(empty.state), hashEconomy(plain.state), 'byte-identical state');
  assert.equal('replacementReceipts' in plain.report, false, 'no receipts without a request');
  const receipt = receiptOf(empty.report, OST);
  assert.deepEqual(receipt.lines, []);
  assert.deepEqual(receipt.personnelCost, { planned: 0, paid: 0, pay: 0, goods: 0 });
  assert.equal(receipt.week, start.turn);
  assert.equal(receipt.requestId, `${OST}:test`);
});

test('legacy behaviour: reports, summaries and saves gain nothing when the new effects are not used', () => {
  const start = settled();
  const report = step(start, { commands: autopilotCommands(start), effects: [{ type: 'military-procurement', countryId: OST, goodId: 'military', quantity: 0.2 }] });
  assert.equal('replacementReceipts' in report, false);
  const brief = advanceEconomyInPlace(cloneEconomy(start), undefined, { audit: true, report: 'none' });
  assert.equal('replacementReceipts' in brief, false);
  let session = startEconomyFromSave(readFileSync(new URL('../scenarios/fictional-week1.economy.json', import.meta.url), 'utf8'), fictionalGameWorld('alden'));
  session = advanceEconomyWeek(session);
  assert.equal('replacementReceipts' in session.summary, false);
  assert.equal(saveEconomySession(session).includes('replacementReceipts'), false);
});

// ---------------------------------------------------------------------------------------------------------------------
// Funding, delivery and payment

test('full funding and full delivery: physical quantities, paid at the clearing price, counted once', () => {
  const before = settled();
  const after = cloneEconomy(before);
  const report = step(after, { effects: [request(OST, [{ goodId: 'military', quantity: 0.05, maxUnitPrice: null }, { goodId: 'services', quantity: 0.02, maxUnitPrice: null }])] });
  const receipt = receiptOf(report, OST);
  checkIdentities(receipt);
  assert.equal(receipt.fundedShare, 1);
  assert.equal(report.countries[idx(after, OST)].budget.fundedShare, 1);
  for (const goodId of ['military', 'services']) {
    const entry = line(receipt, goodId);
    assert.equal(entry.funded, entry.ordered);
    assert.equal(entry.rejected, 0);
    assert.ok(Math.abs(entry.delivered - entry.ordered) <= 1e-12 * entry.ordered, `${goodId} delivered in full`);
    const price = clearingPrice(after, OST, goodId);
    assert.ok(Math.abs(entry.paid - entry.delivered * price) <= 1e-12 * entry.paid, `${goodId} paid at the clearing price`);
  }
  checkStockFlow(before, after, report);
});

test('partial funding: the funded share is applied once, to quantities and to the personnel cost', () => {
  const start = settled();
  const c = idx(start, OST);
  // No borrowing and a treasury far below the week's bills.
  advanceEconomyInPlace(start, { commands: [{ type: 'set-borrowing', countryId: OST, enabled: false }] }, { audit: true, report: 'none' });
  setTreasury(start, c, 0.25 * start.country.spendingBase[c] * 0.3);
  const before = cloneEconomy(start);
  const report = step(start, { effects: [
    request(OST, [{ goodId: 'military', quantity: 0.05, maxUnitPrice: null }]),
    { type: 'military-personnel-cost', countryId: OST, value: 0.4 },
  ] });
  const receipt = receiptOf(report, OST);
  checkIdentities(receipt);
  const share = report.countries[c].budget.fundedShare;
  assert.ok(share > 0 && share < 1, `partly funded (${share})`);
  assert.equal(receipt.fundedShare, share);
  const entry = line(receipt, 'military');
  assert.equal(entry.funded, 0.05 * share);
  assert.ok(entry.delivered <= entry.funded && entry.delivered > 0);
  const cost = receipt.personnelCost!;
  assert.equal(cost.planned, 0.4);
  const payShare = start.config.params.militaryPayShare;
  assert.ok(Math.abs(cost.pay - 0.4 * payShare * share) <= 1e-12, `pay ${cost.pay} = value x pay share x funded share`);
  assert.ok(cost.goods > 0 && cost.goods < 0.4 * (1 - payShare) * share * 1.25, 'goods bought for the funded part only');
  checkStockFlow(before, start, report);
});

test('zero funding: nothing is funded, delivered or paid', () => {
  const start = settled();
  const c = idx(start, OST);
  advanceEconomyInPlace(start, { commands: [{ type: 'set-borrowing', countryId: OST, enabled: false }] }, { audit: true, report: 'none' });
  setTreasury(start, c, 0);
  const report = step(start, { effects: [
    request(OST, [{ goodId: 'military', quantity: 0.05, maxUnitPrice: null }]),
    { type: 'military-personnel-cost', countryId: OST, value: 0.4 },
  ] });
  const receipt = receiptOf(report, OST);
  checkIdentities(receipt);
  assert.equal(receipt.fundedShare, 0);
  assert.deepEqual(line(receipt, 'military'), { goodId: 'military', ordered: 0.05, funded: 0, rejected: 0, delivered: 0, paid: 0, maxUnitPrice: null });
  assert.deepEqual(receipt.personnelCost, { planned: 0.4, paid: 0, pay: 0, goods: 0 });
});

test('partial and zero delivery: shortages reduce what arrives and what is paid, never the order', () => {
  const start = settled();
  const order = request(OST, [{ goodId: 'military', quantity: 0.4, maxUnitPrice: null }]);
  const [partial, none] = variants(start, [
    { effects: [...shortage(start, 'military', 0.97), order] },
    { effects: [...shortage(start, 'military', 1), order] },
  ]);
  const got = line(receiptOf(partial.report, OST), 'military');
  checkIdentities(receiptOf(partial.report, OST));
  assert.ok(got.delivered > 0 && got.delivered < got.funded * 0.999, `partial delivery (${got.delivered} of ${got.funded})`);
  const price = clearingPrice(partial.state, OST, 'military');
  assert.ok(Math.abs(got.paid - got.delivered * price) <= 1e-12 * got.paid);
  const nothing = line(receiptOf(none.report, OST), 'military');
  checkIdentities(receiptOf(none.report, OST));
  assert.equal(nothing.funded, 0.4);
  assert.equal(nothing.delivered, 0);
  assert.equal(nothing.paid, 0);
  assert.equal(nothing.rejected, 0);
});

// ---------------------------------------------------------------------------------------------------------------------
// Competing government purchases

test('replacement lines are served pro rata with the government\'s other purchases, also with procurement priority', () => {
  const start = settled();
  const g = goodIdx(start, 'military');
  const c = idx(start, OST);
  const order = request(OST, [{ goodId: 'military', quantity: 0.4, maxUnitPrice: null }]);
  const [normal] = variants(start, [{ effects: [...shortage(start, 'military', 0.97), order] }]);
  const entry = line(receiptOf(normal.report, OST), 'military');
  const fill = normal.report.countries[c].governmentFill[g];
  assert.ok(fill < 0.999, `a shortage (${fill})`);
  assert.ok(Math.abs(entry.delivered / entry.funded - fill) <= 1e-12, 'same fill as the regular military budget');

  // Same two weeks with and without procurement priority (set in the first week).
  const [ordinary, prioritised] = [false, true].map(enabled => {
    const state = cloneEconomy(start);
    advanceEconomyInPlace(state, { commands: [{ type: 'set-procurement-priority', countryId: OST, enabled }] }, { audit: true, report: 'none' });
    return step(state, { effects: [...shortage(state, 'military', 0.97), order] });
  });
  const first = line(receiptOf(prioritised, OST), 'military');
  const govFill = prioritised.countries[c].governmentFill[g];
  assert.ok(Math.abs(first.delivered / first.funded - govFill) <= 1e-12, 'priority applies to the whole government, pro rata inside it');
  assert.ok(govFill >= ordinary.countries[c].governmentFill[g], 'served first, the government gets at least its ordinary share');
});

test('competing governments: each receipt reflects its own share, independent of the order of effects', () => {
  const start = settled();
  const orders = [KHA, VER, OST].map(id => request(id, [{ goodId: 'military', quantity: 0.3, maxUnitPrice: null }, { goodId: 'industrial', quantity: 0.1, maxUnitPrice: null }]));
  const scarce = shortage(start, 'military', 0.97);
  const [forward, backward] = variants(start, [{ effects: [...scarce, ...orders] }, { effects: [...scarce, ...[...orders].reverse()] }]);
  assert.equal(hashEconomy(forward.state), hashEconomy(backward.state));
  assert.deepEqual(forward.report.replacementReceipts, backward.report.replacementReceipts);
  assert.deepEqual(forward.report.replacementReceipts!.map(entry => entry.countryId), [KHA, OST, VER], 'sorted by country identifier');
  const g = goodIdx(start, 'military');
  let delivered = 0;
  for (const receipt of forward.report.replacementReceipts!) {
    checkIdentities(receipt);
    delivered += line(receipt, 'military').delivered;
  }
  const bought = forward.report.countries.reduce((total, view) => total + view.governmentPurchases[g], 0);
  assert.ok(delivered > 0 && delivered <= bought * (1 + 1e-12), 'receipts are part of the government purchases, counted once');
  assert.ok(Math.abs(forward.report.goods[g].governmentUse - bought) <= 1e-9 * bought);
});

// ---------------------------------------------------------------------------------------------------------------------
// Reservation price (E-18)

test('reservation price: taken at exactly the maximum, refused just below it; sellers keep the goods and other lines are unaffected', () => {
  const start = settled();
  const extra = { goodId: 'industrial', quantity: 0.05, maxUnitPrice: null };
  const [free] = variants(start, [{ effects: [request(OST, [{ goodId: 'military', quantity: 0.05, maxUnitPrice: null }, extra])] }]);
  const price = clearingPrice(free.state, OST, 'military');
  const below = price * (1 - Number.EPSILON);
  assert.ok(below < price);
  const [atMax, aboveMax, zero] = variants(start, [
    { effects: [request(OST, [{ goodId: 'military', quantity: 0.05, maxUnitPrice: price }, extra])] },
    { effects: [request(OST, [{ goodId: 'military', quantity: 0.05, maxUnitPrice: below }, extra])] },
    { effects: [request(OST, [{ goodId: 'military', quantity: 0.05, maxUnitPrice: 0 }, extra])] },
  ]);
  const accepted = line(receiptOf(atMax.report, OST), 'military');
  const reference = line(receiptOf(free.report, OST), 'military');
  assert.equal(hashEconomy(atMax.state), hashEconomy(free.state), 'a limit the price does not exceed changes nothing');
  assert.equal(accepted.delivered, reference.delivered);
  assert.equal(accepted.rejected, 0);
  assert.equal(accepted.maxUnitPrice, price);

  for (const run of [aboveMax, zero]) {
    const receipt = receiptOf(run.report, OST);
    checkIdentities(receipt);
    const refused = line(receipt, 'military');
    assert.equal(refused.delivered, 0);
    assert.equal(refused.paid, 0);
    assert.ok(Math.abs(refused.rejected - reference.delivered) <= 1e-12 * reference.delivered, 'the whole allocation is refused');
    // The line without a maximum and every other buyer are served exactly as before.
    assert.deepEqual(line(receipt, 'industrial'), line(receiptOf(free.report, OST), 'industrial'));
    const g = goodIdx(start, 'military');
    const c = idx(start, OST);
    assert.deepEqual(run.report.countries[c].householdPurchases, free.report.countries[c].householdPurchases);
    const unbought = free.report.goods[g].governmentUse - run.report.goods[g].governmentUse;
    assert.ok(Math.abs(unbought - refused.rejected) <= 1e-12 * refused.rejected, 'the refused goods were not taken');
    assert.ok(run.report.goods[g].stock > free.report.goods[g].stock, 'the sellers keep them');
  }
});

test('a line without a maximum is never refused, however high the price', () => {
  const start = settled();
  const [report] = variants(start, [{ effects: [...shortage(start, 'military', 0.99), request(OST, [{ goodId: 'military', quantity: 2, maxUnitPrice: null }])] }]);
  const entry = line(receiptOf(report.report, OST), 'military');
  assert.equal(entry.rejected, 0);
  assert.ok(entry.delivered > 0);
});

// ---------------------------------------------------------------------------------------------------------------------
// Personnel cost

test('recurring personnel cost: split into pay and goods each week, the player\'s budget share unchanged', () => {
  const state = settled();
  const c = idx(state, OST);
  const share = state.country.spendMilitary[c];
  const payShare = state.config.params.militaryPayShare;
  const value = 0.5;
  for (let week = 0; week < 3; week++) {
    const before = cloneEconomy(state);
    const [without] = variants(before, [{ effects: [request(OST, [])] }]);
    const report = step(state, { effects: [request(OST, []), { type: 'military-personnel-cost', countryId: OST, value }] });
    const cost = receiptOf(report, OST).personnelCost!;
    assert.equal(report.countries[c].budget.fundedShare, 1);
    assert.ok(Math.abs(cost.pay - value * payShare) <= 1e-12, 'pay share to households');
    assert.ok(Math.abs(cost.goods - value * (1 - payShare)) <= 0.1 * value * (1 - payShare), `goods mix at clearing prices (${cost.goods})`);
    const added = report.countries[c].budget.military - without.report.countries[c].budget.military;
    assert.ok(Math.abs(added - cost.paid) <= 0.05 * value, `military spending rises by what was paid (${added} against ${cost.paid})`);
    assert.equal(state.country.spendMilitary[c], share, 'the budget share is not changed');
    checkStockFlow(before, state, report);
  }
  // The cost is not carried over: a week without the effect has none.
  const next = step(state, { effects: [request(OST, [])] });
  assert.equal(receiptOf(next, OST).personnelCost, null);
});

test('personnel cost paid above its funded plan: funding and borrowing are fixed before the markets, the treasury is never overdrawn', () => {
  // The goods part of the personnel cost is bought at the week's clearing prices, so what is paid can exceed
  // planned x fundedShare (D1). In the settled Meridian world an ordinary week already clears slightly above plan.
  const start = settled();
  const c = idx(start, OST);
  const payShare = start.config.params.militaryPayShare;
  const value = 0.5;
  const personnel: ExternalEffect = { type: 'military-personnel-cost', countryId: OST, value };
  const fundedPlan = (receipt: ReplacementReceipt) => receipt.personnelCost!.planned * receipt.fundedShare;

  // The same plan cleared twice: as it is, and with half of every military-mix good's stock destroyed this week.
  const mix = start.config.goods.filter(good => good.militaryShare > 0).map(good => good.id);
  const [base, above, below] = variants(start, [
    { effects: [request(OST, [])] },
    { effects: [request(OST, []), personnel] },
    { effects: [request(OST, []), personnel, ...mix.flatMap(goodId => shortage(start, goodId, 0.5))] },
  ]);
  const over = receiptOf(above.report, OST);
  const under = receiptOf(below.report, OST);
  assert.ok(over.personnelCost!.paid > fundedPlan(over), `paid ${over.personnelCost!.paid} above the funded plan ${fundedPlan(over)}`);
  assert.ok(under.personnelCost!.paid < fundedPlan(under), 'and below it when goods are short');
  for (const [run, receipt] of [[above, over], [below, under]] as const) {
    const budget = run.report.countries[c].budget;
    assert.equal(receipt.fundedShare, budget.fundedShare, 'one funded share for the receipt and the country');
    // Only the goods part moves with clearing prices: the cash pay is exactly the funded plan.
    const pay = value * payShare * receipt.fundedShare;
    assert.ok(Math.abs(receipt.personnelCost!.pay - pay) <= 1e-12 * pay, `pay ${receipt.personnelCost!.pay} against ${pay}`);
  }
  // Funding and borrowing are decided from planned spending before the markets: the clearing cost changes neither.
  const one = above.report.countries[c].budget;
  const two = below.report.countries[c].budget;
  assert.equal(one.fundedShare, two.fundedShare);
  assert.equal(one.borrowed, two.borrowed);
  assert.equal(one.borrowedFromCentralBank, two.borrowedFromCentralBank);
  // After the markets, only the existing end-of-week rule acts on debt: cash well above the planned target repays some.
  // It uses the actual cash, so `repaid` may differ, but nothing is borrowed after planning: debt changes by exactly
  // borrowed - repaid. Every payment is counted once and the treasury is never overdrawn.
  const publicDebt = (state: EconomyState) => state.country.debt[c] + state.country.cbStateLoans[c];
  for (const run of [base, above, below]) {
    checkStockFlow(start, run.state, run.report);
    assert.ok(run.state.country.treasury[c] >= 0);
    const budget = run.report.countries[c].budget;
    const change = publicDebt(run.state) - publicDebt(start);
    assert.equal(budget.unpaidInterest, 0);
    assert.ok(Math.abs(change - (budget.borrowed - budget.repaid)) <= 1e-12 * publicDebt(start), `debt change ${change}`);
  }

  // Partial funding with borrowing off: paying above plan can only use cash the treasury actually holds.
  const prepared = cloneEconomy(start);
  step(prepared, { commands: [{ type: 'set-borrowing', countryId: OST, enabled: false }] });
  for (const factor of [0.2, 0.05]) {
    const state = cloneEconomy(prepared);
    setTreasury(state, c, factor * state.country.spendingBase[c]);
    const before = cloneEconomy(state);
    const opening = state.country.treasury[c];
    const report = step(state, { effects: [request(OST, []), { type: 'military-personnel-cost', countryId: OST, value: 5 }] });
    const receipt = receiptOf(report, OST);
    const budget = report.countries[c].budget;
    assert.ok(receipt.fundedShare > 0 && receipt.fundedShare < 1, `partly funded (${receipt.fundedShare})`);
    assert.ok(receipt.personnelCost!.paid > fundedPlan(receipt), 'paid above the funded plan');
    assert.equal(budget.borrowed, 0, 'no borrowing');
    assert.equal(budget.borrowedFromCentralBank, 0, 'no central-bank money');
    assert.ok(state.country.treasury[c] >= 0, 'never overdrawn');
    assert.ok(budget.spending <= opening + budget.revenue, 'spending within the opening cash and the week\'s revenue');
    checkStockFlow(before, state, report);
  }
});

test('armsStock counts replacement deliveries once, with all other government purchases; the economy keeps no replacement inventory', () => {
  // armsStock is an existing statistic: a slowly decaying sum of the government's purchases of the arms good (the good
  // with the largest military share). Nothing in the engine reads it. It is not attributable, so the recovery ledger
  // must use receipts only.
  const start = settled();
  const c = idx(start, OST);
  const goods = start.config.goods;
  const arms = goods.reduce((best, good, g) => (good.militaryShare > goods[best].militaryShare ? g : best), 0);
  const armsId = goods[arms].id;
  const quantity = 0.01;
  const [without, withOrder] = variants(start, [
    { effects: [request(OST, [])] },
    { effects: [request(OST, [{ goodId: armsId, quantity, maxUnitPrice: null }])] },
  ]);
  const delivered = line(receiptOf(withOrder.report, OST), armsId).delivered;
  assert.equal(delivered, quantity, 'full delivery in an ordinary week');
  const a = without.report.countries[c];
  const b = withOrder.report.countries[c];
  const near = (x: number, y: number, scale: number) => Math.abs(x - y) <= 1e-12 * scale;
  assert.ok(near(b.armsDelivered - a.armsDelivered, delivered, b.armsDelivered), 'arms deliveries rise by the receipt, once');
  assert.ok(near(b.armsStock - a.armsStock, delivered, b.armsStock), 'so does the arms stock');
  assert.ok(near(b.governmentPurchases[arms] - a.governmentPurchases[arms], delivered, b.governmentPurchases[arms]));
  assert.ok(b.armsDelivered > 2 * delivered, 'the statistic also holds the ordinary military budget\'s purchases');
  // Delivered goods are used by the state at once: none goes into the economy's own stores.
  assert.deepEqual(Array.from(withOrder.state.countryGood.reserves), Array.from(without.state.countryGood.reserves));
});

// ---------------------------------------------------------------------------------------------------------------------
// No duplicates; validation and atomic rollback

test('no duplicate spending or delivery: one request per country, each good once, each receipt in its own week only', () => {
  const start = settled();
  const before = cloneEconomy(start);
  const report = step(start, { effects: [
    request(OST, [{ goodId: 'military', quantity: 0.05, maxUnitPrice: null }]),
    { type: 'military-personnel-cost', countryId: OST, value: 0.3 },
    request(KHA, [{ goodId: 'military', quantity: 0.05, maxUnitPrice: null }]),
  ] });
  checkStockFlow(before, start, report);
  assert.equal(report.replacementReceipts!.length, 2);
  const following = step(start);
  assert.equal('replacementReceipts' in following, false, 'a receipt is reported once, in the week that settled it');
});

test('invalid requests are refused before anything changes (atomic)', () => {
  const start = settled();
  const fingerprint = hashEconomy(start);
  const military = { goodId: 'military', quantity: 1, maxUnitPrice: null };
  const bad: unknown[] = [
    { type: 'replacement-procurement', countryId: 'atlantis', requestId: 'x', lines: [] },
    { type: 'replacement-procurement', countryId: OST, requestId: '', lines: [] },
    { type: 'replacement-procurement', countryId: OST, requestId: 7, lines: [] },
    { type: 'replacement-procurement', countryId: OST, requestId: 'x' },
    { type: 'replacement-procurement', countryId: OST, requestId: 'x', lines: [{ goodId: 'unobtainium', quantity: 1, maxUnitPrice: null }] },
    { type: 'replacement-procurement', countryId: OST, requestId: 'x', lines: [{ goodId: 'military', quantity: -1, maxUnitPrice: null }] },
    { type: 'replacement-procurement', countryId: OST, requestId: 'x', lines: [{ goodId: 'military', quantity: Number.NaN, maxUnitPrice: null }] },
    { type: 'replacement-procurement', countryId: OST, requestId: 'x', lines: [{ goodId: 'military', quantity: Infinity, maxUnitPrice: null }] },
    { type: 'replacement-procurement', countryId: OST, requestId: 'x', lines: [{ goodId: 'military', quantity: 1 }] },
    { type: 'replacement-procurement', countryId: OST, requestId: 'x', lines: [{ goodId: 'military', quantity: 1, maxUnitPrice: -1 }] },
    { type: 'replacement-procurement', countryId: OST, requestId: 'x', lines: [military, military] },
    { type: 'military-personnel-cost', countryId: OST, value: -1 },
    { type: 'military-personnel-cost', countryId: OST, value: Infinity },
  ];
  for (const effect of bad) {
    assert.throws(() => advanceEconomy(start, { effects: [request(KHA, [military]), effect as ExternalEffect] }), Error, JSON.stringify(effect));
  }
  // Two requests or two personnel costs for one country in one week.
  assert.throws(() => advanceEconomy(start, { effects: [request(OST, []), request(OST, [military], 'other')] }), /Only one replacement-procurement/);
  assert.throws(() => advanceEconomy(start, { effects: [
    { type: 'military-personnel-cost', countryId: OST, value: 1 }, { type: 'military-personnel-cost', countryId: OST, value: 2 },
  ] }), /Only one military-personnel-cost/);
  assert.equal(hashEconomy(start), fingerprint, 'the state is unchanged');
});

test('the combined weekly turn is refused as a whole: a failing game step leaves both states untouched', () => {
  const save = readFileSync(new URL('../scenarios/fictional-week1.economy.json', import.meta.url), 'utf8');
  const session = startEconomyFromSave(save, fictionalGameWorld('alden'));
  const game = { week: session.week, regions: session.summary.regions.map(region => ({ id: region.regionId, ownerId: region.controllerId })) };
  const fingerprint = economyFingerprint(session);
  const effects: ExternalEffect[] = [request('alden', [{ goodId: 'military_vehicles', quantity: 0.01, maxUnitPrice: null }])];
  assert.throws(() => advanceWeekTogether({ game, session, effects, advanceGame: () => { throw new Error('game refused'); } }), /game refused/);
  assert.throws(() => advanceWeekTogether({ game, session, effects: [...effects, request('alden', [])], advanceGame: g => ({ ...g, week: g.week + 1 }) }), /Only one/);
  assert.equal(economyFingerprint(session), fingerprint);
  assert.equal(session.summary.replacementReceipts, undefined);
});

// ---------------------------------------------------------------------------------------------------------------------
// Determinism, saves and the read-only view

test('deterministic receipts: permutations of countries and lines give the same state and the same receipts', () => {
  const start = settled();
  const lines = [
    { goodId: 'military', quantity: 0.2, maxUnitPrice: 50 },
    { goodId: 'services', quantity: 0.1, maxUnitPrice: null },
    { goodId: 'energy', quantity: 0.05, maxUnitPrice: null },
  ];
  const a = [request(OST, lines), request(KHA, [...lines].reverse()), { type: 'military-personnel-cost', countryId: KHA, value: 0.2 } as ExternalEffect];
  const b = [a[2], request(KHA, lines), request(OST, [lines[1], lines[2], lines[0]])];
  const [one, two, three] = variants(start, [{ effects: a }, { effects: b }, { effects: a }]);
  assert.equal(hashEconomy(one.state), hashEconomy(two.state));
  assert.equal(hashEconomy(one.state), hashEconomy(three.state));
  assert.equal(JSON.stringify(one.report.replacementReceipts), JSON.stringify(two.report.replacementReceipts));
  for (const receipt of one.report.replacementReceipts!) checkIdentities(receipt);
});

test('save and restore: receipts survive in the saved summary, and a restored session continues identically', () => {
  const save = readFileSync(new URL('../scenarios/fictional-week1.economy.json', import.meta.url), 'utf8');
  let session = startEconomyFromSave(save, fictionalGameWorld('alden'));
  const plan = (week: number): ExternalEffect[] => [
    request('alden', [
      { goodId: 'military_vehicles', quantity: 0.002, maxUnitPrice: 4 * getMilitaryResources(session, 'alden').buyPrices.military_vehicles },
      { goodId: 'fuels', quantity: 0.003, maxUnitPrice: null },
    ], `alden:${week}`),
    { type: 'military-personnel-cost', countryId: 'alden', value: 0.01 },
  ];
  for (let week = 1; week <= 3; week++) session = advanceEconomyWeek(session, { effects: plan(session.week) });
  const receipts = session.summary.replacementReceipts!;
  assert.equal(receipts.length, 1);
  assert.equal(receipts[0].week, session.week - 1, 'the week in which the order was placed');
  assert.equal(receipts[0].requestId, `alden:${session.week - 1}`);
  checkIdentities(receipts[0]);
  const restored = loadEconomySession(saveEconomySession(session));
  assert.deepEqual(restored.summary.replacementReceipts, receipts);
  assert.deepEqual(getMilitaryResources(restored, 'alden'), getMilitaryResources(session, 'alden'));
  let a = session;
  let b = restored;
  for (let week = 0; week < 3; week++) {
    const effects = plan(a.week);
    a = advanceEconomyWeek(a, { effects });
    b = advanceEconomyWeek(b, { effects });
  }
  assert.equal(economyFingerprint(a), economyFingerprint(b));
  assert.deepEqual(a.summary.replacementReceipts, b.summary.replacementReceipts);
  // Saves without receipts (all earlier saves) still load.
  assert.equal(loadEconomySession(save).summary.replacementReceipts, undefined);
});

test('getMilitaryResources: read-only figures from the last settled week', () => {
  const save = readFileSync(new URL('../scenarios/fictional-week1.economy.json', import.meta.url), 'utf8');
  const session = advanceEconomyWeek(startEconomyFromSave(save, fictionalGameWorld('alden')));
  const fingerprint = economyFingerprint(session);
  const view = getMilitaryResources(session, 'alden');
  const country = session.summary.countries.find(entry => entry.countryId === 'alden')!;
  const state = session.state;
  const c = idx(state, 'alden');
  assert.equal(view.week, session.week);
  assert.equal(view.fundedShareLastWeek, country.budget.fundedShare);
  assert.equal(view.gdpDeflator, country.gdpNominal / country.gdpReal);
  assert.equal(view.population, country.population);
  assert.equal(view.labourForce, country.population * state.config.params.laborParticipation);
  // The planned military line of the coming week, annualised (the studies' "annual military budget").
  assert.equal(view.annualMilitaryBudget, 52 * country.fiscal.spending.military * state.country.spendingBase[c]);
  assert.ok(view.annualMilitaryBudget > 0);
  const mixTotal = view.militaryMix.reduce((total, entry) => total + entry.share, 0);
  assert.ok(Math.abs(mixTotal - 1) < 1e-9, `military mix sums to one (${mixTotal})`);
  for (const entry of view.militaryMix) assert.equal(entry.sector, state.config.goods[goodIdx(state, entry.goodId)].sectorId);
  // Buying prices: population-weighted over the regions the country controls.
  const G = state.config.goods.length;
  const g = goodIdx(state, 'military_vehicles');
  let weighted = 0;
  let population = 0;
  for (let z = 0; z < state.zones.length; z++) {
    if (state.zone.owner[z] !== c) continue;
    weighted += state.zone.population[z] * state.zoneGood.buyPrice[z * G + g];
    population += state.zone.population[z];
  }
  assert.ok(Math.abs(view.buyPrices.military_vehicles - weighted / population) <= 1e-12 * view.buyPrices.military_vehicles);
  assert.equal(Object.keys(view.buyPrices).length, G);
  assert.equal(economyFingerprint(session), fingerprint, 'reading changes nothing');
  assert.throws(() => getMilitaryResources(session, 'atlantis'), /Unknown country/);
});

test('receipts are reported with every report option, so bulk simulations can consume them', () => {
  const start = settled();
  const brief = advanceEconomyInPlace(cloneEconomy(start), { effects: [request(OST, [{ goodId: 'military', quantity: 0.05, maxUnitPrice: null }])] }, { audit: true, report: 'none' });
  const full = step(cloneEconomy(start), { effects: [request(OST, [{ goodId: 'military', quantity: 0.05, maxUnitPrice: null }])] });
  assert.deepEqual(brief.replacementReceipts, full.replacementReceipts);
});
