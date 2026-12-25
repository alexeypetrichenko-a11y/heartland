// Usage: node --expose-gc --experimental-strip-types prototype/j2/benchmark.ts [size ...]
// One JSON line per run. Runtime measurements never enter a campaign.
import { strict as assert } from 'node:assert';
import { performance } from 'node:perf_hooks';
import { CampaignClock } from '../../src/game/campaignClock.ts';
import { EconomicAuthority, session } from './authority.ts';
import { reconcile } from './consolidation.ts';
import { production } from './fixtures.ts';
import { start } from './fiscal.ts';
import { synthetic } from './territory.ts';

const now = () => performance.now();
const round = (n: number) => Math.round(n * 1000) / 1000;

function bench(count: number, weeks: number, run: number) {
  global.gc?.();
  const before = process.memoryUsage().heapUsed;
  const t0 = now();
  const world = synthetic(count);
  const local = world.territories.map(t => t.id);
  const opening = {
    cash: ['P', ...local].map(party => ({ party, currency: 'U', amount: party === 'P' ? 100 : 10 })),
    instruments: [], physical: [],
  };
  const initial = start(world, opening, local.map(territory => ({
    territory, rates: { income: 1000, corporate: 500, consumption: 2000 },
  })));
  const data = production(world, 250, 100, 200, 50);
  let clock = new CampaignClock({ firstDay: '2028-01-01', speed: 5 });
  let authority = new EconomicAuthority(clock, session(initial, 'bench', 'size-' + count, []));
  let player = authority.connect('player');
  const createMs = round(now() - t0);
  const cycles: number[] = [], closes: number[] = [], admissions: number[] = [], daily: number[] = [];
  let ns = 0n, copyMs = 0, resumeMs = 0, peak = before;
  for (let week = 1; week <= weeks; week++) {
    const begin = now();
    const after = (week - 1) * 7;
    // One explicit remittance per week, and an independent fiscal group
    // covering all territories. Rates alternate between 10% and 12%.
    const targets = player.targets();
    const send = player.submit({
      requestId: 'move/' + week, after, command: {
        kind: 'create', grouping: 'together', targets: targets.slice(0, 2),
        action: { kind: 'transfer', currency: 'U', amount: 1 }, schedule: { mode: 'next' },
      },
    });
    const rates = player.submit({
      requestId: 'rates/' + week, after, command: {
        kind: 'create', grouping: 'independent', targets: targets.slice(1),
        action: { kind: 'rate', tax: 'income', basisPoints: week % 2 ? 1200 : 1000 }, schedule: { mode: 'next' },
      },
    });
    assert.ok(send.ok && rates.ok);
    admissions.push(round(now() - begin));
    for (let day = 1; day <= 7; day++) {
      const t = now();
      ns += 500_000_000n;
      clock.advanceTo(ns);
      assert.ok(authority.step(data));
      if (day === 7) closes.push(round(now() - t));
      else daily.push(round(now() - t));
    }
    cycles.push(round(now() - begin));
    peak = Math.max(peak, process.memoryUsage().heapUsed);
    if (week === 26) {
      const t = now();
      const checkpoint = clock.checkpoint();
      const snapshot = authority.snapshot();
      copyMs = round(now() - t);
      const resume = now();
      clock = checkpoint(0n);
      ns = 0n;
      authority = new EconomicAuthority(clock, snapshot);
      player = authority.connect('player');
      assert.ok(clock.resume(0n));
      resumeMs = round(now() - resume);
    }
  }
  const end = now();
  const { economy, orders } = authority.snapshot();
  const exportMs = round(now() - end);
  const audit = now();
  const report = reconcile(economy.world, economy.book, ['P', ...local]);
  const reconcileMs = round(now() - audit);
  const c = report.columns[0];
  const base = 100 + 10 * count;
  const total = 14 * count * (30 * weeks + 2 * Math.floor(weeks / 2));
  assert.equal(orders.length, 2 * weeks);
  assert.equal(economy.receipts.length, weeks * (count + 1));
  assert.ok(economy.receipts.every(r => r.result === 'applied'));
  assert.equal(c.stocks.cash, base + total);
  assert.equal(c.flows.taxes, total);
  assert.equal(c.flows.gdp, 250 * 14 * count * weeks);
  assert.equal(c.eliminated.transfers, weeks);
  assert.equal(economy.book.cash[0].amount, 100 - weeks);
  assert.equal(economy.book.cash[1].amount, 10 + total / count + weeks);
  assert.equal(clock.status.backlog, 0);
  return {
    count, run, weeks, platform: process.platform, arch: process.arch, node: process.version,
    createMs, copyMs, resumeMs, exportMs, reconcileMs,
    sampledHeapDeltaMiB: round((peak - before) / 1048576),
    gdp: c.flows.gdp, taxes: total, cash: c.stocks.cash, effects: economy.receipts.length,
    admissions, daily, closes, cycles,
  };
}

const sizes = process.argv.slice(2).map(Number);
for (const n of sizes.length ? sizes : [60, 240, 360]) {
  assert.ok(Number.isInteger(n) && n > 0 && n <= 360);
  bench(n, 3, 0);
  for (let run = 1; run <= 3; run++) console.log(JSON.stringify(bench(n, 52, run)));
}
