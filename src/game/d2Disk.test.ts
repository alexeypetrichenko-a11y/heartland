import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { D1Disk } from './d1Disk.ts';
import { digest } from './d1Storage.ts';

const flags = ['--experimental-strip-types', fileURLToPath(new URL('./d2CrashWorker.ts', import.meta.url))];
const cuts = ['pause', 'cancel', 'edit', 'refusal', 'half', 'threshold', 'before-D7',
  'after-D7', 'lost-ack', 'backlog'];
// Per speed, SHA-256 of the concatenated pairs (state, point) in D0..D14 order,
// from the original empreintes-quotidiennes.tsv (SHA-256 404b4983...785b153).
const expected = [
  'ac54e316b0da128fad04479cc0e014f8a8378c09635be6fb098204387851c11d',
  '442fbc869cbb0657971d2d8d2ab8d5ab937ff73515608daa9944d3f97dad7ce9',
  '11be29348946a6828c03ca09ef0db0ee2349f9d0550f9c98b02fe01295a78f39',
  'e2cee5543652d0db3b65f9cb37f14d9b71b04fcb90f04b128d38549f73499696',
  '545bbc9c0d0222a21a2142f47fb1f0a62f48a62b86a2ffad511aa99f7dffd5ff',
];

async function killAtBoundary(...args: string[]) {
  const child = spawn(process.execPath, [...flags, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  let err = '';
  let killed = false;
  child.stderr.on('data', chunk => { err += chunk; });
  child.stdout.on('data', chunk => {
    out += chunk;
    if (!killed && out.includes('\n')) killed = child.kill('SIGKILL');
  });
  const timer = setTimeout(() => child.kill('SIGKILL'), 45_000);
  try {
    const [code, signal] = await once(child, 'close');
    assert.ok(killed, err || 'missing interruption');
    assert.equal(signal, 'SIGKILL');
    assert.equal(code, null);
    const result = JSON.parse(out);
    assert.equal(result.pid, child.pid);
    return result;
  } finally {
    clearTimeout(timer);
  }
}

async function trial(speed: number, cut: string, twice: boolean) {
  const temp = D1Disk.temporary();
  try {
    const first = await killAtBoundary('write', temp.name, String(speed), cut);
    assert.equal(first.cut, cut);
    assert.equal(first.generation, 1);
    const second = twice ? await killAtBoundary('interrupt', temp.name) : null;
    const final = JSON.parse(execFileSync(process.execPath, [...flags, 'restart', temp.name],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 45_000 }));
    const pids = twice ? [first.pid, second.pid, final.pid] : [first.pid, final.pid];
    assert.equal(new Set(pids).size, pids.length);
    assert.equal(final.generation, twice ? 3 : 2);
    if (twice) {
      assert.equal(second.generation, 2);
      assert.equal(second.head, first.head);
      assert.ok(second.packet);
      assert.deepEqual(final.packet, second.packet);
    }
    assert.equal(final.head, first.head);
    assert.equal(final.checkpoint, first.checkpoint);
    const daily: [string, string][] = [...first.daily, ...final.daily];
    assert.equal(daily.length, 15);
    assert.equal(digest(daily.flat().join('')), expected[speed - 1]);
    return { speed, cut, pids, generation: final.generation, head: first.head,
      checkpoint: final.checkpoint, states: daily.map(p => p[0]), points: daily.map(p => p[1]) };
  } finally {
    temp.dispose();
  }
}

for (const speed of [1, 2, 3, 4, 5]) {
  test('D2 S3 SQLite V' + speed + ' | ten process interruptions', async t => {
    for (const cut of cuts) t.diagnostic('D2 DISK ' + JSON.stringify(await trial(speed, cut, false)));
  });
  test('D2 S3 SQLite V' + speed + ' | second interruption before any new checkpoint', async t => {
    t.diagnostic('D2 DISK ' + JSON.stringify(await trial(speed, 'pause', true)));
  });
}
