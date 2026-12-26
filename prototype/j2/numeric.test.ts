import test from 'node:test';
import assert from 'node:assert/strict';
import { CampaignClock, DAY } from '../../src/game/campaignClock.ts';
import { EconomicAuthority, session } from './authority.ts';
import type { Action } from './commands.ts';
import { reconcile } from './consolidation.ts';
import { fixture, production, zero } from './fixtures.ts';
import { openBook } from './ledger.ts';
import { synthetic } from './territory.ts';

const max = Number.MAX_SAFE_INTEGER;
const line = { ministry: 'health', currency: 'U' } as const;

function setup(initial = fixture()) {
  const clock = new CampaignClock({ firstDay: '2028-01-01', speed: 1 });
  const a = new EconomicAuthority(clock, session(initial, 'numeric', 'trial', []));
  const player = a.connect('player');
  const data = production(initial.world);
  function post(requestId: string, action: Action, ids = ['A']) {
    const reply = player.submit({ requestId, after: clock.status.due, command: {
      kind: 'create', targets: ids.map(id => ({ id, version: 1 })), action,
      grouping: action.kind === 'transfer' ? 'together' : 'independent', schedule: { mode: 'next' },
    } });
    assert.ok(reply.ok);
    return JSON.stringify([reply.id, ids]);
  }
  function advance(day: number) {
    clock.advanceTo(BigInt(day) * DAY);
    while (a.step(data)) { /* drain */ }
    assert.equal(clock.status.confirmed, day);
    return a.snapshot();
  }
  return { post, advance, clock, player, data };
}

test('budget MAX + 1 · one refusal, D7 released, independent B and M survive', () => {
  const t = setup();
  t.post('full', { kind: 'authorize', ...line, amount: max });
  t.post('one', { kind: 'authorize', ...line, amount: 1 }, ['A', 'B']);
  t.post('other', { kind: 'authorize', ...line, currency: 'M', amount: 1 });
  const errors: string[] = [];
  for (let i = 0; i < 2; i++) {
    try { t.advance(7); } catch (e) { errors.push(String(e)); }
  }
  if (errors.length) {
    const order = t.player.orders()[1];
    const cancel = t.player.submit({ requestId: 'cancel', after: 7,
      command: { kind: 'cancel', id: order.id, revision: 1 } });
    console.log('before budget', t.clock.status.confirmed, errors, cancel);
  }
  assert.deepEqual(errors, []);
  const s = t.advance(14);
  assert.deepEqual(s.orders[1].outcomes.map(o => o.result), ['numeric-limit', 'applied']);
  assert.deepEqual(s.economy.receipts.map(r => r.result), ['applied', 'numeric-limit', 'applied', 'applied']);
  assert.deepEqual(reconcile(s.economy.world, s.economy.book, ['A', 'B']).budgets.map(b => b.authorized),
    [max, 1, 1]);
  assert.deepEqual(s.economy.book.cash, s.economy.book.opening.cash);
});

test('both payment legs and the commitment survive a full recipient', () => {
  const t = setup(fixture(undefined, {}, [{ party: 'A', currency: 'U', amount: max },
    { party: 'P', currency: 'U', amount: 1 }]));
  t.post('transfer', { kind: 'transfer', currency: 'U', amount: 1 }, ['P', 'A']);
  t.post('fund', { kind: 'authorize', ...line, amount: max }, ['P']);
  const c = t.post('obligation', { kind: 'commit', ...line, amount: 1, due: 7, payee: 'A' }, ['P']);
  t.post('too-big', { kind: 'commit', ...line, amount: max, due: 7, payee: 'Z' }, ['P']);
  t.post('pay', { kind: 'pay', commitment: c }, ['P']);
  const { economy: e } = t.advance(14);
  assert.deepEqual(e.receipts.map(r => r.result), ['numeric-limit', 'applied', 'applied', 'over-budget', 'numeric-limit']);
  assert.deepEqual(e.book.cash, e.book.opening.cash);
  const local = reconcile(e.world, e.book, ['P']);
  assert.equal(local.budgets[0].spent, 0);
  assert.equal(local.outstanding[0].id, c);
  assert.equal(reconcile(e.world, e.book, ['P', 'A']).columns[0].stocks.cash, '9007199254740992');
});

test('tax product above MAX but exact quotient, and atomic excess collection by account and currency', () => {
  const t = setup(fixture(undefined, { A: { ...zero, income: 10000 } }, []));
  t.data[0].bases.income.base = max;
  t.data[1].currency = 'M';
  t.data[1].bases.income.base = 1;
  const { economy: e } = t.advance(7);
  const w = e.book.weeks[0];
  assert.deepEqual(Reflect.get(w, 'taxRefusals'), [
    { party: 'A', currency: 'U', reason: 'numeric-limit', amount: (7n * BigInt(max)).toString() },
  ]);
  assert.deepEqual(e.book.cash, [{ party: 'A', currency: 'M', amount: 7 }]);
  const report = reconcile(e.world, e.book, ['A']);
  assert.equal(report.columns.find(c => c.currency === 'U')!.flows.taxes, 0);
  assert.equal(report.columns.find(c => c.currency === 'M')!.flows.taxes, 7);
  t.data[0].bases.income.base = 0;
  assert.equal(t.advance(14).economy.book.weeks.length, 2);
});

test('wide per-currency consolidation · exact assets, claims, debt and net with no netting between currencies', () => {
  const w = synthetic();
  const b = openBook(w, {
    cash: [{ party: 'B', currency: 'M', amount: 3 }],
    physical: [{ owner: 'A', id: 'large', province: 'Nord', kind: 'stock', unitValue: max, quantity: max,
      unit: 'piece', currency: 'U' }],
    instruments: [0, 1, 2, 3].map(i => ({
      type: 'bond', creditor: i < 2 ? 'A' : 'X', debtor: i < 2 ? 'Y' : 'P',
      amount: max, id: 'bond-' + i, currency: 'U', issued: 0, due: i + 1,
    })),
  });
  const report = reconcile(w, b, ['P', 'A', 'B']);
  const u = report.columns.find(c => c.currency === 'U')!;
  assert.equal(u.stocks.physical, (BigInt(max) ** 2n).toString());
  assert.equal(u.stocks.claims, '18014398509481982');
  assert.equal(u.stocks.debt, '18014398509481982');
  assert.equal(u.stocks.net, (BigInt(max) ** 2n).toString());
  assert.equal(report.columns.find(c => c.currency === 'M')!.stocks.net, 3);
  assert.doesNotThrow(() => JSON.stringify(report));
  b.opening.instruments[0].amount = max + 1;
  assert.throws(() => openBook(w, b.opening), /quantity/);
});
