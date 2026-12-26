import assert from 'node:assert/strict';
import { CampaignClock, DAY } from '../../src/game/campaignClock.ts';
import type { Speed } from '../../src/game/campaignClock.ts';
import { EconomicAuthority, session } from './authority.ts';
import type { Session } from './authority.ts';
import type { Action, Command } from './commands.ts';
import { fixture, production } from './fixtures.ts';
import { synthetic } from './territory.ts';
import type { Change } from './territory.ts';

export const order = (s: Session, name: string) => s.orders.find(o => JSON.parse(o.id)[3] === name)!;
export const row = (s: Session, name: string) => s.journal.find(r => r.request.requestId === name)!;
export const receipt = (s: Session, name: string) =>
  s.economy.receipts.find(r => r.instruction.id === order(s, name).outcomes[0].key)!;

const target = (id: string, version = 1) => ({ id, version });
const next = { mode: 'next' } as const;
const allocation = (amount: number): Action => ({ kind: 'authorize', amount, currency: 'U', ministry: 'health' });

export function witness(seed: number, speed: Speed) {
  const clock = new CampaignClock({ firstDay: '2028-01-01', speed });
  const duration = DAY / (1n << BigInt(speed - 1));
  const balance = 50 + seed, paid = 55 + seed % 5, rate = 1500 + seed;
  const initial = fixture(synthetic(3), {}, [
    { party: 'P', currency: 'U', amount: 100 }, { party: 'A', currency: 'U', amount: 20 },
    { party: 'B', currency: 'U', amount: 30 }, { party: 'P', currency: 'M', amount: balance },
    { party: 'A', currency: 'M', amount: 1 },
  ], 'exact');
  const data = production(initial.world, 1, 1);
  const a = new EconomicAuthority(clock, session(initial, 'mutation-' + seed, 'trial', ['ai']));
  const player = a.connect('player'), ai = a.connect('ai');
  function send(requestId: string, command: Command, seat = player) {
    const packet = { requestId, command, after: clock.status.due };
    const r = seat.submit(packet);
    assert.ok(r.ok, requestId);
    assert.deepEqual(seat.submit(packet), r); // retry must not add another row
    return r.id;
  }
  function move(name: string, from: string, to: string, amount: number, currency = 'U') {
    return send(name, { kind: 'create', schedule: next, grouping: 'together',
      targets: [target(from), target(to)], action: { kind: 'transfer', currency, amount } });
  }
  function budget(name: string, targets: ReturnType<typeof target>[], seat = player) {
    return send(name, { kind: 'create', schedule: next, grouping: 'independent',
      targets, action: allocation(seed + 10) }, seat);
  }
  function condition(name: string, value: number) {
    send(name, { kind: 'create', grouping: 'independent', targets: [target('B')],
      action: { kind: 'rate', tax: 'income', basisPoints: rate },
      schedule: { mode: 'when', indicator: 'treasury', comparison: '>=', value, unit: 'M' } });
  }
  const changes: Change[] = [
    { kind: 'control', id: 'exit', province: 'T3-Nord', day: 7, economic: 'Q', administrative: 'Q', military: 'P' },
    { kind: 'control', id: 'back', province: 'T3-Nord', day: 7, economic: 'T3', administrative: 'P', military: 'P' },
    { kind: 'resolve', id: 'settle', day: 7, territory: 'T3' },
  ];
  function drain(b: EconomicAuthority, timer: CampaignClock) {
    while (timer.status.backlog) assert.ok(b.step(data, timer.status.confirmed === 6 ? changes : []));
  }
  function advance(day: number) {
    clock.advanceTo(BigInt(day) * duration);
    drain(a, clock);
  }
  function save() {
    const image: Session = JSON.parse(JSON.stringify(a.snapshot()));
    return { image, timer: clock.checkpoint() };
  }

  const first = move('first', 'P', 'A', 65 + seed % 10);
  move('second', 'P', 'B', paid);
  move('up', 'A', 'P', 1, 'M');
  condition('trigger', balance + 1);
  condition('waiting', balance + 2);
  const drop = budget('drop', [target('A')]);
  send('cancel', { kind: 'cancel', revision: 1, id: drop });
  send('grant', { kind: 'mandate', target: target('T3'), seat: 'ai' });
  budget('local', [target('T3', 2)], ai);
  // A guessed future version must stay excluded even if it eventually exists.
  budget('excluded', [target('T3', 5), target('A')]);
  send('return', { kind: 'mandate', target: target('T3', 2), seat: 'player' });
  advance(1 + seed % 5);
  send('edit', { kind: 'edit', id: first, revision: 1,
    action: { kind: 'transfer', currency: 'U', amount: 70 + seed % 10 } });
  assert.deepEqual(player.submit({ requestId: 'stale', after: clock.status.due,
    command: { kind: 'cancel', id: first, revision: 1 } }), { ok: false, reason: 'conflict' });
  advance(6);
  clock.advanceTo(7n * duration);
  const late = budget('late', [target('T3', 3), target('B')]);
  send('patch', { kind: 'edit', id: late, revision: 1, action: allocation(seed + 11) });
  const six = save();
  assert.equal(order(six.image, 'first').revision, 2);
  assert.equal(order(six.image, 'trigger').due, null);
  assert.equal(row(six.image, 'patch').resolution, undefined);
  advance(7);
  move('down', 'P', 'A', 1, 'M');
  send('dated', { kind: 'create', grouping: 'independent', targets: [target('A')],
    action: { kind: 'rate', tax: 'corporate', basisPoints: seed },
    schedule: { mode: 'date', day: 15 + seed % 6 } });
  const seven = save();
  assert.equal(order(seven.image, 'trigger').due, 14);
  assert.deepEqual(order(seven.image, 'late').denied, ['T3']);
  assert.equal(receipt(seven.image, 'first').result, 'insufficient-funds');
  assert.equal(receipt(seven.image, 'second').result, 'applied');
  assert.equal(order(seven.image, 'local').outcomes[0].result, 'mandate-lost');
  assert.deepEqual(order(seven.image, 'excluded').outcomes.map(o => o.result), ['mandate-lost', 'applied']);
  advance(14);
  const fourteen = save();
  assert.deepEqual(order(fourteen.image, 'late').outcomes.map(o => o.result), ['mandate-lost', 'applied']);
  assert.equal(order(fourteen.image, 'trigger').state, 'complete');
  assert.equal(order(fourteen.image, 'waiting').due, null);
  advance(21);
  const expected = a.snapshot();
  // Independent integer oracle. The revised first debit loses priority.
  // B receives the second debit plus 14 taxable units from D15 to D21.
  assert.deepEqual(expected.economy.book.cash.map(c => [c.party, c.currency, c.amount * 10000 + (c.parts ?? 0)]), [
    ['P', 'U', (100 - paid) * 10000], ['A', 'U', 200000], ['B', 'U', (30 + paid) * 10000 + 14 * rate],
    ['P', 'M', balance * 10000], ['A', 'M', 10000],
  ]);
  assert.equal(expected.economy.book.weeks.flatMap(w => w.entries).filter(e => e.kind === 'transfer').length, 3);
  assert.equal(expected.economy.receipts.length, 8);
  assert.equal(order(expected, 'dated').outcomes[0].day, 21);
  for (const point of [six, seven, fourteen]) {
    const timer = point.timer(0n);
    const b = new EconomicAuthority(timer, point.image);
    assert.deepEqual(b.snapshot(), point.image);
    assert.ok(timer.resume(0n));
    if (point === six) {
      drain(b, timer);
      const handle = b.connect('player');
      for (const id of ['down', 'dated']) {
        const r = row(seven.image, id);
        assert.deepEqual(handle.submit(r.request), r.reply);
      }
    }
    timer.advanceTo(BigInt(21 - timer.status.due) * duration);
    drain(b, timer);
    assert.deepEqual(b.snapshot(), expected);
  }
  return { six, seven, fourteen };
}
