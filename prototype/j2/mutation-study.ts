// node --experimental-strip-types mutation-study.ts 1 20
import assert from 'node:assert/strict';
import { qualifyRestoration } from './mutations.ts';

const first = Number(process.argv[2] ?? 1), count = Number(process.argv[3] ?? 20);
assert.ok(Number.isInteger(first) && first > 0 && Number.isInteger(count) && count > 0 && first + count <= 10001);
const speeds = [1, 2, 3, 4, 5] as const;
for (let seed = first; seed < first + count; seed++) {
  const speed = speeds[(seed - 1) % speeds.length];
  console.log(JSON.stringify(qualifyRestoration(seed, speed)));
}
