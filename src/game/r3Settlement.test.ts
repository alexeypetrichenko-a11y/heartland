import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import type { CalendarDay, Speed } from './campaignClock.ts';
import { OrderAuthority } from './orderAuthority.ts';
import { balance, opening, succession, withM3Move } from './r3Estate.ts';
import { R3Bench } from './r3Settlement.ts';
import type { Cut, Scenario } from './r3Settlement.ts';

const speeds = [[1, 8000], [2, 4000], [3, 2000], [4, 1000], [5, 500]] as const;
const ms = (n: number) => BigInt(n) * 1_000_000n;
const outage = ms(45000);
type View = ReturnType<R3Bench['snapshot']>;
const state = (b: R3Bench) => ({ time: b.time, view: b.snapshot() });

function begin(b: R3Bench, n: number) {
  const day = b.begin();
  assert.ok(day && day.number === n);
  return day;
}

function advance(b: R3Bench, n: number, downtime = 0n) {
  for (let d = b.time.confirmed + 1; d <= n; d++) {
    b.advanceTo(ms(d * 500) + downtime);
    assert.ok(b.finish(begin(b, d)));
  }
  return b.snapshot();
}

function checkWeek(view: View, amounts: number[], index = 0) {
  const { facts, weeks } = view.ledger;
  const w = weeks[index];
  const rows = facts.slice(14 * index, 14 * (index + 1));
  assert.equal(w.day, (index + 1) * 7);
  assert.equal(w.week, index + 1);
  assert.equal(w.totalU, 210);
  assert.deepEqual(w.amountsU, { P: amounts[0], provisional: amounts[1], A: amounts[2] });
  assert.equal(rows.length, 14);
  assert.equal(new Set(w.factIds).size, 14);
  assert.deepEqual(w.factIds, rows.map(f => f.id));
  for (const [i, f] of rows.entries()) {
    assert.equal(f.day, 7 * index + 1 + Math.floor(i / 2));
    assert.equal(f.province, i % 2 ? 'Sud' : 'Nord');
    assert.equal(f.amountU, i % 2 ? 20 : 10);
    assert.equal(f.date, '2028-01-' + String(f.day).padStart(2, '0'));
  }
  for (const seat of ['P', 'provisional', 'A'] as const) {
    assert.equal(rows.filter(f => f.beneficiary === seat).reduce((a, f) => a + f.amountU, 0), w.amountsU[seat]);
  }
}

for (const [back, expected, northern] of [
  [undefined, [120, 90, 0], 'PPrrrrr'], [4, [160, 50, 0], 'PPrPPPP'], [7, [130, 80, 0], 'PPrrrrP'],
] as const) {
  test('R3-B G1 | Nord return ' + (back ?? 'none') + ' changes only future local facts', () => {
    const b = new R3Bench(5, back ? { returnNorth: back } : {});
    const { ledger, orders } = advance(b, 7);
    checkWeek(b.snapshot(), [...expected]);
    assert.equal(ledger.weeks.length, 1);
    assert.equal(ledger.status, 'contested');
    assert.deepEqual(ledger.estate, opening());
    for (const [i, f] of ledger.facts.entries()) {
      const row = i % 2 ? 'PPPPPrr' : northern;
      assert.equal(f.beneficiary, row[f.day - 1] === 'P' ? 'P' : 'provisional');
      assert.equal(f.version, i % 2 ? (f.day < 6 ? 1 : 2) : f.day < 3 ? 1 : back && f.day >= back ? 3 : 2);
    }
    assert.equal(ledger.control.Nord.version, back ? 3 : 2);
    assert.equal(ledger.control.Nord.day, back ?? 3);
    assert.equal(ledger.control.Sud.day, 6);
    assert.equal(ledger.changes.length, back ? 3 : 2);
    assert.deepEqual(orders[0].targets, [{ id: 'Nord', version: 1 }, { id: 'Sud', version: 1 }]);
    assert.deepEqual(orders[0].outcomes.map(o => [o.day, o.result]), [[7, 'mandate-lost'], [7, 'mandate-lost']]);
    assert.deepEqual(ledger.decisions, []);
    assert.deepEqual(advance(b, 14).orders, orders);
    assert.deepEqual(b.snapshot().ledger.estate, opening());
  });
}

test('R3-B G1 | reload an independent D4 witness with eight unsettled facts and no new grants', () => {
  const b = new R3Bench(5);
  const old = advance(b, 4);
  assert.equal(old.ledger.facts.length, 8);
  assert.equal(old.ledger.weeks.length, 0);
  assert.equal(old.ledger.facts.filter(f => f.beneficiary === 'P').reduce((n, f) => n + f.amountU, 0), 100);
  assert.equal(old.ledger.facts.filter(f => f.beneficiary === 'provisional').reduce((n, f) => n + f.amountU, 0), 20);
  const restore = b.checkpoint();
  const live = advance(b, 7);
  const copy = restore(ms(2000) + outage);
  assert.deepEqual(copy.snapshot(), old);
  assert.deepEqual(advance(copy, 7, outage), live);
  assert.deepEqual(live.ledger.facts.slice(0, 8), old.ledger.facts);
  checkWeek(live, [120, 90, 0]);
});

for (const provincial of [true, false]) {
  for (const independence of [7, 8] as const) {
    test('R3-B G2 | D' + independence + ' with provincial control ' + provincial, () => {
      const b = new R3Bench(5, { independence, provincial });
      const firstSix = advance(b, 6);
      const close = advance(b, 7);
      const after = advance(b, 8);
      const early = independence === 7;
      assert.equal(close.ledger.weeks.length, 1);
      assert.equal(close.ledger.estate.successionReceipt?.day, early ? 7 : undefined);
      assert.deepEqual(close.ledger.facts.slice(0, 12), firstSix.ledger.facts);
      assert.deepEqual(after.ledger.facts.slice(0, 14), close.ledger.facts);
      assert.deepEqual(after.ledger.weeks, close.ledger.weeks);
      assert.deepEqual(after.orders, close.orders);
      checkWeek(after, provincial ? (early ? [120, 60, 30] : [120, 90, 0])
        : (early ? [180, 0, 30] : [210, 0, 0]));
      assert.equal(after.ledger.status, 'independent');
      assert.equal(after.ledger.control.Nord.day, independence);
      assert.equal(after.ledger.control.Sud.day, independence);
      assert.equal(after.ledger.facts.slice(14).every(f => f.beneficiary === 'A'), true);
      const receipt = after.ledger.estate.successionReceipt;
      assert.ok(receipt);
      assert.equal(receipt.day, independence);
      assert.deepEqual(receipt.volumeU, { P: -60, A: 60, B: 0 });
      assert.deepEqual(receipt.budgetU, { receipts: 0, expenditure: 0, balance: 0 });
      assert.equal(receipt.compensationU, 0);
      assert.deepEqual(after.ledger.estate.cashU, { P: 85, A: 35, B: 30 });
      assert.deepEqual(after.ledger.estate, succession(opening(), independence, 'retain').estate);
      const last = advance(b, 14);
      assert.deepEqual(last.ledger.estate, after.ledger.estate);
      assert.deepEqual(last.orders, close.orders);
      checkWeek(last, [0, 0, 210], 1);
      assert.equal(last.ledger.weeks.length, 2);
      if (provincial) return;
      const [tax, transfer] = last.orders;
      assert.deepEqual(tax.outcomes.map(o => [o.targets, o.day, o.result]), [
        [['A'], 7, early ? 'mandate-lost' : 'applied'], [['B'], 7, 'applied'],
      ]);
      assert.deepEqual(last.ledger.decisions.map(d => [d.target, d.effectiveDay, d.basisPoints]),
        early ? [['B', 8, 2000]] : [['A', 8, 2000], ['B', 8, 2000]]);
      assert.equal(transfer.grouping, 'together');
      assert.deepEqual(transfer.outcomes.map(o => [o.targets, o.result]), [[['A', 'B'], early ? 'mandate-lost' : 'applied']]);
      assert.deepEqual(last.ledger.cargo, early ? { A: 1, B: 0 } : { A: 0, B: 1 });
      assert.equal(last.ledger.jurisdiction.taxA.version, 2);
      assert.equal(last.ledger.jurisdiction.taxB.version, 1);
      assert.deepEqual(last.ledger.decisions, close.ledger.decisions);
    });
  }
}

for (const currency of ['retain', 'new'] as const) {
  for (const when of ['before', 'at', 'after'] as const) {
    test('R3-B F4 | M3 ' + when + ' T, currency ' + currency, () => {
      const b = new R3Bench(5, { independence: 7, currency, moveByP: when === 'after' ? undefined : when });
      const six = advance(b, 6);
      assert.equal(six.ledger.estate.successionReceipt, undefined);
      assert.equal(six.ledger.estate.m3?.day, when === 'before' ? 6 : undefined);
      const seven = advance(b, 7);
      const receipt = seven.ledger.estate.successionReceipt;
      assert.ok(receipt);
      assert.equal(receipt.volumeU.A, when === 'before' ? 56 : 60);
      assert.equal(receipt.transfers.some(t => t.id === 'M3'), when !== 'before');
      if (when === 'after') {
        assert.equal(seven.ledger.estate.m3, undefined);
        const ack = b.moveAfter();
        assert.ok(ack.ok && ack.due === 8);
        assert.deepEqual(b.moveAfter(), ack);
      }
      const last = advance(b, 14);
      const day = when === 'before' ? 6 : when === 'at' ? 7 : 8;
      const by = when === 'after' ? 'A' : 'P';
      assert.deepEqual(last.ledger.estate, withM3Move(opening(), 7, currency, day, by).estate);
      assert.deepEqual(last.ledger.estate.successionReceipt, receipt);
      const move = last.orders.find(o => o.action.kind === 'move');
      assert.ok(move);
      assert.equal(move.author, by);
      assert.deepEqual(move.outcomes.map(o => [o.day, o.result]), [[day, when === 'at' ? 'mandate-lost' : 'applied']]);
      assert.deepEqual(balance(last.ledger.estate, ['P', 'A', 'B']),
        { cash: 150, physical: 150, financial: 162, assets: 312, debt: 110, net: 202, eliminated: 30 });
      assert.equal(balance(last.ledger.estate, ['P']).net, when === 'before' ? 21 : 17);
      assert.equal(balance(last.ledger.estate, ['A']).net, when === 'before' ? 151 : 155);
    });
  }
}

test('R3-B F4 | transit depends on presence, independent of both destination and week totals', () => {
  for (const stockAt of ['A', 'B'] as const) {
    const b = new R3Bench(5, { independence: 7, stockAt });
    const v = advance(b, 7);
    const estate = v.ledger.estate;
    assert.equal(estate.successionReceipt?.volumeU.A, stockAt === 'A' ? 100 : 60);
    assert.equal(estate.assets.find(a => a.id === 'E')!.owner, stockAt === 'A' ? 'A' : 'P');
    assert.deepEqual(estate.cashU, opening().cashU);
    checkWeek(v, [120, 60, 30]);
  }
});

test('R3-B | unsupported inputs, stale tokens and detached views cannot change confirmed data', () => {
  for (const c of [{ provincial: false, returnNorth: 4 }, { independence: 6 }, { returnNorth: 3 },
    { moveByP: 'at' }, { independence: 8, moveByP: 'after' }, { stockAt: 'X' }, { currency: 'bad' }]) {
    assert.throws(() => new R3Bench(5, c as Scenario), /Invalid R3 scenario/);
  }
  const input: Scenario = { independence: 7 };
  const b = new R3Bench(5, input);
  input.independence = 8;
  const other = new R3Bench(5);
  assert.throws(() => b.moveAfter(), /unavailable/);
  advance(b, 6);
  b.advanceTo(ms(3500));
  other.advanceTo(ms(500));
  const day = begin(b, 7);
  assert.equal(b.finish(begin(other, 1)), false);
  assert.equal(b.finish({ ...day }), false);
  assert.throws(() => b.checkpoint(), /boundary/);
  assert.equal(b.begin(), null);
  assert.ok(b.finish(day));
  assert.equal(b.finish(day), false);
  const old = b.snapshot();
  const view = b.snapshot();
  view.ledger.estate.cashU.P = 0;
  view.ledger.estate.successionReceipt!.transfers.length = 0;
  view.ledger.control.Nord.version = 1;
  view.ledger.facts[0].beneficiary = 'A';
  view.ledger.weeks[0].amountsU.P = 500;
  view.orders.length = 0;
  view.journal.length = 0;
  assert.deepEqual(b.snapshot(), old);
  b.advanceTo(ms(4000));
  assert.throws(() => b.moveAfter(), /unavailable/);
});

for (const [n, points] of [
  [3, ['before-control', 'after-control']],
  [6, ['before-control', 'after-control']],
  [7, ['before-succession', 'after-succession', 'before-close', 'after-close', 'before-confirm']],
  [8, ['before-succession', 'after-succession', 'before-confirm']],
  [14, ['before-close', 'after-close', 'before-confirm']],
] as const) {
  test('R3-B | discard every provisional change at D' + n + ' and retry the same day once', () => {
    const scenario: Scenario = { independence: n === 8 ? 8 : 7, moveByP: 'at' };
    const b = new R3Bench(5, scenario);
    advance(b, n - 1);
    const at = ms(n * 500);
    b.advanceTo(at);
    const previous = state(b);
    for (const point of points) {
      const token = begin(b, n);
      assert.throws(() => b.finish(token, point), new RegExp('interruption ' + point));
      assert.equal(b.finish(token), false);
      assert.deepEqual(state(b), previous, point);
      b.interrupt(at);
      assert.equal(b.begin(), null);
      assert.ok(b.resume(at));
      assert.deepEqual(state(b), previous);
    }
    const token = begin(b, n);
    assert.ok(b.finish(token));
    assert.equal(b.finish(token), false);
    assert.deepEqual(b.snapshot(), advance(new R3Bench(5, scenario), n));
  });
}

test('R3-B | ambiguous failure inside J1-B on either side of the actual confirmation', t => {
  type Boundary = { confirmDay(day: CalendarDay, stage?: unknown): boolean };
  const proto = OrderAuthority.prototype as unknown as Boundary;
  const original = proto.confirmDay;
  for (const committed of [false, true]) {
    const scenario: Scenario = { provincial: false, independence: 7, moveByP: 'at' };
    const b = new R3Bench(5, scenario);
    const baseline = advance(new R3Bench(5, scenario), 7);
    advance(b, 6);
    b.advanceTo(ms(3500));
    const prior = state(b);
    const token = begin(b, 7);
    const fault = t.mock.method(proto, 'confirmDay', function (this: Boundary, d: CalendarDay, stage?: unknown): boolean {
      if (committed) assert.ok(original.call(this, d, stage));
      throw new Error('D7 unavailable');
    });
    try {
      assert.throws(() => b.finish(token), /D7 unavailable/);
    } finally {
      fault.mock.restore();
    }
    assert.equal(b.finish(token), false);
    if (!committed) {
      assert.deepEqual(state(b), prior);
      assert.ok(b.finish(begin(b, 7)));
    }
    assert.deepEqual(b.snapshot(), baseline);
    assert.equal(b.begin(), null);
  }
});

test('R3-B | a fractional backlog and its due D7 survive a failed close and fresh replay', () => {
  const b = new R3Bench(5, { independence: 7, moveByP: 'at' });
  b.advanceTo(ms(7250));
  for (let n = 1; n <= 6; n++) assert.ok(b.finish(begin(b, n)));
  const prior = state(b);
  assert.throws(() => b.finish(begin(b, 7), 'after-close'), /after-close/);
  const copy = b.checkpoint()(ms(7250) + outage);
  assert.deepEqual(state(copy), prior);
  assert.equal(copy.time.backlog, 8);
  assert.equal(copy.time.fraction, 4_000_000_000n);
  for (let n = 7; n <= 14; n++) assert.ok(copy.finish(begin(copy, n)));
  assert.equal(copy.time.backlog, 0);
  assert.equal(copy.begin(), null);
  assert.deepEqual(copy.snapshot(), advance(new R3Bench(5, { independence: 7, moveByP: 'at' }), 14));
});

test('R3-B recovery | keep a closed M3 refusal across D7 replay without retrying its effect', () => {
  const b = new R3Bench(5, { independence: 7 });
  const confirmed = advance(b, 7);
  const edge = ms(3500);
  const denied = { ok: false, reason: 'closed' };
  b.interrupt(edge);
  assert.deepEqual(b.moveAfter(), denied);
  assert.deepEqual(b.moveAfter(), denied);
  assert.ok(b.resume(edge + outage));
  const saved = state(b);
  const { journal, orders, ledger } = saved.view;
  assert.deepEqual(journal.slice(0, -1), confirmed.journal);
  assert.equal(journal.at(-1)!.request.requestId, 'later-M3');
  assert.deepEqual(journal.at(-1)!.reply, denied);
  assert.deepEqual(orders, confirmed.orders);
  assert.deepEqual(orders[0].outcomes.map(o => o.result), ['mandate-lost', 'mandate-lost']);
  assert.deepEqual(ledger, confirmed.ledger);
  const copy = b.checkpoint()(edge + 2n * outage);
  assert.deepEqual(state(copy), saved);
  assert.deepEqual(copy.moveAfter(), denied);
  assert.deepEqual(state(copy), saved);
  const last = advance(copy, 14, 2n * outage);
  assert.deepEqual(last, advance(b, 14, outage));
  assert.deepEqual(last.journal, journal);
  assert.deepEqual(last.orders, orders);
  assert.deepEqual(last.ledger.estate, ledger.estate);
  assert.deepEqual(state(copy.checkpoint()(ms(7000) + 3n * outage)), state(copy));
});

test('R3-B recovery | only a fresh explicit M3 identity may move once after a closed request', () => {
  for (const [speed, duration] of speeds) for (const t of [7, 8] as const) {
    const b = new R3Bench(speed, { independence: t, provincial: false });
    const edge = ms(t * duration);
    b.advanceTo(edge);
    for (let d = 1; d <= t; d++) assert.ok(b.finish(begin(b, d)));
    const before = b.snapshot();
    b.interrupt(edge);
    const denied = b.moveAfter();
    assert.deepEqual(denied, { ok: false, reason: 'closed' });
    assert.ok(b.resume(edge + outage));
    const ack = b.moveAfter('fresh-M3');
    assert.ok(ack.ok && ack.due === t + 1);
    const saved = state(b);
    assert.deepEqual(saved.view.journal.slice(-2).map(e => [e.request.requestId, e.reply]),
      [['later-M3', denied], ['fresh-M3', ack]]);
    assert.deepEqual(saved.view.ledger, before.ledger);
    const copy = b.checkpoint()(edge + 2n * outage);
    assert.deepEqual(state(copy), saved);
    for (const [bench, delay] of [[b, outage], [copy, 2n * outage]] as const) {
      assert.deepEqual(bench.moveAfter(), denied);
      assert.deepEqual(bench.moveAfter('fresh-M3'), ack);
      assert.throws(() => bench.moveAfter('extra-M3'), /unavailable/);
      assert.deepEqual(state(bench), saved);
      bench.advanceTo(ms(14 * duration) + delay);
      for (let d = t + 1; d <= 14; d++) assert.ok(bench.finish(begin(bench, d)));
    }
    const last = state(copy);
    assert.deepEqual(last, state(b));
    assert.deepEqual(last.view.journal, saved.view.journal);
    assert.deepEqual(last.view.orders.slice(0, -1), before.orders);
    assert.deepEqual(last.view.orders.at(-1)!.outcomes.map(o => [o.day, o.result]), [[t + 1, 'applied']]);
    assert.deepEqual(last.view.ledger.estate.m3, { day: t + 1, by: 'A', result: 'moved' });
    assert.deepEqual(last.view.ledger.estate.successionReceipt, before.ledger.estate.successionReceipt);
    const restored = copy.checkpoint()(ms(14 * duration) + 3n * outage);
    assert.deepEqual(restored.moveAfter(), denied);
    assert.deepEqual(restored.moveAfter('fresh-M3'), ack);
    assert.deepEqual(state(restored), last);
  }
});

test('R3-B recovery | preserve distinct refusals, fraction and backlog after two interruptions', () => {
  const b = new R3Bench(5, { independence: 7 });
  advance(b, 7);
  const at = ms(3750);
  for (const [id, delay] of [['one', 0n], ['two', outage]] as const) {
    b.interrupt(at + delay);
    assert.deepEqual(b.moveAfter(id), { ok: false, reason: 'closed' });
    assert.ok(b.resume(at + delay + outage));
  }
  const restore = b.checkpoint();
  const pending = state(b);
  assert.deepEqual(pending.view.journal.slice(1).map(e => e.request.requestId), ['one', 'two']);
  const ack = b.moveAfter('three');
  assert.ok(ack.ok && ack.due === 8);
  // The earlier checkpoint must not acquire the new instruction.
  const old = restore(at + 3n * outage);
  assert.deepEqual(state(old), pending);
  assert.deepEqual(old.moveAfter('three'), ack);
  b.advanceTo(ms(5250) + 2n * outage);
  const copy = b.checkpoint()(ms(5250) + 3n * outage);
  assert.equal(copy.time.backlog, 3);
  assert.equal(copy.time.fraction, 4_000_000_000n);
  assert.deepEqual(copy.moveAfter('two'), { ok: false, reason: 'closed' });
  assert.deepEqual(state(copy), state(b));
  for (let d = 8; d <= 10; d++) {
    assert.ok(copy.finish(begin(copy, d)));
    assert.ok(b.finish(begin(b, d)));
    assert.deepEqual(state(copy), state(b));
  }
});

for (const resolveAt of [7, 8] as const) {
  test('R3-B F4 | contested A returns to P without independence on D' + resolveAt, () => {
    const b = new R3Bench(5, { resolveAt });
    const initial = b.snapshot().ledger;
    const contested = advance(b, 3);
    assert.equal(contested.ledger.status, 'contested');
    assert.equal(contested.ledger.control.Nord.owner, 'provisional');
    assert.equal(contested.ledger.control.Sud.owner, 'P');
    assert.deepEqual(contested.ledger.estate, opening());
    const before = advance(b, resolveAt - 1);
    assert.equal(before.ledger.status, 'contested');
    assert.equal(before.ledger.control.Nord.owner, 'provisional');
    assert.equal(before.ledger.control.Sud.owner, 'provisional');
    assert.deepEqual(before.ledger.estate, initial.estate);
    assert.equal(b.time.verdict, null);
    const at = ms(resolveAt * 500);
    const copy = b.checkpoint()(at - ms(500) + outage);
    assert.deepEqual(state(copy), state(b));
    copy.advanceTo(at + outage);
    const due = state(copy);
    assert.throws(() => copy.finish(begin(copy, resolveAt), 'after-control'), /after-control/);
    assert.deepEqual(state(copy), due);
    const resolved = advance(copy, resolveAt, outage);
    assert.deepEqual(resolved, advance(b, resolveAt));
    assert.equal(resolved.ledger.status, 'central');
    assert.deepEqual(resolved.ledger.facts.slice(0, before.ledger.facts.length), before.ledger.facts);
    assert.deepEqual(resolved.ledger.changes.map(c => [c.day, c.province, c.owner, c.version]), [
      [3, 'Nord', 'provisional', 2], [6, 'Sud', 'provisional', 2],
      [resolveAt, 'Nord', 'P', 3], [resolveAt, 'Sud', 'P', 3],
    ]);
    assert.deepEqual(resolved.ledger.jurisdiction, initial.jurisdiction);
    assert.deepEqual(resolved.ledger.estate, initial.estate);
    assert.deepEqual(resolved.orders[0].outcomes.map(o => [o.day, o.result]),
      [[7, 'mandate-lost'], [7, 'mandate-lost']]);
    const restored = copy.checkpoint()(at + 2n * outage);
    assert.deepEqual(state(restored), state(copy));
    const last = advance(restored, 14, 2n * outage);
    assert.deepEqual(last, advance(b, 14));
    assert.equal(last.ledger.status, 'central');
    assert.equal(restored.time.verdict, null);
    assert.equal(restored.time.phase, 'running');
    assert.deepEqual(last.orders, resolved.orders);
    assert.deepEqual(last.ledger.decisions, []);
    assert.equal(last.ledger.estate.successionReceipt, undefined);
    assert.deepEqual(last.ledger.estate, opening());
    for (const f of last.ledger.facts) {
      const start = f.province === 'Nord' ? 3 : 6;
      assert.equal(f.beneficiary, f.day >= start && f.day < resolveAt ? 'provisional' : 'P');
      assert.equal(f.version, f.day < start ? 1 : f.day < resolveAt ? 2 : 3);
    }
    checkWeek(last, resolveAt === 7 ? [150, 60, 0] : [120, 90, 0]);
    checkWeek(last, [210, 0, 0], 1);
  });
}

test('R3-B F4 | reject contradictory resolution scenarios', () => {
  for (const c of [{ resolveAt: 6 }, { resolveAt: 7, independence: 8 },
    { resolveAt: 8, provincial: false }, { resolveAt: 7, returnNorth: 7 }]) {
    assert.throws(() => new R3Bench(5, c as Scenario), /Invalid R3 scenario/);
  }
});

type Route = 'continuous' | 'interrupted' | 'restored' | 'ack-lost';
const routes: Route[] = ['continuous', 'interrupted', 'restored', 'ack-lost'];
const scenarios: [string, Scenario, boolean?][] = [
  ['G1', {}], ['return-D4', { returnNorth: 4 }], ['return-D7', { returnNorth: 7 }],
  ['G2-D7', { independence: 7 }], ['G2-D8', { independence: 8 }],
  ['direct-D7', { provincial: false, independence: 7 }], ['direct-D8', { provincial: false, independence: 8 }],
  ['M3-before', { independence: 7, moveByP: 'before' }],
  ['M3-at', { independence: 7, moveByP: 'at', provincial: false }],
  ['M3-after', { independence: 7 }, true],
  ['new-currency', { independence: 8, moveByP: 'at', currency: 'new' }],
  ['stock-in-A', { independence: 8, stockAt: 'A', currency: 'new', provincial: false }, true],
];

function frame(b: R3Bench, n: number) {
  const view = b.snapshot();
  const { facts, weeks, estate, gameWeek, economyWeek } = view.ledger;
  assert.equal(view.confirmed, n);
  assert.equal(facts.length, 2 * n);
  assert.equal(new Set(facts.map(f => f.id)).size, 2 * n);
  assert.equal(weeks.length, Math.floor(n / 7));
  assert.equal(new Set(weeks.map(w => w.id)).size, weeks.length);
  assert.equal(weeks.reduce((sum, w) => sum + w.totalU, 0), 210 * weeks.length);
  assert.equal(gameWeek, weeks.length + 1);
  assert.equal(economyWeek, gameWeek);
  const t = view.scenario.independence;
  assert.equal(estate.successionReceipt?.day, t && n >= t ? t : undefined);
  assert.equal(estate.assets.length, 6);
  assert.equal(new Set(estate.assets.map(a => a.id)).size, 6);
  assert.deepEqual(estate.cashU, { P: 85, A: 35, B: 30 });
  const effects = view.orders.flatMap(o => o.outcomes.map(r => r.key));
  assert.equal(new Set(effects).size, effects.length);
  // Fixed schema, sorted record keys, chronological arrays. Session time is checked separately.
  const canonical = JSON.stringify(view, (_, v) => v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);
  return { view, hash: createHash('sha256').update(canonical).digest('hex') };
}

function run(speed: Speed, duration: number, scenario: Scenario, later: boolean, route: Route) {
  let b = new R3Bench(speed, scenario);
  const tax = b.retryTax();
  assert.ok(tax.ok);
  const trace = [frame(b, 0)];
  let downtime = 0n;
  for (let n = 1; n <= 14; n++) {
    const active = ms(n * duration);
    const edge = active + downtime;
    b.advanceTo(edge - 1n);
    assert.equal(b.begin(), null);
    b.advanceTo(edge);
    const prior = state(b);
    const affected = [3, 4, 6, 7, 8, 9, 14].includes(n);
    let day = begin(b, n);
    if (affected && route === 'interrupted') {
      const old = day;
      b.interrupt(edge);
      downtime += outage;
      assert.equal(b.finish(old), false);
      assert.ok(b.resume(active + downtime));
      assert.deepEqual(state(b), prior);
      day = begin(b, n);
      assert.equal(b.finish(old), false);
    }
    if (affected && route === 'ack-lost') {
      assert.throws(() => b.finish(day, 'lost-reply'), /lost-reply/);
      const confirmed = b.snapshot();
      b.interrupt(edge);
      downtime += outage;
      assert.ok(b.resume(active + downtime));
      assert.deepEqual(b.snapshot(), confirmed);
    } else {
      assert.ok(b.finish(day));
    }
    assert.equal(b.finish(day), false);
    assert.deepEqual(b.retryTax(), tax);
    if (later && n === scenario.independence) {
      const order = b.moveAfter();
      assert.ok(order.ok && order.due === n + 1);
      assert.deepEqual(b.moveAfter(), order);
    }
    if (affected && route === 'restored') {
      const saved = state(b);
      downtime += outage;
      b = b.checkpoint()(active + downtime);
      assert.deepEqual(state(b), saved);
    }
    assert.equal(b.time.activeNs, active);
    assert.equal(b.time.selectedSpeed, speed);
    assert.equal(b.time.effectiveSpeed, speed);
    assert.equal(b.time.fraction, 0n);
    assert.equal(b.time.backlog, 0);
    trace.push(frame(b, n));
  }
  return trace;
}

for (const [name, scenario, later = false] of scenarios) {
  test('R3-B | daily state and SHA-256 D0-D14 at five speeds / ' + name, t => {
    const reference = run(1, 8000, scenario, later, 'continuous');
    let compared = 0;
    for (const [speed, duration] of speeds) for (const route of routes) {
      const actual = run(speed, duration, scenario, later, route);
      for (let n = 0; n <= 14; n++) {
        const label = name + ' V' + speed + ' ' + route + ' D' + n;
        assert.deepEqual(actual[n].view.journal, reference[n].view.journal, label);
        assert.deepEqual(actual[n].view, reference[n].view, label);
        assert.equal(actual[n].hash, reference[n].hash, label);
        compared++;
      }
    }
    assert.equal(compared, 300);
    t.diagnostic('R3-B ' + name + ' D0-D14 ' + reference.map(f => f.hash).join(' '));
  });
}
