// node --expose-gc --experimental-strip-types history-bench.ts 360 52
// One process per size and horizon. No timer is used by the simulation.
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

function median(values: number[]) {
  return [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
}

function bench(count: number, weeks: number) {
  global.gc?.();
  const before = process.memoryUsage().heapUsed;
  const t0 = now();
  const world = synthetic(count);
  const local = world.territories.map(t => t.id);
  const opening = {
    cash: ['P', ...local].map(party => ({ party, currency: 'U', amount: party === 'P' ? 200 : 10 })),
    instruments: [], physical: [],
  };
  const initial = start(world, opening, local.map(territory => ({
    territory, rates: { income: 1000, corporate: 500, consumption: 2000 },
  })));
  const data = production(world, 250, 100, 200, 50);
  const clock = new CampaignClock({ firstDay: '2028-01-01', speed: 5 });
  const authority = new EconomicAuthority(clock, session(initial, 'bench', 'size-' + count, []));
  const player = authority.connect('player');
  const createMs = round(now() - t0);
  const cycles: number[] = [], closes: number[] = [], admissions: number[] = [], daily: number[] = [];
  const incremental: number[] = [];
  let ns = 0n, peak = before;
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
    const t = now();
    const update = authority.statement(['P', ...local]);
    incremental.push(round(now() - t));
    assert.equal(update.scanned, 1);
    assert.equal(update.report.columns[0].flows.gdp, 250 * 14 * count * week);
  }
  const elapsedMs = round(now() - t0);
  global.gc?.();
  const retainedMiB = round((process.memoryUsage().heapUsed - before) / 1048576);
  const statement = authority.statement(['P', ...local]);
  assert.equal(statement.scanned, 0);
  const captureUs: number[] = [], resumeUs: number[] = [], recentMs: number[] = [];
  for (let i = 0; i < 111; i++) {
    const t = now();
    const timer = clock.checkpoint(), point = authority.checkpoint();
    const mid = now();
    const branch = point.resume(timer(0n));
    const end = now();
    if (i >= 10) {
      captureUs.push((mid - t) * 1000);
      resumeUs.push((end - mid) * 1000);
    }
    assert.equal(branch.recent(0).day, weeks * 7);
  }
  for (let i = 0; i < 5; i++) {
    const t = now();
    const recent = authority.recent();
    recentMs.push(round(now() - t));
    assert.equal(recent.weeks[0].number, weeks);
    assert.equal(recent.receipts.length, count + 1);
  }
  const fullMs: number[] = [];
  let reconcileMs = 0;
  function reference(final: boolean) {
    global.gc?.();
    const t = now();
    const timer = clock.checkpoint(), all = authority.snapshot();
    fullMs.push(round(now() - t));
    assert.equal(timer(0n).status.confirmed, 7 * weeks);
    const { economy, orders } = all;
    peak = Math.max(peak, process.memoryUsage().heapUsed);
    assert.equal(economy.book.weeks.length, weeks);
    assert.equal(economy.book.weeks[0].facts.length, 14 * count);
    assert.equal(orders.length, 2 * weeks);
    assert.equal(economy.receipts.length, weeks * (count + 1));
    assert.ok(economy.receipts.every(r => r.result === 'applied'));
    if (final) {
      const audit = now();
      const report = reconcile(economy.world, economy.book, ['P', ...local]);
      reconcileMs = round(now() - audit);
      assert.deepEqual(report, statement.report);
      assert.equal(economy.book.cash[0].amount, 200 - weeks);
    }
    economy.book.cash[0].amount = 0;
    assert.equal(authority.recent(0).cash[0].amount, 200 - weeks);
  }
  reference(false); reference(false); reference(true);
  const c = statement.report.columns[0];
  const total = 14 * count * (30 * weeks + 2 * Math.floor(weeks / 2));
  assert.equal(c.stocks.cash, 200 + 10 * count + total);
  assert.equal(c.flows.taxes, total);
  assert.equal(c.eliminated.transfers, weeks);
  assert.equal(clock.status.backlog, 0);
  const reduction = 100 * (1 - median(captureUs) / (1000 * median(fullMs)));
  return {
    count, weeks, platform: process.platform, arch: process.arch, node: process.version, createMs, elapsedMs,
    checkpointUs: round(median(captureUs)), resumeUs: round(median(resumeUs)), fullMs,
    medianFullMs: median(fullMs), reductionPercent: Number(reduction.toFixed(6)),
    recentMs: median(recentMs), incrementalMs: median(incremental), reconcileMs, retainedMiB,
    sampledHeapMiB: round((peak - before) / 1048576),
    admissionMs: median(admissions), dayMs: median(daily), closeMs: median(closes), weekMs: median(cycles),
    gdp: c.flows.gdp, taxes: total, cash: c.stocks.cash, eliminations: c.eliminated.transfers,
    effects: weeks * (count + 1), facts: 14 * weeks * count,
  };
}

const [count, weeks] = process.argv.slice(2).map(Number);
assert.ok(Number.isInteger(count) && count > 0 && count <= 360);
assert.ok(Number.isInteger(weeks) && weeks > 0 && weeks <= 156);
assert.ok(global.gc, 'Use --expose-gc');
console.log(JSON.stringify(bench(count, weeks)));
