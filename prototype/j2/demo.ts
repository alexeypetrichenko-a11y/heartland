// A fresh synthetic scenario, independent of the already settled R3 opening.
// From the repository root: node --experimental-strip-types prototype/j2/demo.ts
import assert from 'node:assert/strict';
import { CampaignClock } from '../../src/game/campaignClock.ts';
import { EconomicAuthority, session } from './authority.ts';
import type { Action, Command } from './commands.ts';
import { reconcile } from './consolidation.ts';
import { fixture, production } from './fixtures.ts';

const clock = new CampaignClock({ firstDay: '2028-01-01', speed: 5 });
const initial = fixture();
const data = production(initial.world, 250, 100, 200, 50);
const sandbox = new EconomicAuthority(clock, session(initial, 'demo', 'original', ['local']));
const player = sandbox.connect('player');
const ai = sandbox.connect('local');

function submit(requestId: string, command: Command, seat = player) {
  const reply = seat.submit({ requestId, after: clock.status.due, command });
  assert.ok(reply.ok, requestId);
  return reply.id;
}

function order(id: string, action: Action, parties: string[], seat = player) {
  const visible = seat.targets();
  const targets = parties.map(party => visible.find(t => t.id === party)!);
  return submit(id, {
    kind: 'create', targets, action, schedule: { mode: 'next' },
    grouping: action.kind === 'transfer' ? 'together' : 'independent',
  }, seat);
}

function show(day: number) {
  clock.advanceTo(BigInt(day) * 500_000_000n);
  while (clock.status.confirmed < day) assert.ok(sandbox.step(data));
  const { economy: { world, book } } = sandbox.snapshot();
  const { columns: [u] } = reconcile(world, book, ['P', 'A', 'B'], Math.max(1, book.weeks.length));
  const [P, A, B] = book.cash.map(c => c.amount);
  return {
    Jour: 'D' + day, P, A, B, Total: u.stocks.cash, Impôts: u.flows.taxes,
    Dépenses: u.flows.expenses, Engagements: u.stocks.commitments, PIB: u.flows.gdp,
    'Transferts éliminés': u.eliminated.transfers,
  };
}

const d0 = show(0);
order('centre-vers-A', { kind: 'transfer', currency: 'U', amount: 15 }, ['P', 'A']);
order('revenus', { kind: 'rate', tax: 'income', basisPoints: 1000 }, ['A', 'B']);
order('entreprises', { kind: 'rate', tax: 'corporate', basisPoints: 500 }, ['A']);
order('consommation', { kind: 'rate', tax: 'consumption', basisPoints: 2000 }, ['B']);
const health = { ministry: 'health', currency: 'U' } as const;
order('budget', { ...health, kind: 'authorize', amount: 40 }, ['P']);
const promise = order('engagement', { ...health, kind: 'commit', amount: 25, payee: 'hôpital', due: 14 }, ['P']);
const d7 = show(7);
assert.deepEqual([d7.P, d7.A, d7.B, d7.Total, d7.Impôts, d7.Dépenses], [85, 35, 30, 150, 0, 0]);

submit('déléguer', { kind: 'mandate', target: { id: 'B', version: 1 }, seat: 'local' });
const attempted = order('gestion-locale', { kind: 'rate', tax: 'income', basisPoints: 3000 }, ['B'], ai);
show(10);
submit('reprendre', { kind: 'mandate', target: { id: 'B', version: 2 }, seat: 'player' });
order('payer', { kind: 'pay', commitment: JSON.stringify([promise, ['P']]) }, ['P']);
const d14 = show(14);
const outcome = ai.orders().find(o => o.id === attempted)!.outcomes[0];
assert.equal(outcome.result, 'mandate-lost');
assert.deepEqual([d14.P, d14.A, d14.B, d14.Total, d14.Impôts, d14.Dépenses], [60, 315, 310, 685, 560, 25]);
console.log('J2 expérimental · caisses et engagements à date, flux de la semaine en U');
console.table([d0, d7, d14]);
console.log('D14 · Le joueur a repris B à D10. L’ordre local a été refusé pour perte du mandat.');
