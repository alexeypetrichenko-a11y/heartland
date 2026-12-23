import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DAY } from './campaignClock.ts';
import type { Speed } from './campaignClock.ts';
import { digest, MemoryBranchStore } from './d1Storage.ts';
import { canonical, D2Resume, recoveryKey } from './d2Resume.ts';
import { R1Bench } from './r1Settlement.ts';

const speeds = [1, 2, 3, 4, 5] as const;
const cuts = ['pause', 'cancel', 'edit', 'refusal', 'half', 'threshold', 'before-D7',
  'after-D7', 'lost-ack', 'backlog'] as const;
type Cut = typeof cuts[number];
type Point = ReturnType<D2Resume['point']>;
type Store = MemoryBranchStore;
const hash = (value: unknown) => digest(canonical(value));
const offline = 91n * 86_400_000_000_000n;

function exercise(speed: Speed, cut?: Cut) {
  let store: Store = new MemoryBranchStore();
  let run = D2Resume.create(store, speed);
  const duration = DAY >> BigInt(speed - 1);
  const daily: Point[] = [run.point()];
  const interrupted: Point[] = [];
  function checkpoint(at: Cut) {
    if (at !== cut) return;
    const before = run.point();
    interrupted.push(before);
    if (at === 'lost-ack') {
      store.failNext('lost-ack');
      assert.throws(() => run.checkpoint(), /acknowledgement lost/);
    } else run.checkpoint();
    const generation = run.generation;
    store = store.restart();
    run = D2Resume.recover(store, generation + 1);
    assert.equal(run.generation, generation + 1);
    const stopped = { ...before, timing: { ...before.timing,
      phase: 'paused', effectiveSpeed: null, nextDueInNs: before.timing.backlog ? '0' : null } };
    assert.deepEqual(run.point(), stopped);
    assert.throws(() => run.confirm(run.time.confirmed + 1), /not due or paused/);
    run.elapse(offline);
    assert.deepEqual(run.point(), stopped);
    for (const entry of before.state.journal) {
      assert.deepEqual(run.submit(generation, entry.request), { ok: false, reason: 'stale-session' });
      assert.deepEqual(run.submit(run.generation, entry.request), entry.reply);
    }
    assert.deepEqual(run.point(), stopped);
    if (before.timing.phase === 'running') run.resume();
    assert.deepEqual(run.point(), before);
    assert.equal(hash(run.point()), hash(before));
  }
  for (let n = 1; n <= 14; n++) {
    if (n === 2) {
      run.elapse(duration / 4n);
      run.pause();
      checkpoint('pause');
      run.elapse(900_000_000n);
      run.resume();
    }
    if (n === 6) {
      run.elapse(duration / 2n);
      checkpoint('half');
      assert.equal(run.time.fraction, DAY / 2n);
      assert.equal(run.time.nextDueInNs, duration / 2n);
      run.elapse(duration / 2n - 1n);
      assert.throws(() => run.confirm(n), /not due/);
      assert.equal(run.time.nextDueInNs, 1n);
    }
    if (n === 9) {
      run.elapse(duration * 5n / 2n);
      checkpoint('backlog');
      assert.equal(run.time.backlog, 2);
      assert.equal(run.time.fraction, DAY / 2n);
    }
    run.elapse(run.time.nextDueInNs!);
    if (n === 7) checkpoint('before-D7');
    run.confirm(n);
    if (n === 2 || n === 3) {
      const key = n === 2 ? 'cancel' : 'edit';
      const order = run.state().orders.find(o => o.targets[0].id === key)!;
      const result = run.submit(run.generation, {
        requestId: 'change-' + key, after: n,
        command: n === 2 ? { kind: 'cancel', id: order.id, revision: 1 }
          : { kind: 'edit', id: order.id, revision: 1, schedule: { mode: 'date', day: 9 } },
      });
      assert.ok(result.ok);
      assert.equal(result.revision, 2);
      assert.equal(result.cancelled, n === 2);
      if (n === 3) assert.equal(result.due, 9);
      checkpoint(key);
    }
    if (n === 4) checkpoint('refusal');
    if (n === 6) checkpoint('threshold');
    if (n === 7) { checkpoint('after-D7'); checkpoint('lost-ack'); }
    const point = run.point();
    const { state } = point;
    const find = (target: string) => state.orders.find(o => o.targets[0].id === target)!;
    assert.equal(state.day, n);
    assert.equal(state.date, '2028-01-' + String(n).padStart(2, '0'));
    assert.equal(state.ledger.days.length, n);
    assert.equal(state.ledger.pending.length, n % 7);
    assert.equal(state.ledger.civilU, n < 7 ? 0 : n < 14 ? 70 : 210);
    assert.equal(state.ledger.openingSettledU, 37);
    assert.equal(state.ledger.gameWeek, 1 + Math.floor(n / 7));
    assert.equal(state.ledger.economyWeek, state.ledger.gameWeek);
    assert.equal(state.ledger.position, n < 9 ? 'origin' : 'edit-post');
    assert.equal(state.treasuryM, n === 6 ? 50 : 49);
    assert.equal(find('district').due, n < 6 ? null : 7);
    assert.deepEqual(find('district').outcomes.map(o => [o.day, o.result]), n < 7 ? [] : [[7, 'applied']]);
    assert.deepEqual(find('blocked').outcomes.map(o => [o.day, o.result]), n < 4 ? [] : [[4, 'infeasible']]);
    assert.equal(find('cancel').state, n < 2 ? 'open' : 'cancelled');
    assert.deepEqual(find('cancel').outcomes, []);
    assert.deepEqual(find('edit').outcomes.map(o => [o.day, o.revision, o.result]), n < 9 ? [] : [[9, 2, 'applied']]);
    assert.deepEqual(state.ledger.receipts.map(r => [r.day, r.amountU]), [[7, 70], [14, 140]].slice(0, Math.floor(n / 7)));
    daily.push(point);
  }
  assert.equal(interrupted.length, cut ? 1 : 0);
  assert.equal(run.time.activeNs, duration * 14n);
  assert.equal(run.time.backlog, 0);
  const end = run.point();
  for (const e of end.state.journal) assert.deepEqual(run.submit(run.generation, e.request), e.reply);
  assert.deepEqual(run.point(), end);
  return { daily, interrupted };
}

const baselines = new Map<Speed, Point[]>();
function reference(speed: Speed) {
  if (!baselines.has(speed)) baselines.set(speed, exercise(speed).daily);
  return baselines.get(speed)!;
}
for (const speed of speeds) {
  test('D2 S3 V' + speed + ' | continuous, R1 and cross-speed', t => {
    const daily = reference(speed);
    const r1 = new R1Bench(speed);
    for (const [n, p] of daily.entries()) {
      assert.deepEqual(p.state, reference(1)[n].state);
      assert.equal(hash(p.state), hash(reference(1)[n].state));
      if (n) {
        r1.advanceTo(BigInt(n) * (DAY >> BigInt(speed - 1)));
        const day = r1.begin();
        assert.ok(day);
        assert.equal(r1.finish(day), true);
      }
      const ledger = r1.snapshot();
      assert.equal(p.state.ledger.civilU, ledger.civilU);
      assert.equal(p.state.ledger.rateBps, ledger.activeRateBps);
      assert.deepEqual(p.state.ledger.receipts.map(r => r.amountU), ledger.weeks.map(w => w.revenueU));
    }
    t.diagnostic('D2 REF ' + JSON.stringify({ speed, states: daily.map(p => hash(p.state)), points: daily.map(hash) }));
  });
  for (const cut of cuts) {
    test('D2 S3 V' + speed + ' | ' + cut, t => {
      const { daily, interrupted } = exercise(speed, cut);
      const control = reference(speed);
      const states = daily.map(p => hash(p.state));
      const points = daily.map(hash);
      for (let n = 0; n <= 14; n++) {
        assert.deepEqual(daily[n].state.journal, control[n].state.journal);
        assert.deepEqual(daily[n], control[n]);
        assert.equal(states[n], hash(control[n].state));
        assert.equal(points[n], hash(control[n]));
      }
      const { confirmed, activeNs, fraction, backlog } = interrupted[0].timing;
      t.diagnostic('D2 CUT ' + JSON.stringify({ speed, cut, confirmed, activeNs, fraction, backlog,
        checkpoint: hash(interrupted[0]), states, points }));
    });
  }
}

test('D2 S3 | repeated restore from a paused point, stale generation and elapsed time', () => {
  const store = new MemoryBranchStore();
  const first = D2Resume.create(store, 5);
  first.elapse(250_000_000n);
  first.checkpoint();
  assert.throws(() => D2Resume.recover(store, 1), /stale generation/);
  const second = D2Resume.recover(store, 2);
  second.elapse(offline);
  second.checkpoint();
  const third = D2Resume.recover(store.restart(), 3);
  assert.deepEqual(third.point(), second.point());
  third.resume();
  third.elapse(249_999_999n);
  assert.throws(() => third.confirm(1), /not due/);
  third.elapse(1n);
  third.confirm(1);
  assert.equal(third.time.activeNs, 500_000_000n);
});

type Mutation = (p: Point) => void;
const anomalies: [string, Mutation][] = [
  ['journal revision', p => { p.state.journal[0].sequence++; }],
  ['order deadline', p => { p.state.orders[0].due = 14; }],
  ['fraction', p => { p.timing.fraction = '1'; }],
  ['active time', p => { p.timing.activeNs = '0'; }],
  ['arrears', p => { p.timing.backlog++; }],
  ['balance', p => { p.state.ledger.civilU++; }],
  ['pending fact', p => { p.state.ledger.pending.pop(); }],
  ['duplicate receipt', p => { p.state.ledger.receipts.push(p.state.ledger.receipts[0]); }],
  ['refusal removed', p => { p.state.orders.find(o => o.targets[0].id === 'blocked')!.outcomes = []; }],
];
for (const [name, mutate] of anomalies) {
  test('D2 S3 | reject rehashed ' + name, () => {
    const store = new MemoryBranchStore();
    const run = D2Resume.create(store, 1);
    run.elapse(8n * DAY);
    for (let n = 1; n <= 8; n++) run.confirm(n);
    run.checkpoint();
    const original = store.read(recoveryKey)!;
    const envelope = JSON.parse(original);
    const image = JSON.parse(envelope.payload);
    mutate(image.point);
    const payload = JSON.stringify(image);
    const changed = JSON.stringify({ ...envelope, payload, sha256: digest(payload) });
    assert.notEqual(changed, original);
    const scratch = new MemoryBranchStore();
    const staged = scratch.stage(recoveryKey, changed);
    assert.equal(staged.publish(null, staged.read()), 'confirmed');
    staged.discard();
    assert.throws(() => D2Resume.recover(scratch, 2), /inconsistent recovery replay/);
    assert.equal(store.read(recoveryKey), original);
    assert.deepEqual(D2Resume.recover(store, 2).state(), run.state());
  });
}
