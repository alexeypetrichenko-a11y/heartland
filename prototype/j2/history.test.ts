import test from 'node:test';
import assert from 'node:assert/strict';
import { CampaignClock, DAY } from '../../src/game/campaignClock.ts';
import { EconomicAuthority, session } from './authority.ts';
import { incremental, reconcile } from './consolidation.ts';
import { fixture, production, zero } from './fixtures.ts';
import { seal } from './immutable.ts';
import type { Change } from './territory.ts';

const members = ['P', 'A', 'B', 'Q'];

function scenario() {
  const c = new CampaignClock({ firstDay: '2028-01-01', speed: 1 });
  const e = fixture(undefined, { A: { ...zero, income: 1500 } }, undefined, 'carry');
  const a = new EconomicAuthority(c, session(e, 'memory', 'trial', []));
  return { c, a, data: production(e.world, 1, 1) };
}

test('checkpoint preserves backlog, open week, acknowledgement and a divergent branch', () => {
  const { c, a, data } = scenario();
  const request = { requestId: 'give', after: 0, command: { kind: 'create', grouping: 'together',
    targets: [{ id: 'P', version: 1 }, { id: 'A', version: 1 }], schedule: { mode: 'next' },
    action: { kind: 'transfer', currency: 'U', amount: 10 },
  } };
  const ack = a.connect('player').submit(request);
  assert.ok(ack.ok);
  c.advanceTo(14n * DAY);
  for (let n = 0; n < 6; n++) assert.ok(a.step(data));
  const root = a.checkpoint(), timer = c.checkpoint(), snapshot = a.snapshot();
  assert.ok(Object.isFrozen(root));
  assert.equal(root.day, 6);
  assert.throws(() => root.resume(scenario().c), /boundary/);
  const x = timer(0n), y = timer(0n);
  const b = root.resume(x), other = root.resume(y);
  assert.ok(x.resume(0n) && y.resume(0n));
  assert.deepEqual(b.connect('player').submit(request), ack);
  const external = root.export();
  external.economy.pending[0].taxes[0].payer = 'tamper';
  external.economy.book.cash[0].amount = 999;
  external.orders[0].targets.reverse();
  while (a.step(data)) { /* drain */ }
  while (b.step(data)) { /* drain */ }
  data[0].bases.income.base = 100;
  while (other.step(data)) { /* different branch */ }
  assert.deepEqual(a.snapshot(), b.snapshot());
  assert.notDeepEqual(other.recent(0).cash, b.recent(0).cash);
  assert.deepEqual(root.export(), snapshot);
  assert.equal(b.snapshot().economy.receipts.length, 1);
});

test('incremental statement equals complete reconstruction across fiscal, G1 and budget changes', () => {
  const { c, a, data } = scenario();
  const p = a.connect('player');
  const base = { ministry: 'health', amount: 7, currency: 'U' };
  function send(id: string, action: unknown) {
    const r = p.submit({ requestId: id, after: c.status.due, command: {
      kind: 'create', grouping: 'independent', targets: [{ id: 'B', version: 1 }],
      schedule: { mode: 'next' }, action,
    } });
    assert.ok(r.ok);
    return JSON.stringify([r.id, ['B']]);
  }
  send('policy', { kind: 'rate', tax: 'income', basisPoints: 2300 });
  send('grant', { kind: 'authorize', ...base });
  const commitment = send('reserve', { kind: 'commit', ...base, payee: 'A', due: 14 });
  const events: Change[] = [10, 17].map(day => ({ kind: 'control', administrative: 'P', military: 'P',
    id: 'event' + day, day, economic: day === 10 ? 'Q' : 'A', province: 'Nord' }));
  for (let d = 0; d <= 29; d++) {
    if (d) {
      c.advanceTo(BigInt(d) * DAY);
      assert.ok(a.step(data, events.filter(x => x.day === d)));
    }
    if (d === 7) send('pay', { kind: 'pay', commitment });
    const { world, book } = a.snapshot().economy;
    const expected = reconcile(world, book, members);
    const { report, scanned } = a.statement(members);
    assert.equal(scanned, Number(d > 0 && d % 7 === 0));
    assert.deepEqual(report, expected);
    report.columns[0].stocks.cash = 0;
    assert.deepEqual(a.statement(members), { report: expected, scanned: 0 });
  }
  const short = a.recent(2);
  assert.deepEqual(short.weeks.map(w => w.closeDay), [21, 28]);
  assert.equal(short.pending.length, 4);
  assert.equal(short.receipts.length, 0);
  assert.equal(a.recent(3).receipts.length, 1);
  assert.throws(() => a.recent(-1), /window/);
  short.weeks[0].facts[0].day = 999;
  assert.equal(a.recent(2).weeks[0].facts[0].day, 15);
  assert.equal(a.statement(['B']).scanned, 4);
  assert.equal(a.statement(['B']).report.columns[0].flows.expenses, 7);
  const restored = a.checkpoint().export();
  assert.deepEqual(restored, a.snapshot());
  restored.economy.book.weeks[0].facts[0].amount++;
  assert.throws(() => reconcile(restored.economy.world, restored.economy.book, ['B']), /source/);
});

test('history reader refuses unsealed data, swaps, backdating and continued use after failure', () => {
  const { c, a, data } = scenario();
  c.advanceTo(14n * DAY);
  while (a.step(data)) { /* drain */ }
  const { world, book } = a.snapshot().economy;
  const missing = incremental(world, book, members);
  assert.throws(() => missing(world, book), /immutable/);
  seal(book.opening); seal(book.origins); seal(book.taxContract);
  book.weeks.forEach(seal);
  assert.ok(Object.isFrozen(book.weeks[0].facts[0].taxes[0]));
  const reader = incremental(world, book, members);
  assert.equal(reader(world, book).scanned, 2);
  const backdated = structuredClone(world);
  backdated.changes.push({ kind: 'resolve', territory: 'B', day: 2, id: 'fake' });
  assert.throws(() => reader(backdated, book), /immutable/);
  assert.throws(() => reader(world, book), /Discard/);
  const next = incremental(world, book, members);
  next(world, book);
  book.weeks[0] = seal(structuredClone(book.weeks[0]));
  assert.throws(() => next(world, book), /immutable/);
});
