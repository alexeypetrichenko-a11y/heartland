import assert from 'node:assert/strict';
import { test } from 'node:test';
import { D1Campaign } from './d1Campaign.ts';
import { MemoryBranchStore, digest, publish } from './d1Storage.ts';
import type { StorageFault } from './d1Storage.ts';
import type { Speed } from './campaignClock.ts';

const id = { campaign: 'd1-test', branch: 'original' };
const speeds = [[1, 8000], [2, 4000], [3, 2000], [4, 1000], [5, 500]] as const;
const ns = (ms: number) => BigInt(ms) * 1_000_000n;
const offline = ns(86_400_000);
const first = [7, 14, 21, 28, 35];
const sixth = [14, 21, 28, 35, 42];
const faults: [StorageFault, RegExp, boolean][] = [
  ['full', /storage full/, false],
  ['partial', /incomplete/, false],
  ['before-validation', /before validation/, false],
  ['during-publication', /during publication/, false],
  ['after-confirmation', /after confirmation/, true],
  ['lost-ack', /acknowledgement lost/, true],
];

function run(speed: Speed, ms: number, end: number) {
  const store = new MemoryBranchStore();
  const b = D1Campaign.create(store, id, speed);
  assert.ok(b.paused);
  b.resume(0n);
  for (let n = 1; n <= end; n++) {
    assert.ok(b.advance(n, ns(n * ms)));
    if (n === 10) b.manual();
  }
  return { store, b };
}

function check(b: D1Campaign, n: number) {
  const v = b.snapshot();
  const p = v.recovery.point;
  assert.equal(p.day, n);
  assert.deepEqual(v.automatic.map(s => s.point.day), n < 42 ? first : sixth);
  assert.deepEqual(v.manual.map(s => s.point.day), [10]);
  assert.equal(v.manual[0].point.pending.length, 3);
  assert.equal(p.pending.length, n % 7);
  assert.equal(p.weeks.length, Math.floor(n / 7));
  assert.equal(new Set(p.weeks.map(w => w.id)).size, p.weeks.length);
  assert.deepEqual(v.journal.filter(r => r.closeId).map(r => r.closeId), p.weeks.map(w => w.id));
  assert.equal(p.gameWeek, p.weeks.length + 1);
  assert.equal(p.economyWeek, p.gameWeek);
  assert.equal(p.openingSettledU, 37);
  assert.equal(p.civilU, n === 41 ? 630 : 770);
  assert.equal(p.orders[0].outcomes.length, 1);
  assert.equal(new Set([...v.manual, ...v.automatic, v.recovery].map(s => s.id)).size, 7);
}

test('D1 S1 | six closes rotate only the automatic catalogue and restore D10 independently', () => {
  const { b, store } = run(5, 500, 43);
  const original = b.snapshot();
  check(b, 43);
  const child = D1Campaign.fork(store, id, 10, 'alternative');
  assert.ok(child.paused);
  assert.deepEqual(child.snapshot().recovery.point, original.manual[0].point);
  assert.equal(child.advance(11, offline), null);
  child.resume(offline);
  for (let n = 11; n <= 43; n++) assert.ok(child.advance(n, offline + ns((n - 10) * 500)));
  const fork = D1Campaign.recover(store.restart(), { campaign: id.campaign, branch: 'alternative' });
  assert.ok(fork.paused);
  const p = fork.snapshot().recovery.point;
  assert.equal(p.day, 43);
  assert.equal(p.civilU, 770);
  assert.deepEqual(p.weeks[0], original.recovery.point.weeks[0]);
  assert.notEqual(p.weeks[1].id, original.recovery.point.weeks[1].id);
  assert.deepEqual(fork.snapshot().automatic.map(s => s.point.day), sixth);
  assert.deepEqual(b.snapshot(), original);
  assert.throws(() => D1Campaign.fork(store, id, 10, id.branch), /unexpected branch head/);
  assert.throws(() => D1Campaign.fork(store, id, 11, 'other'), /missing manual/);
  assert.deepEqual(b.snapshot(), original);
});

for (const [fault, pattern, committed] of faults) {
  test('D1 S2 | D42 ' + fault + ' across a cold restart from committed bytes', () => {
    const { store, b } = run(5, 500, 41);
    const before = b.snapshot();
    check(b, 41);
    store.failNext(fault);
    assert.throws(() => b.advance(42, ns(21000)), pattern);
    assert.ok(b.paused);
    check(b, committed ? 42 : 41);
    if (!committed) assert.deepEqual(b.snapshot(), before);
    const saved = b.snapshot();
    const restarted = store.restart();
    const recovered = D1Campaign.recover(restarted, id);
    assert.ok(recovered.paused);
    assert.deepEqual(recovered.snapshot(), saved);
    assert.equal(recovered.advance(committed ? 43 : 42, offline), null);
    assert.deepEqual(recovered.snapshot(), saved);
    recovered.resume(offline);
    if (!committed) assert.equal(recovered.advance(42, offline + ns(500) - 1n), null);
    const ack = recovered.advance(42, committed ? offline : offline + ns(500));
    assert.ok(ack && ack.closeId);
    if (committed) assert.deepEqual(ack, saved.journal.at(-1));
    check(recovered, 42);
    const after = recovered.snapshot();
    assert.deepEqual(recovered.advance(42, offline + ns(500)), ack);
    assert.deepEqual(recovered.snapshot(), after);
    assert.ok(recovered.advance(43, offline + ns(committed ? 500 : 1000)));
    check(recovered, 43);
    assert.deepEqual(recovered.advance(42, offline + ns(1000)), ack);
    assert.deepEqual(recovered.snapshot(), run(5, 500, 43).b.snapshot());
  });
}

test('D1 S2 | readback failure, torn bytes and failure during replacement never expose staging', () => {
  const store = new MemoryBranchStore();
  const key = 'private-test';
  const old = publish(store, key, null, { n: 41 }, data => assert.deepEqual(data, { n: 41 }));
  assert.throws(() => publish(store, key, old, { n: 42 }, () => {
    assert.equal(store.read(key), old);
    assert.equal(store.restart().read(key), old);
    throw new Error('Rejected candidate');
  }), /Rejected candidate/);
  assert.equal(store.read(key), old);
  store.failNext('partial');
  assert.throws(() => publish(store, key, old, { n: 42 }, () => assert.fail('partial write accepted')), /incomplete/);
  const staged = store.stage(key, 'next');
  assert.throws(() => staged.publish(old, 'next'), /unverified/);
  assert.equal(staged.read(), 'next');
  assert.throws(() => staged.publish(old, 'changed'), /unverified/);
  staged.discard();
  assert.throws(() => staged.read(), /expired/);
  assert.equal(store.read(key), old);
});

test('D1 S1 | manual retry is idempotent and does not rotate, even while stopped', () => {
  const { b, store } = run(5, 500, 10);
  const original = b.snapshot();
  const ack = b.manual();
  assert.deepEqual(b.snapshot(), original);
  const cold = D1Campaign.recover(store.restart(), id);
  assert.deepEqual(cold.manual(), ack);
  assert.deepEqual(cold.snapshot(), original);
  const v = cold.snapshot();
  v.manual[0].point.civilU = 999;
  v.automatic.length = 0;
  assert.deepEqual(cold.snapshot(), original);
  assert.throws(() => cold.advance(12, 0n), /nonsequential/);
  assert.throws(() => D1Campaign.recover(store, { ...id, branch: 'missing' }), /missing branch/);
});

test('D1 S1/S2 | five speeds, D0-D43 daily states and hashes, every D42 cut', t => {
  const reference: { text: string; hash: string }[] = [];
  let comparisons = 0;
  for (const [speed, ms] of speeds) {
    const store = new MemoryBranchStore();
    const b = D1Campaign.create(store, id, speed);
    b.resume(0n);
    for (let n = 0; n <= 43; n++) {
      if (n) assert.ok(b.advance(n, ns(n * ms)));
      if (n === 10) b.manual();
      const v = b.snapshot();
      const { timing, ...point } = v.recovery.point;
      assert.deepEqual(timing, { speed, activeNs: String(ns(n * ms)), due: n, fraction: '0' });
      const autos = Array.from({ length: Math.floor(n / 7) }, (_, i) => (i + 1) * 7).slice(-5);
      assert.deepEqual(v.automatic.map(s => s.point.day), autos);
      assert.deepEqual(v.manual.map(s => s.point.day), n < 10 ? [] : [10]);
      const text = JSON.stringify({ point, auto: v.automatic.map(s => s.id), manual: v.manual.map(s => s.id),
        recovery: v.recovery.id, journal: v.journal.map(({ pointHash, ...r }) => r) });
      const hash = digest(text);
      if (speed === 1) reference.push({ text, hash });
      assert.equal(text, reference[n].text);
      assert.equal(hash, reference[n].hash);
      comparisons++;
      if (n !== 41) continue;
      for (const [fault, pattern, committed] of faults) {
        const copy = store.restart();
        const trial = D1Campaign.recover(copy, id);
        trial.resume(offline);
        copy.failNext(fault);
        assert.throws(() => trial.advance(42, offline + ns(ms)), pattern);
        check(trial, committed ? 42 : 41);
        const restart = D1Campaign.recover(copy.restart(), id);
        assert.deepEqual(restart.snapshot(), trial.snapshot());
        restart.resume(0n);
        assert.ok(restart.advance(42, committed ? 0n : ns(ms)));
        const expected = D1Campaign.recover(store.restart(), id);
        expected.resume(0n);
        assert.ok(expected.advance(42, ns(ms)));
        assert.deepEqual(restart.snapshot(), expected.snapshot());
        assert.ok(restart.advance(43, ns(committed ? ms : ms * 2)));
        assert.ok(expected.advance(43, ns(ms * 2)));
        assert.deepEqual(restart.snapshot(), expected.snapshot());
      }
    }
  }
  assert.equal(comparisons, 220);
  t.diagnostic('D1 D0-D43 ' + reference.map(r => r.hash).join(' '));
});
