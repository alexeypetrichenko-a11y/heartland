import assert from 'node:assert/strict';
import { CampaignClock, DAY } from '../../src/game/campaignClock.ts';
import { reconcile } from './consolidation.ts';
import { fixture, production, zero } from './fixtures.ts';
import { economicDay } from './fiscal.ts';
import { nextDay, synthetic } from './territory.ts';

// Ten 52-week years plus a terminal week so a nonzero residue remains visible.
// Expected amounts are accumulated from the inputs in ten-thousandths.
const weeks = 521;
const world = synthetic(4);
const base = [1, 1, 101, 10001];
const rates = [1500, 100, 1500, 1500];
const names = world.territories.map(t => t.id);
const data = production(world);
data.forEach((p, i) => { p.bases.income.base = base[Math.floor(i / 2)]; });
const policy = Object.fromEntries(names.map((n, i) => [n, { ...zero, income: rates[i] }]));

for (const mode of ['exact', 'carry', 'nearest'] as const) {
  const clock = new CampaignClock({ firstDay: '2028-01-01', speed: 1 });
  let e = fixture(world, policy, [], mode);
  for (let week = 1; week <= weeks; week++) {
    clock.advanceTo(BigInt(week * 7) * DAY);
    for (let i = 0; i < 7; i++) e = nextDay(clock, day => economicDay(e, day, data))!;
  }
  let collected = 0n;
  const rows = names.map((party, i) => {
    const expected = BigInt(weeks * 14) * BigInt(base[i]) * BigInt(rates[i]);
    const row = e.book.cash.find(c => c.party === party);
    const paid = BigInt(row?.amount ?? 0) * 10000n + BigInt(row?.parts ?? 0);
    const adjustments = e.book.weeks.flatMap(w => w.adjustments ?? []).filter(a => a.party === party);
    const residual = (e.book.residues ?? []).filter(([key]) => JSON.parse(key)[0] === party)
      .reduce((n, [, value]) => n + BigInt(value), 0n);
    const rounding = adjustments.reduce((n, a) => n + BigInt(a.rounding), 0n);
    assert.equal(paid + residual, expected + rounding);
    if (mode === 'exact') assert.equal(paid, expected);
    if (mode === 'carry') assert.equal(paid, 2n * (expected / 20000n) * 10000n);
    if (mode === 'nearest') {
      // None of these four inputs produces a tie.
      assert.equal(paid, (BigInt(7 * base[i] * rates[i]) + 5000n) / 10000n * 10000n * BigInt(weeks * 2));
    }
    collected += paid;
    return { party, base: base[i], bps: rates[i], expected, paid, residual, rounding, bias: paid - expected };
  });
  const result = reconcile(e.world, e.book, names).columns[0];
  const [whole, fraction = ''] = String(result.stocks.cash).split('.');
  assert.equal(BigInt(whole + fraction.padEnd(4, '0')), collected);
  assert.equal(result.flows.taxes, result.stocks.cash);
  console.log(JSON.stringify({ weeks, mode, unit: '1/10000 U', rows, collected },
    (_, v) => typeof v === 'bigint' ? String(v) : v));
}
