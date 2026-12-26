import test from 'node:test';
import assert from 'node:assert/strict';
import { CampaignClock, DAY } from '../../src/game/campaignClock.ts';
import { EconomicAuthority, session } from './authority.ts';
import { reconcile } from './consolidation.ts';
import { fixture, production } from './fixtures.ts';

test('15% on 1 U after D7 · advance D8, collect exactly 2.1 U on D14', () => {
  const clock = new CampaignClock({ firstDay: '2028-01-01', speed: 1 });
  const e = fixture();
  const a = new EconomicAuthority(clock, session(e, 'tiny', 'trial', []));
  const reply = a.connect('player').submit({
    requestId: 'income', after: 0, command: {
      kind: 'create', grouping: 'independent', targets: [{ id: 'A', version: 1 }],
      schedule: { mode: 'next' }, action: { kind: 'rate', tax: 'income', basisPoints: 1500 },
    },
  });
  assert.ok(reply.ok && reply.due === 7);
  const input = production(e.world, 0, 1);
  clock.advanceTo(14n * DAY);
  try {
    while (a.step(input)) { /* drain */ }
  } catch (error) {
    console.log('before fractions', clock.status.confirmed, a.snapshot().economy.receipts[0].result);
    throw error;
  }
  assert.equal(clock.status.confirmed, 14);
  const { book, world } = a.snapshot().economy;
  const c = reconcile(world, book, ['A']).columns[0];
  assert.deepEqual([c.flows.taxes, c.stocks.cash], ['2.1', '22.1']);
});
