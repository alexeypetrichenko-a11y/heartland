// Test-only subprocess for the closed S3 scenario. Restarts receive only a scratch name.
import assert from 'node:assert/strict';
import { writeSync } from 'node:fs';
import { DAY } from './campaignClock.ts';
import type { Speed } from './campaignClock.ts';
import { D1Disk } from './d1Disk.ts';
import { digest, unpack } from './d1Storage.ts';
import type { BranchStore } from './d1Storage.ts';
import { canonical, D2Resume, recoveryKey } from './d2Resume.ts';

const hash = (v: unknown) => digest(canonical(v));
type Point = ReturnType<D2Resume['point']>;
type Pair = [string, string];

function stop(evidence: object): never {
  writeSync(1, JSON.stringify({ pid: process.pid, ...evidence }) + '\n');
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 30_000);
  throw new Error('D2 worker was not killed');
}

// Reproduce the fixed V8 inputs. Continue from the recovered phase, not a cut index.
function play(run: D2Resume, disk: D1Disk, cut?: string) {
  const daily: Pair[] = [];
  const duration = DAY >> BigInt(run.time.selectedSpeed - 1);
  function record() {
    const point = run.point();
    daily.push([hash(point.state), hash(point)]);
  }
  function checkpoint(at: string) {
    if (at !== cut) return;
    const checkpoint = hash(run.point());
    if (cut === 'lost-ack') assert.throws(() => run.checkpoint(), /acknowledgement lost/);
    else run.checkpoint();
    stop({ cut, checkpoint, daily, head: digest(disk.read(recoveryKey)!), generation: run.generation });
  }

  // At an exact day boundary the writer stopped just before recording this day.
  if (!run.time.fraction && !run.time.backlog) record();
  for (let n = run.time.confirmed + 1; n <= 14; n++) {
    if (n === 2) {
      if (run.time.phase === 'running') {
        run.elapse(duration / 4n);
        run.pause();
        checkpoint('pause');
      }
      assert.equal(run.time.fraction, DAY / 4n);
      run.elapse(900_000_000n);
      run.resume();
    }
    if (n === 6) {
      if (!run.time.fraction) run.elapse(duration / 2n);
      checkpoint('half');
      assert.equal(run.time.fraction, DAY / 2n);
      run.elapse(duration / 2n - 1n);
      assert.throws(() => run.confirm(n), /not due/);
      assert.equal(run.time.nextDueInNs, 1n);
    }
    if (n === 9) {
      if (!run.time.backlog) run.elapse(duration * 5n / 2n);
      checkpoint('backlog');
      assert.equal(run.time.backlog, 2);
      assert.equal(run.time.fraction, DAY / 2n);
    }
    run.elapse(run.time.nextDueInNs!);
    if (n === 7) checkpoint('before-D7');
    run.confirm(n);
    if (n === 2 || n === 3) {
      const key = n === 2 ? 'cancel' : 'edit';
      const id = run.state().orders.find(o => o.targets[0].id === key)!.id;
      const result = run.submit(run.generation, {
        requestId: 'change-' + key, after: n,
        command: n === 2 ? { kind: 'cancel', id, revision: 1 }
          : { kind: 'edit', id, revision: 1, schedule: { mode: 'date', day: 9 } },
      });
      assert.ok(result.ok && result.revision === 2);
      checkpoint(key);
    }
    if (n === 4) checkpoint('refusal');
    if (n === 6) checkpoint('threshold');
    if (n === 7) { checkpoint('after-D7'); checkpoint('lost-ack'); }
    record();
  }
  assert.equal(cut, undefined, 'missed cut');
  const { orders, ledger } = run.state();
  const order = (id: string) => orders.find(o => o.targets[0].id === id)!;
  assert.equal(order('cancel').state, 'cancelled');
  assert.deepEqual(order('cancel').outcomes, []);
  assert.deepEqual(order('blocked').outcomes.map(o => [o.day, o.result]), [[4, 'infeasible']]);
  assert.deepEqual(order('edit').outcomes.map(o => [o.day, o.revision]), [[9, 2]]);
  assert.deepEqual(order('district').outcomes.map(o => o.day), [7]);
  assert.deepEqual(ledger.receipts.map(r => [r.day, r.amountU]), [[7, 70], [14, 140]]);
  assert.equal(new Set(ledger.receipts.map(r => r.id)).size, 2);
  assert.equal(ledger.openingSettledU, 37);
  assert.equal(ledger.civilU, 210);
  assert.equal(run.time.activeNs, duration * 14n);
  return daily;
}

function write(disk: D1Disk, speed: Speed, cut: string) {
  const store: BranchStore = {
    read: key => disk.read(key),
    stage(key, bytes) {
      const staged = disk.stage(key, bytes);
      if (cut !== 'lost-ack' || key !== recoveryKey) return staged;
      return { ...staged, publish(expected, checked) {
        assert.equal(staged.publish(expected, checked), 'confirmed');
        return 'unknown';
      } };
    },
  };
  play(D2Resume.create(store, speed), disk, cut);
}

function delayed(point: Point) {
  const id = point.state.orders.find(o => o.targets[0].id === 'cancel')!.id;
  return { requestId: 'old-G2', after: 1, command: { kind: 'cancel', id, revision: 1 } } as const;
}

function restart(disk: D1Disk, interrupt: boolean) {
  const bytes = disk.read(recoveryKey)!;
  const { point, generation } = unpack(bytes, recoveryKey) as { point: Point; generation: number };
  assert.equal(generation, 1);
  const head = digest(bytes);
  if (interrupt) {
    const two = D2Resume.recover(disk, 2);
    stop({ head, generation: two.generation, packet: delayed(two.point()) });
  }
  let run: D2Resume;
  try {
    run = D2Resume.recover(disk, 2);
  } catch (error) {
    assert.match(String(error), /D2 stale generation/);
    run = D2Resume.recover(disk);
  }
  assert.equal(disk.read(recoveryKey), bytes);
  const stopped = { ...point, timing: { ...point.timing, phase: 'paused', effectiveSpeed: null,
    nextDueInNs: point.timing.backlog ? '0' : null } };
  assert.deepEqual(run.point(), stopped);
  assert.throws(() => run.confirm(run.time.confirmed + 1), /not due or paused/);
  run.elapse(91n * 86_400_000_000_000n);
  assert.deepEqual(run.point(), stopped);
  const packet = run.generation === 3 ? delayed(point) : undefined;
  if (packet) {
    assert.deepEqual(run.submit(2, packet), { ok: false, reason: 'stale-session' });
    assert.deepEqual(run.point(), stopped);
  }
  for (const entry of point.state.journal) {
    assert.deepEqual(run.submit(1, entry.request), { ok: false, reason: 'stale-session' });
    assert.deepEqual(run.submit(run.generation, entry.request), entry.reply);
  }
  assert.deepEqual(run.point(), stopped);
  if (point.timing.phase === 'running') run.resume();
  assert.deepEqual(run.point(), point);
  const checkpoint = hash(run.point());
  const daily = play(run, disk);
  assert.equal(disk.read(recoveryKey), bytes);
  return { pid: process.pid, generation: run.generation, head, checkpoint, daily, packet };
}

const [, , mode, name, speed, cut] = process.argv;
const disk = D1Disk.open(name);
try {
  if (mode === 'write') write(disk, Number(speed) as Speed, cut);
  else {
    assert.ok(mode === 'restart' || mode === 'interrupt');
    assert.equal(process.argv.length, 4);
    console.log(JSON.stringify(restart(disk, mode === 'interrupt')));
  }
} finally {
  disk.close();
}
