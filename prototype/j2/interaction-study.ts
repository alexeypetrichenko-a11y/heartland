// First seed and number of pairs of parameters. Each pair is tested
// synchronously and with its exact backlog, at all five initial speeds.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { paired } from './interactions.ts';
import { interaction, prediction } from './interaction-oracle.ts';

const first = Number(process.argv[2] ?? 1), count = Number(process.argv[3] ?? 532);
assert.ok(Number.isInteger(count) && count > 0 && first + count <= 533);
for (let start = first; start < first + count; start += 28) {
  const end = Math.min(start + 27, first + count - 1);
  const batch = createHash('sha256');
  let accepted = 0, denied = 0, lost = 0, refused = 0, delegated = 0, armed = 0;
  let targets = 0, taxes = 0n;
  for (let seed = start; seed <= end; seed++) {
    const s = interaction(seed), expected = prediction(s);
    let digest: string | undefined;
    for (const speed of [1, 2, 3, 4, 5] as const) {
      try {
        const sample = paired(seed, speed);
        digest ??= sample;
        assert.equal(sample, digest, 'Speed changed result');
      } catch (error) {
        console.error(JSON.stringify({ seed, speed, size: s.size, lag: s.lag, plans: s.plans }));
        throw error;
      }
    }
    batch.update(seed + ':' + digest + '\n');
    delegated += Number(s.handover);
    armed += Number(expected.active);
    accepted += expected.committed;
    denied += expected.targets.filter(o => o.denied).length;
    lost += expected.targets.filter(o => !o.allowed && !o.denied).length;
    refused += expected.refused;
    targets += s.size;
    taxes += expected.taxes;
  }
  assert.equal(accepted + denied + lost, targets);
  console.log(JSON.stringify({ first: start, last: end, pairs: (end - start + 1) * 5, targets,
    accepted, denied, lost, refused, delegated, armed, taxesU10000: String(taxes), sha256: batch.digest('hex') }));
}
