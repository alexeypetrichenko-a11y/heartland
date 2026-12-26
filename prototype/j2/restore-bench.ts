// One fresh process per size. Same weekly workload as history-bench.ts.
// node --expose-gc --experimental-strip-types restore-bench.ts 360 156
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { CampaignClock } from '../../src/game/campaignClock.ts';
import { EconomicAuthority, session, verifyOrders } from './authority.ts';
import { production } from './fixtures.ts';
import { start } from './fiscal.ts';
import { synthetic } from './territory.ts';
import { validateEconomy } from './validation.ts';

const now = () => performance.now();
const round = (n: number) => Math.round(n * 1000) / 1000;

function median(values: number[]) {
  return [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
}

function build(count: number, weeks: number) {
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
  let ns = 0n;
  for (let week = 1; week <= weeks; week++) {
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
    for (let d = 0; d < 7; d++) {
      ns += 500_000_000n;
      clock.advanceTo(ns);
      assert.ok(authority.step(data));
    }
    assert.equal(authority.statement(['P', ...local]).scanned, 1);
  }
  global.gc!();
  const captureUs: number[] = [], resumeUs: number[] = [];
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
  global.gc!();
  const t = now();
  const timer = clock.checkpoint(), image = authority.snapshot();
  const exportMs = round(now() - t);
  assert.equal(image.orders.length, 2 * weeks);
  assert.equal(image.economy.receipts.length, weeks * (count + 1));
  assert.ok(image.economy.receipts.every(r => r.result === 'applied'));
  return { timer, image, checkpointUs: round(median(captureUs)), resumeUs: round(median(resumeUs)), exportMs };
}

function bench(count: number, weeks: number) {
  // Drop the original authority before cloning the detached image a second time.
  const { timer, image, ...timings } = build(count, weeks);
  const due = timer(0n).status.due;
  global.gc!();
  const t0 = now();
  const report = validateEconomy(image.economy);
  const accountingMs = round(now() - t0);
  global.gc!();
  const t1 = now();
  verifyOrders(image, due);
  const orderChecksMs = round(now() - t1);
  global.gc!();
  const t2 = now();
  const restored = new EconomicAuthority(timer(0n), image);
  const detachedMs = round(now() - t2);
  assert.deepEqual(restored.recent(0).cash, image.economy.book.cash);
  assert.equal(restored.recent(0).cash[0].amount, 200 - weeks);
  assert.equal(restored.recent(0).day, 7 * weeks);
  assert.deepEqual(restored.connect('player').orders(), image.orders);
  const c = report.columns[0];
  const taxes = 14 * count * (30 * weeks + 2 * Math.floor(weeks / 2));
  assert.equal(c.flows.gdp, 250 * 14 * count * weeks);
  assert.equal(c.stocks.cash, 200 + 10 * count + taxes);
  assert.equal(c.flows.taxes, taxes);
  assert.equal(c.eliminated.transfers, weeks);
  image.economy.book.cash[0].amount = 0;
  assert.equal(restored.recent(0).cash[0].amount, 200 - weeks);
  return { count, weeks, platform: process.platform, arch: process.arch, node: process.version,
    ...timings, accountingMs, orderChecksMs, detachedMs,
    facts: 14 * weeks * count, effects: weeks * (count + 1), gdp: c.flows.gdp, taxes, cash: c.stocks.cash };
}

const [count, weeks] = process.argv.slice(2).map(Number);
assert.ok(Number.isInteger(count) && count > 0 && count <= 360);
assert.ok(Number.isInteger(weeks) && weeks > 0 && weeks <= 156);
assert.ok(global.gc, 'Use --expose-gc');
console.log(JSON.stringify(bench(count, weeks)));
