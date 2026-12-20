// Test-only subprocess. The restart path knows only the scratch name and operation.
import assert from 'node:assert/strict';
import { writeSync } from 'node:fs';
import { D1Campaign } from './d1Campaign.ts';
import { D1Disk } from './d1Disk.ts';
import { digest } from './d1Storage.ts';
import type { BranchStore, StorageFault } from './d1Storage.ts';
import type { Speed } from './campaignClock.ts';

const id = { campaign: 'd1-test', branch: 'original' };
const target = { ...id, branch: 'alternative' };
const step = (speed: Speed) => 8_000_000_000n >> BigInt(speed - 1);
const hash = (v: unknown) => digest(JSON.stringify(v));
const offline = 86_400_000_000_000n;

function stop(fault: StorageFault, evidence: string): never {
  // Do not unwind, close the database or run a finally block. The parent must kill us.
  writeSync(1, JSON.stringify({ pid: process.pid, fault, evidence }) + '\n');
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 30_000);
  throw new Error('D1 worker was not killed');
}

function write(name: string, speed: Speed, fault: StorageFault, fork: boolean) {
  let armed = false;
  const disk = D1Disk.open(name, point => {
    if (armed && point === fault) stop(fault, point);
  });
  const trial: BranchStore = {
    read: key => disk.read(key),
    stage(key, bytes) {
      if (!armed) return disk.stage(key, bytes);
      if (fault === 'full') {
        disk.limitToCurrentSize();
        try { disk.stage(key, bytes); } catch (error) {
          if ((error as { errcode?: number }).errcode === 13) stop(fault, 'SQLITE_FULL');
          throw error;
        }
        throw new Error('D1 quota was not reached');
      }
      if (fault === 'partial') {
        const half = bytes.slice(0, Math.floor(bytes.length / 2));
        const temp = disk.stage(key, half);
        assert.equal(temp.read(), half);
        stop(fault, 'half-written');
      }
      const temp = disk.stage(key, bytes);
      if (fault !== 'lost-ack') return temp;
      return { ...temp, publish: (head, checked) => {
        assert.equal(temp.publish(head, checked), 'confirmed');
        return 'unknown';
      } };
    },
  };
  const b = D1Campaign.create(trial, id, speed);
  b.resume(0n);
  for (let n = 1; n <= (fork ? 43 : 41); n++) {
    assert.ok(b.advance(n, step(speed) * BigInt(n)));
    if (n === 10) b.manual();
  }
  armed = true;
  try {
    if (fork) D1Campaign.fork(trial, id, 10, target.branch);
    else b.advance(42, 42n * step(speed));
  } catch (error) {
    if (fault === 'lost-ack' && error instanceof Error && error.message === 'D1 acknowledgement lost') {
      stop(fault, error.message);
    }
    throw error;
  }
  throw new Error('D1 missed interruption');
}

function restart(name: string, fork: boolean) {
  const disk = D1Disk.open(name);
  try {
    const b = D1Campaign.recover(disk, id);
    assert.ok(b.paused);
    const saved = b.snapshot();
    const day = saved.recovery.point.day;
    const tick = step(saved.recovery.point.timing.speed);
    if (fork) {
      assert.equal(day, 43);
      const old = D1Campaign.recover(disk, target).snapshot();
      assert.equal(old.journal.length, 1);
      assert.equal(old.journal[0].kind, 'fork');
      assert.deepEqual(old.recovery.point, saved.manual[0].point);
      const again = D1Campaign.fork(disk, id, 10, target.branch);
      assert.ok(again.paused);
      assert.deepEqual(again.snapshot(), old);
      again.resume(offline);
      assert.ok(again.advance(11, offline + tick));
      const next = again.snapshot();
      assert.deepEqual(D1Campaign.fork(disk, id, 10, target.branch).snapshot(), next);
      assert.deepEqual(next.journal[0], old.journal[0]);
      assert.deepEqual(b.snapshot(), saved);
      return { pid: process.pid, day, saved: hash(saved), forkDay: old.recovery.point.day, receipt: old.journal[0].id };
    }
    assert.ok(day === 41 || day === 42);
    assert.equal(b.advance(day + 1, offline), null);
    assert.deepEqual(b.snapshot(), saved);
    b.resume(offline);
    const at = offline + BigInt(42 - day) * tick;
    if (day === 41) assert.equal(b.advance(42, at - 1n), null);
    const ack = b.advance(42, at);
    assert.ok(ack?.closeId);
    if (day === 42) assert.deepEqual(ack, saved.journal.at(-1));
    const d42 = b.snapshot();
    assert.deepEqual(b.advance(42, at), ack);
    assert.deepEqual(b.snapshot(), d42);
    assert.ok(b.advance(43, at + tick));
    const d43 = b.snapshot();
    assert.deepEqual(b.advance(42, at + tick), ack);
    assert.deepEqual(b.snapshot(), d43);
    assert.deepEqual(d43.manual, saved.manual);
    assert.equal(d43.journal.filter(r => r.closeId === ack.closeId).length, 1);
    return { pid: process.pid, day, saved: hash(saved), d42: hash(d42), d43: hash(d43),
      slots: saved.automatic.map(s => s.point.day), manual: saved.manual.map(s => s.point.day) };
  } finally {
    disk.close();
  }
}

const [, , mode, name, operation, speed, fault] = process.argv;
if (mode === 'write') write(name, Number(speed) as Speed, fault as StorageFault, operation === 'fork');
else if (mode === 'restart') console.log(JSON.stringify(restart(name, operation === 'fork')));
else throw new Error('D1 invalid worker mode');
