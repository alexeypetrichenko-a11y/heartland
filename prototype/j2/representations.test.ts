import test from 'node:test';
import assert from 'node:assert/strict';
import { CampaignClock, DAY } from '../../src/game/campaignClock.ts';
import { EconomicAuthority, session } from './authority.ts';
import type { Session } from './authority.ts';
import { auditFiscal } from './audit.ts';
import { fixture, production, zero } from './fixtures.ts';
import { economicDay } from './fiscal.ts';
import { nextDay } from './territory.ts';
import { scaled } from './units.ts';
import { validateEconomy } from './validation.ts';

function witness(day: number, carry = false) {
  const clock = new CampaignClock({ firstDay: '2028-01-01', speed: 1 });
  const e = fixture(undefined, { A: { ...zero, income: carry ? 1500 : 1000 } },
    undefined, carry ? 'carry' : 'exact');
  const data = production(e.world, 40, carry ? 1 : 10);
  const a = new EconomicAuthority(clock, session(e, 'audit', 'test', []));
  assert.ok(a.connect('player').submit({ requestId: 'limit', after: 0, command: {
    kind: 'create', targets: [{ id: 'B', version: 1 }], grouping: 'independent', schedule: { mode: 'next' },
    action: { kind: 'authorize', ministry: 'health', currency: 'U', amount: 10 },
  } }).ok);
  clock.advanceTo(BigInt(day) * DAY);
  while (a.step(data)) { /* drain */ }
  const ref = { world: e.world, policy: e.policy, accepted: [], mode: carry ? 'carry' as const : 'exact' as const,
    days: Array.from({ length: day }, () => ({ production: data, changes: [] })) };
  const clean = a.snapshot();
  const restore = (s: Session) => new EconomicAuthority(clock.checkpoint()(0n), s);
  const audit = (s: Session) => auditFiscal(s.economy, ref);
  audit(clean);
  assert.deepEqual(restore(clean).snapshot(), clean);
  return { clean, audit, restore };
}

const invalid: [string, number, unknown][] = [
  ['negative remainder with same value', 2, -10000], ['positive overflow', 0, 10000],
  ['above 10000', 0, 10001], ['negative unit', -1, 20000], ['unsafe unit', 2 ** 53, 0],
  ['fractional unit', 0.5, 5000], ['fractional remainder', 1, 0.01],
  ['negative remainder', 1, -1], ['minus zero', 1, -0], ['string', 1, '0'],
  ['null', 1, null], ['explicit undefined', 1, undefined], ['NaN', NaN, 0],
  ['infinity', 1, Infinity], ['unsafe combined amount', Number.MAX_SAFE_INTEGER, 1],
];
for (const [label, amount, parts] of invalid) {
  test('reject before accepting the state · ' + label, () => {
    const { clean, audit, restore } = witness(8);
    for (const where of ['pending', 'posted', 'cash', 'opening']) {
      const bad = structuredClone(clean);
      const { book, pending } = bad.economy;
      const row = where === 'pending' ? pending[0].taxes[0] : where === 'posted' ? book.weeks[0].facts[0].taxes[0]
        : where === 'cash' ? book.cash[0] : book.opening.cash[0];
      Object.assign(row, { amount, parts });
      const original = structuredClone(bad);
      assert.throws(() => audit(bad));
      assert.throws(() => validateEconomy(bad.economy));
      assert.throws(() => restore(bad));
      assert.deepEqual(bad, original);
    }
  });
}

test('both permitted encodings of zero, 9999 and the exact boundary', () => {
  const { clean, audit, restore } = witness(8);
  clean.economy.pending[0].taxes[0].parts = 0;
  clean.economy.book.weeks[0].facts[0].taxes[0].parts = 0;
  assert.doesNotThrow(() => audit(clean));
  assert.deepEqual(restore(clean).snapshot(), clean);
  assert.equal(scaled({ amount: 0, parts: 9999 }), 9999n);
  assert.equal(scaled({ amount: Number.MAX_SAFE_INTEGER - 1, parts: 9999 }), 90071992547409909999n);
  assert.equal(scaled({ amount: Number.MAX_SAFE_INTEGER }), 90071992547409910000n);
});

test('reject inconsistent sources, posting, receipt, open week, partial totals and remaining residues', () => {
  const { clean, audit, restore } = witness(9, true);
  const mutations: ((s: Session) => void)[] = [
    s => { s.economy.inputs[0][5]++; },
    s => { s.economy.pending[0].taxes[0].parts!++; },
    s => { s.economy.pending.splice(1, 1); },
    s => { s.economy.pending[0].beneficiary = 'P'; },
    s => { s.economy.book.cash[1].amount--; },
    s => { s.economy.book.weeks[0].facts[0].taxes[0].parts!++; },
    s => { s.economy.book.weeks[0].entries[0].amount++; },
    s => { Object.assign(s.economy.book.weeks[0].entries[0], { parts: 1 }); },
    s => { Object.assign(s.economy.receipts[0].instruction, { amount: 9 }); },
    s => { Object.assign(s.economy.receipts[0].instruction, { parts: 10000 }); },
    s => { s.economy.book.weeks[0].adjustments![0].after++; },
    s => { s.economy.book.weeks[0].adjustments![0].posted = '0.9999'; },
    s => { Object.assign(s.economy.book.weeks[0].adjustments![0], { parts: 4000 }); },
    s => { s.economy.book.residues![0][1] = -1; },
    s => { s.economy.book.residues!.push([...s.economy.book.residues![0]]); },
    s => { Object.assign(s.economy.pending[0].taxes[0], { fractional: 0 }); },
  ];
  for (const mutate of mutations) {
    const bad = structuredClone(clean);
    mutate(bad);
    assert.throws(() => audit(bad), Error, String(mutate));
    assert.throws(() => restore(bad), Error, String(mutate));
  }
});

test('order image cannot diverge from the admitted amount or hide extra subunits', () => {
  const { clean, restore } = witness(6);
  for (const extra of [{ amount: 11 }, { parts: 1 }, { amount: -1 }, { amount: Number.MAX_SAFE_INTEGER + 1 }]) {
    const s = structuredClone(clean);
    Object.assign(s.orders[0].action, extra);
    assert.throws(() => restore(s), /restored order/);
  }
  const cmd = clean.journal[0].request.command;
  assert.ok(cmd.kind === 'create');
  Object.assign(cmd.action, { parts: 0 });
  assert.throws(() => restore(clean), /journal instruction/);
});

test('a changed authorization needs a matching receipt and order', () => {
  const { clean, audit, restore } = witness(8);
  const entry = clean.economy.book.weeks[0].entries[0];
  entry.amount = 7;
  assert.equal(Reflect.get(clean.economy.receipts[0].instruction, 'amount'), 10);
  assert.throws(() => audit(clean), /Posting receipt/);
  assert.throws(() => restore(clean), /Posting receipt/);
  Object.assign(clean.economy.receipts[0].instruction, { amount: 7 });
  assert.throws(() => restore(clean), /Order receipt/);
});

test('an open week cannot mask a noncanonical but equivalent cash representation', () => {
  const { clean, restore, audit } = witness(8);
  const c = clean.economy.book.cash[0];
  c.amount--;
  c.parts = 10000;
  assert.throws(() => audit(clean), /Invalid subunits/);
  assert.throws(() => restore(clean), /Invalid subunits/);
  c.amount++;
  c.parts = 0;
  assert.doesNotThrow(() => restore(clean));
});

test('direct input cannot silently discard fractions in a whole-only field or a corrupted partial week', () => {
  const c = new CampaignClock({ firstDay: '2028-01-01', speed: 1 });
  c.advanceTo(7n * DAY);
  let e = fixture(undefined, { A: { ...zero, income: 1000 } }, undefined, 'exact');
  const data = production(e.world, 1, 10);
  const bad = structuredClone(data);
  Object.assign(bad[0].bases.income, { parts: 1 });
  assert.throws(() => nextDay(c, d => economicDay(e, d, bad)), /Unexpected subunits/);
  e = nextDay(c, d => economicDay(e, d, data))!;
  const image = structuredClone(e);
  Object.assign(image.pending[0].taxes[0], { amount: 0, parts: 10000 });
  assert.throws(() => nextDay(c, d => economicDay(image, d, data)), /Invalid subunits/);
  assert.equal(c.status.confirmed, 1);
  while (c.status.confirmed < 6) e = nextDay(c, d => economicDay(e, d, data))!;
  const malformed = { id: 'hidden', kind: 'transfer', currency: 'U', from: 'P', to: 'A', amount: 1, parts: 5 } as const;
  assert.throws(() => nextDay(c, d => economicDay(e, d, data, [malformed])), /Unexpected subunits/);
  assert.equal(c.status.confirmed, 6);
});
