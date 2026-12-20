import assert from 'node:assert/strict';
import { test } from 'node:test';
import { D1Campaign } from './d1Campaign.ts';
import { MemoryBranchStore, digest } from './d1Storage.ts';

const id = { campaign: 'd1-test', branch: 'original' };
const key = JSON.stringify(['D1', id.campaign, id.branch]);
const tick = 500_000_000n;
type Image = ReturnType<D1Campaign['snapshot']>;

function fixture(end = 43) {
  const store = new MemoryBranchStore();
  const b = D1Campaign.create(store, id, 5);
  b.resume(0n);
  for (let n = 1; n <= end; n++) {
    assert.ok(b.advance(n, tick * BigInt(n)));
    if ([3, 10, 14, 37].includes(n)) b.manual();
  }
  return { store, b };
}

// Recompute the outer checksum to isolate errors in the contents of an individual slot.
function reject(store: MemoryBranchStore, mutate: (v: Image) => void) {
  const original = store.read(key)!;
  const envelope = JSON.parse(original);
  const image = JSON.parse(envelope.payload);
  mutate(image);
  envelope.payload = JSON.stringify(image);
  envelope.sha256 = digest(envelope.payload);
  const altered = { read: () => JSON.stringify(envelope), stage: () => assert.fail('Unexpected write') };
  assert.throws(() => D1Campaign.recover(altered, id), /D1 inconsistent/);
  assert.equal(store.read(key), original);
}

for (const kind of ['manual', 'automatic'] as const) {
  test('D1 S1 | validate each ' + kind + ' slot against its own day, receipt and replay', () => {
    const { store, b } = fixture();
    for (const [i, slot] of b.snapshot()[kind].entries()) {
      reject(store, v => { v[kind][i].point.civilU++; });
      reject(store, v => { v[kind][i].id += '-wrong'; });
      reject(store, v => { v[kind][i].point.timing.activeNs = '0'; });
      reject(store, v => { v[kind][i].point.orders.length = 0; });
      reject(store, v => { v[kind].splice(i, 1); });
      reject(store, v => { v[kind].push(slot); });
      reject(store, v => {
        const point = v[kind][i].point;
        point.rateBps++;
        const op = kind === 'manual' ? 'manual' : 'day';
        v.journal.find(r => r.kind === op && r.day === point.day)!.pointHash = digest(JSON.stringify(point));
      });
    }
  });

  test('D1 S1 | restore each ' + kind + ' slot in a separate branch and continue to D43', () => {
    const { store, b } = fixture();
    const before = store.read(key);
    const original = b.snapshot();
    for (const slot of original[kind]) {
      const day = slot.point.day;
      const branch = kind + '-' + day;
      const fork = D1Campaign.fork(store, id, day, branch, kind);
      assert.ok(fork.paused);
      assert.deepEqual(fork.snapshot().recovery.point, slot.point);
      fork.resume(0n);
      for (let n = day + 1; n <= 43; n++) assert.ok(fork.advance(n, BigInt(n - day) * tick));
      const last = D1Campaign.recover(store.restart(), { ...id, branch }).snapshot();
      const p = last.recovery.point;
      assert.deepEqual(p.weeks.slice(0, slot.point.weeks.length), slot.point.weeks);
      for (const w of p.weeks.slice(slot.point.weeks.length)) assert.equal(JSON.parse(w.id)[1], branch);
      assert.equal(p.civilU, 770);
      assert.deepEqual(p.orders, original.recovery.point.orders);
      assert.equal(store.read(key), before);
    }
  });
}

test('D1 S1 | detect missing or inconsistent old receipts and switched pending facts', () => {
  const { store } = fixture();
  reject(store, v => { v.journal[1].pointHash = '0'.repeat(64); });
  reject(store, v => { v.manual[1].point.pending[0].incomeU++; });
  reject(store, v => { v.journal = v.journal.filter(r => r.kind !== 'manual'); });
  reject(store, v => { v.automatic.reverse(); });
  reject(store, v => { v.automatic[2].point.weeks[0].revenueU++; });
});

test('D1 S1 | lost D10 fork acknowledgement returns the same receipt without a second write', () => {
  const { store } = fixture();
  const before = store.read(key);
  const child = { ...id, branch: 'alternative' };
  const fork = (disk: MemoryBranchStore) => D1Campaign.fork(disk, id, 10, child.branch);
  store.failNext('lost-ack');
  assert.throws(() => fork(store), /acknowledgement lost/);
  const cold = store.restart();
  const saved = D1Campaign.recover(cold, child).snapshot();
  assert.equal(saved.journal.length, 1);
  assert.equal(saved.journal[0].kind, 'fork');
  cold.failNext('full'); // An identical retry must not consume this fault.
  const same = fork(cold);
  assert.ok(same.paused);
  assert.deepEqual(same.snapshot(), saved);
  assert.throws(() => same.manual(), /storage full/);
  same.resume(0n);
  assert.ok(same.advance(11, tick));
  const later = same.snapshot();
  assert.deepEqual(fork(cold.restart()).snapshot(), later);
  assert.deepEqual(later.journal[0], saved.journal[0]);
  assert.throws(() => D1Campaign.fork(cold, id, 3, child.branch), /unexpected branch head/);
  assert.deepEqual(same.snapshot(), later);
  assert.equal(cold.read(key), before);
});

test('D1 S1 | same-day channels and source branches have distinct fork identities', () => {
  const { store } = fixture();
  const manual = D1Campaign.fork(store, id, 14, 'one');
  const other = D1Campaign.fork(store, id, 14, 'other');
  other.manual();
  assert.throws(() => D1Campaign.fork(store, id, 14, 'one', 'automatic'), /unexpected branch head/);
  assert.throws(() => D1Campaign.fork(store, { ...id, branch: 'other' }, 14, 'one'), /unexpected branch head/);
  assert.deepEqual(manual.snapshot().journal.map(r => r.kind), ['fork']);
});

test('D1 S1 | an already confirmed fork survives D7 eviction, new forks cannot use that slot', () => {
  const { store, b } = fixture(41);
  const first = D1Campaign.fork(store, id, 7, 'early', 'automatic').snapshot();
  assert.ok(b.advance(42, 42n * tick));
  assert.deepEqual(D1Campaign.fork(store.restart(), id, 7, 'early', 'automatic').snapshot(), first);
  assert.throws(() => D1Campaign.fork(store, id, 7, 'new', 'automatic'), /missing automatic/);
});
