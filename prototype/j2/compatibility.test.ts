import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY } from '../../src/game/campaignClock.ts';
import { R1Bench } from '../../src/game/r1Settlement.ts';
import { R3Bench } from '../../src/game/r3Settlement.ts';
import { EconomicAuthority, session } from './authority.ts';
import { reconcile } from './consolidation.ts';
import { economicDay } from './fiscal.ts';
import { fixture, production, zero } from './fixtures.ts';
import { synthetic } from './territory.ts';
import type { DayPort } from './territory.ts';

test('J1-C R1 · one real driver for two independent ledgers, including a failed preparation', () => {
  const r1 = new R1Bench(1);
  const port: DayPort = {
    get status() { return r1.time; },
    beginDay: () => r1.begin(),
    settle: (day, result) => r1.finish(day, result === 'confirm'),
  };
  const initial = fixture(undefined, { A: { ...zero, income: 1000 } });
  const a = new EconomicAuthority(port, session(initial, 'parallel-R1', 'test', []));
  const sources = production(initial.world);
  sources[0].bases.income.base = 100;
  const rate = a.connect('player').submit({
    requestId: 'rate', after: 0,
    command: { kind: 'create', targets: [{ id: 'A', version: 1 }], grouping: 'independent',
      action: { kind: 'rate', tax: 'income', basisPoints: 2000 }, schedule: { mode: 'next' } },
  });
  assert.ok(rate.ok);
  assert.equal(r1.snapshot().openingSettledU, 37);
  r1.advanceTo(14n * DAY);
  for (let d = 1; d <= 14; d++) {
    if (d === 7) {
      assert.throws(() => a.step([]), /observation/);
      assert.equal(r1.time.confirmed, 6);
      assert.equal(r1.snapshot().weeks.length, 0);
    }
    assert.ok(a.step(sources));
    const { world, book, policy } = a.snapshot().economy;
    const witness = r1.snapshot();
    assert.equal(world.day, d);
    assert.deepEqual([witness.gameWeek, witness.economyWeek], [book.weeks.length + 1, book.weeks.length + 1]);
    assert.equal(policy[0].rates.income, witness.activeRateBps);
    assert.equal(reconcile(world, book, ['A']).columns[0].flows.taxes, witness.civilU);
  }
  assert.equal(r1.snapshot().civilU, 210);
  assert.equal(a.snapshot().economy.book.cash[1].amount, 230);
});

for (const returnNorth of [undefined, 4, 7] as const) {
  test('J1-C R3 · same 14 provincial facts, no second opening transfer · return ' + returnNorth, () => {
    const r3 = new R3Bench(1, { returnNorth });
    const w = synthetic(1);
    for (const p of w.provinces) p.economic = 'P';
    let e = fixture(w, {}, []);
    const sources = production(w);
    sources[0].valueAdded = 10;
    sources[1].valueAdded = 20;
    r3.advanceTo(7n * DAY);
    for (let d = 1; d <= 7; d++) {
      const day = r3.begin()!;
      const owner = d === returnNorth ? 'P' : 'Q';
      const candidate = economicDay(e, day, sources, [], d === 3 || d === 6 || d === returnNorth ? [{
        kind: 'control', id: 'control-' + d, day: d, province: d === 6 ? 'Sud' : 'Nord',
        administrative: owner, economic: owner, military: 'P',
      }] : []);
      assert.ok(r3.finish(day));
      e = candidate;
    }
    const { ledger } = r3.snapshot();
    const [week] = e.book.weeks;
    assert.deepEqual(week.facts.map(f => [f.day, f.province, f.beneficiary, f.version, f.amount]),
      ledger.facts.map(f => [f.day, f.province, f.beneficiary === 'provisional' ? 'Q' : f.beneficiary,
        f.version, f.amountU]));
    assert.deepEqual(ledger.estate.cashU, { P: 85, A: 35, B: 30 });
    assert.deepEqual(week.entries, []);
    assert.deepEqual(e.book.cash, []);
    assert.equal(reconcile(e.world, e.book, ['A']).columns[0].flows.gdp, 210);
  });
}
