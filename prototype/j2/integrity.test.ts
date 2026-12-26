import test from 'node:test';
import assert from 'node:assert/strict';
import { CampaignClock, DAY } from '../../src/game/campaignClock.ts';
import { reconcile } from './consolidation.ts';
import { fixture, production, zero } from './fixtures.ts';
import { economicDay } from './fiscal.ts';
import type { Fact } from './ledger.ts';
import { nextDay } from './territory.ts';

function witness() {
  let e = fixture(undefined, { A: { ...zero, income: 1500 } });
  const port = new CampaignClock({ firstDay: '2028-01-01', speed: 1 });
  port.advanceTo(7n * DAY);
  const data = production(e.world, 40, 100);
  while (port.status.confirmed < 7) e = nextDay(port, day => economicDay(e, day, data))!;
  return e;
}

const changes: [string, (facts: Fact[]) => void][] = [
  ['income → corporate at equal total', ([f]) => {
    f.taxes[0].kind = 'corporate';
    f.taxes[1].kind = 'income';
  }],
  ['missing zero lines', ([f]) => { f.taxes.splice(1); }],
  ['empty observation', facts => { facts[2].taxes = []; }],
  ['replacement payer', ([f]) => { f.taxes[0].payer = 'somebody'; }],
  ['rate and base, same levy', ([f]) => { Object.assign(f.taxes[0], { basisPoints: 1000, base: 150 }); }],
  ['unassessed base', ([f]) => { f.taxes[1].base = 34; }],
  ['rate on empty base', ([f]) => { f.taxes[1].basisPoints = 300; }],
  ['currency of exempt production', facts => { facts[2].currency = 'M'; }],
  ['territory', ([f]) => { f.territory = 'B'; }],
  ['beneficiary of exempt production', facts => { facts[2].beneficiary = 'P'; }],
  ['dates exchanged', facts => { facts[0].day = 2; facts[4].day = 1; }],
  ['new product ID', ([f]) => { f.id = 'moved'; }],
  ['equal GDP reallocation', facts => { facts[0].amount--; facts[4].amount++; }],
];

for (const [label, mutate] of changes) test('fiscal integrity · ' + label, () => {
  const { world, book } = witness();
  const report = () => reconcile(world, book, ['A', 'B', 'P']).columns[0].flows;
  assert.equal(report().income, 210);
  mutate(book.weeks[0].facts);
  assert.throws(() => {
    const f = report();
    console.log('before', label, f.income, f.corporate, f.taxes);
  });
});
