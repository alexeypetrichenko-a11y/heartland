import test from 'node:test';
import assert from 'node:assert/strict';
import { CampaignClock, DAY } from '../../src/game/campaignClock.ts';
import type { Speed } from '../../src/game/campaignClock.ts';
import { EconomicAuthority, session } from './authority.ts';
import type { Session } from './authority.ts';
import { fixture, production } from './fixtures.ts';

function transfers(speed: Speed, day: number, pair: boolean) {
  const clock = new CampaignClock({ firstDay: '2028-01-01', speed });
  const duration = DAY / (1n << BigInt(speed - 1));
  const e = fixture();
  const data = production(e.world);
  const a = new EconomicAuthority(clock, session(e, 'restore', 'original', []));
  const player = a.connect('player');
  for (const id of pair ? ['A', 'B'] : ['A']) {
    const reply = player.submit({ requestId: 'to-' + id, after: 0, command: {
      kind: 'create', schedule: { mode: 'next' }, grouping: 'together',
      targets: ['P', id].map(id => ({ id, version: 1 })),
      action: { kind: 'transfer', currency: 'U', amount: !pair ? 15 : id === 'A' ? 80 : 60 },
    } });
    assert.ok(reply.ok && reply.due === 7);
  }
  clock.advanceTo(BigInt(day) * duration);
  while (a.step(data)) { /* confirm */ }
  assert.equal(clock.status.confirmed, day);
  const image: Session = JSON.parse(JSON.stringify(a.snapshot()));
  return { image, port: clock.checkpoint()(0n), data, duration };
}

const defects: [string, number, boolean, RegExp, (s: Session) => void][] = [
  ['early completion', 6, false, /Order state/, s => { s.orders[0].state = 'complete'; }],
  ['postponed', 6, false, /Order deadline/, s => { s.orders[0].due = 14; }],
  ['non-closing date', 6, false, /Order deadline/, s => { s.orders[0].due = 8; }],
  ['future submission', 6, false, /Order submission/, s => { s.orders[0].after = 7; }],
  ['missing outcome', 7, false, /Order outcomes/, s => { s.orders[0].outcomes = []; }],
  ['reversed transfers', 6, true, /Order priority/, s => { s.orders.reverse(); }],
];

for (const speed of [1, 2, 3, 4, 5] as const) {
  for (const [day, pair] of [[6, false], [7, false], [6, true]] as const) {
    test('intact JSON · V' + speed + ' D' + day + (pair ? ' competing' : ' single'), () => {
      const { image, port, data, duration } = transfers(speed, day, pair);
      const restored = new EconomicAuthority(port, image);
      assert.deepEqual(restored.snapshot(), image);
      assert.ok(port.resume(0n));
      port.advanceTo(BigInt(14 - day) * duration);
      for (let d = day; d <= 14; d++) {
        if (d !== day) assert.ok(restored.step(data));
        if (d < 7) continue;
        const { orders, economy } = restored.snapshot();
        assert.deepEqual(economy.book.cash.map(c => c.amount), pair ? [20, 100, 30] : [85, 35, 30]);
        assert.deepEqual(economy.receipts.map(r => r.result), pair ? ['applied', 'insufficient-funds'] : ['applied']);
        assert.deepEqual(orders.map(o => o.outcomes.length), pair ? [1, 1] : [1]);
        assert.equal(economy.book.weeks.flatMap(w => w.entries).length, 1);
      }
    });
  }
  for (const [label, day, pair, expected, mutate] of defects) {
    test('reject before first step · V' + speed + ' ' + label, () => {
      const { image, port } = transfers(speed, day, pair);
      mutate(image);
      const original = structuredClone(image), status = port.status;
      assert.throws(() => new EconomicAuthority(port, image), expected);
      assert.deepEqual(image, original);
      assert.deepEqual(port.status, status);
    });
  }
}
