import test from 'node:test';
import assert from 'node:assert/strict';
import { CampaignClock, DAY } from '../../src/game/campaignClock.ts';
import { nextDay } from './territory.ts';
import type { Transfer } from './ledger.ts';
import { reconcile } from './consolidation.ts';
import { economicDay, lookup } from './fiscal.ts';
import { fixture, production } from './fixtures.ts';

const forward: Transfer = { kind: 'transfer', id: 'P/A/15', from: 'P', to: 'A', currency: 'U', amount: 15 };
const back: Transfer = { ...forward, id: 'A/P/15', from: 'A', to: 'P' };

function setup(state = fixture()) {
  const clock = new CampaignClock({ firstDay: '2028-01-01', speed: 1 });
  const data = production(state.world);
  clock.advanceTo(14n * DAY);
  function run(end: number, inputs: Transfer[] = [], fault = false) {
    while (clock.status.confirmed < end) {
      state = nextDay(clock, day => {
        const candidate = economicDay(state, day, data, day.number === end ? inputs : []);
        if (fault && day.number === end) throw new Error('injected before publication');
        return candidate;
      })!;
    }
    return state;
  }
  return { clock, run, snapshot: () => structuredClone(state) };
}

test('D · fresh scenario only, 100/20/30 to 85/35/30, 150 consolidated and no external revenue', () => {
  const trial = setup();
  const start = trial.snapshot();
  assert.deepEqual(start.book.cash.map(c => c.amount), [100, 20, 30]);
  assert.equal(lookup(start, forward).kind, 'new');
  const end = trial.run(7, [forward, { ...forward }]);
  assert.deepEqual(end.book.cash.map(c => c.amount), [85, 35, 30]);
  const all = reconcile(end.world, end.book, ['P', 'A', 'B']);
  assert.deepEqual(all.eliminated, [{ kind: 'transfers', id: 'P/A/15', currency: 'U', amount: 15 }]);
  assert.equal(all.columns[0].stocks.cash, 150);
  assert.ok(Object.values(all.columns[0].flows).every(x => x === 0));
  assert.equal(reconcile(end.world, end.book, ['A']).columns[0].flows.transfersIn, 15);
  assert.equal(reconcile(end.world, end.book, ['P', 'B']).columns[0].flows.transfersOut, 15);
  assert.deepEqual(end.book.weeks[0].entries, [forward]);
  assert.equal(end.receipts.length, 1);
  // Loss of acknowledgement, detached replay, reversed property order and a changed request.
  const recovered = JSON.parse(JSON.stringify(end));
  const answer = lookup(recovered, { currency: 'U', from: 'P', kind: 'transfer', to: 'A', amount: 15, id: 'P/A/15' });
  assert.equal(answer.kind, 'known');
  assert.deepEqual(answer.receipt, end.receipts[0]);
  for (const diff of [{ amount: 16 }, { currency: 'M' }, { to: 'B' }, { from: 'B' }]) {
    assert.equal(lookup(recovered, { ...forward, ...diff }).kind, 'conflict');
  }
  const next = trial.run(14, [forward, back]);
  assert.deepEqual(next.book.weeks[1].entries, [back]);
  assert.deepEqual(next.book.cash, start.book.cash);
  assert.equal(next.receipts.length, 2);
});

test('D · rollback of both legs, receipts, clock and pending week on failure or identity conflict', () => {
  const trial = setup();
  const before = trial.run(6);
  assert.throws(() => trial.run(7, [forward], true), /before publication/);
  assert.deepEqual(trial.snapshot(), before);
  assert.throws(() => trial.run(7, [forward, { ...forward, amount: 16 }]), /Request conflict/);
  assert.equal(trial.clock.status.confirmed, 6);
  assert.deepEqual(trial.snapshot(), before);
  assert.deepEqual(trial.run(7, [forward]).book.cash.map(c => c.amount), [85, 35, 30]);
});

test('D · insufficient funds are terminal, including competing debits and separate currencies', () => {
  const trial = setup();
  const fail = { ...forward, id: 'too-much', amount: 86 };
  const failed = trial.run(7, [forward, fail, { ...forward, id: 'wrong-money', currency: 'M' }]);
  assert.deepEqual(failed.receipts.map(r => r.result), ['applied', 'insufficient-funds', 'insufficient-funds']);
  assert.deepEqual(failed.book.cash.map(c => c.amount), [85, 35, 30]);
  const funded = trial.run(14, [back, fail]);
  assert.deepEqual(funded.book.cash.map(c => c.amount), [100, 20, 30]);
  assert.equal(funded.receipts.length, 4);
  assert.deepEqual(lookup(funded, fail), { kind: 'known', receipt: failed.receipts[1] });
});

test('D · invalid directions and amounts do not cause redistribution or a partial movement', () => {
  const bad = [{ from: 'B' }, { to: 'P' }, { to: 'Q' }, { to: 'outside' },
    { amount: 0 }, { amount: -1 }, { amount: 1.5 }, { amount: Number.MAX_SAFE_INTEGER + 1 }];
  const end = setup().run(7, bad.map((diff, i) => ({ ...forward, ...diff, id: 'bad/' + i })));
  assert.equal(end.receipts.length, bad.length);
  assert.ok(end.receipts.every(r => r.result === 'invalid-transfer'));
  assert.deepEqual(end.book.cash, end.book.opening.cash);
  assert.equal(end.book.weeks[0].entries.length, 0);
});

test('D · overflow at destination cannot debit the sender', () => {
  const state = fixture();
  for (const balances of [state.book.cash, state.book.opening.cash]) balances[1].amount = Number.MAX_SAFE_INTEGER;
  const trial = setup(state);
  const six = trial.run(6);
  assert.throws(() => trial.run(7, [forward]), /exact integer/);
  assert.deepEqual(trial.snapshot(), six);
});
