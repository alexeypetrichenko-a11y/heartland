import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CampaignClock, DAY } from './campaignClock.ts';
import type { CalendarDay, Limit, Speed } from './campaignClock.ts';

const scenarios = [[1, 8000], [2, 4000], [3, 2000], [4, 1000], [5, 500]] as const;
const ms = (value: number) => BigInt(value) * 1_000_000n;
const active = (value: number): Limit => ({ kind: 'active', nanoseconds: ms(value) });
const simulated = (days: number): Limit => ({ kind: 'simulated', days });
const clock = (speed: Speed, limit?: Limit) =>
  new CampaignClock({ firstDay: '2028-01-01', speed, limit });

function drain(c: CampaignClock) {
  const days: CalendarDay[] = [];
  for (let day = c.beginDay(); day; day = c.beginDay()) {
    assert.equal(c.settle(day, 'confirm'), true);
    days.push(day);
  }
  return days;
}

function begin(c: CampaignClock, expected: number) {
  const day = c.beginDay();
  assert.ok(day);
  assert.equal(day.number, expected);
  assert.equal(c.beginDay(), null);
  return day;
}

// Independent oracle for the leap quarter. No Date or clock code.
const quarter: CalendarDay[] = [];
for (const [month, length] of [[1, 31], [2, 29], [3, 31]]) {
  for (let d = 1; d <= length; d++) {
    const number = quarter.length + 1;
    quarter.push({
      number, date: '2028-0' + month + '-' + String(d).padStart(2, '0'),
      weekEnd: number % 7 === 0, monthEnd: d === length,
    });
  }
}

for (const [speed, duration] of scenarios) {
  test('J1-A H1 V' + speed + ' | 91 days, 13 weeks, 3 months in both schedules', () => {
    for (const pulses of [[ms(13)], [1n, ms(2139), 770301n, ms(19111), ms(3), ms(789)]]) {
      const c = clock(speed);
      const end = ms(91 * duration);
      const days: CalendarDay[] = [];
      let at = 0n;
      let pulse = 0;
      assert.equal(c.status.date, '2027-12-31');
      while (at < end) {
        at += pulses[pulse++ % pulses.length];
        if (at > end) at = end;
        c.advanceTo(at);
        days.push(...drain(c));
        assert.equal(days.length, Number(at / ms(duration)));
      }
      assert.deepEqual(days, quarter);
      assert.equal(days.filter(d => d.weekEnd).length, 13);
      assert.deepEqual(days.filter(d => d.monthEnd).map(d => d.number), [31, 60, 91]);
      assert.equal(c.status.activeNs, end);
      assert.equal(c.status.fraction, 0n);
      assert.equal(c.status.backlog, 0);
      assert.equal(c.status.next?.date, '2028-04-01');
      assert.equal(c.status.nextDueInNs, ms(duration));
    }
  });
}

test('J1-A H1 | scenario origin, week phase, century rules and year boundary', () => {
  for (const [firstDay, expected] of [
    ['2000-02-28', '2000-02-29'], ['2100-02-28', '2100-03-01'], ['2028-12-31', '2029-01-01'],
  ]) {
    const c = new CampaignClock({ firstDay, speed: 4, weekPhase: 6 });
    c.advanceTo(ms(8000));
    const days = drain(c);
    assert.deepEqual(days.filter(d => d.weekEnd).map(d => d.number), [1, 8]);
    assert.equal(days[0].monthEnd, firstDay !== '2000-02-28');
    assert.equal(days[1].date, expected);
  }
});

test('J1-A H2 | pause for 90 s, restore at another origin, exact sub-ms carry', () => {
  for (const split of [false, true]) {
    const c = clock(1);
    if (split) c.advanceTo(999999n);
    assert.equal(c.pause(ms(2000), 'direct'), true);
    c.advanceTo(ms(92000));
    assert.equal(c.status.fraction, ms(2000));
    assert.equal(c.status.activeNs, ms(2000));
    const restore = c.checkpoint();
    const r = restore(0n);
    assert.equal(r.resume(0n), true);
    assert.equal(r.setSpeed(0n, 'host', 5), true);
    if (split) for (let at = 1n; at < ms(374); at += 333333n) r.advanceTo(at);
    r.advanceTo(ms(374));
    assert.equal(r.status.fraction, ms(7984));
    assert.equal(r.status.nextDueInNs, ms(1));
    if (split) r.advanceTo(ms(375) - 1n);
    assert.equal(r.beginDay(), null);
    r.advanceTo(ms(375));
    assert.equal(r.status.activeNs, ms(2375));
    assert.equal(r.status.fraction, 0n);
    assert.deepEqual(drain(r), quarter.slice(0, 1));
  }
});

test('J1-A H2 | preserve fractional units across speed, interruption and restoration', () => {
  const c = clock(1);
  assert.equal(c.setSpeed(1n, 'host', 5), true);
  c.interrupt(ms(500));
  c.advanceTo(ms(100000));
  assert.equal(c.status.fraction, DAY - 15n);
  assert.equal(c.status.activeNs, ms(500));
  assert.equal(c.status.phase, 'interrupted');
  assert.equal(c.beginDay(), null);
  const r = c.checkpoint()(10n);
  assert.equal(r.resume(15n), true);
  r.advanceTo(16n);
  assert.equal(r.status.fraction, 1n);
  assert.deepEqual(drain(r), quarter.slice(0, 1));
});

test('J1-A H3 | failed D7 keeps D6 and all credit, one settlement on retry', () => {
  const c = clock(5);
  c.advanceTo(ms(3750));
  assert.equal(c.status.due, 7);
  assert.equal(c.status.backlog, 7);
  assert.equal(c.status.nextDueInNs, 0n);
  for (let i = 1; i <= 6; i++) assert.ok(c.settle(begin(c, i), 'confirm'));
  const failed = begin(c, 7);
  assert.ok(c.settle(failed, 'abort'));
  assert.equal(c.status.confirmed, 6);
  assert.equal(c.status.date, '2028-01-06');
  assert.equal(c.status.backlog, 1);
  assert.equal(c.status.fraction, DAY / 2n);
  const retry = begin(c, 7);
  assert.equal(c.settle(failed, 'confirm'), false);
  assert.equal(retry.weekEnd, true);
  assert.ok(c.settle(retry, 'confirm'));
  assert.equal(c.settle(retry, 'confirm'), false);
  assert.equal(c.status.nextDueInNs, ms(250));
  c.advanceTo(ms(4000) - 1n);
  assert.equal(c.beginDay(), null);
  c.advanceTo(ms(4000));
  assert.deepEqual(drain(c), quarter.slice(7, 8));
});

test('J1-A H4 AST-01 | adoption freezes the counter inside D7, commit or abort', () => {
  for (const outcome of ['confirm', 'abort'] as const) {
    const c = clock(5, active(9000));
    c.advanceTo(ms(4250));
    for (let i = 1; i <= 6; i++) assert.ok(c.settle(begin(c, i), 'confirm'));
    const closing = begin(c, 7);
    assert.ok(c.startSlowdown(ms(4250)));
    assert.ok(c.pause(ms(6250), 'adopted'));
    assert.equal(c.status.phase, 'paused');
    assert.equal(c.status.computing, true);
    assert.equal(c.status.activeNs, ms(6250));
    assert.equal(c.status.due, 8);
    assert.equal(c.status.fraction, 3n * DAY / 4n);
    const frozen = c.status;
    c.advanceTo(ms(50000));
    assert.deepEqual(c.status, frozen);
    assert.equal(c.resume(ms(50000)), false);
    assert.ok(c.settle(closing, outcome));
    assert.equal(c.status.confirmed, outcome === 'confirm' ? 7 : 6);
    assert.equal(c.status.backlog, outcome === 'confirm' ? 1 : 2);
    assert.equal(c.beginDay(), null);
    assert.ok(c.resume(ms(60000)));
    assert.deepEqual(drain(c), quarter.slice(outcome === 'confirm' ? 7 : 6, 8));
    c.advanceTo(ms(60125));
    assert.deepEqual(drain(c), quarter.slice(8, 9));
    assert.equal(c.status.activeNs, ms(6375));
  }
});

test('J1-A H4 | first delayed day triggers a stop, no second day before resume', () => {
  const c = clock(5);
  c.advanceTo(ms(3750));
  const first = begin(c, 1);
  assert.ok(c.settle(first, 'confirm'));
  assert.ok(c.pause(ms(3750), 'direct'));
  c.advanceTo(ms(99000));
  assert.equal(c.status.confirmed, 1);
  assert.equal(c.status.backlog, 6);
  assert.equal(c.status.fraction, DAY / 2n);
  assert.equal(c.beginDay(), null);
  assert.ok(c.resume(ms(99000)));
  assert.deepEqual(drain(c), quarter.slice(1, 7));
});

test('J1-A-R01 | adopted pause protects V5 until resume, live and restored', () => {
  const c = clock(5);
  assert.ok(c.startSlowdown(0n));
  assert.equal(c.status.effectiveSpeed, 1);
  assert.ok(c.pause(ms(4000), 'adopted'));
  const paused = c.status;
  assert.equal(paused.selectedSpeed, 5);
  assert.equal(paused.activeNs, ms(4000));
  assert.equal(paused.fraction, DAY / 2n);
  const restore = c.checkpoint();

  for (const [session, at] of [[c, ms(4000)], [restore(0n), 0n]] as const) {
    assert.equal(session.setSpeed(at + ms(1000), 'host', 2), false);
    assert.deepEqual(session.status, paused);
    const restart = at + ms(21000);
    assert.ok(session.resume(restart));
    assert.equal(session.status.effectiveSpeed, 5);
    assert.equal(session.status.nextDueInNs, ms(250));
    session.advanceTo(restart + ms(250) - 1n);
    assert.equal(session.beginDay(), null);
    session.advanceTo(restart + ms(250));
    assert.deepEqual(drain(session), quarter.slice(0, 1));
    assert.equal(session.status.activeNs, ms(4250));
    assert.equal(session.status.fraction, 0n);
    assert.ok(session.setSpeed(restart + ms(250), 'host', 2));
  }
});

test('J1-A-R01 | interruption preserves adopted pause, backlog and fraction', () => {
  const c = clock(5);
  assert.ok(c.startSlowdown(ms(1000)));
  const pending = begin(c, 1);
  assert.ok(c.pause(ms(5000), 'adopted'));
  assert.equal(c.resume(ms(6000)), false);
  assert.equal(c.setSpeed(ms(6000), 'host', 3), false);
  assert.ok(c.settle(pending, 'confirm'));
  c.interrupt(ms(7000));
  const r = c.checkpoint()(0n);
  assert.equal(r.setSpeed(ms(100), 'host', 1), false);
  assert.equal(r.status.backlog, 1);
  assert.equal(r.status.fraction, DAY / 2n);
  assert.equal(r.beginDay(), null);
  assert.ok(r.resume(ms(200)));
  assert.equal(r.status.effectiveSpeed, 5);
  assert.deepEqual(drain(r), quarter.slice(1, 2));
  assert.equal(r.status.nextDueInNs, ms(250));
});

test('J1-A-R01 | direct pause still lets the host choose a speed before resume', () => {
  const c = clock(5);
  assert.ok(c.pause(ms(250), 'direct'));
  assert.equal(c.setSpeed(ms(500), 'guest', 2), false);
  assert.ok(c.setSpeed(ms(500), 'host', 2));
  assert.ok(c.resume(ms(1000)));
  assert.equal(c.status.effectiveSpeed, 2);
  assert.equal(c.status.nextDueInNs, ms(2000));
});

function checkEnd(c: CampaignClock, day: number, fraction: bigint, reason: Limit['kind'] = 'active') {
  const end = c.status;
  assert.equal(end.phase, 'finished');
  assert.equal(end.due, day);
  assert.equal(end.confirmed, day);
  assert.equal(end.backlog, 0);
  assert.equal(end.fraction, fraction);
  assert.equal(end.next, null);
  assert.equal(end.effectiveSpeed, null);
  assert.equal(end.slowdownRemainingNs, 0n);
  assert.deepEqual(end.verdict, { reason, day });
  assert.equal(c.resume(ms(1000000)), false);
  assert.equal(c.startSlowdown(ms(1000000)), false);
  assert.equal(c.setSpeed(ms(1000000), 'host', 5), false);
  assert.equal(c.beginDay(), null);
  assert.equal(c.status.verdict, end.verdict);
  assert.deepEqual(c.status, end);
}

test('J1-A H5-a | unlimited D31, simulated caps D30 and D56 at all speeds', () => {
  for (const [speed, duration] of scenarios) {
    const free = clock(speed);
    free.advanceTo(ms(30 * duration));
    assert.deepEqual(drain(free), quarter.slice(0, 30));
    assert.equal(free.status.verdict, null);
    free.advanceTo(ms(31 * duration));
    assert.deepEqual(drain(free), quarter.slice(30, 31));
    assert.equal(free.status.verdict, null);
    for (const limit of [30, 56]) {
      const c = clock(speed, simulated(limit));
      c.advanceTo(ms(60 * duration));
      assert.equal(c.status.activeNs, ms(limit * duration));
      assert.equal(c.status.verdict, null);
      const days = drain(c);
      assert.deepEqual(days, quarter.slice(0, limit));
      assert.equal(days.filter(d => d.weekEnd).length, limit === 30 ? 4 : 8);
      checkEnd(c, limit, 0n, 'simulated');
    }
  }
});

for (const [variant, speed, d3, last, fraction, weeks] of [
  ['b', 1, 24000, 3, DAY / 2n, 0], ['c', 5, 1500, 56, 0n, 8],
] as const) {
  test('J1-A H5-' + variant + ' | common D3 before verdict, cap at 28 active seconds', () => {
    const c = clock(speed, active(28000));
    c.advanceTo(ms(d3));
    assert.deepEqual(drain(c), quarter.slice(0, 3));
    assert.equal(c.status.verdict, null);
    assert.equal(c.status.date, '2028-01-03');
    c.advanceTo(ms(28000));
    const days = drain(c);
    assert.deepEqual(days, quarter.slice(3, last));
    assert.equal(days.filter(d => d.weekEnd).length, weeks);
    assert.equal(c.status.activeNs, ms(28000));
    checkEnd(c, last, fraction);
  });
}

test('J1-A H5-d | V2, D6 at 24 s, slowdown until 28 s leaves half a day', () => {
  const c = clock(2, active(28000));
  c.advanceTo(ms(24000));
  assert.deepEqual(drain(c), quarter.slice(0, 6));
  assert.ok(c.startSlowdown(ms(24000)));
  assert.equal(c.status.effectiveSpeed, 1);
  assert.equal(c.status.nextDueInNs, null);
  c.advanceTo(ms(28000));
  assert.equal(c.status.activeNs, ms(28000));
  checkEnd(c, 6, DAY / 2n);
});

test('J1-A H5-e | late D6 alert, power loss on either side of the final D7 commit', () => {
  const c = clock(2, active(28000));
  c.advanceTo(ms(24000));
  for (let i = 1; i <= 5; i++) assert.ok(c.settle(begin(c, i), 'confirm'));
  const delayed = begin(c, 6);
  c.advanceTo(ms(30000));
  assert.equal(c.status.phase, 'finalizing');
  assert.ok(c.settle(delayed, 'confirm'));
  assert.equal(c.startSlowdown(ms(30000)), false);
  assert.equal(c.pause(ms(30000), 'direct'), false);
  assert.equal(c.status.confirmed, 6);
  assert.equal(c.status.due, 7);
  assert.equal(c.status.verdict, null);
  c.interrupt(ms(30000));
  assert.equal(c.beginDay(), null);
  const recovered = c.checkpoint()(0n);
  assert.equal(recovered.resume(0n), false);
  assert.equal(recovered.setSpeed(0n, 'host', 5), false);
  const provisional = begin(recovered, 7);
  recovered.interrupt(1n);
  assert.equal(recovered.settle(provisional, 'confirm'), false);
  const before = recovered.checkpoint()(0n);
  before.advanceTo(ms(50000));
  assert.equal(before.status.activeNs, ms(28000));
  assert.equal(before.status.backlog, 1);
  assert.deepEqual(drain(before), quarter.slice(6, 7));
  const verdict = before.status.verdict;
  checkEnd(before, 7, 0n);
  before.interrupt(ms(1000000));
  const after = before.checkpoint()(0n);
  assert.equal(after.status.verdict, verdict);
  assert.deepEqual(drain(after), []);
  checkEnd(after, 7, 0n);
});

test('J1-A H5-f | cap wins the exact tie with slowdown expiry at 28 s', () => {
  const c = clock(5, active(28000));
  assert.ok(c.startSlowdown(ms(8000)));
  c.advanceTo(ms(28000) - 1n);
  assert.equal(c.status.effectiveSpeed, 1);
  assert.equal(c.status.slowdownRemainingNs, 1n);
  assert.equal(c.pause(ms(28000), 'adopted'), false);
  assert.equal(c.status.phase, 'finalizing');
  assert.equal(c.status.activeNs, ms(28000));
  const days = drain(c);
  assert.deepEqual(days, quarter.slice(0, 18));
  assert.equal(days.filter(d => d.weekEnd).length, 2);
  checkEnd(c, 18, DAY / 2n);
});

test('J1-A H5 | host and guest, timeout, split a tick across refusal, restart', () => {
  const c = clock(5);
  assert.equal(c.setSpeed(0n, 'guest', 1), false);
  assert.equal(c.status.selectedSpeed, 5);
  assert.ok(c.startSlowdown(0n));
  assert.equal(c.startSlowdown(ms(2000)), false);
  assert.equal(c.setSpeed(ms(4000), 'host', 4), false);
  const restore = c.checkpoint();
  c.advanceTo(ms(19999));
  assert.equal(c.status.slowdownRemainingNs, ms(1));
  assert.deepEqual(drain(c), quarter.slice(0, 2));
  assert.equal(c.status.nextDueInNs, ms(251));
  assert.equal(c.pause(ms(20000), 'adopted'), false);
  assert.equal(c.status.effectiveSpeed, 5);
  assert.equal(c.status.fraction, DAY / 2n);
  c.advanceTo(ms(20250));
  const single = clock(5);
  assert.ok(single.startSlowdown(0n));
  single.advanceTo(ms(20250));
  assert.deepEqual(drain(single), quarter.slice(0, 3));
  assert.deepEqual(drain(c), quarter.slice(2, 3));
  assert.deepEqual(single.status, c.status);
  const r = restore(0n);
  assert.equal(r.status.phase, 'paused');
  assert.equal(r.status.slowdownRemainingNs, 0n);
  assert.equal(r.status.fraction, DAY / 2n);
  assert.ok(r.resume(ms(90000)));
  assert.equal(r.status.effectiveSpeed, 5);
  assert.equal(r.pause(ms(90000), 'adopted'), false);
});

test('J1-A H5 | real cap includes exact day boundary, preserves fraction on recovery', () => {
  for (const [limit, due] of [[599900, 149], [600000, 150], [600100, 150]]) {
    const c = clock(2, active(limit));
    c.advanceTo(ms(610000));
    const r = c.checkpoint()(0n);
    assert.equal(r.status.activeNs, ms(limit));
    assert.equal(drain(r).length, due);
    checkEnd(r, due, ms(limit % 4000) * 2n);
  }
  const short = clock(1, active(1));
  short.advanceTo(ms(2));
  checkEnd(short, 0, ms(1));
});

test('J1-A | invalid dates, phases, limits and non-monotone time fail without progress', () => {
  assert.throws(() => new CampaignClock({ firstDay: '2027-02-29', speed: 1 }), RangeError);
  assert.throws(() => new CampaignClock({ firstDay: '2028-01-01', speed: 1, weekPhase: 7 }), RangeError);
  assert.throws(() => clock(1, active(0)), RangeError);
  assert.throws(() => clock(1, simulated(1.5)), RangeError);
  const c = clock(2);
  c.advanceTo(15n);
  const before = c.status;
  assert.throws(() => c.advanceTo(14n), RangeError);
  assert.throws(() => c.advanceTo(10n ** 25n), RangeError);
  assert.deepEqual(c.status, before);
});

test('J1-A H5 | simulated D1 cap after a speed change between integral day units', () => {
  const c = clock(1, simulated(1));
  assert.ok(c.setSpeed(1n, 'host', 5));
  c.advanceTo(ms(500));
  assert.equal(c.status.nextDueInNs, 1n);
  assert.equal(c.beginDay(), null);
  c.advanceTo(ms(700));
  assert.equal(c.status.activeNs, ms(500) + 1n);
  assert.deepEqual(drain(c), quarter.slice(0, 1));
  checkEnd(c, 1, 0n, 'simulated');
});

test('J1-A | isolated calendar cost for 52 weeks at V5, excluding engines', t => {
  for (let run = 0; run <= 3; run++) {
    const c = clock(5);
    const start = process.hrtime.bigint();
    let weeks = 0;
    for (let n = 1; n <= 364; n++) {
      c.advanceTo(ms(n * 500));
      const day = c.beginDay();
      if (!day || !c.settle(day, 'confirm')) throw new Error('Unconfirmed D' + n);
      if (day.weekEnd) weeks++;
    }
    const elapsed = process.hrtime.bigint() - start;
    assert.equal(weeks, 52);
    assert.equal(c.status.confirmed, 364);
    if (run > 0) t.diagnostic('J1-A calendar 364 days run ' + run + ' ns ' + elapsed);
  }
});
