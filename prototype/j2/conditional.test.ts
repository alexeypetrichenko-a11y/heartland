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
