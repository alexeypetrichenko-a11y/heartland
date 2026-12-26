import test from 'node:test';
import assert from 'node:assert/strict';
import { CampaignClock, DAY } from '../../src/game/campaignClock.ts';
import { economicDay } from './fiscal.ts';
import { fixture, production } from './fixtures.ts';
import type { Transfer } from './ledger.ts';
import { nextDay, synthetic } from './territory.ts';
import { reconcile } from './consolidation.ts';

// A counter-ledger in bigint. It has no production rules, only debit/credit
// arithmetic. One transfer id is attempted twice now and once in a later week.
for (const seed of [61, 2028]) {
  test('conservation · opposing transfers, two currencies, 2,600 decisions · seed ' + seed, () => {
    const people = ['P', 'A', 'B'];
    const opening = ['U', 'M'].flatMap(currency => people.map((party, i) => ({
      party, currency, amount: currency === 'U' ? [100, 20, 30][i] : [101, 19, 40][i],
    })));
    const expected = new Map(opening.map(r => [r.party + r.currency, BigInt(r.amount)]));
    let state = fixture(synthetic(), {}, opening);
    const data = production(state.world);
    const clock = new CampaignClock({ firstDay: '2028-01-01', speed: 1 });
    clock.advanceTo(364n * DAY);
    let random = seed;
    function draw(range: number) {
      random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
      return Math.floor((random / 4294967296) * range);
    }
    const decisions = new Map<string, string>();
    const eliminated = { M: 0n, U: 0n };
    let previous: Transfer[] = [];
    for (let week = 1; week <= 52; week++) {
      const current: Transfer[] = [];
      for (let i = 1; i <= 50; i++) {
        const id = week + '/' + i;
        const t = draw(2) ? 'A' : 'B';
        const [from, to] = draw(2) ? ['P', t] : [t, 'P'];
        const amount = 1 + draw(80);
        const currency = draw(2) ? 'U' : 'M';
        const balance = expected.get(from + currency)!;
        if (balance >= BigInt(amount)) {
          expected.set(from + currency, balance - BigInt(amount));
          expected.set(to + currency, expected.get(to + currency)! + BigInt(amount));
          eliminated[currency] += BigInt(amount);
          decisions.set(id, 'applied');
        } else decisions.set(id, 'insufficient-funds');
        current.push({ kind: 'transfer', id, amount, from, to, currency });
      }
      const batch = [...previous, ...current, ...current];
      for (let n = 0; n < 7; n++) {
        state = nextDay(clock, day => economicDay(state, day, data, day.weekEnd ? batch : []))!;
      }
      const observed = new Map(state.book.cash.map(c => [c.party + c.currency, BigInt(c.amount)]));
      assert.deepEqual(observed, expected, 'W' + week);
      assert.equal(state.receipts.length, 50 * week);
      for (const r of state.receipts.slice(-50)) assert.equal(r.result, decisions.get(r.instruction.id));
      previous = current;
      if (week === 26) state = JSON.parse(JSON.stringify(state));
    }
    const report = reconcile(state.world, state.book, people);
    for (const c of report.columns) {
      assert.ok(c.currency === 'U' || c.currency === 'M');
      assert.equal(c.stocks.cash, c.currency === 'U' ? 150 : 160);
      assert.equal(BigInt(c.eliminated.transfers), eliminated[c.currency]);
      assert.ok(Object.values(c.flows).every(n => n === 0));
    }
    assert.equal(report.columns.length, 2);
    assert.ok(new Set(decisions.values()).size === 2);
    assert.equal(clock.status.confirmed, 364);
  });
}
