import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import type { Speed } from './campaignClock.ts';
import { R1Bench } from './r1Settlement.ts';

const speeds = [[1, 8000], [2, 4000], [3, 2000], [4, 1000], [5, 500]] as const;
const ms = (n: number) => BigInt(n) * 1_000_000n;
const weeks = [
  { firstDay: 1, closeDay: 7, weekLeft: 1, revenueU: 70, cumulativeU: 70 },
  { firstDay: 8, closeDay: 14, weekLeft: 2, revenueU: 140, cumulativeU: 210 },
];

function checkDay(b: R1Bench, n: number) {
  const state = b.snapshot();
  const closed = n === 14 ? 2 : n >= 7 ? 1 : 0;
  assert.equal(b.time.confirmed, n);
  assert.equal(state.openingSettledU, 37);
  assert.deepEqual([state.gameWeek, state.economyWeek], [1 + closed, 1 + closed]);
  assert.equal(state.civilU, [0, 70, 210][closed]);
  assert.deepEqual(state.weeks, weeks.slice(0, closed));
  assert.equal(state.activeRateBps, n >= 7 ? 2000 : 1000);
  assert.equal(state.days.length, n);
  assert.equal(state.position, n ? 'post-' + n : 'origin');
  if (n) {
    assert.deepEqual(state.days[n - 1], {
      day: n, date: '2028-01-' + String(n).padStart(2, '0'),
      from: n === 1 ? 'origin' : 'post-' + (n - 1), to: 'post-' + n,
      baseU: 100, rateBps: n <= 7 ? 1000 : 2000,
    });
  }
  const orders = b.orders();
  const moves = orders.filter(o => o.action.kind === 'move').flatMap(o => o.outcomes);
  assert.deepEqual(moves.map(r => r.day), Array.from({ length: n }, (_, i) => i + 1));
  assert.equal(new Set(moves.map(r => r.key)).size, n);
  assert.ok(moves.every(r => r.result === 'applied' && r.day === r.due));
  const tax = orders.filter(o => o.action.kind === 'tax').flatMap(o => o.outcomes);
  assert.deepEqual(tax.map(r => [r.day, r.result]), n >= 7 ? [[7, 'applied']] : []);
  // Versioned fixed-field record. Daily facts, orders and outcomes are ordered sequences.
  const snapshot = { version: 1, date: b.time.date, ledger: state, orders };
  const sha256 = createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');
  return { snapshot, sha256 };
}

function run(speed: Speed, duration: number, cut: string) {
  const b = new R1Bench(speed);
  const journal = b.journal();
  assert.equal(journal.length, 15);
  const ack = b.retryTax();
  assert.ok(ack.ok);
  assert.equal(ack.due, 7);
  const frames = [checkDay(b, 0)];
  let downtime = 0n;
  const outage = ms(45000);
  for (let n = 1; n <= 14; n++) {
    const active = ms(n * duration);
    const edge = active + downtime;
    b.advanceTo(edge - 1n);
    assert.equal(b.begin(), null);
    b.advanceTo(edge);
    const token = b.begin();
    assert.ok(token);
    assert.equal(token.number, n);
    assert.equal(b.begin(), null);
    assert.deepEqual(b.snapshot(), frames[n - 1].snapshot.ledger);
    assert.deepEqual(b.orders(), frames[n - 1].snapshot.orders);
    let valid = token;
    if (cut === 'before-' + n || (cut === 'abort' && token.weekEnd)) {
      if (cut === 'abort') {
        assert.ok(b.finish(token, false));
      } else {
        b.interrupt(edge);
        downtime += outage;
        b.advanceTo(active + downtime);
        assert.equal(b.begin(), null);
        assert.ok(b.resume(active + downtime));
      }
      assert.equal(b.time.confirmed, n - 1);
      assert.equal(b.time.backlog, 1);
      assert.equal(b.time.activeNs, active);
      assert.deepEqual(b.snapshot(), frames[n - 1].snapshot.ledger);
      assert.deepEqual(b.orders(), frames[n - 1].snapshot.orders);
      assert.deepEqual(b.retryTax(), ack);
      const retry = b.begin();
      assert.ok(retry);
      assert.equal(retry.number, n);
      assert.equal(b.finish(token), false);
      valid = retry;
    }
    assert.ok(b.finish(valid));
    if (cut === 'after-' + n) {
      // Lost acknowledgement. The committed week must survive reconnect and re-delivery.
      const published = b.snapshot();
      b.interrupt(edge);
      downtime += outage;
      assert.ok(b.resume(active + downtime));
      assert.deepEqual(b.retryTax(), ack);
      assert.equal(b.time.backlog, 0);
      assert.deepEqual(b.snapshot(), published);
    }
    assert.equal(b.finish(valid), false);
    assert.equal(b.time.activeNs, active);
    frames.push(checkDay(b, n));
  }
  assert.equal(b.begin(), null);
  assert.deepEqual(b.journal(), journal);
  return { journal, frames };
}

for (const [speed, duration] of speeds) {
  test('R1 V' + speed + ' | 14 military days and two weekly settlements', () => {
    run(speed, duration, 'continuous');
  });
}

test('R1 | identical admission, daily states and SHA-256 across speeds and interruptions', () => {
  const reference = run(1, 8000, 'continuous');
  for (const [speed, duration] of speeds) {
    for (const cut of ['continuous', 'before-7', 'after-7', 'before-14', 'after-14', 'abort']) {
      const actual = run(speed, duration, cut);
      assert.deepEqual(actual.journal, reference.journal);
      for (let n = 0; n <= 14; n++) {
        assert.deepEqual(actual.frames[n].snapshot, reference.frames[n].snapshot, cut + ' D' + n);
        assert.equal(actual.frames[n].sha256, reference.frames[n].sha256);
      }
    }
  }
});

test('R1 | one pulse, fractional backlog and failed confirmation before D7', () => {
  const b = new R1Bench(5);
  b.advanceTo(ms(7250));
  for (let n = 1; n <= 14; n++) {
    const day = b.begin();
    assert.ok(day);
    if (n === 7) {
      const before = b.snapshot();
      b.interrupt(ms(7250));
      assert.equal(b.finish(day), false);
      assert.ok(b.resume(ms(97250)));
      assert.equal(b.time.backlog, 8);
      assert.equal(b.time.fraction, 4_000_000_000n);
      assert.deepEqual(b.snapshot(), before);
      const retry = b.begin();
      assert.ok(retry);
      assert.ok(b.finish(retry));
    } else {
      assert.ok(b.finish(day));
    }
    checkDay(b, n);
  }
  assert.equal(b.time.activeNs, ms(7250));
  assert.equal(b.time.backlog, 0);
});

test('R1 | only the confirmed fiscal decision affects the second week', () => {
  for (const [rate, allowed, revenue] of [[1500, true, 105], [2000, false, 70]] as const) {
    const b = new R1Bench(5, rate, allowed);
    b.advanceTo(ms(7000));
    for (let n = 1; n <= 14; n++) {
      const day = b.begin();
      assert.ok(day);
      assert.ok(b.finish(day));
    }
    const state = b.snapshot();
    assert.deepEqual(state.weeks.map(w => w.revenueU), [70, revenue]);
    assert.equal(state.civilU, 70 + revenue);
    assert.equal(state.openingSettledU, 37);
    const tax = b.orders().find(o => o.action.kind === 'tax');
    assert.ok(tax);
    assert.deepEqual(tax.outcomes.map(r => r.result), [allowed ? 'applied' : 'infeasible']);
  }
});

// Inject a read failure at the public projection boundary only. The authority,
// its day token, Node's structuredClone and the ledger are all real.
class UnavailableView extends R1Bench {
  unavailable = false;
  override orders() {
    if (this.unavailable) throw new Error('Order view unavailable');
    return super.orders();
  }
}

for (const closing of [7, 14]) {
  test('R1 | D' + closing + ' confirmation cannot depend on a public order read after commit', () => {
    const b = new UnavailableView(5);
    b.advanceTo(ms(7000));
    for (let n = 1; n < closing; n++) {
      const token = b.begin();
      assert.ok(token && b.finish(token));
    }
    const day = b.begin();
    assert.ok(day);
    b.unavailable = true;
    try {
      assert.ok(b.finish(day));
    } finally {
      b.unavailable = false;
      assert.equal(b.time.confirmed, b.snapshot().days.length, 'clock and military ledger diverged');
    }
    checkDay(b, closing);
    assert.equal(b.finish(day), false);
  });
}

test('R1 | an exception preparing D14 rolls back the proposed day and all its outcomes', () => {
  // 10.01% produces 70.07 U for the second week. R1 rejects fractional units.
  const b = new R1Bench(5, 1001);
  b.advanceTo(ms(7000));
  for (let n = 1; n <= 13; n++) {
    const token = b.begin();
    assert.ok(token && b.finish(token));
  }
  const state = () => ({ ledger: b.snapshot(), time: b.time, orders: b.orders(), journal: b.journal() });
  const before = state();
  assert.equal(before.ledger.civilU, 70);
  assert.equal(before.ledger.activeRateBps, 1001);
  assert.equal(before.time.backlog, 1);
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = b.begin();
    assert.ok(token && token.number === 14);
    assert.throws(() => b.finish(token), /requires whole units/);
    assert.equal(b.finish(token), false);
    assert.deepEqual(state(), before);
  }
});

test('R1 | a refused move holds position without cancelling the day, tax decision or close', () => {
  for (const refused of [1, 7, 14]) {
    const b = new R1Bench(5, 2000, true, refused);
    b.advanceTo(ms(7000));
    for (let n = 1; n <= 14; n++) {
      const token = b.begin();
      assert.ok(token);
      if (n === refused) {
        assert.ok(b.finish(token, false));
        const retry = b.begin();
        assert.ok(retry);
        assert.equal(b.finish(token), false);
        assert.ok(b.finish(retry));
      } else {
        assert.ok(b.finish(token));
      }
      const state = b.snapshot();
      const expected = n === refused ? (n === 1 ? 'origin' : 'post-' + (n - 1)) : 'post-' + n;
      assert.equal(state.position, expected);
      assert.equal(state.days[n - 1].to, expected);
      assert.equal(state.days[n - 1].from, state.days[n - 2]?.to ?? 'origin');
      assert.equal(b.time.confirmed, n);
      assert.equal(state.days.length, n);
    }
    const moves = b.orders().filter(o => o.action.kind === 'move').flatMap(o => o.outcomes);
    assert.equal(moves.length, 14);
    assert.deepEqual(moves.filter(r => r.result !== 'applied').map(r => [r.day, r.result]), [[refused, 'infeasible']]);
    assert.deepEqual(b.snapshot().weeks, weeks);
    assert.equal(b.snapshot().activeRateBps, 2000);
  }
});

test('R1 | stale, copied and foreign tokens cannot consume the live attempt at either close', () => {
  const b = new R1Bench(5);
  const other = new R1Bench(5);
  b.advanceTo(ms(7000));
  other.advanceTo(ms(7000));
  const ack = b.retryTax();
  for (let n = 1; n <= 14; n++) {
    const foreign = other.begin();
    const live = b.begin();
    assert.ok(foreign && live);
    if (live.weekEnd) {
      const before = checkDay(b, n - 1);
      assert.equal(b.finish(foreign), false);
      assert.equal(b.finish({ ...live }, false), false);
      assert.deepEqual(checkDay(b, n - 1), before);
      assert.ok(b.time.computing);
    }
    assert.ok(other.finish(foreign));
    assert.ok(b.finish(live));
    assert.equal(b.finish(live), false);
    assert.deepEqual(b.retryTax(), ack);
    assert.deepEqual(checkDay(b, n), checkDay(other, n));
  }
  assert.equal(b.journal().length, 15);
});

test('R1 | catching up 14 days in one pulse preserves every daily hash at all speeds', () => {
  const reference = run(1, 8000, 'continuous');
  for (const [speed, duration] of speeds) {
    const b = new R1Bench(speed);
    b.advanceTo(ms(14 * duration));
    assert.equal(b.time.backlog, 14);
    for (let n = 1; n <= 14; n++) {
      const token = b.begin();
      assert.ok(token && b.finish(token));
      assert.equal(b.time.backlog, 14 - n);
      assert.deepEqual(checkDay(b, n), reference.frames[n]);
    }
    assert.deepEqual(b.journal(), reference.journal);
  }
});
