import test from 'node:test';
import assert from 'node:assert/strict';
import { execute, perimeter } from './campaign-driver.ts';
import { reconcile } from './consolidation.ts';
import { minimize, qualify } from './qualify.ts';
import { scenario } from './scenarios.ts';

for (const seed of [1, 8, 39, 101, 178, 781, 1000]) {
  test('independent balances, mutation and five speeds · seed ' + seed, () => {
    const result = qualify(scenario(seed));
    assert.ok(result.late === 2 || result.late === 3);
    assert.equal(result.mutation, seed % 10);
    assert.equal(result.hash.length, 64);
  });
}

test('reducer retains a conflicting pair, ignores another failure and does not change inputs', () => {
  const original = scenario(72);
  const keep = minimize(original, 'pair', s => {
    const ids = s.intents.map(o => o.id);
    if (ids.includes('opposed1') && ids.includes('opposed2')) throw new Error('pair');
    throw new Error('different');
  });
  assert.deepEqual(keep.sort(), ['opposed1', 'opposed2']);
  assert.deepEqual(original, scenario(72));
});

test('seed 9 · zero orders · W1 adjustment catches a payer omitted from an attempted coordinated edit', () => {
  const s = scenario(9);
  s.intents = [];
  const { world, book } = execute(s, 1).state.economy;
  const w = book.weeks[0];
  w.facts[0].taxes[0].payer = w.sources![0][4] = 'coordinated';
  assert.throws(() => reconcile(world, book, perimeter), /Tax adjustment mismatch W1/);
  assert.equal(qualify(s).mutation, 9);
});
