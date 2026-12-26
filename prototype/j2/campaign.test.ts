import test from 'node:test';
import assert from 'node:assert/strict';
import { digest } from '../../src/game/d1Storage.ts';
import { canonical } from '../../src/game/d2Resume.ts';
import { reconcile as compare } from '../../src/game/r3Estate.ts';
import { CampaignClock } from '../../src/game/campaignClock.ts';
import type { Speed } from '../../src/game/campaignClock.ts';
import { EconomicAuthority, session } from './authority.ts';
import type { Session } from './authority.ts';
import type { Action, Command } from './commands.ts';
import { reconcile } from './consolidation.ts';
import { fixture } from './fixtures.ts';
import type { Production } from './fiscal.ts';
import type { Change } from './territory.ts';

const hash = (s: Session) => digest(canonical({ format: 'J2-trial-1', state: s }));
interface Witness { checksum: string; snapshot: Session }
function compareDay(reference: Witness, snapshot: Session, checksum: string, context: string) {
  if (reference.checksum === checksum) return;
  compare(reference.snapshot, snapshot, context);
  assert.fail('Unexpected digest difference at ' + context);
}
const rows = ['Nord', 'Sud', 'B-Nord', 'B-Sud'];
const durations = [0n, 8000000000n, 4000000000n, 2000000000n, 1000000000n, 500000000n];

function inputs(seed: number, d: number): Production[] {
  return rows.map((province, i) => ({
    province, currency: i === 3 ? 'M' : 'U',
    valueAdded: 200 + (d * 13 + seed + i) % 97,
    bases: {
      income: { payer: 'households/' + province, base: 100 * (1 + (seed + d + i) % 5) },
      corporate: { payer: 'firms/' + province, base: 100 * (1 + (d + 2 * i) % 3) },
      consumption: { payer: 'consumers/' + province, base: 100 * (1 + (seed + i) % 4) },
    },
  }));
}

function events(day: number): Change[] {
  if (day === 12) return [{ kind: 'resolve', day, id: 'peace', territory: 'A' }];
  if (![3, 6, 10, 11].includes(day)) return [];
  return [{
    kind: 'control', day, id: 'change/' + day, province: day === 3 || day === 10 ? 'Nord' : 'Sud',
    administrative: day <= 6 ? 'Q' : 'P', economic: day <= 6 ? 'Q' : 'A', military: 'P',
  }];
}

// Independent oracle: no game helper, receipt, rate table or generated fact
// enters the expected amounts. Bases here are expressed in hundreds. Rates are
// integer percentages. All arithmetic on monetary totals uses bigint.
function oracle(seed: number, end: number) {
  const cash = new Map([['P/U', 100n], ['A/U', 20n], ['B/U', 30n], ['Q/U', 0n], ['B/M', 0n]]);
  const add = (id: string, value: bigint) => cash.set(id, cash.get(id)! + value);
  const production = { U: 0n, M: 0n }, receipts = { U: 0n, M: 0n };
  for (let d = 1; d <= end; d++) {
    for (let i = 0; i !== 4; i++) {
      const currency = i < 3 ? 'U' : 'M';
      let destination = i < 2 ? 'A/U' : 'B/' + currency;
      if ((i === 0 && d >= 3 && d <= 9) || (i === 1 && d >= 6 && d <= 10)) destination = 'Q/U';
      const income = BigInt((seed + d + i) % 5 + 1) * (i < 2 ? 10n : d <= 7 ? 5n : 20n);
      const profit = BigInt((d + 2 * i) % 3 + 1) * (i < 2 ? 5n : 15n);
      const sales = BigInt((seed + i) % 4 + 1) * (i < 2 && d <= 14 ? 20n : 10n);
      add(destination, income + profit + sales);
      receipts[currency] += income + profit + sales;
      production[currency] += 200n + (13n * BigInt(d) + BigInt(seed + i)) % 97n;
    }
    if (d === 7) { add('P/U', -15n); add('B/U', 15n); }
    if (d === 14) { add('P/U', -9n + 4n); add('B/U', -4n); }
  }
  return { cash, production, receipts };
}

function checkFinance(s: Session, seed: number) {
  const { world, book, pending } = s.economy;
  const day = world.day;
  const expected = oracle(seed, day);
  assert.equal(pending.length, 0);
  assert.equal(book.weeks.length, day / 7);
  assert.deepEqual(new Map(book.cash.map(c => [c.party + '/' + c.currency, BigInt(c.amount)])), expected.cash);
  const report = reconcile(world, book, ['P', 'A', 'B', 'Q']);
  assert.equal(report.columns.length, 2);
  for (const column of report.columns) {
    const { currency, stocks, flows, eliminated } = column;
    assert.ok(currency === 'U' || currency === 'M');
    assert.equal(BigInt(flows.gdp), expected.production[currency]);
    assert.equal(BigInt(flows.taxes), expected.receipts[currency]);
    assert.equal(eliminated.transfers, currency === 'U' ? day === 7 ? 15 : 19 : 0);
    assert.equal(flows.expenses, currency === 'U' && day >= 14 ? 9 : 0);
    assert.equal(stocks.commitments, currency === 'U' && day === 7 ? 9 : 0);
    assert.equal(BigInt(stocks.cash), expected.receipts[currency] +
      (currency === 'M' ? 0n : day === 7 ? 150n : 141n));
  }
}

type Mode = 'daily' | 'backlog' | 'resume' | 'interrupt';

function campaign(seed: number, speed: Speed, mode: Mode, reference?: Witness[]) {
  const economy = fixture(undefined, {
    A: { income: 1000, corporate: 500, consumption: 2000 },
    B: { income: 500, corporate: 1500, consumption: 1000 },
  });
  let clock = new CampaignClock({ firstDay: '2028-01-01', speed });
  let a = new EconomicAuthority(clock, session(economy, 'campaign-' + seed, 'origin', ['ai']));
  let player = a.connect('player'), ai = a.connect('ai');
  function submit(id: string, command: Command, delegate = false) {
    const request = { requestId: id, after: clock.status.due, command };
    const seat = delegate ? ai : player;
    const reply = seat.submit(request);
    assert.ok(reply.ok, id);
    if (mode === 'resume' || mode === 'interrupt') assert.deepEqual(seat.submit(request), reply);
    return reply.id;
  }
  function create(id: string, action: Action, parties: string[], delegate = false) {
    const targets = (delegate ? ai : player).targets();
    return submit(id, {
      kind: 'create', action, targets: parties.map(id => targets.find(t => t.id === id)!),
      grouping: action.kind === 'transfer' ? 'together' : 'independent', schedule: { mode: 'next' },
    }, delegate);
  }

  create('group', { kind: 'rate', tax: 'income', basisPoints: 2000 }, ['A', 'B']);
  const remittance = { kind: 'transfer', currency: 'U', amount: 15 } as const;
  create('revoked', remittance, ['P', 'A']);
  create('sent', remittance, ['P', 'B']);
  const budget = { currency: 'U', ministry: 'health', amount: 9 } as const;
  create('credit', { ...budget, kind: 'authorize' }, ['P']);
  const contract = create('promise', { ...budget, kind: 'commit', due: 14, payee: 'hospital' }, ['P']);
  const witnesses: Witness[] = [];
  let ns = 0n;
  const restore = () => {
    const saved = JSON.parse(JSON.stringify(a.snapshot()));
    clock = clock.checkpoint()(0n);
    ns = 0n;
    a = new EconomicAuthority(clock, saved);
    player = a.connect('player');
    ai = a.connect('ai');
    assert.equal(clock.status.phase, 'paused');
    assert.ok(clock.resume(0n));
  };
  for (let d = 1; d <= 91; d++) {
    if (clock.status.due < d) {
      // Do not change the admissions at D7 or D12 when accumulating a backlog.
      const last = mode === 'backlog' ? Math.min(d + 4, d <= 7 ? 7 : d <= 12 ? 12 : 91) : d;
      ns += BigInt(last - d + 1) * durations[speed];
      clock.advanceTo(ns);
    }
    if (mode === 'interrupt' && [4, 7, 14, 63].includes(d)) {
      const data = inputs(seed, d);
      assert.throws(() => a.step(data.slice(1), events(d)), /observation/);
      clock.interrupt(ns);
      restore();
    }
    assert.ok(a.step(inputs(seed, d), events(d)));
    if (d === 7) {
      submit('hand-over', { kind: 'mandate', target: { id: 'B', version: 1 }, seat: 'ai' });
      create('delegate-order', { kind: 'rate', tax: 'corporate', basisPoints: 9000 }, ['B'], true);
      create('expense', { kind: 'pay', commitment: JSON.stringify([contract, ['P']]) }, ['P']);
    }
    if (d === 12) {
      submit('reclaim', { kind: 'mandate', target: { id: 'B', version: 2 }, seat: 'player' });
      create('refund', { ...remittance, amount: 4 }, ['B', 'P']);
      create('consumption', { kind: 'rate', tax: 'consumption', basisPoints: 1000 }, ['A', 'B']);
      const undo = create('discard', remittance, ['P', 'A']);
      submit('undo', { kind: 'cancel', revision: 1, id: undo });
    }
    if (mode === 'resume' && [3, 7, 13, 14, 52].includes(d)) restore();
    const snapshot = a.snapshot();
    assert.equal(snapshot.economy.world.day, d);
    const checksum = hash(snapshot);
    if (reference) compareDay(reference[d - 1], snapshot, checksum,
      'seed=' + seed + ' speed=' + speed + ' ' + mode + ' D' + d);
    else witnesses.push({ snapshot, checksum });
    if (d % 7 === 0 && mode === 'daily' && speed === 1) checkFinance(snapshot, seed);
  }
  assert.equal(clock.status.backlog, 0);
  assert.equal(a.snapshot().economy.book.weeks.length, 13);
  return witnesses;
}

for (const seed of [17, 91]) {
  test('91 days · financial oracle, five speeds and four routes · seed ' + seed, () => {
    const reference = campaign(seed, 1, 'daily');
    for (const speed of [1, 2, 3, 4, 5] as const) {
      for (const mode of ['daily', 'backlog', 'resume', 'interrupt'] as const) {
        if (speed !== 1 || mode !== 'daily') campaign(seed, speed, mode, reference);
      }
    }
    // Challenge the comparator on a balanced-looking corruption. Keep the
    // earliest day and exact field in the diagnosis, not merely a hash.
    const tampered = structuredClone(reference[6].snapshot);
    tampered.economy.book.weeks[0].facts[0].taxes[0].payer = 'wrong-payer';
    assert.throws(() => compareDay(reference[6], tampered, hash(tampered), 'D7'),
      /D7\.economy\.book\.weeks\.0\.facts\.0\.taxes\.0\.payer/);
    console.log('seed', seed, 'D91', reference.at(-1)!.checksum, 'daily comparisons', 19 * 91);
  });
}
