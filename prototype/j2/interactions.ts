import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { CampaignClock } from '../../src/game/campaignClock.ts';
import type { Speed } from '../../src/game/campaignClock.ts';
import type { Schedule, Target } from '../../src/game/orderSchedule.ts';
import { EconomicAuthority, session } from './authority.ts';
import type { Action, Command, Reply } from './commands.ts';
import { fixture, production } from './fixtures.ts';
import { interaction, prediction } from './interaction-oracle.ts';
import type { Interaction } from './interaction-oracle.ts';
import { synthetic } from './territory.ts';
import type { Change, World } from './territory.ts';

const nanos = [0n, 8000000000n, 4000000000n, 2000000000n, 1000000000n, 500000000n];
const t = (id: string, version = 1) => ({ id, version });
const next = { mode: 'next' } as const;

function controls(s: Interaction, world: World, deadline: number) {
  const events = new Map<number, Change[]>();
  for (const [i, plan] of s.plans.entries()) {
    if (plan === 'stable') continue;
    const day = plan === 'later' || plan === 'future' ? deadline : s.after;
    const batch = events.get(day) ?? [];
    const site = world.provinces[2 * i + (i && (s.seed + i) % 2 ? 1 : 0)];
    const common = { kind: 'control', day, province: site.id, military: 'P' } as const;
    if (plan === 'military') {
      batch.push({ ...common, id: 'mil/' + i, economic: site.territory, administrative: 'P', military: 'Q' });
    } else {
      batch.push({ ...common, id: 'loss/' + i, economic: 'Q', administrative: 'Q' });
      if (plan !== 'exit') batch.push({ ...common, id: 'back/' + i, economic: site.territory, administrative: 'P' },
        { kind: 'resolve', day, id: 'settle/' + i, territory: site.territory });
    }
    events.set(day, batch);
  }
  return events;
}

function read(value: number | string) {
  const [whole, part = ''] = String(value).split('.');
  assert.ok(part.length <= 4);
  return BigInt(whole + part.padEnd(4, '0'));
}

function run(s: Interaction, speed: Speed, late: boolean) {
  const world = synthetic(s.size);
  const local = world.territories.map(r => r.id);
  const down = s.threshold === 'fall' || s.threshold === 'waiting';
  const state = fixture(world, {}, [
    { party: 'P', currency: 'U', amount: 100 }, { party: 'P', currency: 'M', amount: down ? 50 : 49 },
    { party: 'B', currency: 'M', amount: down ? 0 : 1 },
    ...local.map(party => ({ party, currency: 'U', amount: party === 'B' ? s.full ? Number.MAX_SAFE_INTEGER : 30 : 20 })),
  ], 'exact');
  const data = production(world, 3, s.base);
  const due = 7 * (Math.floor(s.after / 7) + 1);
  const changes = controls(s, world, due);
  const expected = prediction(s);
  let clock = new CampaignClock({ firstDay: '2028-01-01', speed });
  let a = new EconomicAuthority(clock, session(state, 'groups-' + s.seed, 'trial', ['ai']));
  let player = a.connect('player');
  let now = 0n;
  function advance(day: number) {
    now += BigInt(day - clock.status.due) * nanos[clock.status.selectedSpeed];
    clock.advanceTo(now);
    assert.equal(clock.status.due, day);
  }
  function drain() {
    while (clock.status.backlog) assert.ok(a.step(data, changes.get(clock.status.confirmed + 1)));
  }
  function send(requestId: string, command: Command, seat = player) {
    const packet = { requestId, command, after: clock.status.due };
    const ack = seat.submit(packet);
    assert.deepEqual(seat.submit(packet), ack);
    if (!ack.ok) assert.equal(requestId, 'blocked', JSON.stringify(ack));
    if (late && clock.status.due === s.after) assert.ok(ack.ok && ack.pending);
    return ack;
  }
  function create(action: Action, targets: Target[], schedule: Schedule = next): Command {
    return { kind: 'create', targets, schedule, action,
      grouping: action.kind === 'transfer' ? 'together' : 'independent' };
  }
  function ok(ack: Reply) { assert.ok(ack.ok); return ack; }
  const transfer = { kind: 'transfer', currency: 'U', amount: 1 } as const;
  send('cross', create({ ...transfer, currency: 'M' }, down ? [t('P'), t('B')] : [t('B'), t('P')]));
  advance(6); drain();
  advance(s.after);
  if (!late) drain();
  assert.equal(clock.status.backlog, late ? s.lag : 0);
  assert.ok(clock.pause(now, 'direct'));
  if (s.handover) {
    send('grant', { kind: 'mandate', target: t('B'), seat: 'ai' });
    send('agent', create({ kind: 'rate', tax: 'income', basisPoints: 9999 }, [t('B', 2)]), a.connect('ai'));
    send('take-back', { kind: 'mandate', target: t('B', 2), seat: 'player' });
  }
  const targets = local.map((id, i) => t(id, s.plans[i] === 'renewed' || s.plans[i] === 'future' ||
    (id === 'B' && s.handover) ? 3 : 1));
  const schedule: Schedule = s.threshold === 'next' ? next : {
    mode: 'when', indicator: 'treasury', unit: 'M', comparison: s.threshold === 'fall' ? '<=' : '>=',
    value: s.threshold === 'fall' ? 49 : 50,
  };
  const b = targets[1];
  const rate = { kind: 'rate', tax: 'income', basisPoints: 300 } as const;
  const vote = ok(send('vote', create(rate, targets, schedule)));
  send('amend', { kind: 'edit', id: vote.id, revision: 1, action: { ...rate, basisPoints: s.rate } });
  send('blocked', create(transfer, [t('P'), t('A')]));
  const valid = ok(send('remit', create(transfer, [t('P'), b])));
  const line = { ministry: 'health', currency: 'U' } as const;
  const grant = { ...line, kind: 'authorize', amount: Number.MAX_SAFE_INTEGER } as const;
  const budget = ok(send('budget', create(grant, targets)));
  const extra = ok(send('extra', create({ ...grant, amount: 1 }, targets)));
  const drop = ok(send('discard', create(rate, targets)));
  send('undo', { kind: 'cancel', revision: 1, id: drop.id });
  const contract = ok(send('promise', create({ ...line, kind: 'commit', payee: 'hospital', due, amount: 1 }, targets)));
  const payment = { kind: 'pay', commitment: JSON.stringify([contract.id, ['B']]) } as const;
  send('pay', create(payment, [b]));
  const duplicate = ok(send('again', create(payment, [b])));

  // The pending requests must survive both types of restoration.
  const resume = clock.checkpoint();
  const point = a.checkpoint();
  clock = resume(0n);
  now = 0n;
  a = s.seed % 2 ? point.resume(clock) : new EconomicAuthority(clock, JSON.parse(JSON.stringify(point.export())));
  player = a.connect('player');
  assert.ok(clock.setSpeed(now, 'host', (1 + speed % 5) as Speed));
  assert.ok(clock.resume(now));
  drain();
  const denied = expected.targets.filter(o => o.denied).map(o => o.id);
  assert.deepEqual(player.resolution('blocked'), { ok: false, reason: 'unavailable' });
  const answer = player.resolution('amend');
  assert.ok(answer?.ok && !answer.pending && answer.revision === 2);
  assert.deepEqual(answer.denied, denied);
  assert.equal(answer.due, expected.active ? expected.close : null);
  advance(due - 1); drain();
  advance(due); drain();
  advance(due + 7); drain();

  const { economy, orders, journal } = a.snapshot();
  const byId = new Map(orders.map(o => [o.id, o]));
  assert.equal(economy.world.day, expected.end);
  assert.equal(byId.get(drop.id)!.state, 'cancelled');
  assert.equal(byId.get(valid.id)!.outcomes[0].result, s.full ? 'numeric-limit' : 'applied');
  assert.equal(byId.get(duplicate.id)!.outcomes[0].result, 'already-paid');
  if (s.handover) assert.equal(orders.find(o => o.author === 'ai')!.outcomes[0].result, 'mandate-lost');
  for (const [id, success] of [[budget.id, 'applied'], [extra.id, 'numeric-limit'],
    [contract.id, 'applied'], [vote.id, 'applied']] as const) {
    const order = byId.get(id)!;
    if (id === vote.id && !expected.active) {
      assert.equal(order.state, 'open');
      assert.deepEqual(order.outcomes, []);
      continue;
    }
    assert.deepEqual(order.outcomes.map(o => [o.targets[0], o.day, o.result]),
      expected.targets.map(o => [o.id, expected.close, o.allowed ? success : 'mandate-lost']));
  }
  assert.deepEqual(economy.world.territories.map(o => o.mandate.version), expected.targets.map(o => o.finalVersion));
  assert.deepEqual(economy.policy.map(o => o.rates.income), expected.targets.map(o => o.rate));
  const cash = new Map(economy.book.cash.map(r => [r.party + '/' + r.currency,
    BigInt(r.amount) * 10000n + BigInt(r.parts ?? 0)]));
  assert.deepEqual(cash, expected.bank);
  assert.equal(economy.book.weeks.flatMap(w => w.taxRefusals ?? []).length, expected.refused);
  const report = a.statement(['P', ...local, 'Q']).report;
  const u = report.columns.find(c => c.currency === 'U')!;
  assert.equal(read(u.stocks.cash), expected.cash);
  assert.equal(read(u.flows.taxes), expected.taxes);
  assert.equal(read(u.flows.gdp), expected.gdp);
  assert.equal(u.flows.expenses, 1);
  assert.equal(u.eliminated.transfers, s.full ? 0 : 1);
  assert.equal(report.budgets.length, expected.committed);
  assert.equal(report.outstanding.length, expected.committed - 1);
  assert.equal(report.columns.find(c => c.currency === 'M')!.stocks.cash, 50);
  // Exclude only the physical acknowledgement and local progress cursor.
  const decisions = journal.map(r => [r.author, r.sequence, r.request, r.resolution ?? r.reply]);
  return createHash('sha256').update(JSON.stringify([decisions, orders, economy, report])).digest('hex');
}

export function paired(seed: number, speed: Speed) {
  const s = interaction(seed);
  const first = run(s, speed, false);
  assert.equal(run(s, speed, true), first, 'Backlog changed seed ' + seed + ' V' + speed);
  return first;
}
