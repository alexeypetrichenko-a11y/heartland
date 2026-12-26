import test from 'node:test';
import assert from 'node:assert/strict';
import { CampaignClock, DAY } from '../../src/game/campaignClock.ts';
import { EconomicAuthority, session } from './authority.ts';
import type { Action, Command, Reply } from './commands.ts';
import { fixture, production } from './fixtures.ts';
import type { Change } from './territory.ts';

const t = (id: string, version = 1) => ({ id, version });
const rate = { kind: 'rate', tax: 'income', basisPoints: 1500 } as const;
const next = { mode: 'next' } as const;
const threshold = { mode: 'when', indicator: 'treasury', comparison: '>=', value: 50, unit: 'M' } as const;
function create(action: Action, targets = [t('A'), t('B')]): Extract<Command, { kind: 'create' }> {
  return { kind: 'create', action, targets, grouping: action.kind === 'transfer' ? 'together' : 'independent',
    schedule: next };
}
function must(r: Reply | undefined) { assert.ok(r?.ok, JSON.stringify(r)); return r; }

function run(late: boolean) {
  const e = fixture(undefined, {}, [{ party: 'P', currency: 'M', amount: 49 },
    { party: 'B', currency: 'M', amount: 1 }, { party: 'P', currency: 'U', amount: 100 }]);
  let c = new CampaignClock({ firstDay: '2028-01-01', speed: 1 });
  let a = new EconomicAuthority(c, session(e, 'edits', 'trial', ['ai']));
  let player = a.connect('player');
  const data = production(e.world, 0, 100);
  const control = { kind: 'control', province: 'Nord', military: 'P' } as const;
  const events: Change[] = [
    { ...control, day: 7, id: 'exit', administrative: 'Q', economic: 'Q' },
    { ...control, day: 7, id: 'back', administrative: 'P', economic: 'A' },
    { day: 7, kind: 'resolve', territory: 'A', id: 'resolve' },
  ];
  function drain() {
    while (c.status.backlog) assert.ok(a.step(data, events.filter(x => x.day === c.status.confirmed + 1)));
  }
  function send(requestId: string, command: Command, seat = player) {
    const packet = { requestId, command, after: c.status.due };
    const ack = seat.submit(packet);
    assert.deepEqual(seat.submit(packet), ack);
    return ack;
  }
  const transfer = { kind: 'transfer', currency: 'U', amount: 10 } as const;
  const previous = must(send('before', { ...create(rate), schedule: { mode: 'date', day: 14 } }));
  const watch = must(send('watch', { ...create(rate), schedule: threshold }));
  const later = must(send('cancel-later', { ...create(rate), schedule: threshold }));
  must(send('M', create({ ...transfer, currency: 'M', amount: 1 }, [t('B'), t('P')])));
  c.advanceTo(6n * DAY); drain();
  c.advanceTo(7n * DAY);
  if (!late) drain();
  assert.ok(c.pause(7n * DAY, 'direct'));
  const edit = must(send('edit', { kind: 'edit', id: previous.id, revision: 1,
    action: { ...rate, basisPoints: 1400 } }));
  assert.equal(!!edit.pending, late);
  send('race', { kind: 'edit', id: previous.id, revision: 1, action: { ...rate, basisPoints: 4000 } });
  send('edit-watch', { kind: 'edit', id: watch.id, revision: 1, action: { ...rate, basisPoints: 1700 } });
  send('undo-watch', { kind: 'cancel', id: later.id, revision: 1 });
  send('stale-transfer', create(transfer, [t('P'), t('A')]));
  send('no-rights', create(rate, [t('A'), t('B', 2)]));
  send('give', { kind: 'mandate', target: t('A', 3), seat: 'ai' });
  const ai = a.connect('ai');
  send('delegated', create(rate, [t('A', 4)]), ai);
  send('reclaim', { kind: 'mandate', target: t('A', 4), seat: 'player' });
  send('fresh-transfer', create(transfer, [t('P'), t('A', 5)]));
  const provision = { kind: 'authorize', ministry: 'health', currency: 'U', amount: 15 } as const;
  send('budget', create(provision, [t('A', 3), t('B')]));
  const drop = must(send('discard', create(provision, [t('A', 5), t('B')])));
  send('cancel', { kind: 'cancel', id: drop.id, revision: 1 });
  const saved = JSON.parse(JSON.stringify(a.snapshot()));
  c = c.checkpoint()(0n);
  a = new EconomicAuthority(c, saved);
  player = a.connect('player');
  assert.ok(c.resume(0n));
  if (late) {
    assert.throws(() => a.step([]), /one observation/);
    assert.deepEqual(a.snapshot(), saved);
  }
  drain();
  assert.equal(a.snapshot().economy.book.cash[0].amount, 50);
  assert.equal(must(player.resolution('edit-watch')).due, 14);
  assert.equal(player.resolution('edit')?.ok, true);
  assert.deepEqual(must(player.resolution('edit')).denied, ['A']);
  assert.deepEqual(player.resolution('race'), { ok: false, reason: 'conflict' });
  assert.deepEqual(player.resolution('stale-transfer'), { ok: false, reason: 'unavailable' });
  assert.deepEqual(player.resolution('no-rights'), { ok: false, reason: 'unavailable', denied: ['A', 'B'] });
  assert.equal(must(player.resolution('cancel')).cancelled, true);
  assert.equal(must(player.resolution('undo-watch')).cancelled, true);
  assert.equal(must(player.resolution('reclaim')).revision, 5);
  assert.equal(a.connect('ai').resolution('reclaim'), undefined);
  c.advanceTo(14n * DAY); drain();
  const { economy, orders } = a.snapshot();
  assert.equal(economy.world.day, 21);
  assert.equal(economy.book.cash.find(x => x.party === 'B' && x.currency === 'U')!.amount, 238);
  assert.equal(economy.book.cash.find(x => x.party === 'P' && x.currency === 'U')!.amount, 90);
  assert.equal(economy.book.cash.find(x => x.party === 'A' && x.currency === 'U')!.amount, 10);
  assert.deepEqual(a.statement(['A', 'B']).report.budgets.map(b => [b.party, b.authorized]), [['B', 15]]);
  assert.deepEqual(orders.filter(o => o.author === 'ai')[0].outcomes.map(r => r.result), ['mandate-lost']);
  return { economy, orders };
}

test('same-day authority, revisions, frozen transfer, budget and cancellations at logical D7', () => {
  assert.deepEqual(run(false), run(true));
});

test('future mandate guesses cannot acquire rights on a later grant, including after an edit', () => {
  const e = fixture();
  const c = new CampaignClock({ firstDay: '2028-01-01', speed: 1 });
  const a = new EconomicAuthority(c, session(e, 'future', 'trial', ['ai']));
  const player = a.connect('player');
  const first = must(player.submit({ requestId: 'mixed', after: 0, command: create(rate, [t('A', 3), t('B')]) }));
  assert.deepEqual(first.denied, ['A']);
  for (const [seat, version] of [['ai', 1], ['player', 2]] as const) {
    must(player.submit({ requestId: seat, after: 0, command: { kind: 'mandate', target: t('A', version), seat } }));
  }
  const edit = must(player.submit({ requestId: 'edit', after: 0, command: {
    kind: 'edit', id: first.id, revision: 1, action: { ...rate, basisPoints: 1300 },
  } }));
  assert.deepEqual(edit.denied, ['A']);
  c.advanceTo(7n * DAY);
  while (a.step(production(e.world))) { /* drain */ }
  assert.deepEqual(player.orders()[0].outcomes.map(o => o.result), ['mandate-lost', 'applied']);
});

test('two deferred boundaries · D7 rescheduling supersedes a D14 freeze before the D14 correction', () => {
  function replay(late: boolean) {
    const e = fixture();
    const data = production(e.world, 0, 100);
    const c = new CampaignClock({ firstDay: '2028-01-01', speed: 1 });
    const a = new EconomicAuthority(c, session(e, 'revision', 'trial', []));
    const player = a.connect('player');
    const order = must(player.submit({ requestId: 'original', after: 0,
      command: { ...create(rate), schedule: { mode: 'date', day: 14 } } }));
    function drain() {
      while (c.status.backlog) assert.ok(a.step(data, c.status.confirmed === 6 ? [{
        kind: 'control', id: 'exit', province: 'Nord', day: 7, military: 'P', economic: 'Q', administrative: 'Q',
      }] : []));
    }
    c.advanceTo(6n * DAY); drain();
    c.advanceTo(7n * DAY);
    if (!late) drain();
    must(player.submit({ requestId: 'later', after: 7, command: {
      kind: 'edit', id: order.id, revision: 1, schedule: { mode: 'date', day: 21 },
    } }));
    c.advanceTo(14n * DAY);
    if (!late) drain();
    must(player.submit({ requestId: 'update', after: 14, command: {
      kind: 'edit', id: order.id, revision: 2, action: { ...rate, basisPoints: 2000 },
    } }));
    c.advanceTo(28n * DAY); drain();
    const { economy, orders } = a.snapshot();
    assert.deepEqual(orders[0].outcomes.map(r => [r.day, r.result, r.revision]),
      [[21, 'mandate-lost', 3], [21, 'applied', 3]]);
    assert.equal(economy.book.cash[2].amount, 310);
    return { economy, orders };
  }
  assert.deepEqual(replay(false), replay(true));
});
