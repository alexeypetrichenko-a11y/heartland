import test from 'node:test';
import assert from 'node:assert/strict';
import { CampaignClock, DAY } from '../../src/game/campaignClock.ts';
import { auditFiscal } from './audit.ts';
import type { FiscalReference } from './audit.ts';
import { reconcile } from './consolidation.ts';
import { fixture, production, zero } from './fixtures.ts';
import { economicDay } from './fiscal.ts';
import { openBook } from './ledger.ts';
import { nextDay } from './territory.ts';

function play() {
  let e = fixture(undefined, { A: { ...zero, income: 1500 } });
  const port = new CampaignClock({ firstDay: '2028-01-01', speed: 1 });
  const ref: FiscalReference = structuredClone({
    world: e.world, policy: e.policy,
    days: Array.from({ length: 16 }, (_, i) => ({
      production: production(e.world, i + 1, 100),
      changes: i === 9 ? [{ kind: 'control' as const, province: 'Nord', day: 10, id: 'loss',
        administrative: 'Q', economic: 'Q', military: 'P' }] : [],
    })),
    accepted: [1800, 2000].map((basisPoints, i) => ({ territory: 'A', id: 'vote' + i,
      tax: 'income' as const, basisPoints, effectiveDay: 8 })),
  });
  const rates = [1800, 2000, 10001].map((basisPoints, i) => ({
    kind: 'rate' as const, tax: 'income' as const, party: 'A', id: 'vote' + i, basisPoints,
  }));
  port.advanceTo(16n * DAY);
  for (const [i, d] of ref.days.entries()) {
    const input = structuredClone(d.production);
    e = nextDay(port, day => economicDay(e, day, input, i === 6 ? rates : [], d.changes))!;
    input[0].bases.income.payer = 'altered-after-use';
  }
  return { ref, e };
}

test('dated review · multiple votes, refused rate, D10 control, D15–16 still open', () => {
  const { ref, e } = play();
  const report = auditFiscal(e, ref);
  assert.equal(report.columns[0].flows.income, 490);
  assert.equal(reconcile(e.world, e.book, ['Q']).columns[0].flows.income, 100);
  e.book.weeks[0].decisions!.reverse();
  assert.throws(() => reconcile(e.world, e.book, ['Q']), /Fiscal line/);
});

test('book alone can be consistently forged · independent payer record detects the change', () => {
  const { ref, e } = play();
  const week = e.book.weeks[0];
  week.facts[0].taxes[0].payer = 'other';
  week.sources![0][4] = 'other';
  assert.doesNotThrow(() => reconcile(e.world, e.book, ['A']));
  assert.throws(() => auditFiscal(e, ref), /External tax/);
});

test('independent source binds the accepted decision, receipt, current policy and pending facts', () => {
  const { ref, e } = play();
  const declined = structuredClone(e);
  declined.receipts[0].result = 'invalid-policy';
  assert.throws(() => auditFiscal(declined, ref), /decision/);
  const fake = structuredClone(e);
  fake.receipts[0].instruction.id = fake.book.weeks[0].decisions![0].id = 'fake';
  assert.throws(() => auditFiscal(fake, ref), /decision/);
  const early = structuredClone(e);
  early.book.weeks[0].decisions![0].effectiveDay = 7;
  assert.throws(() => auditFiscal(early, ref), /Invalid decision/);
  const state = structuredClone(e);
  state.policy[0].rates.income = 2020;
  assert.throws(() => auditFiscal(state, ref), /Current policy/);
  e.pending[0].taxes[0].basisPoints = 2020;
  assert.throws(() => auditFiscal(e, ref), /External tax/);
});

test('explicit historical subset is exact and cannot silently replace a campaign contract', () => {
  const { e } = play();
  const h = openBook(e.world, e.book.opening, ['income', 'consumption']);
  h.origins = e.book.origins;
  h.weeks = structuredClone(e.book.weeks);
  h.cash = e.book.cash;
  for (const w of h.weeks) {
    delete w.decisions;
    delete w.sources;
    for (const f of w.facts) f.taxes.splice(1, 1);
  }
  assert.equal(reconcile(e.world, h, ['A', 'Q']).columns[0].flows.income, 490);
  h.weeks[0].facts[0].taxes.pop();
  assert.throws(() => reconcile(e.world, h, ['A']), /historical/);
  e.book.taxContract = h.taxContract;
  assert.throws(() => reconcile(e.world, e.book, ['A']), /historical/);
});
