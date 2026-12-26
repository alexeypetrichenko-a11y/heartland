import test from 'node:test';
import assert from 'node:assert/strict';
import { CampaignClock, DAY } from '../../src/game/campaignClock.ts';
import { nextDay, openDay, synthetic } from './territory.ts';
import { fixture, production, zero } from './fixtures.ts';
import { economicDay, start } from './fiscal.ts';
import { reconcile } from './consolidation.ts';

function week() {
  const clock = new CampaignClock({ firstDay: '2028-01-01', speed: 1 });
  clock.advanceTo(7n * DAY);
  return clock;
}

test('counterexample · reusing a test tariff must not propagate an A-only edit to B', () => {
  const world = synthetic();
  const common = { ...zero, income: 1000 };
  const initial = start(world, { cash: [], physical: [], instruments: [] },
    [{ territory: 'A', rates: common }, { territory: 'B', rates: common }]);
  const clock = week();
  const data = production(world, 0, 100);
  let state = initial;
  for (let d = 1; d <= 7; d++) {
    state = nextDay(clock, day => economicDay(state, day, data, d === 7 ? [{
      id: 'A-only', kind: 'rate', party: 'A', tax: 'income', basisPoints: 2000,
    }] : []))!;
  }
  assert.deepEqual(state.policy.map(p => p.rates.income), [2000, 1000]);
  assert.equal(common.income, 1000);
  assert.deepEqual(state.book.cash.map(c => c.amount), [140, 140]);
});

test('counterexample · missing a complete week of nonzero product can leave every cash account balanced', () => {
  const clock = week();
  let state = fixture();
  for (let d = 1; d <= 7; d++) {
    state = nextDay(clock, day => economicDay(state, day, production(state.world, 3)))!;
  }
  assert.equal(reconcile(state.world, state.book, ['A', 'B']).columns[0].flows.gdp, 84);
  state.book.weeks.pop();
  assert.throws(() => reconcile(state.world, state.book, ['A', 'B']), /Missing settlement/);
});

test('counterexample · later control cannot conceal an impossible intermediate holder', () => {
  const clock = week();
  const w = synthetic();
  assert.throws(() => nextDay(clock, day => openDay(w, day, [
    { id: 'impossible', kind: 'control', day: 1, province: 'Nord', administrative: 'X', economic: 'X', military: 'P' },
    { id: 'return', kind: 'control', day: 1, province: 'Nord', administrative: 'P', economic: 'A', military: 'P' },
  ])), /Invalid province/);
  assert.equal(clock.status.confirmed, 0);
});

test('counterexample · a zero-tax product must still belong to the controller on its day', () => {
  const clock = week();
  let state = fixture();
  for (let d = 1; d <= 7; d++) {
    state = nextDay(clock, day => economicDay(state, day, production(state.world, 3), [], d === 3 ? [{
      id: 'north', kind: 'control', day: d, province: 'Nord', administrative: 'Q', economic: 'Q', military: 'P',
    }] : []))!;
  }
  assert.equal(reconcile(state.world, state.book, ['Q']).columns[0].flows.controlledProduct, 15);
  state.book.weeks[0].facts[0].beneficiary = 'Q'; // D1, two days early
  assert.throws(() => reconcile(state.world, state.book, ['Q']), /Control mismatch/);
});
