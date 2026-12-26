import test from 'node:test';
import assert from 'node:assert/strict';
import { CampaignClock, DAY } from '../../src/game/campaignClock.ts';
import { EconomicAuthority, session } from './authority.ts';
import { reconcile } from './consolidation.ts';
import { fixture, production, zero } from './fixtures.ts';
import { economicDay } from './fiscal.ts';
import type { Mode } from './fractions.ts';
import type { Cash } from './ledger.ts';
import { nextDay } from './territory.ts';
import type { Change } from './territory.ts';

function play(mode: Mode, cash: Cash[] = [], rate = 5000) {
  let e = fixture(undefined, { A: { ...zero, income: rate } }, cash, mode);
  const c = new CampaignClock({ firstDay: '2028-01-01', speed: 1 });
  return (base: number, currency = 'U', payer = 'family', changes: Change[] = []) => {
    c.advanceTo(BigInt(e.world.day + 7) * DAY);
    const d = production(e.world);
    d[0].currency = currency;
    for (let i = 0; i < 7; i++) {
      d[0].bases.income = { payer, base: i === 0 ? base : 0 };
      e = nextDay(c, day => economicDay(e, day, d, [], i === 0 ? changes : []))!;
    }
    const report = reconcile(e.world, e.book, ['A', 'Q'], e.book.weeks.length);
    return { ...e, column: report.columns.find(x => x.currency === currency)! };
  };
}

test('A · exact fractional cash and whole payments preserve all parts at the limit', () => {
  const max = Number.MAX_SAFE_INTEGER;
  const run = play('exact', [{ party: 'A', currency: 'U', amount: max - 1 }]);
  assert.equal(run(1).column.stocks.cash, '9007199254740990.5');
  assert.equal(run(1).column.stocks.cash, max);
  const last = run(1);
  assert.equal(last.column.flows.income, 0);
  assert.equal(last.book.weeks.at(-1)!.taxRefusals![0].amount, '0.5');
  assert.equal(last.column.stocks.cash, max);
  last.book.cash[0].parts = 1;
  assert.throws(() => reconcile(last.world, last.book, ['A']), /subunits/);
});

test('B · reserves belong to their original party, currency, payer and site across G1 changes', () => {
  const run = play('carry');
  assert.equal(run(1).column.flows.income, 0);
  assert.equal(run(1, 'M').column.flows.income, 0);
  assert.equal(run(1, 'U', 'another').column.flows.income, 0);
  const control = { kind: 'control', province: 'Nord', administrative: 'P', military: 'P' } as const;
  const lost = run(1, 'U', 'family', [{ ...control, day: 22, id: 'exit', economic: 'Q' }]);
  assert.equal(lost.book.residues!.length, 4);
  const back = run(1, 'U', 'family', [{ ...control, day: 29, id: 'back', economic: 'A' }]);
  assert.equal(back.book.residues!.length, 3);
  assert.deepEqual(back.book.cash, [{ party: 'A', currency: 'U', amount: 1 }]);
  assert.equal(back.column.flows.income, 1);
  const bad = structuredClone(back.book);
  bad.residues!.pop();
  assert.throws(() => reconcile(back.world, bad, ['Q']), /residue/);
  back.book.weeks[0].adjustments![0].after--;
  assert.throws(() => reconcile(back.world, back.book, ['A']), /adjustment/);
});

test('B · rejected credit consumes no prior residue and makes no partial receipt', () => {
  const run = play('carry', [{ party: 'A', currency: 'U', amount: Number.MAX_SAFE_INTEGER }]);
  const first = run(1), last = run(3);
  assert.deepEqual(last.book.residues, first.book.residues);
  assert.equal(last.book.weeks[1].taxRefusals![0].amount, '2');
  assert.equal(last.column.flows.income, 0);
});

test('C · ties to even at weekly close, signed explanations and no carried balance', () => {
  const run = play('nearest');
  const results = [1, 3, 5, 7].map(n => run(n));
  assert.deepEqual(results.map(r => r.column.flows.income), [0, 2, 2, 4]);
  assert.deepEqual(results.map(r => r.book.weeks.at(-1)!.adjustments![0].rounding), [-5000, 5000, -5000, 5000]);
  assert.equal(results.at(-1)!.column.stocks.cash, 8);
  assert.equal(results.at(-1)!.book.residues, undefined);
});

test('A · central 50.0001 M fails both <= 50 and >= 51, whole debit preserves 0.0001 M', () => {
  const c = new CampaignClock({ firstDay: '2028-01-01', speed: 1 });
  const e = fixture(undefined, {}, [{ party: 'P', currency: 'M', amount: 50, parts: 1 }], 'exact');
  const a = new EconomicAuthority(c, session(e, 'compare', 'trial', []));
  const player = a.connect('player');
  for (const [comparison, value] of [['<=', 50], ['>=', 51], ['>=', 50]] as const) {
    const reply = player.submit({ requestId: comparison + value, after: 0, command: {
      kind: 'create', targets: [{ id: 'B', version: 1 }], grouping: 'independent',
      action: { kind: 'rate', tax: 'income', basisPoints: 1500 },
      schedule: { mode: 'when', indicator: 'treasury', comparison, value, unit: 'M' },
    } });
    assert.ok(reply.ok);
    assert.equal(reply.due, comparison === '>=' && value === 50 ? 7 : null);
  }
  assert.ok(player.submit({ requestId: 'give', after: 0, command: { kind: 'create', grouping: 'together',
    targets: [{ id: 'P', version: 1 }, { id: 'A', version: 1 }], schedule: { mode: 'next' },
    action: { kind: 'transfer', currency: 'M', amount: 50 },
  } }).ok);
  c.advanceTo(7n * DAY);
  while (a.step(production(e.world))) { /* drain */ }
  const { book, world } = a.snapshot().economy;
  assert.equal(player.orders()[0].due, 14);
  assert.equal(reconcile(world, book, ['P']).columns[0].stocks.cash, '0.0001');
  assert.equal(reconcile(world, book, ['P', 'A']).columns[0].stocks.cash, '50.0001');
});

for (const mode of ['exact', 'carry', 'nearest'] as const) {
  test(mode + ' · serialize after first settlement, resume with open exposures', () => {
    let c = new CampaignClock({ firstDay: '2028-01-01', speed: 1 });
    const e = fixture(undefined, { A: { ...zero, income: 1500 } }, [], mode);
    const input = production(e.world, 1, 1);
    const a = new EconomicAuthority(c, session(e, 'restart', 'test', []));
    c.advanceTo(14n * DAY);
    for (let i = 0; i < 9; i++) assert.ok(a.step(input));
    const fork = c.checkpoint()(0n);
    const b = new EconomicAuthority(fork, JSON.parse(JSON.stringify(a.snapshot())));
    assert.ok(fork.resume(0n));
    while (a.step(input)) { /* drain */ }
    while (b.step(input)) { /* drain */ }
    assert.deepEqual(b.snapshot(), a.snapshot());
    const { world, book } = b.snapshot().economy;
    assert.equal(reconcile(world, book, ['A']).columns[0].flows.income, mode === 'exact' ? '4.2' : 4);
  });
}
