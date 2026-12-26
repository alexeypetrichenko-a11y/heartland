// node --experimental-strip-types campaigns-bis.ts [first seed] [count] [id1,id2,...]
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { minimize, qualify, signatureOf } from './qualify.ts';
import { scenario } from './scenarios.ts';

const first = Number(process.argv[2] ?? 1), count = Number(process.argv[3] ?? 1000);
const keep = process.argv[4]?.split(',');
assert.ok(Number.isInteger(count) && count > 0 && first + count <= 0x100000000);

for (let start = first; start < first + count; start += 100) {
  const last = Math.min(start + 99, first + count - 1);
  const batch = createHash('sha256');
  const counts: Record<string, number> = {};
  const mutations = Array<number>(10).fill(0);
  const methods = { exact: 0, carry: 0, nearest: 0 };
  const totals = { U: 0n, M: 0n };
  let triggered = 0, late = 0, after7 = 0, admitted = 0;
  for (let seed = start; seed <= last; seed++) {
    const s = scenario(seed);
    if (keep) s.intents = s.intents.filter(o => keep.includes(o.id));
    try {
      const result = qualify(s);
      methods[s.mode]++;
      triggered += Number(result.expected.conditionDay === 14);
      after7 += Number(s.after === 7);
      late += result.late;
      admitted += s.intents.length;
      mutations[result.mutation]++;
      for (const o of result.expected.outcomes) counts[o.result] = (counts[o.result] ?? 0) + 1;
      for (const [k, value] of result.expected.cash) totals[k.endsWith('/U') ? 'U' : 'M'] += value;
      batch.update(seed + ':' + result.hash + '\n');
    } catch (error) {
      const failure = signatureOf(error);
      console.error(JSON.stringify({ seed, failure, keep: minimize(s, failure) }));
      throw error;
    }
  }
  console.log(JSON.stringify({ first: start, last, trajectories: (last - start + 1) * 5, late, methods, after7,
    triggered, admitted, counts, mutations, closingU10000: String(totals.U), closingM10000: String(totals.M),
    sha256: batch.digest('hex') }));
}
