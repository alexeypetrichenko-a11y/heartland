import test from 'node:test';
import assert from 'node:assert/strict';
import { paired } from './interactions.ts';
import { interaction } from './interaction-oracle.ts';

for (const seed of [1, 2, 27, 28, 48, 69, 150, 252, 489, 532]) {
  const s = interaction(seed);
  test('paired authority seed ' + seed + ' · ' + s.size + ' targets, ' + s.lag + ' days, ' + s.threshold, () => {
    assert.equal(paired(seed, 1), paired(seed, 5));
  });
}
