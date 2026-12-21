import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DAY } from './campaignClock.ts';
import { MemoryBranchStore, unpack } from './d1Storage.ts';
import { D2Resume, recoveryKey } from './d2Resume.ts';

function saved() {
  const store = new MemoryBranchStore();
  const run = D2Resume.create(store, 1);
  run.elapse(DAY);
  run.confirm(1);
  run.checkpoint();
  return store;
}

for (const acknowledged of [false, true]) {
  test('D2 S3 | no checkpoint after recovery, delayed cancellation, acknowledged=' + acknowledged, () => {
    const second = saved().restart();
    const head = second.read(recoveryKey)!;
    assert.equal((unpack(head, recoveryKey) as { generation: number }).generation, 1);
    const two = D2Resume.recover(second, 2);
    const id = two.state().orders.find(o => o.targets[0].id === 'cancel')!.id;
    const packet = { requestId: 'old-G2', after: 1, command: { kind: 'cancel', id, revision: 1 } } as const;
    if (acknowledged) assert.ok(two.submit(2, packet).ok);

    const third = second.restart();
    assert.equal(third.read(recoveryKey), head);
    assert.throws(() => D2Resume.recover(third, 2), /stale generation/);
    const three = D2Resume.recover(third, 3);
    const before = three.point();
    assert.equal(before.state.journal.length, 4);
    for (const expired of [1, 2]) {
      assert.deepEqual(three.submit(expired, packet), { ok: false, reason: 'stale-session' });
      assert.deepEqual(three.point(), before);
    }
    const explicit = { ...packet, requestId: 'new-G3' };
    const accepted = three.submit(3, explicit);
    assert.ok(accepted.ok && accepted.cancelled);
    assert.deepEqual(three.submit(3, explicit), accepted);
    assert.equal(three.state().journal.length, 5);
    three.checkpoint();
    const four = D2Resume.recover(third.restart(), 4);
    assert.deepEqual(four.submit(4, explicit), accepted);
    assert.deepEqual(four.point(), three.point());
  });
}

for (const fault of ['full', 'partial', 'before-validation', 'during-publication', 'after-confirmation', 'lost-ack'] as const) {
  test('D2 S3 | interrupted generation reservation: ' + fault, () => {
    const store = saved();
    const head = store.read(recoveryKey);
    store.failNext(fault);
    assert.throws(() => D2Resume.recover(store, 2), /D1 /);
    const fresh = store.restart();
    assert.equal(fresh.read(recoveryKey), head);
    const committed = fault === 'after-confirmation' || fault === 'lost-ack';
    if (committed) assert.throws(() => D2Resume.recover(fresh, 2), /stale generation/);
    const next = D2Resume.recover(fresh);
    assert.equal(next.generation, committed ? 3 : 2);
    assert.equal(next.time.phase, 'paused');
    assert.equal(fresh.read(recoveryKey), head);
  });
}

test('D2 S3 | session numbers cannot wrap, regress or reset via branch creation', () => {
  const store = saved();
  assert.throws(() => D2Resume.create(store, 1), /branch already exists/);
  for (const invalid of [NaN, Infinity, 2.5, 0, -1, 1, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => D2Resume.recover(store, invalid), /stale generation/);
  }
  assert.equal(D2Resume.recover(store).generation, 2);
  assert.equal(D2Resume.recover(store, 9).generation, 9);
  assert.throws(() => D2Resume.recover(store.restart(), 8), /stale generation/);
  assert.equal(D2Resume.recover(store).generation, 10);
  D2Resume.recover(store, Number.MAX_SAFE_INTEGER);
  assert.throws(() => D2Resume.recover(store.restart()), /stale generation/);
});
