import test from 'node:test';
import assert from 'node:assert/strict';
import { CampaignClock, DAY } from '../../src/game/campaignClock.ts';
import { reconcile } from './consolidation.ts';
import { production, zero } from './fixtures.ts';
import { economicDay, start } from './fiscal.ts';
import type { Instruction } from './fiscal.ts';
import { nextDay, synthetic } from './territory.ts';

const max = Number.MAX_SAFE_INTEGER;
function direct(initialA: number, inputs: Instruction[]) {
  const w = synthetic();
  const clock = new CampaignClock({ firstDay: '2028-01-01', speed: 1 });
  let e = start(w, { cash: [
    { party: 'A', currency: 'U', amount: initialA }, { party: 'P', currency: 'U', amount: 1 },
  ], physical: [], instruments: [] }, w.territories.map(t => ({ territory: t.id, rates: zero })));
  const data = production(w, 0, 1);
  clock.advanceTo(14n * DAY);
  for (let d = 1; d <= 14; d++) {
    e = nextDay(clock, day => economicDay(e, day, data, d === 7 ? inputs : []))!;
  }
  assert.equal(clock.status.confirmed, 14);
  return { e, report: reconcile(e.world, e.book, ['P', 'A', 'B']) };
}

test('direct API · explicit business refusals for malformed allocations and commitments', () => {
  const line = { party: 'A', currency: 'U', ministry: 'health' } as const;
  const inputs = [-1, 0, 0.1, max + 1, NaN, Infinity].flatMap((amount, i): Instruction[] => [
    { ...line, amount, kind: 'authorize', id: 'auth' + i },
    { ...line, amount, kind: 'commit', id: 'commit' + i, payee: 'hospital', due: 7 },
  ]);
  const { e, report } = direct(0, [...inputs, { ...line, amount: 1, kind: 'authorize', id: 'ok' }]);
  assert.deepEqual(e.receipts.map(r => r.result), [...Array(12).fill('invalid-budget'), 'applied']);
  assert.equal(report.budgets[0].authorized, 1);
  assert.equal(report.outstanding.length, 0);
});

test('direct API · batch overflow is a receipt and independent action still executes', () => {
  const { e } = direct(max, [
    { kind: 'transfer', id: 'one', from: 'P', to: 'A', currency: 'U', amount: 1 },
    { kind: 'transfer', id: 'two', from: 'P', to: 'B', currency: 'U', amount: 1 },
  ]);
  assert.deepEqual(e.receipts.map(r => r.result), ['numeric-limit', 'applied']);
  assert.deepEqual(e.book.cash.map(c => c.amount), [max, 0, 1]);
});

test('direct API · 15% after D7 has an exact default without any queue', () => {
  const { report } = direct(0, [
    { kind: 'rate', id: 'vote', party: 'A', tax: 'income', basisPoints: 1500 },
  ]);
  assert.equal(report.columns[0].flows.income, '2.1');
});
