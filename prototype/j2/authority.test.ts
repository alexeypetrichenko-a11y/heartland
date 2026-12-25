import test from 'node:test';
import assert from 'node:assert/strict';
import { CampaignClock, DAY } from '../../src/game/campaignClock.ts';
import type { Target } from '../../src/game/orderSchedule.ts';
import { EconomicAuthority, session } from './authority.ts';
import type { Action, Command, Reply } from './commands.ts';
import { fixture, production } from './fixtures.ts';
import type { Change, DayPort } from './territory.ts';

const target = (id: string, version = 1) => ({ id, version });
const rate: Action = { kind: 'rate', tax: 'income', basisPoints: 1500 };
const transfer: Action = { kind: 'transfer', currency: 'U', amount: 15 };
const request = (requestId: string, command: Command, after = 0) => ({ requestId, command, after });
const mandate = (seat: string, version: number): Command => ({ kind: 'mandate', target: target('A', version), seat });
function create(action: Action, targets: Target[], schedule: Extract<Command, { kind: 'create' }>['schedule'] =
  { mode: 'next' }): Command {
  return { kind: 'create', action, targets, schedule, grouping: action.kind === 'transfer' ? 'together' : 'independent' };
}
function ok(reply: Reply) {
  assert.equal(reply.ok, true, JSON.stringify(reply));
  return reply;
}
const treasury = { mode: 'when', indicator: 'treasury', comparison: '>=', value: 50, unit: 'M' } as const;

function setup(initial = fixture(), inject?: (clock: CampaignClock) => DayPort) {
  const clock = new CampaignClock({ firstDay: '2028-01-01', speed: 1 });
  const a = new EconomicAuthority(inject?.(clock) ?? clock, session(initial, 'J2', 'sandbox', ['ai', 'other']));
  const player = a.connect('player'), ai = a.connect('ai'), other = a.connect('other');
  const data = production(initial.world);
  function run(end: number, changes: Change[] = []) {
    clock.advanceTo(BigInt(end) * DAY);
    while (clock.status.confirmed < end) assert.ok(a.step(data, changes.filter(e => e.day === clock.status.confirmed + 1)));
    return a.snapshot();
  }
  return { clock, a, player, ai, other, run, data };
}

test('E · one mandate lost at D7, independent tax succeeds on B, no half-transfer', () => {
  const { run, player, other, a } = setup();
  const group = request('policy', create(rate, [target('A'), target('B')]));
  assert.equal(ok(player.preview(group)).due, 7);
  assert.equal(a.snapshot().journal.length, 0);
  const known = ok(player.submit(group));
  ok(player.submit(request('fund', create(transfer, [target('P'), target('A')]))));
  const result = run(7, [{ id: 'Nord', kind: 'control', day: 7, province: 'Nord',
    administrative: 'Q', economic: 'Q', military: 'P' }]);
  assert.deepEqual(result.orders.map(o => o.outcomes.map(r => r.result)), [
    ['mandate-lost', 'applied'], ['mandate-lost'],
  ]);
  assert.deepEqual(result.economy.policy.map(p => p.rates.income), [0, 1500]);
  assert.deepEqual(result.economy.book.cash, result.economy.book.opening.cash);
  assert.equal(result.economy.receipts.length, 1);
  assert.deepEqual(player.submit(group), known);
  assert.deepEqual(other.orders(), []);
  assert.deepEqual(other.submit(request('cancel', { kind: 'cancel', id: known.id, revision: 1 }, 7)),
    { ok: false, reason: 'unavailable' });
  assert.equal(a.snapshot().journal.at(-1)?.reply.ok, false);
  assert.deepEqual(run(14).orders, result.orders);
});

test('E · delegation, takeover and regrant never restore the same seat’s old mandate', () => {
  const { run, player, ai, other } = setup();
  const first = request('delegate', mandate('ai', 1));
  assert.equal(ok(player.submit(first)).revision, 2);
  assert.deepEqual(player.submit(first), player.submit(first));
  assert.deepEqual(ai.targets(), [target('A', 2)]);
  assert.deepEqual(other.targets(), []);
  assert.deepEqual(ai.submit(request('steal', mandate('other', 2))), { ok: false, reason: 'unavailable' });
  assert.deepEqual(player.submit(request('stale', create(rate, [target('A')]))), { ok: false, reason: 'unavailable' });
  ok(ai.submit(request('tax', create(rate, ai.targets()))));
  const held = ok(ai.submit(request('cancel-me', create(rate, ai.targets()))));
  run(3);
  assert.equal(ok(player.submit(request('take', mandate('player', 2), 3))).revision, 3);
  assert.deepEqual(ai.targets(), []);
  assert.equal(ok(ai.submit(request('cancel', { kind: 'cancel', id: held.id, revision: 1 }, 3))).cancelled, true);
  assert.equal(ok(player.submit(request('again', mandate('ai', 3), 3))).revision, 4);
  const end = run(7);
  assert.equal(end.orders[0].outcomes[0].result, 'mandate-lost');
  assert.equal(end.orders[1].state, 'cancelled');
  assert.equal(end.orders[1].outcomes.length, 0);
  assert.equal(end.economy.receipts.length, 0);
  ok(ai.submit(request('fresh', create(rate, ai.targets()), 7)));
  assert.equal(run(14).economy.policy[0].rates.income, 1500);
});

test('E · pause, edit race, cancellation, stale handles, frozen inputs and replay', () => {
  const { player, clock, a, run, data } = setup();
  const made = request('x', create(rate, [target('A')], { mode: 'date', day: 8 }));
  const admission = ok(player.submit(made));
  assert.equal(admission.due, 14);
  run(3);
  assert.ok(clock.pause(3n * DAY, 'direct'));
  const edit = request('edit', { kind: 'edit', id: admission.id, revision: 1,
    action: { ...rate, basisPoints: 2000 }, schedule: { mode: 'date', day: 7 } }, 3);
  const edited = ok(player.submit(edit));
  assert.deepEqual([edited.revision, edited.due], [2, 7]);
  assert.deepEqual(player.submit({ ...edit, requestId: 'race' }), { ok: false, reason: 'conflict' });
  const cancel = ok(player.submit(request('pay', create(transfer, [target('P'), target('A')]), 3)));
  ok(player.submit(request('stop', { kind: 'cancel', id: cancel.id, revision: 1 }, 3)));
  assert.equal(a.step(data), false);
  const reconnected = a.connect('player');
  assert.deepEqual(player.submit(edit), { ok: false, reason: 'stale-session' });
  assert.deepEqual(player.orders(), []);
  assert.deepEqual(reconnected.submit(edit), edited);
  assert.deepEqual(reconnected.submit({ ...edit, after: 2 }), { ok: false, reason: 'request-reused' });
  assert.ok(clock.resume(3n * DAY));
  clock.advanceTo(7n * DAY);
  assert.deepEqual(reconnected.submit(request('late', { kind: 'cancel', id: admission.id, revision: 2 }, 7)),
    { ok: false, reason: 'frozen' });
  assert.deepEqual(reconnected.submit(request('old', create(rate, [target('B')]), 3)),
    { ok: false, reason: 'frozen' });
  const result = run(14);
  assert.equal(result.economy.receipts.length, 1);
  assert.equal(result.economy.receipts[0].effectiveDay, 8);
  assert.equal(result.orders[0].outcomes[0].revision, 2);
  assert.equal(result.orders[0].outcomes[0].key, JSON.stringify([admission.id, ['A']]));
  assert.equal(result.economy.policy[0].rates.income, 2000);
  assert.deepEqual(reconnected.submit(made), admission);
  assert.equal(a.snapshot().journal.filter(j => !j.reply.ok).length, 3);
});

test('E · ordered budget and transfer instructions cannot double spend the same cash', () => {
  const { player, run } = setup();
  const line = { currency: 'U', ministry: 'health', amount: 95 } as const;
  const post = (id: string, action: Action) => ok(player.submit(request(id, create(action, [target('P')]))));
  post('auth', { ...line, kind: 'authorize' });
  const c = post('commit', { ...line, kind: 'commit', payee: 'hospital', due: 7 });
  const commitment = JSON.stringify([c.id, ['P']]);
  post('pay', { kind: 'pay', commitment });
  ok(player.submit(request('send', create(transfer, [target('P'), target('A')]))));
  const end = run(14);
  assert.deepEqual(end.orders.map(o => o.outcomes[0].result), ['applied', 'applied', 'applied', 'insufficient-funds']);
  assert.deepEqual(end.economy.book.cash.map(r => r.amount), [5, 20, 30]);
  assert.equal(end.economy.book.weeks[1].entries.length, 0);
});

test('E · reject impersonation, malformed actions, unsafe grouping and forbidden programming', () => {
  const { player, a } = setup();
  const tax = create(rate, [target('B')]);
  const send = create(transfer, [target('P'), target('B')]);
  for (const command of [
    { ...tax, author: 'player' }, { ...tax, targets: [target('A'), target('A')] },
    { ...tax, action: { ...rate, basisPoints: 10001 } }, { ...tax, targets: [] },
    { ...send, grouping: 'independent' }, { ...send, schedule: { mode: 'date', day: 14 } },
    create(transfer, [target('A'), target('B')]), create(rate, [target('P')]),
    { ...send, action: { ...transfer, from: 'P', to: 'A' } },
  ]) assert.deepEqual(player.preview({ requestId: 'probe', after: 0, command }), { ok: false, reason: 'invalid-request' });
  assert.deepEqual(player.submit(request('hidden', create(rate, [target('A')], treasury))),
    { ok: false, reason: 'indicator-unavailable' });
  assert.equal(a.snapshot().orders.length, 0);
});

test('E · visible M threshold reached after D7 arms D14 once, no automatic repetition', () => {
  const initial = fixture();
  for (const balances of [initial.book.opening.cash, initial.book.cash]) {
    balances.push({ party: 'P', currency: 'M', amount: 49 }, { party: 'A', currency: 'M', amount: 1 });
  }
  const { player, run } = setup(initial);
  assert.equal(ok(player.submit(request('condition', create(rate, [target('A')], treasury)))).due, null);
  const m = { kind: 'transfer', amount: 1, currency: 'M' } as const;
  ok(player.submit(request('fund', create(m, [target('A'), target('P')]))));
  assert.equal(run(7).orders[0].due, 14);
  const end = run(21);
  assert.equal(end.orders[0].outcomes[0].day, 14);
  assert.equal(end.orders[0].outcomes.length, 1);
});

test('E · technical failure and saved D6 resume publish one common day', () => {
  const { player, run, clock, data, a } = setup();
  const send = request('fund', create(transfer, [target('P'), target('A')]));
  const ack = player.submit(send);
  const before = run(6);
  clock.advanceTo(DAY * 7n);
  assert.throws(() => a.step(data.slice(1)), /observation/);
  assert.deepEqual(a.snapshot(), before);
  const restored = clock.checkpoint()(0n);
  const b = new EconomicAuthority(restored, JSON.parse(JSON.stringify(before)));
  assert.equal(b.step(data), false);
  assert.ok(restored.resume(0n));
  assert.ok(b.step(data));
  assert.deepEqual(b.snapshot(), run(7));
  assert.deepEqual(b.connect('player').submit(send), ack);
  assert.equal(b.step(data), false);
  assert.deepEqual(b.snapshot().economy.book.cash.map(c => c.amount), [85, 35, 30]);
});

test('E · lost confirmation reply cannot split the clock from a transfer', () => {
  const { player, a, clock, run } = setup(fixture(), source => ({
    get status() { return source.status; },
    beginDay: () => source.beginDay(),
    settle(day, result) {
      const confirmed = source.settle(day, result);
      if (day.number === 7 && result === 'confirm') throw new Error('D7 acknowledgement lost');
      return confirmed;
    },
  }));
  ok(player.submit(request('fault', create(transfer, [target('P'), target('A')]))));
  try { run(7); } catch (error) { assert.match(String(error), /acknowledgement lost/); }
  const state = a.snapshot();
  assert.equal(state.economy.world.day, clock.status.confirmed);
  assert.deepEqual(state.economy.book.cash.map(c => c.amount), [85, 35, 30]);
  assert.equal(state.orders[0].outcomes.length, 1);
});

test('E · failure inside confirmation before the cursor moves releases D7 for retry', () => {
  let fault = true;
  const { player, a, clock, run } = setup(fixture(), source => ({
    get status() { return source.status; },
    beginDay: () => source.beginDay(),
    settle(day, result) {
      if (fault && day.number === 7 && result === 'confirm') {
        fault = false;
        throw new Error('D7 confirmation failed');
      }
      return source.settle(day, result);
    },
  }));
  ok(player.submit(request('fault', create(transfer, [target('P'), target('A')]))));
  const six = run(6);
  assert.throws(() => run(7), /confirmation failed/);
  assert.deepEqual(a.snapshot(), six);
  assert.equal(clock.status.computing, false);
  assert.equal(clock.status.backlog, 1);
  const end = run(7);
  assert.deepEqual(end.economy.book.cash.map(c => c.amount), [85, 35, 30]);
  assert.equal(end.economy.receipts.length, 1);
});
