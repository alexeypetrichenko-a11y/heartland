import test from 'node:test';
import assert from 'node:assert/strict';
import { CampaignClock } from '../../src/game/campaignClock.ts';
import type { Speed } from '../../src/game/campaignClock.ts';
import { EconomicAuthority, session } from './authority.ts';
import { fixture, production } from './fixtures.ts';
import type { Change } from './territory.ts';

const nanos = [0n, 8000000000n, 4000000000n, 2000000000n, 1000000000n, 500000000n];
const when = { mode: 'when', indicator: 'treasury', comparison: '>=', value: 50, unit: 'M' } as const;

function run(speed: Speed, returned: boolean, conditional: boolean, late: boolean) {
  const clock = new CampaignClock({ firstDay: '2028-01-01', speed });
  const e = fixture(undefined, {}, [
    { party: 'P', currency: 'U', amount: 100 }, { party: 'P', currency: 'M', amount: 50 },
    { party: 'A', currency: 'U', amount: 20 }, { party: 'A', currency: 'M', amount: 1 },
    { party: 'B', currency: 'U', amount: 30 },
  ]);
  const a = new EconomicAuthority(clock, session(e, 'group', 'test', []));
  const player = a.connect('player');
  const data = production(e.world, 0, 100);
  const control = { kind: 'control', day: 7, province: 'Nord', military: 'P' } as const;
  const changes: Change[] = [{ ...control, id: 'exit', administrative: 'Q', economic: 'Q' }];
  if (returned) changes.push({ ...control, id: 'back', administrative: 'P', economic: 'A' },
    { day: 7, id: 'resolve', kind: 'resolve', territory: 'A' });
  function advance(day: number, drain = true) {
    clock.advanceTo(BigInt(day) * nanos[speed]);
    if (drain) while (clock.status.backlog) {
      assert.ok(a.step(data, clock.status.confirmed === 6 ? changes : []));
    }
  }
  advance(6);
  advance(7, !late);
  const ack = player.submit({ requestId: 'same', after: 7, command: {
    kind: 'create', grouping: 'independent', targets: ['A', 'B'].map(id => ({ id, version: 1 })),
    action: { kind: 'rate', tax: 'income', basisPoints: 1500 }, schedule: conditional ? when : { mode: 'next' },
  } });
  advance(21);
  const { economy, orders } = a.snapshot();
  assert.equal(economy.world.territories[0].mandate.version, returned ? 3 : 2);
  const result = { reply: ack.ok ? 'ok' : ack.reason, b: economy.book.cash[4].amount,
    outcomes: orders.flatMap(o => o.outcomes.map(r => [r.targets[0], r.result, r.day])) };
  return { economy, orders, result };
}

for (const speed of [1, 2, 3, 4, 5] as const) for (const returned of [false, true]) {
  for (const conditional of [false, true]) {
    const label = 'V' + speed + (returned ? ' return' : ' exit') + (conditional ? ' when' : ' next');
    test('D7 grouped ' + label, () => {
      const current = run(speed, returned, conditional, false);
      const late = run(speed, returned, conditional, true);
      console.log('group', label, JSON.stringify(current.result), JSON.stringify(late.result));
      const expected = { reply: 'ok', b: 240, outcomes: [['A', 'mandate-lost', 14], ['B', 'applied', 14]] };
      assert.deepEqual(current.result, expected);
      assert.deepEqual(late.result, expected);
      assert.deepEqual(current.economy, late.economy);
      assert.deepEqual(current.orders, late.orders);
    });
  }
}
