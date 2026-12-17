import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import type { Limit, Speed } from './campaignClock.ts';
import { OrderAuthority } from './orderAuthority.ts';
import type { Reply } from './orderAuthority.ts';
import type { Action, Request, Schedule, Target } from './orderSchedule.ts';

const ms = (n: number) => BigInt(n) * 1_000_000n;
const next: Schedule = { mode: 'next' };
const date = (day: number): Schedule => ({ mode: 'date', day });
const threshold: Schedule = {
  mode: 'when', indicator: 'treasury', comparison: '>=', value: 50, unit: 'M',
};
const move = (destination: string): Action => ({ kind: 'move', destination });
const tax = (basisPoints: number): Action => ({ kind: 'tax', basisPoints });

function fixture(speed: Speed = 5, weekPhase = 0, limit?: Limit) {
  const book = new OrderAuthority({
    campaign: 'sample', branch: 'original', seats: ['P', 'Q', 'R'],
    clock: { firstDay: '2028-01-01', speed, weekPhase, limit },
  });
  const p = book.connect('P');
  const q = book.connect('Q');
  const unit = book.grant('move', 'unit', 'P');
  const province = book.grant('tax', 'north', 'P');
  return { book, clock: book.clock, p, q, unit, province };
}

function create(requestId: string, after: number, target: Target, action: Action,
                schedule: Schedule = next): Request {
  return {
    requestId, after,
    command: { kind: 'create', targets: [target], grouping: 'independent', action, schedule },
  };
}

function edit(requestId: string, after: number, id: string, revision: number,
              changes: { action?: Action; schedule?: Schedule }): Request {
  return { requestId, after, command: { kind: 'edit', id, revision, ...changes } };
}

function cancel(requestId: string, after: number, id: string, revision: number): Request {
  return { requestId, after, command: { kind: 'cancel', id, revision } };
}

function accepted(reply: Reply) {
  assert.ok(reply.ok, JSON.stringify(reply));
  return reply;
}

function refused(reply: Reply, reason: string) {
  assert.deepEqual(reply, { ok: false, reason });
}

function commit(book: OrderAuthority) {
  const day = book.clock.beginDay();
  assert.ok(day);
  assert.ok(book.settle(day, 'confirm'));
  return day;
}

// Confirm one day at a time even when all of the elapsed time arrived in one tick.
function through(book: OrderAuthority, n: number, duration = 500) {
  book.clock.advanceTo(ms(n * duration));
  while (book.clock.status.confirmed < n) commit(book);
}

test('J1-B O1 | pause at D3, edit, cancel, stale revisions and replay after reconnect', () => {
  const { book, clock, p, unit } = fixture();
  through(book, 3);
  assert.ok(clock.pause(ms(1500), 'direct'));
  const original = create('a', 3, unit, move('east'));
  const a = accepted(p.submit(original));
  const b = accepted(p.submit(create('b', 3, unit, move('south'))));
  assert.equal(a.due, 4);
  const correction = edit('c', 3, a.id, 1, { action: move('west') });
  const winner = accepted(p.submit(correction));
  const stop = cancel('d', 3, b.id, 1);
  const cancelled = accepted(p.submit(stop));
  assert.equal(cancelled.cancelled, true);
  assert.equal(winner.revision, 2);
  assert.equal(winner.id, a.id);
  assert.deepEqual(p.submit(original), a);
  assert.deepEqual(p.submit(correction), winner);
  assert.equal(book.journal().length, 4);
  refused(p.submit(edit('stale', 3, a.id, 1, { action: move('south') })), 'conflict');
  refused(p.submit(edit('revive', 3, b.id, 1, { action: move('east') })), 'terminal');
  clock.advanceTo(ms(91500));
  assert.equal(clock.beginDay(), null);
  assert.ok(p.orders().every(o => !o.outcomes.length));
  assert.ok(clock.resume(ms(91500)));
  clock.advanceTo(ms(92000));
  commit(book);
  const reconnected = book.connect('P');
  refused(p.submit(original), 'stale-session');
  assert.deepEqual(p.orders(), []);
  assert.deepEqual(reconnected.submit(stop), cancelled);
  assert.deepEqual(reconnected.submit(original), a);
  const [delivered, removed] = reconnected.orders();
  assert.deepEqual(delivered.action, move('west'));
  assert.equal(delivered.outcomes.length, 1);
  assert.deepEqual(delivered.outcomes[0], {
    key: JSON.stringify([a.id, ['unit']]), targets: ['unit'], revision: 2,
    day: 4, due: 4, result: 'applied',
  });
  assert.equal(removed.state, 'cancelled');
  assert.deepEqual(removed.outcomes, []);
});

test('J1-B O2 | preview D8 and D14, replace tax deadline by D7, reject closed dates', () => {
  const { book, p, unit, province } = fixture();
  through(book, 3);
  const m = create('move', 3, unit, move('east'), date(8));
  const t = create('rate', 3, province, tax(1000), date(8));
  assert.equal(accepted(p.preview(m)).due, 8);
  assert.equal(accepted(p.preview(t)).due, 14);
  assert.equal(book.journal().length, 0);
  assert.deepEqual(p.orders(), []);
  const movement = accepted(p.submit(m));
  const fiscal = accepted(p.submit(t));
  const revised = edit('earlier', 3, fiscal.id, 1, { action: tax(2000), schedule: date(7) });
  assert.equal(accepted(p.submit(revised)).due, 7);
  refused(p.submit(edit('past', 3, fiscal.id, 2, { schedule: date(2) })), 'date-closed');
  refused(p.submit(create('today', 3, unit, move('south'), date(3))), 'date-closed');
  through(book, 7);
  const before = p.orders().find(o => o.id === fiscal.id);
  assert.ok(before);
  assert.equal(before.outcomes[0].day, 7);
  assert.deepEqual(before.action, tax(2000));
  through(book, 14);
  assert.deepEqual(p.orders().find(o => o.id === fiscal.id), before);
  assert.deepEqual(p.orders().find(o => o.id === movement.id)?.outcomes.map(o => o.day), [8]);
  assert.deepEqual(p.submit(t), fiscal);
  assert.deepEqual(p.submit(revised), { ...fiscal, revision: 2, due: 7 });
});

test('J1-B O2 | use the actual weekly phase, including a D1 close', () => {
  const { book, p, province } = fixture(5, 6);
  assert.equal(accepted(p.submit(create('a', 0, province, tax(1000)))).due, 1);
  assert.equal(accepted(p.submit(create('b', 0, province, tax(1500), date(2)))).due, 8);
  through(book, 8);
  assert.deepEqual(p.orders().map(o => o.outcomes[0].day), [1, 8]);
});

for (const [firstTrue, due] of [[0, 7], [6, 7], [7, 14], [8, 14]]) {
  test('J1-B O3 | first visible 50 M at D' + firstTrue + ' fixes D' + due + ' exactly once', () => {
    const { book, p, province } = fixture();
    book.observe('P', firstTrue === 0 ? 50 : 49);
    const order = accepted(p.submit(create('limit', 0, province, tax(1300), threshold)));
    assert.equal(order.due, firstTrue === 0 ? 7 : null);
    for (let day = 1; day <= 21; day++) {
      book.observe('P', day === firstTrue || day === 17 ? 50 : 49);
      through(book, day);
      const current = p.orders()[0];
      assert.equal(current.due, day < firstTrue ? null : due);
      assert.equal(current.outcomes.length, day < due ? 0 : 1);
      if (day >= due) assert.equal(current.outcomes[0].day, due);
    }
  });
}

test('J1-B O3 | a value edit keeps a latched term, a schedule edit replaces it', () => {
  const { book, p, province } = fixture();
  book.observe('P', 50);
  const first = accepted(p.submit(create('a', 0, province, tax(1000), threshold)));
  book.observe('P', 49);
  through(book, 3);
  const second = accepted(p.submit(edit('b', 3, first.id, 1, { action: tax(2000) })));
  assert.equal(second.due, 7);
  const third = accepted(p.submit(edit('c', 3, first.id, 2, {
    schedule: { mode: 'when', indicator: 'treasury', comparison: '<=', value: 45, unit: 'M' },
  })));
  assert.equal(third.due, null);
  through(book, 7);
  assert.deepEqual(p.orders()[0].outcomes, []);
  book.observe('P', 45);
  through(book, 14);
  assert.equal(p.orders()[0].outcomes[0].revision, 3);
  assert.equal(p.orders()[0].outcomes[0].day, 14);
});

test('J1-B O4 | first concurrent edit wins, retry returns the original admission or conflict', () => {
  const { book, p, unit } = fixture();
  const id = accepted(p.submit(create('new', 0, unit, move('west')))).id;
  const left = edit('left', 0, id, 1, { action: move('south') });
  const right = edit('right', 0, id, 1, { action: move('north') });
  const won = accepted(p.submit(left));
  const lost = p.submit(right);
  refused(lost, 'conflict');
  const again = book.connect('P');
  through(book, 8);
  assert.deepEqual(again.submit({ command: left.command, after: 0, requestId: 'left' }), won);
  assert.deepEqual(again.submit(right), lost);
  refused(again.submit({ ...right, requestId: 'left' }), 'request-reused');
  assert.deepEqual(book.journal().map(e => e.sequence), [1, 2, 3]);
  const [order] = again.orders();
  assert.deepEqual(order.action, move('south'));
  assert.equal(order.revision, 2);
  assert.equal(order.outcomes.length, 1);
});

test('J1-B O4 | regrant to the same seat cannot revive an earlier mandate', () => {
  const { book, p, unit } = fixture();
  const old = accepted(p.submit(create('a', 0, unit, move('north'), date(3))));
  const other = accepted(p.submit(create('b', 0, unit, move('south'), date(3))));
  book.grant('move', unit.id, null);
  refused(p.submit(edit('edit', 0, old.id, 1, { action: move('west') })), 'unavailable');
  assert.ok(accepted(p.submit(cancel('cancel', 0, other.id, 1))).cancelled);
  const fresh = book.grant('move', unit.id, 'P');
  assert.notEqual(fresh.version, unit.version);
  refused(p.submit(create('stale', 0, unit, move('north'))), 'unavailable');
  accepted(p.submit(create('valid', 0, fresh, move('south'), date(3))));
  through(book, 3);
  assert.deepEqual(p.orders().flatMap(o => o.outcomes.map(r => r.result)), ['mandate-lost', 'applied']);
  book.grant('move', unit.id, 'P');
  through(book, 10);
  refused(p.submit(edit('again', 10, old.id, 1, { schedule: next })), 'terminal');
  assert.equal(p.orders()[0].outcomes.length, 1);
});

test('J1-B O4 | independently checked targets and an indivisible group at the same boundary', () => {
  const { book, p, province } = fixture();
  const south = book.grant('tax', 'south', 'P');
  for (const grouping of ['independent', 'together'] as const) {
    accepted(p.submit({ requestId: grouping, after: 0, command: {
      kind: 'create', targets: [province, south], grouping, action: tax(1000), schedule: next,
    } }));
  }
  through(book, 6);
  book.clock.advanceTo(ms(3500));
  const day = book.clock.beginDay();
  assert.ok(day);
  book.grant('tax', 'north', 'Q');
  assert.ok(book.settle(day, 'confirm'));
  const [separate, together] = p.orders();
  assert.deepEqual(separate.outcomes.map(r => [r.targets, r.result]), [
    [['north'], 'mandate-lost'], [['south'], 'applied'],
  ]);
  assert.deepEqual(together.outcomes.map(r => [r.targets, r.result]), [
    [['north', 'south'], 'mandate-lost'],
  ]);
});

test('J1-B O4 | funds restored before the deadline, after refusal, or action infeasible', () => {
  const { book, p, unit } = fixture();
  for (let n = 1; n <= 3; n++) {
    accepted(p.submit(create('req' + n, 0, unit, move('east'), date(n))));
  }
  book.setChecks('move', unit.id, false, true);
  through(book, 1);
  book.setChecks('move', unit.id, true, true);
  through(book, 2);
  book.setChecks('move', unit.id, true, false);
  through(book, 3);
  book.setChecks('move', unit.id, true, true);
  through(book, 14);
  assert.deepEqual(p.orders().map(o => o.outcomes.map(r => r.result)), [
    ['insufficient-funds'], ['applied'], ['infeasible'],
  ]);
});

test('J1-B O4 | outsider sees the same denial, receipts and view with or without a private order', () => {
  function transcript(withPrivateOrder: boolean) {
    const { book, p, q, unit } = fixture();
    const theirs = book.grant('move', 'q-unit', 'Q');
    const req = create('same', 0, unit, move('secret'));
    const id = accepted(p.preview(req)).id;
    if (withPrivateOrder) {
      accepted(p.submit(req));
      book.setChecks('move', unit.id, false, true);
    }
    const a = q.submit(cancel('a', 0, id, 1));
    const b = q.submit(edit('b', 0, id, 99, { action: move('other') }));
    refused(a, 'unavailable');
    refused(b, 'unavailable');
    const own = accepted(q.submit(create('same', 0, theirs, move('south'))));
    assert.notEqual(own.id, id);
    through(book, 1);
    if (withPrivateOrder) assert.equal(p.orders()[0].outcomes[0].result, 'insufficient-funds');
    const third = book.connect('R');
    const after = third.submit(cancel('probe', 1, id, 1));
    const back = book.connect('Q');
    assert.equal('journal' in back, false);
    return { a, b, own, after, views: back.orders(), other: third.orders() };
  }
  assert.deepEqual(transcript(true), transcript(false));
});

test('J1-B O5 | refuse combined, repeated, hidden or malformed instructions without admission', () => {
  const { book, p, unit } = fixture();
  const cmd = create('a', 0, unit, move('east')).command;
  for (const schedule of [
    { ...threshold, day: 2 }, { ...threshold, unit: 'USD' }, { ...threshold, comparison: 'eval' },
    { ...threshold, indicator: 'other-seat' }, { mode: 'next', repeat: true }, date(1.5),
  ]) {
    refused(p.submit({ requestId: 'mixed', after: 0, command: { ...cmd, schedule } }), 'invalid-request');
  }
  refused(p.submit({ requestId: 'd', after: 0, command: { ...cmd, targets: [unit, unit] } }), 'invalid-request');
  refused(p.submit({ requestId: 'e', after: 0, command: { ...cmd, author: 'Q' } }), 'invalid-request');
  refused(p.submit(create('bad', 0, unit, tax(10001))), 'invalid-request');
  refused(p.submit(create('hidden', 0, unit, move('south'), threshold)), 'indicator-unavailable');
  assert.deepEqual(p.orders(), []);
  assert.equal(book.journal().length, 1);
});

test('J1-B O5 | a waiting condition reserves nothing, loss of visibility or target is terminal', () => {
  const { book, p, unit, province } = fixture();
  book.observe('P', 49);
  accepted(p.submit(create('a', 0, unit, move('east'), threshold)));
  accepted(p.submit(create('b', 0, province, tax(1000), threshold)));
  accepted(p.submit(create('c', 0, unit, move('west'))));
  through(book, 14);
  assert.deepEqual(p.orders().map(o => o.outcomes.length), [0, 0, 1]);
  assert.equal(p.orders()[2].outcomes[0].result, 'applied');
  book.removeTarget('move', unit.id);
  through(book, 15);
  book.observe('P', null);
  through(book, 16);
  book.grant('move', unit.id, 'P');
  book.observe('P', 100);
  through(book, 28);
  assert.deepEqual(p.orders().map(o => o.outcomes.map(r => r.result)), [
    ['target-gone'], ['indicator-unavailable'], ['applied'],
  ]);
});

test('J1-B O5 | a frozen revision cannot be redirected, abort and lost acknowledgement are safe', () => {
  const { book, p, unit, clock } = fixture();
  const request = create('order', 0, unit, move('east'));
  const original = accepted(p.submit(request));
  clock.advanceTo(ms(500));
  const first = clock.beginDay();
  assert.ok(first);
  const late = edit('late', 0, original.id, 1, { schedule: date(2) });
  refused(p.submit(late), 'frozen');
  refused(p.submit(cancel('too-late', 1, original.id, 1)), 'frozen');
  assert.ok(book.settle(first, 'abort'));
  assert.equal(clock.status.confirmed, 0);
  assert.deepEqual(p.orders()[0].outcomes, []);
  refused(p.submit(cancel('still-frozen', 1, original.id, 1)), 'frozen');
  const retry = clock.beginDay();
  assert.ok(retry);
  assert.equal(book.settle(first, 'confirm'), false);
  assert.ok(book.settle(retry, 'confirm'));
  assert.equal(book.settle(retry, 'confirm'), false);
  assert.deepEqual(p.submit(request), original);
  refused(p.submit(late), 'frozen');
  refused(p.submit(create('delayed', 0, unit, move('west'))), 'frozen');
  through(book, 14);
  assert.deepEqual(p.orders()[0].outcomes.map(r => r.day), [1]);
});

test('J1-B | no retroactive admission into backlog or at a cap, retransmissions still acknowledged', () => {
  const { book, p, clock, unit } = fixture(5, 0, { kind: 'simulated', days: 4 });
  clock.advanceTo(ms(1500));
  assert.ok(clock.pause(ms(1500), 'direct'));
  refused(p.submit(create('stale', 0, unit, move('east'))), 'frozen');
  refused(p.submit(create('closed', 3, unit, move('east'), date(2))), 'date-closed');
  const req = create('new', 3, unit, move('south'));
  const ack = accepted(p.submit(req));
  assert.equal(ack.due, 4);
  assert.ok(clock.resume(ms(1500)));
  clock.advanceTo(ms(2000));
  refused(p.submit(create('cap', 4, unit, move('west'))), 'closed');
  through(book, 4);
  assert.equal(clock.status.phase, 'finished');
  assert.deepEqual(p.submit(req), ack);
  assert.deepEqual(p.orders()[0].outcomes.map(r => r.day), [4]);
});

test('J1-B | isolate caller data, prevent forged seats, enforce single-use request identities', () => {
  const { book, p, unit } = fixture();
  assert.throws(() => book.connect('absent'), RangeError);
  const cmd = create('client:1', 0, unit, move('east'));
  const ack = accepted(p.submit(cmd));
  unit.version++;
  ack.revision = 100;
  p.orders()[0].state = 'cancelled';
  book.journal()[0].author = 'Q';
  refused(p.submit(cmd), 'request-reused');
  through(book, 1);
  assert.equal(book.journal()[0].author, 'P');
  assert.equal(p.orders()[0].revision, 1);
  assert.equal(p.orders()[0].outcomes[0].result, 'applied');
});

test('J1-B | J1-A adopted pause, interruption, reconnect and exactly one outcome after retry', () => {
  const { book, clock, p, unit } = fixture();
  assert.ok(clock.startSlowdown(0n));
  assert.ok(clock.pause(ms(4000), 'adopted'));
  const cmd = create('one', 0, unit, move('east'));
  const ack = accepted(p.submit(cmd));
  assert.equal(clock.setSpeed(ms(5000), 'host', 2), false);
  assert.ok(clock.resume(ms(6000)));
  clock.advanceTo(ms(6250));
  const pending = clock.beginDay();
  assert.ok(pending);
  clock.interrupt(ms(6250));
  assert.equal(book.settle(pending, 'confirm'), false);
  const back = book.connect('P');
  assert.deepEqual(back.submit(cmd), ack);
  assert.ok(clock.resume(ms(9999)));
  commit(book);
  assert.equal(clock.status.activeNs, ms(4250));
  assert.deepEqual(back.orders()[0].outcomes.map(o => o.result), ['applied']);
});

test('J1-B O3/O5 | a late patch cannot rewrite an observation in a closed interval', () => {
  const { book, unit, clock, p } = fixture();
  book.observe('P', 49);
  const a = accepted(p.submit(create('initial', 0, unit, move('east'), threshold)));
  clock.advanceTo(ms(1500));
  assert.ok(clock.pause(ms(1500), 'direct'));
  refused(p.submit(edit('late', 3, a.id, 1, { action: move('west') })), 'frozen');
  assert.ok(clock.resume(ms(1500)));
  commit(book);
  book.observe('P', 50);
  commit(book);
  book.observe('P', 49);
  commit(book);
  const [order] = p.orders();
  assert.deepEqual(order.action, move('east'));
  assert.equal(order.outcomes[0].day, 3);
  assert.equal(order.outcomes[0].revision, 1);
});

function closedDayRefusal(speed: Speed, duration: number, retry: boolean) {
  const { book, clock, p, province } = fixture(speed);
  book.observe('P', 50);
  const request = create('rate', 0, province, tax(1000), threshold);
  const first = accepted(p.submit(request));
  assert.equal(first.due, 7);
  const now = ms(duration);
  clock.advanceTo(now);
  assert.ok(clock.pause(now, 'direct'));
  assert.equal(clock.status.due, 1);
  assert.equal(clock.status.confirmed, 0);
  const change = edit('change', 1, first.id, 1, { schedule: date(7) });
  const ack = accepted(p.submit(change));
  assert.equal(ack.due, 7);
  assert.ok(clock.resume(now));
  if (retry) {
    const attempt = clock.beginDay();
    assert.ok(attempt);
    book.observe('P', null);
    clock.interrupt(now);
    const back = book.connect('P');
    assert.deepEqual(back.submit(change), ack);
    assert.ok(clock.resume(now));
    const second = clock.beginDay();
    assert.ok(second);
    assert.equal(book.settle(attempt, 'confirm'), false);
    assert.ok(book.settle(second, 'abort'));
    assert.deepEqual(back.orders()[0].outcomes, []);
  }
  const d1 = clock.beginDay();
  assert.ok(d1);
  book.observe('P', null);
  assert.ok(book.settle(d1, 'confirm'));
  assert.equal(book.settle(d1, 'confirm'), false);
  const seat = retry ? book.connect('P') : p;
  const [terminal] = seat.orders();
  clock.advanceTo(ms(duration * 2));
  const d2 = clock.beginDay();
  assert.ok(d2);
  book.observe('P', 50);
  assert.ok(book.settle(d2, 'confirm'));
  through(book, 7, duration);
  const atSeven = seat.orders();
  through(book, 14, duration);
  assert.deepEqual(seat.orders()[0].outcomes, [{
    key: JSON.stringify([first.id, ['north']]), targets: ['north'], revision: 1,
    day: 1, due: 7, result: 'indicator-unavailable',
  }]);
  assert.equal(terminal.state, 'complete');
  assert.deepEqual(atSeven, [terminal]);
  assert.deepEqual(seat.submit(request), first);
  assert.deepEqual(seat.submit(change), ack);
  assert.deepEqual(seat.orders(), [terminal]);
  assert.equal(book.journal().length, 2);
  return { journal: book.journal(), terminal };
}

test('J1-B O3/O5 | rescheduling a latched D7 order cannot conceal lost visibility on closed D1', () => {
  const reference = closedDayRefusal(1, 8000, false);
  for (const [speed, duration] of [[1, 8000], [2, 4000], [3, 2000], [4, 1000], [5, 500]] as const) {
    assert.deepEqual(closedDayRefusal(speed, duration, false), reference);
    assert.deepEqual(closedDayRefusal(speed, duration, true), reference);
  }
});

for (const change of ['value', 'reschedule', 'cancel'] as const) {
  test('J1-B O1/O5 | paused ' + change + ' preserves closed checks and affects only open days', () => {
    for (const loss of ['indicator-unavailable', 'target-gone', null] as const) {
      const { book, clock, p, province } = fixture();
      book.observe('P', 50);
      const first = accepted(p.submit(create('original', 0, province, tax(1000), threshold)));
      assert.ok(clock.pause(ms(1000), 'direct')); // D1 and D2 closed, neither confirmed.
      const request = change === 'cancel' ? cancel('patch', 2, first.id, 1)
        : edit('patch', 2, first.id, 1, change === 'value' ? { action: tax(2000) } : { schedule: date(14) });
      const preview = accepted(p.preview(request));
      assert.equal(p.orders()[0].revision, 1);
      assert.deepEqual(p.submit(request), preview);
      assert.ok(clock.resume(ms(1000)));
      commit(book);
      const d2 = clock.beginDay();
      assert.ok(d2);
      if (loss === 'indicator-unavailable') book.observe('P', null);
      if (loss === 'target-gone') book.removeTarget('tax', province.id);
      assert.ok(book.settle(d2, 'confirm'));
      if (loss === 'target-gone') book.grant('tax', province.id, 'P');
      book.observe('P', change === 'reschedule' ? null : 49);
      through(book, 14);
      const [order] = p.orders();
      if (loss) {
        assert.equal(order.state, 'complete');
        assert.deepEqual(order.outcomes.map(r => [r.day, r.due, r.revision, r.result]), [[2, 7, 1, loss]]);
      } else if (change === 'cancel') {
        assert.equal(order.state, 'cancelled');
        assert.deepEqual(order.outcomes, []);
      } else {
        assert.deepEqual(order.action, tax(change === 'value' ? 2000 : 1000));
        assert.deepEqual(order.outcomes.map(r => [r.day, r.revision, r.result]),
          [[change === 'value' ? 7 : 14, 2, 'applied']]);
      }
    }
  });
}

test('J1-B O3/O5 | successive closed intervals use the condition in force for each day', () => {
  const { book, clock, p, province } = fixture();
  book.observe('P', 50);
  const first = accepted(p.submit(create('rate', 0, province, tax(1000), date(7))));
  clock.advanceTo(ms(500));
  accepted(p.submit(edit('add', 1, first.id, 1, { schedule: threshold })));
  clock.advanceTo(ms(1500));
  accepted(p.submit(edit('remove', 3, first.id, 2, { schedule: date(14) })));
  accepted(p.submit(edit('rate2', 3, first.id, 3, { action: tax(1500) })));
  book.observe('P', null);
  commit(book); // D1 had no condition.
  assert.deepEqual(p.orders()[0].outcomes, []);
  book.observe('P', 50);
  commit(book);
  book.observe('P', null);
  commit(book); // D3 still used the condition from revision 2.
  book.observe('P', 50);
  through(book, 14);
  assert.deepEqual(p.orders()[0].outcomes.map(r => [r.day, r.due, r.revision, r.result]),
    [[3, 7, 2, 'indicator-unavailable']]);
});

test('J1-B O4/O5 | a closed target loss carries across revisions only for the affected group', () => {
  const { book, clock, p, province } = fixture();
  const south = book.grant('tax', 'south', 'P');
  const originals = (['independent', 'together'] as const).map(grouping => accepted(p.submit({
    requestId: grouping, after: 0, command: {
      kind: 'create', targets: [province, south], grouping, action: tax(1000), schedule: date(7),
    },
  })));
  clock.advanceTo(ms(1000));
  for (const original of originals) {
    accepted(p.submit(edit(original.id, 2, original.id, 1, { schedule: date(14) })));
  }
  book.removeTarget('tax', 'north');
  commit(book);
  book.grant('tax', 'north', 'P');
  through(book, 14);
  assert.deepEqual(p.orders().map(o => o.outcomes.map(r => [r.targets, r.day, r.revision, r.result])), [
    [[['north'], 1, 1, 'target-gone'], [['south'], 14, 2, 'applied']],
    [[['north', 'south'], 1, 1, 'target-gone']],
  ]);
});

test('J1-B O3 | provisional threshold on an aborted day cannot arm an order', () => {
  const { book, clock, p, province } = fixture();
  book.observe('P', 49);
  accepted(p.submit(create('waiting', 0, province, tax(2000), threshold)));
  through(book, 5);
  clock.advanceTo(ms(3000));
  const pending = clock.beginDay();
  assert.ok(pending);
  book.observe('P', 50);
  assert.ok(book.settle(pending, 'abort'));
  assert.equal(p.orders()[0].due, null);
  book.observe('P', 49);
  through(book, 7);
  assert.deepEqual(p.orders()[0].outcomes, []);
  book.observe('P', 50);
  through(book, 8);
  assert.equal(p.orders()[0].due, 14);
  book.observe('P', null);
  through(book, 9);
  book.observe('P', 50);
  through(book, 14);
  assert.deepEqual(p.orders()[0].outcomes.map(r => r.result), ['indicator-unavailable']);
});

test('J1-B O4 | late first attempt and lost refusal keep the original result across weeks', () => {
  const { book, p, province } = fixture();
  const req = create('rate', 0, province, tax(2500));
  const ack = accepted(p.submit(req));
  book.setChecks('tax', province.id, false, true);
  through(book, 7);
  const [first] = p.orders();
  assert.equal(first.outcomes[0].result, 'insufficient-funds');
  const late = cancel('cancel', 7, ack.id, 1);
  refused(p.submit(late), 'terminal');
  book.setChecks('tax', province.id, true, true);
  through(book, 21);
  const reconnect = book.connect('P');
  assert.deepEqual(reconnect.submit(req), ack);
  refused(reconnect.submit(late), 'terminal');
  assert.deepEqual(reconnect.orders(), [first]);
  assert.equal(book.journal().length, 2);
});

for (const ending of ['abort', 'interrupt'] as const) {
  test('J1-B O3/O4 | discard provisional balances, mandates and checks on ' + ending, () => {
    const { book, clock, p, province, unit } = fixture();
    book.observe('P', 49);
    accepted(p.submit(create('original', 0, unit, move('east'))));
    clock.advanceTo(ms(500));
    const day = clock.beginDay();
    assert.ok(day);
    book.observe('P', 50);
    book.setChecks('move', unit.id, false, false);
    book.grant('move', unit.id, 'Q');
    if (ending === 'abort') {
      assert.ok(book.settle(day, 'abort'));
    } else {
      clock.interrupt(ms(500));
      assert.ok(clock.resume(ms(1000)));
    }
    assert.equal(book.settle(day, 'confirm'), false);
    const fresh = create('conditional', 1, province, tax(1400), threshold);
    assert.equal(accepted(p.preview(fresh)).due, null);
    assert.equal(accepted(p.submit(fresh)).due, null);
    commit(book);
    const [original, waiting] = p.orders();
    assert.equal(original.outcomes[0].result, 'applied');
    assert.equal(waiting.due, null);
    clock.advanceTo(ms(1500));
    const nextDay = clock.beginDay();
    assert.ok(nextDay);
    book.observe('P', 50);
    assert.ok(book.settle(nextDay, 'confirm'));
    assert.equal(p.orders()[1].due, 7);
  });
}

test('J1-B | same ordered journal and daily receipts at all five J1-A speeds', () => {
  function run(speed: Speed, duration: number) {
    const { book, p, province, unit } = fixture(speed);
    book.observe('P', 49);
    accepted(p.submit(create('fiscal', 0, province, tax(1200), threshold)));
    accepted(p.submit(create('move', 0, unit, move('south'), date(8))));
    const days = [];
    for (let n = 1; n <= 14; n++) {
      book.observe('P', n === 6 ? 50 : 49);
      through(book, n, duration);
      const state = { version: 1, day: n, date: book.clock.status.date, orders: p.orders() };
      days.push({ state, sha256: createHash('sha256').update(JSON.stringify(state)).digest('hex') });
    }
    return { journal: book.journal(), days };
  }
  const reference = run(1, 8000);
  for (const [speed, duration] of [[2, 4000], [3, 2000], [4, 1000], [5, 500]] as const) {
    const result = run(speed, duration);
    assert.deepEqual(result.journal, reference.journal);
    assert.deepEqual(result.days, reference.days);
  }
});
