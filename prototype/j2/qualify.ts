import assert from 'node:assert/strict';
import { execute } from './campaign-driver.ts';
import { challenge, compare, digest } from './campaign-review.ts';
import { oracle } from './oracle.ts';
import type { Script } from './scenarios.ts';

export function qualify(s: Script) {
  const expected = oracle(s);
  let hash = '', mutation = -1, late = 0;
  for (const speed of [1, 2, 3, 4, 5] as const) {
    try {
      const run = execute(s, speed);
      compare(s, run, expected);
      late += Number(run.late);
      const signature = digest(run);
      if (speed === 1) {
        hash = signature;
        mutation = challenge(s, run, expected);
        assert.equal(digest(run), hash, 'mutation leaked into the witness');
      } else assert.equal(signature, hash, 'divergent replay');
    } catch (error) {
      throw new Error('V' + speed + ' ' + signatureOf(error), { cause: error });
    }
  }
  return { hash, mutation, late, expected };
}

export function signatureOf(error: unknown) {
  return String(error instanceof Error ? error.message : error).split('\n')[0];
}

// Keep the same seed, input data, handovers, failure signature and speed.
// Iterate to a fixed point: no single remaining intent can be removed.
export function minimize(script: Script, signature: string, run: (s: Script) => unknown = qualify) {
  let current = script;
  for (let i = 0; i < current.intents.length;) {
    const candidate = { ...current, intents: current.intents.filter((_, n) => n !== i) };
    try { run(candidate); } catch (error) {
      if (signatureOf(error) === signature) {
        current = candidate;
        i = 0;
        continue;
      }
    }
    i++;
  }
  return current.intents.map(op => op.id);
}
