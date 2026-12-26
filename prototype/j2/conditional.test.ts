import test from 'node:test';
import assert from 'node:assert/strict';
import { CampaignClock } from '../../src/game/campaignClock.ts';
import type { Speed } from '../../src/game/campaignClock.ts';
import { EconomicAuthority, session } from './authority.ts';
import type { Command, Reply } from './commands.ts';
import { fixture, production } from './fixtures.ts';
import { reconcile } from './consolidation.ts';

const ns = [0n, 8000000000n, 4000000000n, 2000000000n, 1000000000n, 500000000n];
const target = (id: string, version = 1) => ({ id, version });
const rate = { kind: 'rate', tax: 'income', basisPoints: 1500 } as const;
function threshold(comparison: '>=' | '<=' = '>=', value = 50) {
  return { mode: 'when', indicator: 'treasury', comparison, value, unit: 'M' } as const;
}
function tax(comparison: '>=' | '<=' = '>=', value = 50): Command {
  return { kind: 'create', targets: [target('A')], action: rate, grouping: 'independent',
    schedule: threshold(comparison, value) };
}
function move(up: boolean): Command {
  const pair = up ? ['A', 'P'] : ['P', 'A'];
  return { kind: 'create', targets: pair.map(id => target(id)), grouping: 'together',
    action: { kind: 'transfer', currency: 'M', amount: 1 }, schedule: { mode: 'next' } };
}
function ok(r: Reply) { assert.ok(r.ok, JSON.stringify(r)); return r; }

function scenario(central: number, speed: Speed) {
  const e = fixture(undefined, {}, [
    { party: 'P', currency: 'M', amount: central }, { party: 'A', currency: 'M', amount: 1 },
  ]);
  let clock = new CampaignClock({ firstDay: '2028-01-01', speed });
  let authority = new EconomicAuthority(clock, session(e, 'bis', 'test', ['ai']));
  let player = authority.connect('player');
  const data = production(e.world, 0, 100);
  let now = 0n;
  return {
    get clock() { return clock; },
    get player() { return player; },
    state: () => authority.snapshot(),
    send: (requestId: string, command: Command) => player.submit({ requestId, command, after: clock.status.due }),
    advance(to: number) {
      now += BigInt(to - clock.status.due) * ns[clock.status.selectedSpeed];
      clock.advanceTo(now);
    },
    drain() { while (authority.step(data)) { /* J1 supplies each due day */ } },
    speed(to: Speed) { assert.ok(clock.setSpeed(now, 'host', to)); },
    pause() { assert.ok(clock.pause(now, 'direct')); },
    resume() { assert.ok(clock.resume(now)); },
    restore() {
      const copy = JSON.parse(JSON.stringify(authority.snapshot()));
      clock = clock.checkpoint()(0n);
      now = 0n;
      authority = new EconomicAuthority(clock, copy);
      player = authority.connect('player');
      assert.equal(clock.status.phase, 'paused');
    },
  };
}

function result(s: ReturnType<typeof scenario>) {
  const { economy: e, orders } = s.state();
  const o = orders.find(o => o.action.kind === 'rate')!;
  const income = reconcile(e.world, e.book, ['A']).columns.find(c => c.currency === 'U')?.flows.income ?? 0;
  return { due: o.due, state: o.state, income };
}

for (const speed of [1, 2, 3, 4, 5] as const) {
  for (const kind of ['A', 'B'] as const) {
    test('condition ' + kind + ' V' + speed + ' · D6 confirmed versus caught up', () => {
      const after = kind === 'A' ? 7 : 13;
      function run(delayed: boolean) {
        const s = scenario(kind === 'A' ? 50 : 49, speed);
        ok(s.send('move', move(kind === 'B')));
        s.advance(6); s.drain(); s.advance(after);
        if (!delayed) s.drain();
        ok(s.send('tax', tax()));
        s.advance(21); s.drain();
        return s;
      }
      const a = run(false), b = run(true);
      const expected = kind === 'A' ? { due: null, state: 'open', income: 0 }
        : { due: 14, state: 'complete', income: 210 };
      console.log(kind, speed, JSON.stringify(result(a)), JSON.stringify(result(b)));
      assert.deepEqual(result(a), expected);
      assert.deepEqual(result(b), expected);
      assert.deepEqual(a.state().economy, b.state().economy);
      assert.deepEqual(a.state().orders, b.state().orders);
    });
  }
}

test('falling threshold · switch speed, pause, edit, retry the same packet and restore before D13', () => {
  const s = scenario(51, 1);
  ok(s.send('down', move(false)));
  s.advance(6); s.drain(); s.speed(5);
  s.advance(13); s.pause();
  const cmd = tax('<=', 50);
  const a = ok(s.send('low', cmd));
  assert.equal(a.due, null);
  const changed: Command = { kind: 'edit', id: a.id, revision: 1, action: { ...rate, basisPoints: 1000 } };
  const b = ok(s.send('correct', changed));
  s.restore();
  assert.deepEqual(s.send('correct', changed), b);
  s.resume(); s.drain();
  assert.equal(s.player.orders()[1].due, 14);
  assert.deepEqual(s.send('low', cmd), a);
  s.speed(2); s.advance(21); s.drain();
  assert.deepEqual(result(s), { due: 14, state: 'complete', income: 140 });
  assert.equal(s.player.orders()[1].outcomes[0].revision, 2);
});

test('same boundary · reschedule and cancel before observing, no stale triggers', () => {
  const s = scenario(50, 2);
  ok(s.send('down', move(false)));
  s.advance(7);
  const pending = ok(s.send('condition', tax()));
  assert.equal(pending.due, null);
  ok(s.send('change', { kind: 'edit', id: pending.id, revision: 1, schedule: threshold('<=', 49) }));
  const second = ok(s.send('second', tax('<=', 49)));
  ok(s.send('cancel', { kind: 'cancel', revision: 1, id: second.id }));
  s.restore(); s.resume(); s.advance(21); s.drain();
  assert.deepEqual(result(s), { due: 14, state: 'complete', income: 210 });
  assert.equal(s.state().orders[2].state, 'cancelled');
  assert.equal(s.state().economy.receipts.length, 2);
});

test('multi-close backlog · ignore transient peaks before admission, latch one on the boundary', () => {
  for (const after of [7, 14, 20, 27] as const) {
    const s = scenario(49, 3);
    ok(s.send('up', move(true)));
    // A second, pre-admitted payment lowers P on D14.
    const line = { ministry: 'health', currency: 'M', amount: 1 } as const;
    function post(id: string, action: Extract<Command, { kind: 'create' }>['action']) {
      return ok(s.send(id, { kind: 'create', targets: [target('P')], action, grouping: 'independent',
        schedule: { mode: 'next' } }));
    }
    post('fund', { kind: 'authorize', ...line });
    const c = post('debt', { kind: 'commit', ...line, payee: 'hospital', due: 14 });
    s.advance(7);
    post('out', { kind: 'pay', commitment: JSON.stringify([c.id, ['P']]) });
    s.advance(after);
    ok(s.send('future', tax()));
    s.restore(); s.resume(); s.speed(4); s.advance(35); s.drain();
    assert.deepEqual(result(s), after === 7 ? { due: 14, state: 'complete', income: 630 }
      : { due: null, state: 'open', income: 0 });
  }
});

test('conditional order cannot regain its mandate after a delayed admission and hand-back', () => {
  const s = scenario(49, 4);
  ok(s.send('up', move(true)));
  s.advance(13);
  ok(s.send('future', tax()));
  s.drain();
  assert.equal(s.player.orders()[1].due, 14);
  ok(s.send('give', { kind: 'mandate', target: target('A'), seat: 'ai' }));
  ok(s.send('back', { kind: 'mandate', target: target('A', 2), seat: 'player' }));
  s.restore(); s.resume(); s.advance(28); s.drain();
  const order = s.player.orders()[1];
  assert.deepEqual(order.outcomes.map(o => [o.day, o.result]), [[14, 'mandate-lost']]);
  assert.equal(result(s).income, 0);
});

test('no arming by temporary intraday balance, no editing an already frozen condition', () => {
  const s = scenario(49, 1);
  const original = ok(s.send('watch', tax()));
  ok(s.send('up', move(true)));
  ok(s.send('down', move(false)));
  s.advance(13);
  assert.deepEqual(s.send('late', { kind: 'cancel', id: original.id, revision: 1 }),
    { ok: false, reason: 'frozen' });
  s.drain(); s.advance(21); s.drain();
  assert.deepEqual(result(s), { due: null, state: 'open', income: 0 });
});
