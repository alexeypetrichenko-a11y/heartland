import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import type { CalendarDay, Speed } from './campaignClock.ts';
import { R1Bench } from './r1Settlement.ts';
import { R2Bench } from './r2Settlement.ts';

const speeds = [[1, 8000], [2, 4000], [3, 2000], [4, 1000], [5, 500]] as const;
const ms = (n: number) => BigInt(n) * 1_000_000n;

// Independent witness from the R2 contract. Never use the implementation to price the receipt.
const id = JSON.stringify(['R1', 'trial', 'P', 'supply-1', 'depot-P', 'lot-1']);
const receipt = {
  id, campaign: 'R1', branch: 'trial', request: 'supply-1', target: 'depot-P',
  good: 'standard', lot: 'lot-1', buyer: 'P', seller: 'V', week: 1,
  currency: 'M', unit: 'piece', unitPrice: 2, ordered: 10, funded: 8, delivered: 6, paid: 12,
};
const batch = { id, delivered: 6, paid: 12, receipts: [receipt] };
const settled = { kind: 'settled', receipt };
const initial = {
  cash: { P: 85, V: 0 }, stock: { P: 0, V: 10, transit: 0 }, dispatched: null, receipt: null,
};
const final = {
  cash: { P: 73, V: 12 }, stock: { P: 6, V: 4, transit: 0 },
  dispatched: { P: 0, V: 4, transit: 6 }, receipt,
};
const state = (b: R2Bench) => ({ time: b.time, ...b.snapshot() });

function atSix(delivered = 6) {
  const b = new R2Bench(5, delivered);
  b.advanceTo(ms(3500));
  for (let n = 1; n <= 6; n++) {
    const day = b.begin();
    assert.ok(day && day.number === n);
    assert.deepEqual(b.finish(day), { kind: 'day' });
  }
  assert.equal(b.time.backlog, 1);
  return b;
}

function close(b: R2Bench) {
  const day = b.begin();
  assert.ok(day && day.number === 7);
  assert.deepEqual(b.submit(batch), { kind: 'prepared' });
  assert.deepEqual(b.finish(day), settled);
  assert.deepEqual(b.snapshot().ledger, final);
}

test('R2 | W1 pays only for six delivered pieces and never makes transit available twice', () => {
  const b = atSix();
  assert.deepEqual(b.snapshot().ledger, initial);
  assert.equal(b.submit(batch).kind, 'closed');
  const day = b.begin();
  assert.ok(day);
  const before = b.snapshot();
  const input = structuredClone(batch);
  assert.equal(b.submit(input).kind, 'prepared');
  assert.equal(b.submit(batch).kind, 'prepared');
  input.receipts[0].paid = 0;
  input.delivered = 10;
  assert.deepEqual(b.snapshot(), before);
  const result = b.finish(day);
  assert.deepEqual(result, settled);
  const { ledger, daily } = b.snapshot();
  assert.deepEqual(ledger, final);
  assert.equal(ledger.cash.P + ledger.cash.V, 85);
  assert.ok(ledger.dispatched);
  for (const stage of [initial.stock, ledger.dispatched, ledger.stock]) {
    assert.equal(stage.P + stage.V + stage.transit, 10);
  }
  assert.equal(ledger.dispatched.P + ledger.dispatched.V, 4);
  assert.ok(ledger.receipt);
  assert.equal(ledger.receipt.ordered - ledger.receipt.funded, 2);
  assert.equal(ledger.receipt.funded - ledger.receipt.delivered, 2);
  assert.equal(ledger.receipt.paid, ledger.receipt.unitPrice * ledger.receipt.delivered);
  assert.deepEqual([daily.gameWeek, daily.economyWeek, daily.civilU, daily.openingSettledU], [2, 2, 70, 37]);
  assert.equal(b.finish(day).kind, 'stale');
  assert.deepEqual(b.submit(batch), settled);
});

function reject(input: unknown) {
  const b = atSix();
  const before = state(b);
  const day = b.begin();
  assert.ok(day);
  assert.equal(b.submit(input).kind, 'invalid');
  assert.deepEqual(state(b), before);
  assert.equal(b.finish(day).kind, 'stale');
  close(b);
}

test('R2 | a missing, repeated or malformed receipt invalidates the entire attempt', () => {
  for (const receipts of [[], [receipt, receipt], [receipt, { ...receipt, id: 'other' }],
    [null], [{}], new Array(1), undefined, receipt]) reject({ ...batch, receipts });
  for (const invalid of [null, undefined, {}, { ...batch, id: 'other' }, { ...batch, extra: 1 }]) reject(invalid);
  const b = atSix();
  const before = state(b);
  const day = b.begin();
  assert.ok(day);
  assert.equal(b.finish(day).kind, 'missing');
  assert.deepEqual(state(b), before);
  close(b);
});

test('R2 | validate every receipt field against the plan, delivery and payment independently', () => {
  for (const key of Object.keys(receipt)) {
    const incomplete = { ...receipt } as Record<string, unknown>;
    delete incomplete[key];
    reject({ ...batch, receipts: [incomplete] });
    const value = receipt[key as keyof typeof receipt];
    const changed = typeof value === 'string' ? value + '-other' : value + 1;
    reject({ ...batch, receipts: [{ ...receipt, [key]: changed }] });
  }
  for (const fields of [{ buyer: 'V', seller: 'P' }, { currency: 'U' }, { unit: 'kg' },
    { price: 2 }, { unitPrice: 3, paid: 18 }, { week: '1' }]) {
    reject({ ...batch, receipts: [{ ...receipt, ...fields }] });
  }
});

test('R2 | reject false payments even when the batch and receipt agree', () => {
  for (const paid of [0, 11, 13, 16, 20, -12, 12.5, '12', NaN, Infinity]) {
    reject({ ...batch, paid });
    reject({ ...batch, receipts: [{ ...receipt, paid }] });
    reject({ ...batch, paid, receipts: [{ ...receipt, paid }] });
  }
  reject({ ...batch, paid: 18, receipts: [{ ...receipt, unitPrice: 3, paid: 18 }] });
});

test('R2 | reject both a balanced forgery and a shipment above the funding limit', () => {
  for (const delivered of [5, 7, 8, 9, 10, -1, 6.5]) {
    const amounts = { delivered, paid: delivered * 2 };
    reject({ ...batch, delivered });
    reject({ ...batch, ...amounts, receipts: [{ ...receipt, ...amounts }] });
  }
  // Even an independent shipment report of nine cannot override the eight funded.
  const b = atSix(9);
  const before = state(b);
  assert.ok(b.begin());
  const amounts = { delivered: 9, paid: 18 };
  assert.equal(b.submit({ ...batch, ...amounts, receipts: [{ ...receipt, ...amounts }] }).kind, 'invalid');
  assert.deepEqual(state(b), before);
});

test('R2 | a failure entering R1 confirmation discards the prepared lot and releases D7', t => {
  const b = atSix();
  const before = state(b);
  const day = b.begin();
  assert.ok(day);
  assert.equal(b.submit(batch).kind, 'prepared');
  const finish = R1Bench.prototype.finish;
  const fault = t.mock.method(R1Bench.prototype, 'finish', function (
    this: R1Bench, token: CalendarDay, confirm = true,
  ) {
    if (confirm) throw new Error('D7 confirmation unavailable');
    return finish.call(this, token, false);
  });
  assert.throws(() => b.finish(day), /D7 confirmation unavailable/);
  fault.mock.restore();
  assert.deepEqual(state(b), before);
  assert.equal(b.finish(day).kind, 'stale');
  close(b);
});

test('R2 | a lost reply from an already confirmed R1 day leaves the matching receipt retrievable', t => {
  const b = atSix();
  const day = b.begin();
  assert.ok(day);
  assert.equal(b.submit(batch).kind, 'prepared');
  const finish = R1Bench.prototype.finish;
  const fault = t.mock.method(R1Bench.prototype, 'finish', function (
    this: R1Bench, token: CalendarDay, confirm = true,
  ) {
    const ok = finish.call(this, token, confirm);
    if (ok && confirm) throw new Error('D7 reply lost');
    return ok;
  });
  assert.throws(() => b.finish(day), /D7 reply lost/);
  fault.mock.restore();
  assert.equal(b.time.confirmed, 7);
  assert.deepEqual(b.snapshot().ledger, final);
  assert.deepEqual(b.submit(batch), settled);
  assert.equal(b.finish(day).kind, 'stale');
  assert.equal(b.begin(), null);
});

test('R2 | receipt and stock follow the warehouse observation up to the funding limit', () => {
  for (const delivered of [1, 4, 8]) {
    const b = atSix(delivered);
    const amounts = { delivered, paid: 2 * delivered };
    const accepted = { ...receipt, ...amounts };
    const proposal = { ...batch, ...amounts, receipts: [accepted] };
    const day = b.begin();
    assert.ok(day);
    assert.equal(b.submit(proposal).kind, 'prepared');
    assert.deepEqual(b.finish(day), { kind: 'settled', receipt: accepted });
    assert.deepEqual(b.snapshot().ledger, {
      cash: { P: 85 - amounts.paid, V: amounts.paid },
      stock: { P: delivered, V: 10 - delivered, transit: 0 },
      dispatched: { P: 0, V: 10 - delivered, transit: delivered }, receipt: accepted,
    });
  }
});

test('R2 | conflicting input or read failure while preparing discards the whole attempt', () => {
  const b = atSix();
  const before = state(b);
  const day = b.begin();
  assert.ok(day);
  assert.equal(b.submit(batch).kind, 'prepared');
  assert.equal(b.submit({ ...batch, paid: 13 }).kind, 'conflict');
  assert.equal(b.finish(day).kind, 'stale');
  assert.deepEqual(state(b), before);
  const retry = b.begin();
  assert.ok(retry);
  const unreadable = new Proxy(receipt, { ownKeys() { throw new Error('receipt unavailable'); } });
  assert.throws(() => b.submit({ ...batch, receipts: [unreadable] }), /receipt unavailable/);
  assert.equal(b.finish(retry).kind, 'stale');
  assert.deepEqual(state(b), before);
  close(b);
});

test('R2 | lost acknowledgement, changed contents and mutations cannot alter the settled receipt', () => {
  const b = atSix();
  close(b);
  const before = state(b);
  const reordered = Object.fromEntries(Object.entries(receipt).reverse());
  const ack = b.submit({ ...batch, receipts: [reordered] });
  assert.deepEqual(ack, settled);
  assert.ok(ack.kind === 'settled');
  assert.equal(Reflect.set(ack.receipt, 'paid', 24), false);
  const view = b.snapshot();
  view.ledger.cash.P = 0;
  view.ledger.stock.P = 12;
  view.ledger.receipt = null;
  for (const changed of [{ paid: 13 }, { delivered: 5 }, { receipts: [] }, { receipts: [receipt, receipt] },
    { receipts: [{ ...receipt, week: 2 }] }, { receipts: [{ ...receipt, seller: 'P' }] },
    { receipts: [{ ...receipt, paid: 11 }] }, { extra: 'new' }]) {
    assert.equal(b.submit({ ...batch, ...changed }).kind, 'conflict');
  }
  assert.equal(b.submit({ ...batch, id: 'foreign' }).kind, 'invalid');
  assert.deepEqual(b.submit(structuredClone(batch)), settled);
  assert.deepEqual(state(b), before);
});

test('R2 | foreign and copied tokens cannot consume a prepared delivery', () => {
  const b = atSix();
  const other = atSix();
  const day = b.begin();
  const foreign = other.begin();
  assert.ok(day && foreign);
  assert.equal(b.submit(batch).kind, 'prepared');
  assert.equal(b.finish(foreign).kind, 'stale');
  assert.equal(b.finish({ ...day }, false).kind, 'stale');
  assert.deepEqual(b.snapshot().ledger, initial);
  assert.deepEqual(b.finish(day), settled);
  assert.deepEqual(other.snapshot().ledger, initial);
  assert.equal(other.finish(foreign, false).kind, 'aborted');
});

function frame(b: R2Bench, n: number) {
  const { date, confirmed } = b.time;
  assert.equal(confirmed, n);
  const snapshot = { version: 1, date, confirmed, ...b.snapshot() };
  const { daily, ledger } = snapshot;
  assert.equal(daily.days.length, n);
  assert.equal(daily.position, n ? 'post-' + n : 'origin');
  assert.equal(daily.gameWeek, 1 + Math.floor(n / 7));
  assert.equal(daily.economyWeek, daily.gameWeek);
  assert.equal(daily.civilU, n === 14 ? 210 : n >= 7 ? 70 : 0);
  assert.deepEqual(ledger, n >= 7 ? final : initial);
  return { snapshot, sha256: createHash('sha256').update(JSON.stringify(snapshot)).digest('hex') };
}

function run(speed: Speed, duration: number, route: string) {
  const b = new R2Bench(speed);
  const frames = [frame(b, 0)];
  const catchUp = route === 'catch-up';
  let downtime = 0n;
  if (catchUp) b.advanceTo(ms(duration * 14));
  for (let n = 1; n <= 14; n++) {
    const at = ms(duration * n) + downtime;
    if (!catchUp) b.advanceTo(at);
    const prior = state(b);
    let day = b.begin();
    assert.ok(day && day.number === n);
    if (n === 7) {
      const first = day;
      if (route === 'reject') {
        assert.equal(b.submit({ ...batch, paid: 11 }).kind, 'invalid');
        assert.deepEqual(state(b), prior);
      } else {
        assert.equal(b.submit(batch).kind, 'prepared');
        if (route === 'before') {
          b.interrupt(at);
          downtime += ms(45000);
          assert.equal(b.begin(), null);
          assert.ok(b.resume(at + downtime));
          assert.deepEqual(state(b), prior);
        }
        if (route === 'abort') {
          assert.equal(b.finish(day, false).kind, 'aborted');
          assert.deepEqual(state(b), prior);
        }
      }
      if (['reject', 'before', 'abort'].includes(route)) {
        day = b.begin();
        assert.ok(day && day.number === 7);
        assert.equal(b.finish(first).kind, 'stale');
        assert.equal(b.submit(batch).kind, 'prepared');
      }
      assert.deepEqual(b.finish(day), settled);
      if (route === 'after') {
        b.interrupt(at);
        downtime += ms(45000);
        assert.ok(b.resume(at + downtime));
      }
    } else {
      if (n > 7) {
        const computing = state(b);
        assert.deepEqual(b.submit(batch), settled);
        assert.equal(b.submit({ ...batch, paid: 24 }).kind, 'conflict');
        assert.deepEqual(state(b), computing);
      }
      assert.equal(b.finish(day).kind, 'day');
    }
    assert.equal(b.finish(day).kind, 'stale');
    assert.equal(b.time.backlog, catchUp ? 14 - n : 0);
    if (n >= 7) assert.deepEqual(b.submit(batch), settled);
    frames.push(frame(b, n));
  }
  return frames;
}

test('R2 | daily snapshots and SHA-256 agree at five speeds through D14 with retries and interruptions', () => {
  const baseline = run(1, 8000, 'continuous');
  for (const [speed, duration] of speeds) {
    for (const route of ['continuous', 'before', 'after', 'abort', 'reject', 'catch-up']) {
      const observed = run(speed, duration, route);
      for (let n = 0; n <= 14; n++) {
        assert.deepEqual(observed[n], baseline[n], 'V' + speed + ' ' + route + ' D' + n);
      }
    }
  }
});
