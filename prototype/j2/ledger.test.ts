import test from 'node:test';
import assert from 'node:assert/strict';
import { opening } from '../../src/game/r3Estate.ts';
import { synthetic } from './territory.ts';
import { openBook } from './ledger.ts';
import type { Book, Opening } from './ledger.ts';
import { reconcile } from './consolidation.ts';

// Read-only sample of F2. These are the already settled cash balances.
// A site within each territory is supplied by the test, not inferred by R3.
function f2() {
  const w = synthetic();
  const e = opening();
  const all = [...e.claims, ...e.debts.filter(d => !e.claims.some(c => c.id === d.id))];
  const initial: Opening = {
    cash: Object.entries(e.cashU).map(([party, amount]) => ({ party, amount, currency: 'U' })),
    instruments: all.map(c => ({
      id: c.id, type: c.id.startsWith('bond') ? 'bond' : 'loan', debtor: c.debtor, creditor: c.creditor,
      issued: c.day, due: null, amount: c.principal, currency: c.currency,
    })),
    physical: e.assets.map(a => ({
      id: a.id, owner: a.owner, kind: a.kind, quantity: a.units, unit: 'piece', unitValue: a.unitValueU,
      currency: 'U', province: e.positions.find(p => p.id === a.id)!.at === 'A' ? 'Nord' : 'B-Nord',
      ...(a.destination ? { destination: a.destination } : {}),
    })),
  };
  return { w, initial };
}

test('B · F2 / F3 opening: per-party control totals independent of R3 arithmetic', () => {
  const { w, initial } = f2();
  const book = openBook(w, initial);
  for (const [members, expected] of [
    [['P'], [85, 100, 97, 197, 120, 77, 0]],
    [['A'], [35, 50, 65, 115, 20, 95, 0]],
    [['B'], [30, 0, 30, 30, 0, 30, 0]],
    [['P', 'B'], [115, 100, 127, 227, 120, 107, 0]],
    [['P', 'A', 'B'], [150, 150, 162, 312, 110, 202, 30]],
  ] as const) {
    const { columns: [{ stocks: s, flows: f, eliminated }] } = reconcile(w, book, members);
    assert.deepEqual([s.cash, s.physical, s.financial, s.assets, s.debt, s.net, eliminated.principal], expected);
    assert.deepEqual([f.transfersIn, f.transfersOut, f.taxes, f.gdp], [0, 0, 0, 0]);
  }
  assert.equal(book.weeks.length, 0);
  assert.deepEqual(book.opening, initial);
});

test('B · do not net different currencies, dates, locations or counterparties', () => {
  const { w, initial } = f2();
  initial.instruments.push({ id: 'm', debtor: 'P', creditor: 'X', currency: 'M', type: 'bond',
    amount: 12, issued: 0, due: 140 });
  initial.cash.push({ party: 'A', currency: 'M', amount: 1 });
  const b = openBook(w, initial);
  const a = reconcile(w, b, ['P', 'A', 'B']);
  assert.deepEqual(a.columns.map(c => [c.currency, c.stocks.net]), [['U', 202], ['M', -11]]);
  assert.deepEqual(a.instruments.find(i => i.id === 'm'), initial.instruments.at(-1));
  assert.deepEqual(a.inventory.find(i => i.id === 'E'), {
    id: 'E', province: 'B-Nord', owner: 'P', kind: 'stock', quantity: 10,
    unit: 'piece', currency: 'U', unitValue: 4, destination: 'A',
  });
  assert.deepEqual(a.eliminated, [{ kind: 'principal', id: 'bond-PA', amount: 30, currency: 'U' }]);
  a.inventory[0].owner = 'A';
  assert.equal(b.opening.physical[0].owner, 'P');
  assert.throws(() => reconcile(w, b, ['P', 'P']), /perimeter/);
});

test('B · reject double attribution and duplicate physical identities', () => {
  const { w, initial } = f2();
  initial.instruments.push({ ...initial.instruments[0], creditor: 'B' });
  assert.throws(() => openBook(w, initial), /instrument/);
  initial.instruments.pop();
  initial.physical.push({ ...initial.physical[0], province: 'Sud' });
  assert.throws(() => openBook(w, initial), /physical asset/);
});

function fixedWeek() {
  const w = synthetic();
  w.day = 7;
  const b: Book = openBook(w, {
    cash: [{ party: 'A', amount: 20, currency: 'U' }, { party: 'B', amount: 30, currency: 'U' }],
    instruments: [], physical: [],
  });
  // Independent witness. Each of four sites produces 3 U per day and pays 1 U.
  b.weeks.push({
    number: 1, closeDay: 7,
    facts: Array.from({ length: 7 }, (_, i) => w.provinces.map(p => ({
      id: p.id + '/' + i, day: i + 1, province: p.id, territory: p.territory, beneficiary: p.economic,
      version: 1, amount: 3, currency: 'U', taxes: [
        { kind: 'income' as const, payer: 'households', base: 10, basisPoints: 1000, amount: 1 },
      ],
    }))).flat(),
    entries: [
      { kind: 'authorize', id: 'budget', party: 'A', ministry: 'health', currency: 'U', amount: 10 },
      { kind: 'commit', id: 'due', party: 'A', payee: 'B', ministry: 'health', currency: 'U', amount: 7, due: 7 },
      { kind: 'expense', id: 'paid', from: 'A', to: 'B', commitment: 'due', currency: 'U', amount: 7 },
      { kind: 'commit', id: 'later', party: 'A', payee: 'Z', ministry: 'health', currency: 'U', amount: 3, due: 28 },
    ],
  });
  b.cash[0].amount = 27;
  b.cash[1].amount = 51;
  return { w, b };
}

test('B · gross local entries and symmetric elimination, once per site and stock', () => {
  const { w, b } = fixedWeek();
  const summary = reconcile(w, b, ['P', 'A', 'B']);
  assert.equal(summary.population, 6002);
  assert.deepEqual(summary.capacity, { 'pieces/week': 42 });
  const [{ flows, stocks, eliminated }] = summary.columns;
  assert.deepEqual([flows.gdp, flows.taxes, flows.expenses, flows.supplierReceipts], [84, 28, 0, 0]);
  assert.deepEqual([eliminated.purchases, stocks.cash, stocks.commitments, stocks.debt], [7, 78, 3, 0]);
  assert.equal(reconcile(w, b, ['A']).columns[0].flows.expenses, 7);
  assert.equal(reconcile(w, b, ['B']).columns[0].flows.supplierReceipts, 7);
  assert.equal(reconcile(w, b, ['P']).columns[0].flows.gdp, 0);
});

test('B · GDP duplicate hidden behind a fresh id, double receipt and offsetting cash errors', () => {
  const { w, b } = fixedWeek();
  const bad = structuredClone(b);
  bad.weeks[0].facts[1] = { ...bad.weeks[0].facts[0], id: 'new' };
  assert.throws(() => reconcile(w, bad, ['P']), /duplicate product/);
  const twice = structuredClone(b);
  twice.weeks[0].entries.push({ ...twice.weeks[0].entries[2], id: 'repaid' });
  assert.throws(() => reconcile(w, twice, ['A']), /Unmatched/);
  b.cash[0].amount--;
  b.cash[1].amount++;
  assert.throws(() => reconcile(w, b, ['P', 'A', 'B']), /Cash mismatch.*A.*27.*26/);
});
