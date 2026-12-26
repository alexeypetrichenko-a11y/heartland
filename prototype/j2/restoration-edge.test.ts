import test from 'node:test';
import assert from 'node:assert/strict';
import { CampaignClock, DAY } from '../../src/game/campaignClock.ts';
import { EconomicAuthority, session } from './authority.ts';
import type { Session } from './authority.ts';
import { fixture, production } from './fixtures.ts';
import { qualifyRestoration } from './mutations.ts';
import { order, receipt, row, witness } from './mutation-witness.ts';

test('ten rejection cases per family and three rewrites requiring independent evidence', () => {
  const result = qualifyRestoration(1, 1);
  assert.deepEqual(result.counts, { journal: 10, orders: 10, priority: 10, dates: 10,
    mandates: 10, outcomes: 10, receipts: 10, external: 3 });
  assert.equal(result.intact, 3);
});

test('a verified import neither starts a J1 day nor requests publication', () => {
  const { seven } = witness(4, 4);
  const c = seven.timer(0n);
  let calls = 0;
  const port = {
    get status() { return c.status; },
    beginDay(): never { calls++; throw Error('unexpected day'); },
    settle(): never { calls++; throw Error('unexpected publication'); },
  };
  const b = new EconomicAuthority(port, seven.image);
  assert.deepEqual(b.snapshot(), seven.image);
  const before = b.snapshot();
  const old = row(seven.image, 'late');
  assert.deepEqual(b.connect('player').submit(old.request), old.reply);
  assert.deepEqual(b.connect('player').resolution('late'), old.resolution);
  order(seven.image, 'trigger').due = 21;
  assert.throws(() => new EconomicAuthority(port, seven.image), /Order deadline/);
  assert.deepEqual(b.snapshot(), before);
  assert.equal(calls, 0);
});

test('closed, computing and stale submissions are valid recorded refusals with no orders', () => {
  const c = new CampaignClock({ firstDay: '2028-01-01', speed: 1 });
  const a = new EconomicAuthority(c, session(fixture(), 'gates', 'trial', []));
  const p = a.connect('player');
  const command = { kind: 'mandate', target: { id: 'B', version: 1 }, seat: 'player' };
  c.interrupt(0n);
  assert.deepEqual(p.submit({ requestId: 'closed', after: 0, command }), { ok: false, reason: 'closed' });
  assert.ok(c.resume(0n));
  c.advanceTo(DAY);
  const token = c.beginDay()!;
  assert.deepEqual(p.submit({ requestId: 'busy', after: 1, command }), { ok: false, reason: 'frozen' });
  assert.ok(c.settle(token, 'abort'));
  assert.deepEqual(p.submit({ requestId: 'past', after: 0, command }), { ok: false, reason: 'frozen' });
  const image = a.snapshot();
  assert.equal(image.orders.length + image.economy.receipts.length, 0);
  assert.deepEqual(new EconomicAuthority(c, image).snapshot(), image);
  image.journal[1].gate = 'ready';
  assert.throws(() => new EconomicAuthority(c, image), /acknowledgement/);
});

test('a trigger cannot be silently re-dated by changing both schedule copies', () => {
  const { seven } = witness(9, 4);
  const s = seven.image;
  const cmd = row(s, 'trigger').request.command;
  assert.ok(cmd.kind === 'create');
  const future = { mode: 'when', indicator: 'treasury', unit: 'M', comparison: '>=', value: 61 } as const;
  cmd.schedule = order(s, 'trigger').schedule = future;
  // 59 M on admission, 60 M on D7. A 61 M condition could never be due at D14.
  assert.throws(() => new EconomicAuthority(seven.timer(0n), s), /Order deadline/);
});

test('a refusal cannot replace a paid transfer even with balanced books and matching outcome', () => {
  const { seven } = witness(12, 2);
  const s = seven.image;
  const r = receipt(s, 'second');
  r.result = order(s, 'second').outcomes[0].result = 'insufficient-funds';
  r.effectiveDay = null;
  const { book } = s.economy;
  book.weeks[0].entries.shift();
  book.cash[0].amount = 100;
  book.cash[2].amount = 30;
  assert.throws(() => new EconomicAuthority(seven.timer(0n), s), /Order receipt/);
});

test('two payments of one commitment stay one expense across detached restores and retries', () => {
  const clock = new CampaignClock({ firstDay: '2028-01-01', speed: 1 });
  const e = fixture(), data = production(e.world);
  const a = new EconomicAuthority(clock, session(e, 'budget', 'trial', []));
  const p = a.connect('player');
  function send(requestId: string, action: unknown) {
    const packet = { requestId, after: clock.status.due, command: { kind: 'create',
      targets: [{ id: 'A', version: 1 }], schedule: { mode: 'next' }, grouping: 'independent', action } };
    const r = p.submit(packet);
    assert.ok(r.ok);
    return JSON.stringify([r.id, ['A']]);
  }
  const base = { ministry: 'health', currency: 'U', amount: 12 };
  send('budget', { ...base, kind: 'authorize' });
  const commitment = send('contract', { ...base, kind: 'commit', payee: 'vendor', due: 14 });
  clock.advanceTo(7n * DAY);
  while (a.step(data)) { /* confirm */ }
  send('one', { kind: 'pay', commitment });
  send('two', { kind: 'pay', commitment });
  clock.advanceTo(14n * DAY);
  while (a.step(data)) { /* confirm */ }
  const s: Session = JSON.parse(JSON.stringify(a.snapshot()));
  const timer = clock.checkpoint()(0n);
  const b = new EconomicAuthority(timer, s);
  const seat = b.connect('player');
  for (const id of ['one', 'two']) assert.deepEqual(seat.submit(row(s, id).request), row(s, id).reply);
  assert.equal(receipt(s, 'one').result, 'applied');
  assert.equal(receipt(s, 'two').result, 'already-paid');
  assert.ok(timer.resume(0n));
  timer.advanceTo(7n * DAY);
  while (b.step(data)) { /* confirm */ }
  const { book } = b.snapshot().economy;
  assert.equal(book.cash.find(r => r.party === 'A')!.amount, 8);
  assert.equal(book.weeks.flatMap(w => w.entries).filter(e => e.kind === 'expense').length, 1);
  order(s, 'two').outcomes[0].result = receipt(s, 'two').result = 'not-due';
  assert.throws(() => new EconomicAuthority(clock, s), /Order outcomes/);
});
