import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { auditFiscal } from './audit.ts';
import { execute, perimeter } from './campaign-driver.ts';
import { reconcile } from './consolidation.ts';
import { oracle, orderName } from './oracle.ts';
import type { Script } from './scenarios.ts';

type Run = ReturnType<typeof execute>;
type Prediction = ReturnType<typeof oracle>;

function amount(n: number | string) {
  const [whole, part = ''] = String(n).replace(/^-/, '').split('.');
  assert.ok(part.length <= 4);
  return BigInt(whole + part.padEnd(4, '0')) * (String(n).startsWith('-') ? -1n : 1n);
}

export function compare(s: Script, run: Run, expected: Prediction) {
  const { economy: e, orders } = run.state;
  const { report } = run;
  const actual = new Map(e.book.cash.map(c => [c.party + '/' + c.currency,
    BigInt(c.amount) * 10000n + BigInt(c.parts ?? 0)]));
  assert.deepEqual(actual, expected.cash, 'cash by beneficiary and currency');
  assert.equal(actual.size, e.book.cash.length);
  assert.deepEqual(new Map((e.book.residues ?? []).map(([k, v]) => [k, BigInt(v)])),
    expected.residuals, 'unpaid residues');
  assert.deepEqual(new Map(e.policy.map(p => [p.territory, p.rates])), expected.rates, 'policy');
  const outcomes = orders.flatMap(o => o.outcomes.map(r => ({ name: r.key, day: r.day, result: r.result })));
  const byName = (a: { name: string }, b: { name: string }) => a.name < b.name ? -1 : a.name === b.name ? 0 : 1;
  assert.deepEqual(outcomes.sort(byName), [...expected.outcomes].sort(byName), 'rights, due dates or results');
  assert.deepEqual(e.receipts.map(r => ({ name: r.instruction.id, day: r.day, result: r.result })),
    expected.outcomes.filter(r => r.result !== 'mandate-lost'), 'settlement order');
  assert.deepEqual(e.book.weeks.flatMap(w => w.decisions!), expected.decisions, 'accepted votes');
  const conditional = orders.find(o => o.id === orderName(s.seed, 'conditional'));
  if (conditional) assert.equal(conditional.due, expected.conditionDay, 'conditional deadline');
  assert.equal(orders.filter(o => o.state === 'cancelled').length, s.intents.filter(i => i.cancel).length);
  const control = s.days.flatMap(d => d.changes).filter(c => c.kind === 'control').at(-1)!;
  assert.deepEqual(e.world.territories[0].mandate, { seat: 'player', since: control.day, version: 5 });
  assert.equal(e.world.territories[0].status, 'constituent');
  assert.equal(report.population, 6002);
  assert.deepEqual(report.capacity, { 'pieces/week': 42 });
  assert.deepEqual(report.instruments, s.opening.instruments);
  assert.deepEqual(report.inventory, s.opening.physical);
  const line = report.budgets[0];
  assert.equal(report.budgets.length, Number(expected.authorized > 0n));
  if (line) {
    assert.equal(amount(line.authorized), expected.authorized);
    assert.equal(amount(line.committed), expected.committed);
    assert.equal(amount(line.spent), expected.spent);
    assert.equal(amount(line.available), expected.authorized - expected.committed);
    assert.equal(amount(line.payable), expected.committed - expected.spent);
  }
  assert.deepEqual(report.outstanding.map(c => c.id), expected.open, 'outstanding commitments');
  assert.equal(report.columns.length, 2);
  const [principal, debt, claim] = s.opening.instruments;
  const asset = s.opening.physical[0];
  for (const { currency: code, stocks, flows, eliminated } of report.columns) {
    const ex = expected.sums[code], u = code === 'U';
    const cash = perimeter.reduce((t, p) => t + (expected.cash.get(p + '/' + code) ?? 0n), 0n);
    const opening = s.opening.cash.filter(c => c.currency === code).reduce((t, c) => t + amount(c.amount), 0n);
    const residual = [...expected.residuals].reduce((t, [k, r]) => t + (JSON.parse(k)[1] === code ? r : 0n), 0n);
    const taxes = ex.income + ex.corporate + ex.consumption;
    assert.equal(cash + residual, opening + ex.assessed + ex.rounding - ex.expenses, 'monetary conservation');
    for (const k of ['income', 'corporate', 'consumption', 'gdp', 'expenses'] as const) {
      assert.equal(amount(flows[k]), ex[k], code + '/' + k);
    }
    assert.equal(amount(flows.controlledProduct), ex.gdp);
    assert.equal(amount(flows.taxes), taxes);
    assert.equal(amount(flows.budgetBalance), taxes - ex.expenses);
    assert.deepEqual([flows.transfersIn, flows.transfersOut, flows.supplierReceipts], [0, 0, 0]);
    assert.equal(amount(eliminated.transfers), ex.transfers);
    assert.equal(amount(eliminated.purchases), ex.internal);
    assert.equal(amount(eliminated.principal), u ? amount(principal.amount) : 0n);
    assert.equal(amount(eliminated.commitments), u ? expected.committed - expected.spent - expected.external : 0n);
    assert.equal(amount(stocks.commitments), u ? expected.external : 0n);
    assert.equal(amount(stocks.cash), cash);
    assert.equal(amount(stocks.openingCash), opening);
    assert.equal(amount(stocks.physical), u ? amount(asset.unitValue * asset.quantity) : 0n);
    assert.equal(amount(stocks.debt), u ? 0n : amount(debt.amount));
    assert.equal(amount(stocks.claims), u ? 0n : amount(claim.amount));
    assert.equal(amount(stocks.net), cash + (u ? amount(asset.unitValue * asset.quantity)
      : amount(claim.amount - debt.amount)));
  }
}

export function digest(run: Run) {
  return createHash('sha256').update(JSON.stringify([run.state.economy, run.state.orders, run.report])).digest('hex');
}

// A coordinated identity substitution must include every retained copy.
// In particular an adjustment row and a carried remainder are also evidence.
function substitute(e: Run['state']['economy'], payer: string) {
  const other = 'coordinated';
  for (const w of e.book.weeks) {
    for (const [i, f] of w.facts.entries()) {
      if (f.taxes[0].payer === payer) f.taxes[0].payer = w.sources![i][4] = other;
    }
    for (const a of w.adjustments ?? []) if (a.payer === payer) a.payer = other;
  }
  for (const residue of e.book.residues ?? []) {
    const key = JSON.parse(residue[0]);
    if (key[4] === payer) {
      key[4] = other;
      residue[0] = JSON.stringify(key);
    }
  }
}

export function challenge(s: Script, run: Run, expected: Prediction) {
  const reference = { world: run.initial.world, policy: s.policy, days: s.days, accepted: expected.decisions, mode: s.mode };
  assert.deepEqual(auditFiscal(run.state.economy, reference), run.report, 'full vs incremental');
  const e = structuredClone(run.state.economy), w = e.book.weeks[0], f = w.facts[0];
  const check = () => reconcile(e.world, e.book, perimeter);
  const kind = s.seed % 10;
  switch (kind) {
    case 0: f.taxes[0].payer = 'forged'; break;
    case 1: f.taxes.splice(1, 1); break;
    case 2: f.taxes.reverse(); break;
    case 3: e.book.cash[0].amount++; break;
    case 4: w.facts[1] = { ...f, id: 'extra' }; break;
    case 5: e.book.opening.instruments.push({ ...e.book.opening.instruments[0], creditor: 'B' }); break;
    case 6: w.facts[0].beneficiary = 'P'; break;
    case 7: w.entries.push(structuredClone(w.entries[0])); break;
    case 8: f.amount++; w.sources![0][3]++; break;
    case 9: substitute(e, f.taxes[0].payer); break;
  }
  if (kind < 8) assert.throws(check, Error, 'mutation ' + kind);
  else {
    assert.doesNotThrow(check);
    assert.throws(() => auditFiscal(e, reference), /External/, 'coordinated mutation ' + kind);
  }
  return kind;
}
