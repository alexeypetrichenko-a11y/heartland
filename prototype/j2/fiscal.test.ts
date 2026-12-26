import test from 'node:test';
import assert from 'node:assert/strict';
import { CampaignClock, DAY } from '../../src/game/campaignClock.ts';
import { nextDay, synthetic } from './territory.ts';
import { fixture, production, zero } from './fixtures.ts';
import { economicDay } from './fiscal.ts';
import type { Economy, Instruction, Production } from './fiscal.ts';
import { reconcile } from './consolidation.ts';
import { ministries } from './ledger.ts';

function play(initial: Economy) {
  const port = new CampaignClock({ firstDay: '2028-01-01', speed: 1 });
  let state = initial;
  return {
    port,
    get state() { return state; },
    run(end: number, inputs: Production[], commands: Instruction[] = []) {
      port.advanceTo(DAY * BigInt(end));
      while (port.status.confirmed < end) {
        state = nextDay(port, day => economicDay(state, day, inputs, day.number === end ? commands : []))!;
      }
      return state;
    },
  };
}

test('C · R1 civil 70 + 140, D7 still at 10%, no posting of the opening 37', () => {
  const w = synthetic();
  const run = play(fixture(w, { A: { ...zero, income: 1000 } }));
  const data = production(w);
  data[0].bases.income.base = 100;
  const decision: Instruction = { id: 'tax-A', kind: 'rate', party: 'A', tax: 'income', basisPoints: 2000 };
  const partial = run.run(6, data);
  assert.equal(partial.pending.length, 24);
  assert.deepEqual(partial.book.cash, partial.book.opening.cash);
  const first = run.run(7, data, [decision]);
  assert.equal(first.receipts[0].effectiveDay, 8);
  assert.equal(first.pending.length, 0);
  assert.equal(first.book.cash[1].amount, 90);
  const { book, world } = run.run(14, data);
  assert.deepEqual(book.weeks.map(w => w.facts.at(-4)!.taxes[0].basisPoints), [1000, 2000]);
  assert.deepEqual([1, 2].map(n => reconcile(world, book, ['A'], n).columns[0].flows.taxes), [210, 140]);
  assert.equal(first.book.cash[1].amount, 90);
  assert.equal(book.cash[1].amount, 230);
});

test('C · two territorial policies, three separate bases, GDP counted once', () => {
  const w = synthetic();
  const run = play(fixture(w, {
    A: { income: 1000, corporate: 500, consumption: 2000 },
    B: { income: 500, corporate: 1500, consumption: 1000 },
  }));
  const data = production(w, 250, 100, 200, 100);
  const { world, book } = run.run(7, data);
  const report = (...members: string[]) => reconcile(world, book, members).columns[0].flows;
  const a = report('A'), b = report('B'), all = report('P', 'A', 'B');
  assert.deepEqual([a.income, a.corporate, a.consumption, a.taxes], [140, 140, 280, 560]);
  assert.deepEqual([b.income, b.corporate, b.consumption, b.taxes], [70, 420, 140, 630]);
  assert.deepEqual([all.gdp, all.taxes, all.budgetBalance], [7000, 1190, 1190]);
  assert.equal(book.weeks[0].facts[0].taxes[1].payer, 'firms/Nord');
});

test('C · dated beneficiary survives control changes, same territorial GDP', () => {
  const w = synthetic();
  let s = fixture(w, { A: { ...zero, income: 1000 } });
  const port = new CampaignClock({ firstDay: '2028-01-01', speed: 1 });
  port.advanceTo(7n * DAY);
  const inputs = production(w);
  inputs[0].valueAdded = 10;
  inputs[1].valueAdded = 20;
  inputs[0].bases.income.base = 100;
  inputs[1].bases.income.base = 200;
  for (let d = 1; d <= 7; d++) {
    s = nextDay(port, day => economicDay(s, day, inputs, [], d === 3 || d === 6 ? [{
      day: d, id: 'control/' + d, kind: 'control', province: d === 3 ? 'Nord' : 'Sud',
      administrative: 'Q', economic: 'Q', military: 'P',
    }] : []))!;
  }
  const a = reconcile(s.world, s.book, ['A']).columns[0];
  const q = reconcile(s.world, s.book, ['Q']).columns[0];
  assert.deepEqual([a.flows.gdp, a.flows.controlledProduct, q.flows.controlledProduct], [210, 120, 90]);
  assert.deepEqual([a.stocks.cash, q.stocks.cash], [140, 90]);
});

test('C · invalid bases, fractions and missing observations abort the day without rounding', () => {
  const run = play(fixture(synthetic(), { A: { ...zero, corporate: 333 } }));
  const data = production(run.state.world, 1, 0, 1);
  assert.throws(() => run.run(1, data), /Fractional/);
  assert.throws(() => run.run(1, data.slice(1)), /one observation/);
  data[0].bases.corporate.base = -1;
  assert.throws(() => run.run(1, data), /Invalid quantity/);
  assert.equal(run.port.status.confirmed, 0);
  assert.equal(run.state.pending.length, 0);
  assert.equal(run.run(1, production(run.state.world)).pending.length, 4);
});

test('C · eight ministries, no pooling or payment on commitment, one explicit discharge', () => {
  const run = play(fixture());
  const data = production(run.state.world);
  const commitment = {
    kind: 'commit', id: 'clinic', party: 'A', payee: 'hospital', due: 14, amount: 15,
    currency: 'U', ministry: 'health',
  } as const;
  const pay = { kind: 'pay', id: 'early', party: 'A', commitment: 'clinic' } as const;
  const first = run.run(7, data, [
    ...ministries.map(ministry => ({
      kind: 'authorize' as const, id: ministry, party: 'A', currency: 'U', amount: 20, ministry,
    })), commitment, { ...commitment, id: 'extra', amount: 6 },
    { ...commitment, id: 'other', currency: 'M' }, pay,
  ]);
  assert.deepEqual(first.receipts.slice(-3).map(r => r.result), ['over-budget', 'over-budget', 'not-due']);
  assert.deepEqual(first.book.cash, first.book.opening.cash);
  const report = reconcile(first.world, first.book, ['A']);
  assert.equal(report.budgets.length, 8);
  assert.equal(report.columns[0].stocks.commitments, 15);
  assert.deepEqual(report.outstanding, [commitment]);
  const second = run.run(14, data, [pay, { ...pay, id: 'valid' }, { ...pay, id: 'fresh' }]);
  assert.equal(second.book.cash[1].amount, 5);
  assert.deepEqual(second.receipts.slice(-2).map(r => r.result), ['applied', 'already-paid']);
  const paid = reconcile(second.world, second.book, ['A']);
  assert.deepEqual(paid.budgets.find(l => l.ministry === 'health'), {
    party: 'A', ministry: 'health', currency: 'U', authorized: 20, committed: 15, spent: 15,
    payable: 0, available: 5,
  });
  assert.equal(paid.columns[0].flows.expenses, 15);
  assert.equal(paid.columns[0].stocks.commitments, 0);
});

test('C · insufficient treasury leaves the central obligation outstanding, no implicit debt', () => {
  const run = play(fixture());
  const line = { party: 'P', amount: 101, currency: 'U', ministry: 'research' } as const;
  const { world, book, receipts } = run.run(7, production(run.state.world), [
    { ...line, kind: 'authorize', id: 'fund' },
    { ...line, kind: 'commit', id: 'grant', due: 7, payee: 'university' },
    { kind: 'pay', id: 'payment', party: 'P', commitment: 'grant' },
  ]);
  assert.equal(receipts[2].result, 'insufficient-funds');
  const { stocks } = reconcile(world, book, ['P']).columns[0];
  assert.deepEqual([stocks.cash, stocks.debt, stocks.commitments], [100, 0, 101]);
});
