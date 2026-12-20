import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { D1Campaign } from './d1Campaign.ts';
import { D1Disk } from './d1Disk.ts';
import { digest, publish } from './d1Storage.ts';
import type { Speed } from './campaignClock.ts';
import type { StorageFault } from './d1Storage.ts';

const id = { campaign: 'd1-test', branch: 'original' };
const speeds = [[1, 8000], [2, 4000], [3, 2000], [4, 1000], [5, 500]] as const;
const first = [7, 14, 21, 28, 35];
const sixth = [14, 21, 28, 35, 42];
const faults: [StorageFault, number, string][] = [
  ['full', 41, 'SQLITE_FULL'], ['partial', 41, 'half-written'],
  ['before-validation', 41, 'before-validation'], ['during-publication', 41, 'during-publication'],
  ['after-confirmation', 42, 'after-confirmation'], ['lost-ack', 42, 'D1 acknowledgement lost'],
];
const worker = fileURLToPath(new URL('./d1CrashWorker.ts', import.meta.url));
const flags = ['--experimental-strip-types', worker];

async function killAndRestart(speed: Speed, fault: StorageFault, evidence: string, operation = 'D42') {
  const temp = D1Disk.temporary();
  try {
    const child = spawn(process.execPath, [...flags, 'write', temp.name, operation, String(speed), fault],
      { stdio: ['ignore', 'pipe', 'pipe'] });
    let signalSent = false;
    let out = '';
    let err = '';
    child.stderr.on('data', chunk => { err += chunk; });
    child.stdout.on('data', chunk => {
      out += chunk;
      if (!signalSent && out.includes('\n')) signalSent = child.kill('SIGKILL');
    });
    const timer = setTimeout(() => child.kill('SIGKILL'), 45_000);
    try {
      const [code, signal] = await once(child, 'close');
      assert.ok(signalSent, err || 'Writer failed to reach the cut');
      assert.equal(signal, 'SIGKILL');
      assert.equal(code, null);
      assert.deepEqual(JSON.parse(out), { pid: child.pid, fault, evidence });
    } finally {
      clearTimeout(timer);
    }
    // A new Node process gets no simulation data, fault, speed or expected day.
    const reply = execFileSync(process.execPath, [...flags, 'restart', temp.name, operation],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 45_000 });
    const result = JSON.parse(reply);
    assert.notEqual(result.pid, child.pid);
    return { writer: child.pid, ...result };
  } finally {
    temp.dispose();
  }
}

test('D1 S2 disk | validate staged bytes and preserve the previous head on failed publication', () => {
  assert.throws(() => D1Disk.open('../real'), /invalid scratch name/);
  const temp = D1Disk.temporary();
  const disk = D1Disk.open(temp.name);
  try {
    const head = publish(disk, 'sample', null, { day: 41 }, () => {});
    assert.throws(() => publish({
      read: key => disk.read(key),
      stage: (key, bytes) => disk.stage(key, bytes.slice(0, Math.floor(bytes.length / 2))),
    }, 'sample', head, { day: 42 }, () => assert.fail('Unexpected validation')), /incomplete/);
    assert.equal(disk.read('sample'), head);
    const staged = disk.stage('sample', 'truncated');
    assert.throws(() => staged.publish(head, 'truncated'), /unverified/);
    assert.equal(staged.read(), 'truncated');
    assert.throws(() => staged.publish(head, 'other'), /unverified/);
    staged.discard();
    assert.throws(() => staged.read(), /expired/);
    assert.throws(() => publish(disk, 'sample', head, { day: 42 }, () => {
      assert.equal(disk.read('sample'), head);
      throw new Error('Rejected candidate');
    }), /Rejected candidate/);
    assert.throws(() => publish(disk, 'sample', null, {}, () => {}), /unexpected branch head/);
    assert.equal(disk.read('sample'), head);
  } finally {
    disk.close();
    temp.dispose();
  }
});

for (const [speed, ms] of speeds) {
  test('D1 S1/S2 disk | V' + speed + ' six real process cuts, rotation and fork acknowledgement', async t => {
    const temp = D1Disk.temporary();
    const images: string[] = [];
    const frames: string[] = [];
    const disk = D1Disk.open(temp.name);
    try {
      const b = D1Campaign.create(disk, id, speed);
      b.resume(0n);
      for (let day = 0; day <= 43; day++) {
        const at = BigInt(day * ms) * 1_000_000n;
        if (day > 0) assert.ok(b.advance(day, at));
        if (day === 10) b.manual();
        const v = b.snapshot();
        images.push(digest(JSON.stringify(v)));
        const { timing, ...point } = v.recovery.point;
        assert.deepEqual(timing, { speed, activeNs: at.toString(), due: day, fraction: '0' });
        assert.deepEqual(v.manual.map(s => s.point.day), day < 10 ? [] : [10]);
        assert.deepEqual(v.automatic.map(s => s.point.day),
          Array.from({ length: Math.floor(day / 7) }, (_, i) => 7 * (i + 1)).slice(-5));
        assert.equal(point.civilU, day < 7 ? 0 : 70 + 140 * (Math.floor(day / 7) - 1));
        assert.equal(point.openingSettledU, 37);
        assert.equal(point.day, day);
        frames.push(digest(JSON.stringify({ point, auto: v.automatic.map(s => s.id),
          manual: v.manual.map(s => s.id), recovery: v.recovery.id,
          journal: v.journal.map(({ pointHash, ...r }) => r) })));
        if (day !== 41 && day !== 43) continue;
        for (const kind of ['manual', 'automatic'] as const) {
          for (const slot of v[kind]) {
            const branch = [kind, slot.point.day, day].join('-');
            D1Campaign.fork(disk, id, slot.point.day, branch, kind);
            const cold = D1Disk.open(temp.name);
            try {
              const fork = D1Campaign.recover(cold, { ...id, branch });
              assert.ok(fork.paused);
              assert.deepEqual(fork.snapshot().recovery.point, slot.point);
            } finally { cold.close(); }
          }
        }
        assert.deepEqual(b.snapshot(), v);
      }
    } finally {
      disk.close();
      temp.dispose();
    }
    // Exact bytes of the independently delivered 44-line reference, including its header.
    const tsv = 'jour\tsha256\n' + frames.map((hash, i) => 'D' + i + '\t' + hash + '\n').join('');
    assert.equal(digest(tsv), '44a99a0316809ca1754b4e60c79df0a02a61d385ef22d7a82e5749b3114e5442');
    t.diagnostic('D1 disk V' + speed + ' ' + frames.join(' '));
    for (const [fault, day, evidence] of faults) {
      const r = await killAndRestart(speed, fault, evidence);
      assert.equal(r.day, day);
      assert.deepEqual(r.slots, day === 41 ? first : sixth);
      assert.deepEqual(r.manual, [10]);
      assert.equal(r.saved, images[day]);
      assert.equal(r.d42, images[42]);
      assert.equal(r.d43, images[43]);
      t.diagnostic('D1 SIGKILL ' + JSON.stringify({ speed, fault, evidence, ...r }));
    }
    const r = await killAndRestart(speed, 'lost-ack', 'D1 acknowledgement lost', 'fork');
    assert.equal(r.day, 43);
    assert.equal(r.saved, images[43]);
    assert.equal(r.forkDay, 10);
    assert.equal(r.receipt, JSON.stringify([id.campaign, 'alternative', 'fork', 10]));
    t.diagnostic('D1 SIGKILL ' + JSON.stringify({ speed, fault: 'fork-lost-ack', ...r }));
  });
}
