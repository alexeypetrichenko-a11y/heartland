import test from 'node:test';
import assert from 'node:assert/strict';
import { CampaignClock } from '../../src/game/campaignClock.ts';
import { EconomicAuthority, session } from './authority.ts';
import { auditFiscal } from './audit.ts';
import { fixture, production, zero } from './fixtures.ts';

const nanos = [0n, 8000000000n, 4000000000n, 2000000000n, 1000000000n, 500000000n];

for (const speed of [1, 2, 3, 4, 5] as const) test('D6 malformed subunits V' + speed, () => {
  const clock = new CampaignClock({ firstDay: '2028-01-01', speed });
  const e = fixture(undefined, { A: { ...zero, income: 1000 } });
  const data = production(e.world, 0, 10);
  const a = new EconomicAuthority(clock, session(e, 'audit', 'test', []));
  clock.advanceTo(6n * nanos[speed]);
  while (a.step(data)) { /* drain */ }
  const ref = { world: e.world, policy: e.policy, accepted: [],
    days: Array.from({ length: 6 }, () => ({ production: data, changes: [] })) };
  const altered = a.snapshot();
  auditFiscal(altered.economy, ref);
  const t = altered.economy.pending[0].taxes[0];
  assert.equal(t.amount, 1);
  t.amount = 0;
  t.parts = 10000;
  let audit = 'accepted', restore = 'accepted';
  try { auditFiscal(altered.economy, ref); } catch (error) { audit = String(error); }
  const engine = clock.checkpoint()(0n);
  let b: EconomicAuthority | undefined;
  try { b = new EconomicAuthority(engine, altered); } catch (error) { restore = String(error); }
  const errors = [];
  if (b) {
    engine.resume(0n);
    engine.advanceTo(nanos[speed]);
    for (let i = 0; i < 2; i++) try { b.step(data); } catch (error) { errors.push(String(error)); }
  }
  console.log('subunits', speed, JSON.stringify({ audit, restore, errors, day: engine.status.confirmed }));
  assert.match(audit, /Invalid subunits/);
  assert.match(restore, /Invalid subunits/);
  assert.equal(engine.status.confirmed, 6);
  assert.equal(b, undefined);
  assert.equal(t.parts, 10000);
  clock.advanceTo(7n * nanos[speed]);
  assert.ok(a.step(data));
  assert.equal(a.snapshot().economy.book.cash[1].amount, 34);
});
