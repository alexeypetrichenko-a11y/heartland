import assert from 'node:assert/strict';
import { test } from 'node:test';
import { balance, opening, reconcile, resolveEstate, succession, withM3Move } from './r3Estate.ts';
import type { Estate, Party, Succession } from './r3Estate.ts';

const T = 7;
const everyone = ['P', 'A', 'B'] as const;
const choices = ['retain', 'new'] as const;

function invalid(e: Estate, reason: RegExp) {
  const prior = structuredClone(e);
  assert.throws(() => balance(e, everyone), reason);
  assert.throws(() => succession(e, T, 'retain'), reason);
  assert.deepEqual(e, prior);
}

for (const side of ['claims', 'debts'] as const) {
  for (const change of ['missing', 'duplicate']) {
    test('R3-A | F3 ' + change + ' internal entry in ' + side, () => {
      const e = opening();
      const i = e[side].findIndex(c => c.id === 'bond-PA');
      if (change === 'missing') e[side].splice(i, 1);
      else e[side].push({ ...e[side][i] });
      invalid(e, /bond-PA/);
    });
  }
}

test('R3-A | F3 removing both sides hides 30 U even with the correct consolidated net', () => {
  const e = opening();
  e.claims = e.claims.filter(c => c.id !== 'bond-PA');
  e.debts = e.debts.filter(c => c.id !== 'bond-PA');
  invalid(e, /bond-PA/);
});

test('R3-A | F4 repeating a confirmed event returns the original four lines and 60 U', () => {
  const first = succession(opening(), T, 'retain');
  const copy = structuredClone(first.estate);
  const retry = succession(copy, T, 'retain');
  assert.equal(retry.receipt.volumeU.A, 60);
  assert.equal(retry.receipt.transfers.length, 4);
  assert.deepEqual(retry, first);
  assert.deepEqual(copy, first.estate);
  assert.throws(() => succession(copy, T, 'new'), /conflict/i);
});

// Independent F2 oracle. No calls to balance(), opening() or succession() here.
const claims = [
  { id: 'loan-XP', debtor: 'X', creditor: 'P', principal: 12, currency: 'U', day: 0 },
  { id: 'bond-PA', debtor: 'P', creditor: 'A', principal: 30, currency: 'U', day: 0 },
];
const debts = [
  { id: 'bond-PY', debtor: 'P', creditor: 'Y', principal: 90, currency: 'U', day: 0 },
  { id: 'bond-PA', debtor: 'P', creditor: 'A', principal: 30, currency: 'U', day: 0 },
  { id: 'bond-AZ', debtor: 'A', creditor: 'Z', principal: 20, currency: 'U', day: 0 },
];

function financial(e: Estate) {
  assert.deepEqual(e.cashU, { P: 85, A: 35, B: 30 });
  assert.deepEqual(e.claims, claims);
  assert.deepEqual(e.debts, debts);
}

// Gross individual accounts, including invalid proposals that the fixture must reject.
function raw(e: Estate) {
  return everyone.map(p => {
    const cash = e.cashU[p];
    let financial = cash, physical = 0, debt = 0;
    for (const c of e.claims) if (c.creditor === p) financial += c.principal;
    for (const d of e.debts) if (d.debtor === p) debt += d.principal;
    for (const a of e.assets) if (a.owner === p) physical += a.units * a.unitValueU;
    return { cash, physical, financial, assets: financial + physical, debt, net: financial + physical - debt };
  });
}
function gross(e: Estate) {
  const rows = raw(e);
  const sum = (field: keyof typeof rows[number]) => rows.reduce((s, row) => s + row[field], 0);
  return [sum('cash'), sum('physical'), sum('financial'), sum('assets'), sum('debt'), sum('net')];
}

function lines(e: Estate, parties: Party[], expected: number[]) {
  const b = balance(e, parties);
  assert.deepEqual([b.cash, b.physical, b.financial, b.assets, b.debt, b.net, b.eliminated], expected);
}

for (const choice of choices) {
  test('R3-A | F2 ' + choice + ' protects every balance, instrument and physical unit', () => {
    const before = opening();
    const untouched = structuredClone(before);
    const { estate, receipt } = succession(before, T, choice);
    assert.deepEqual(before, untouched);
    financial(before);
    financial(estate);
    assert.equal(receipt.id, '["R3","trial","independence","A",7]');
    assert.equal(receipt.day, T);
    assert.equal(receipt.currencyChoice, choice);
    assert.deepEqual(receipt.inventory.map(a =>
      [a.id, a.kind, a.owner, a.at, a.units, a.unitValueU, a.destination]), [
      ['I', 'fixed', 'P', 'A', 1, 48, undefined],
      ['M1', 'mobile', 'P', 'A', 1, 4, undefined],
      ['M2', 'mobile', 'P', 'A', 1, 4, undefined],
      ['M3', 'mobile', 'P', 'A', 1, 4, undefined],
      ['E', 'stock', 'P', 'B', 10, 4, 'A'],
      ['L', 'fixed', 'A', 'A', 1, 50, undefined],
    ]);
    assert.deepEqual(receipt.transfers, [
      { id: 'I', from: 'P', to: 'A', units: 1, valueU: 48 },
      { id: 'M1', from: 'P', to: 'A', units: 1, valueU: 4 },
      { id: 'M2', from: 'P', to: 'A', units: 1, valueU: 4 },
      { id: 'M3', from: 'P', to: 'A', units: 1, valueU: 4 },
    ]);
    assert.deepEqual(estate.positions, before.positions);
    const expected = structuredClone(before.assets);
    for (const a of expected) if (['I', 'M1', 'M2', 'M3'].includes(a.id)) a.owner = 'A';
    assert.deepEqual(estate.assets, expected);
    assert.deepEqual(receipt.volumeU, { P: -60, A: 60, B: 0 });
    assert.deepEqual(receipt.budgetU, { receipts: 0, expenditure: 0, balance: 0 });
    assert.deepEqual([receipt.compensationU, receipt.borrowingU, receipt.couponsU, receipt.gdpU], [0, 0, 0, 0]);
  });

  test('R3-A | F3 ' + choice + ' separate accounts, gross balances and political perimeters', () => {
    const before = opening();
    const { estate } = succession(before, T, choice);
    lines(before, ['P'], [85, 100, 97, 197, 120, 77, 0]);
    lines(before, ['A'], [35, 50, 65, 115, 20, 95, 0]);
    lines(estate, ['P'], [85, 40, 97, 137, 120, 17, 0]);
    lines(estate, ['A'], [35, 110, 65, 175, 20, 155, 0]);
    for (const e of [before, estate]) {
      lines(e, ['B'], [30, 0, 30, 30, 0, 30, 0]);
      assert.deepEqual(gross(e), [150, 150, 192, 342, 140, 202]);
      lines(e, ['P', 'A', 'B'], [150, 150, 162, 312, 110, 202, 30]);
      lines(e, ['B', 'A', 'P'], [150, 150, 162, 312, 110, 202, 30]);
    }
    lines(estate, ['P', 'B'], [115, 40, 127, 167, 120, 47, 0]);
    assert.equal(balance(estate, ['P', 'B']).debt, 110 - 20 + 30);
    assert.throws(() => balance(estate, ['P', 'P', 'B']), /perimeter/);
  });
}

test('R3-A | F2 stock on site transfers despite an external destination, local property stays local', () => {
  const e = opening('A');
  const result = succession(e, T, 'new');
  assert.equal(result.receipt.inventory.find(a => a.id === 'E')?.destination, 'B');
  assert.deepEqual(result.receipt.transfers.find(a => a.id === 'E'),
    { id: 'E', from: 'P', to: 'A', units: 10, valueU: 40 });
  assert.equal(result.receipt.volumeU.A, 100);
  assert.equal(result.receipt.transfers.some(t => t.id === 'L'), false);
  assert.deepEqual(gross(result.estate), [150, 150, 192, 342, 140, 202]);
  assert.deepEqual(succession(result.estate, T, 'new'), result);
});

test('R3-A | F3 every missing, duplicated or changed instrument is rejected even outside the perimeter', () => {
  for (const side of ['claims', 'debts'] as const) {
    for (const [i, row] of (side === 'claims' ? claims : debts).entries()) {
      for (const change of ['missing', 'duplicate', 'principal', 'currency', 'day', 'id', 'creditor', 'debtor']) {
        const e = opening();
        if (change === 'missing') e[side].splice(i, 1);
        else if (change === 'duplicate') e[side].push({ ...row });
        else Object.assign(e[side][i], { [change]: change === 'principal' ? 0 : change === 'day' ? T : 'OTHER' });
        const reason = new RegExp(row.id);
        invalid(e, reason);
        assert.throws(() => balance(e, ['B']), reason);
      }
    }
  }
  const both = opening();
  both.debts[1].principal = both.claims[1].principal = 31;
  assert.equal(gross(both)[5], 202);
  invalid(both, /bond-PA/);
  const reordered = opening();
  reordered.debts.reverse();
  reordered.claims.reverse();
  lines(reordered, ['P', 'A', 'B'], [150, 150, 162, 312, 110, 202, 30]);
});

for (const choice of choices) {
  for (const [due, by, result, atT, owner, atEnd, value, net] of [
    [T - 1, 'P', 'moved', 'B', 'P', 'B', 56, [21, 151, 30]],
    [T, 'P', 'mandate-lost', 'A', 'A', 'A', 60, [17, 155, 30]],
    [T + 1, 'A', 'moved', 'A', 'A', 'B', 60, [17, 155, 30]],
  ] as const) {
    test('R3-A | F4 ' + choice + ' M3 by ' + by + ' on D' + due + ' and repeat', () => {
      const initial = opening();
      const first = withM3Move(initial, T, choice, due, by);
      const { estate, receipt } = first;
      assert.deepEqual(initial, opening());
      assert.deepEqual(estate.m3, { day: due, by, result });
      assert.equal(receipt.inventory.find(a => a.id === 'M3')?.at, atT);
      assert.equal(estate.positions.find(p => p.id === 'M3')?.at, atEnd);
      assert.equal(estate.assets.find(a => a.id === 'M3')?.owner, owner);
      assert.deepEqual(receipt.transfers.map(t => t.id), due < T ? ['I', 'M1', 'M2'] : ['I', 'M1', 'M2', 'M3']);
      assert.deepEqual(receipt.volumeU, { P: -value, A: value, B: 0 });
      assert.equal(receipt.compensationU, 0);
      assert.deepEqual(raw(estate).map(r => r.net), net);
      financial(estate);
      const restored = structuredClone(estate);
      assert.deepEqual(withM3Move(restored, T, choice, due, by), first);
      assert.deepEqual(succession(restored, T, choice), first);
      assert.throws(() => withM3Move(restored, T, choice, due + 1, by), /conflict/);
      assert.deepEqual(restored, estate);
    });
  }
}

test('R3-A | F4 later movement preserves T, and an earlier movement cannot be backdated', () => {
  const first = succession(opening(), T, 'retain');
  const moved = withM3Move(first.estate, T, 'retain', T + 1, 'A');
  assert.deepEqual(moved.receipt, first.receipt);
  assert.equal(moved.estate.positions.find(p => p.id === 'M3')?.at, 'B');
  assert.equal(first.estate.positions.find(p => p.id === 'M3')?.at, 'A');
  const after = succession(moved.estate, T, 'retain');
  assert.deepEqual(after, moved);
  assert.throws(() => withM3Move(first.estate, T, 'retain', T - 1, 'P'), /closed/);
  assert.throws(() => succession(first.estate, T + 1, 'retain'), /conflict/i);
});

test('R3-A | F4 inconsistent inventory aborts before any transfer', () => {
  const corruptions: Array<(e: Estate) => void> = [
    e => e.positions.push({ id: 'M3', at: 'B' }),
    e => e.positions.push({ id: 'M3', at: 'A' }),
    e => { e.positions = e.positions.filter(p => p.id !== 'M3'); },
    e => e.positions.push({ id: 'unlisted', at: 'A' }),
    e => { e.positions[0].at = 'C' as 'A'; },
    e => e.assets.push({ ...e.assets[0] }),
    e => { e.assets.pop(); e.positions.pop(); },
    e => { e.assets[1].units = 0; },
    e => { e.assets[1].unitValueU = -4; },
    e => { e.assets[3].owner = 'A'; },
    e => { e.assets[4].units = 5; e.assets[4].unitValueU = 8; },
  ];
  for (const change of corruptions) {
    const e = opening();
    change(e);
    const start = structuredClone(e);
    assert.throws(() => succession(e, T, 'retain'), /position|asset|inventory/i);
    assert.deepEqual(e, start);
  }
});

test('R3-A | F4 interruption before publication, lost reply and detached receipt copies', () => {
  const initial = opening();
  const candidate = succession(initial, T, 'new');
  // Simulate an interrupted caller discarding its entire unpublished result.
  assert.deepEqual(initial, opening());
  const confirmed = succession(structuredClone(initial), T, 'new');
  assert.deepEqual(confirmed, candidate);
  const restored = structuredClone(confirmed.estate);
  confirmed.receipt.transfers.pop();
  confirmed.receipt.inventory[0].at = 'B';
  confirmed.receipt.compensationU = 60;
  assert.deepEqual(succession(confirmed.estate, T, 'new'), candidate);
  const retry = succession(restored, T, 'new');
  assert.deepEqual(retry, candidate);
  retry.estate.cashU.P = 0;
  retry.receipt.volumeU.A = 0;
  assert.deepEqual(succession(restored, T, 'new'), candidate);
  assert.deepEqual(restored, candidate.estate);
});

test('R3-A | F4 individual errors with a net of 202 U are rejected by account', () => {
  const valid = succession(opening(), T, 'retain');
  const cases: Array<[(e: Estate) => void, number[], RegExp]> = [
    [e => { e.claims[0].creditor = 'A'; }, [5, 167, 30], /claims.*creditor/],
    [e => { e.cashU.P -= 15; e.cashU.A += 15; }, [2, 170, 30], /cashU.P/],
    [e => { e.cashU.A -= 60; e.cashU.P += 60; }, [77, 95, 30], /cashU.P/],
    [e => { e.cashU.B -= 5; e.cashU.A += 5; }, [17, 160, 25], /cashU.A/],
    [e => { e.debts[0].debtor = 'A'; }, [107, 65, 30], /debts.*debtor/],
    [e => { e.debts[1].principal = e.claims[1].principal = 0; }, [47, 125, 30], /claims.*principal/],
    [e => { e.assets[3].owner = 'P'; }, [21, 151, 30], /assets.*owner/],
  ];
  for (const [change, wrongNets, field] of cases) {
    const proposed = structuredClone(valid);
    change(proposed.estate);
    assert.deepEqual(raw(proposed.estate).map(r => r.net), wrongNets);
    assert.equal(gross(proposed.estate)[5], 202);
    assert.throws(() => reconcile(valid, proposed), field);
    assert.throws(() => succession(proposed.estate, T, 'retain'), field);
    financial(valid.estate);
  }
});

test('R3-A | F4 reject forged entries even when the books still balance', () => {
  const valid = succession(opening(), T, 'new');
  const changes: Array<(r: Succession['receipt']) => void> = [
    r => { r.compensationU = 60; },
    r => { r.budgetU.balance = -60; },
    r => { r.budgetU.receipts = r.budgetU.expenditure = 60; },
    r => { r.borrowingU = 10; },
    r => { r.couponsU = 1; },
    r => { r.gdpU = 60; },
    r => { r.transfers[1].units = 2; },
    r => { r.transfers[0].valueU -= 4; r.transfers[1].valueU += 4; },
    r => { r.transfers[1].id = 'M3'; },
    r => { r.volumeU.P = -56; r.volumeU.A = 56; },
    r => { r.inventory[3].at = 'B'; },
    r => { r.inventory[4].at = 'C' as 'A'; },
    r => { Reflect.deleteProperty(r.inventory[4], 'at'); },
    r => { r.inventory[4] = { ...r.inventory[5] }; },
  ];
  for (const change of changes) {
    const proposed = structuredClone(valid);
    change(proposed.receipt);
    assert.throws(() => reconcile(valid, proposed), /receipt/);
    const forged = structuredClone(valid.estate);
    forged.successionReceipt = proposed.receipt;
    assert.throws(() => succession(forged, T, 'new'), /receipt|position|inventory/i);
  }
  assert.deepEqual(succession(valid.estate, T, 'new'), valid);
});

test('R3-A | F4 an altered simultaneous refusal cannot be replayed as a movement', () => {
  const valid = withM3Move(opening(), T, 'retain', T, 'P');
  const forged = structuredClone(valid.estate);
  forged.m3!.result = 'moved';
  assert.throws(() => withM3Move(forged, T, 'retain', T, 'P'), /M3/);
  const displaced = structuredClone(valid.estate);
  displaced.positions.find(p => p.id === 'M3')!.at = 'B';
  assert.throws(() => succession(displaced, T, 'retain'), /M3/);
});

test('R3-A | F4 neither a contest nor retention supplies an independence event', () => {
  const prior = opening();
  const disputed = resolveEstate(prior, { kind: 'contested' });
  assert.deepEqual(disputed, { estate: prior, receipt: null });
  const retained = resolveEstate(disputed.estate, { kind: 'retained' });
  assert.deepEqual(retained, { estate: opening(), receipt: null });
  const independent = resolveEstate(disputed.estate, { kind: 'independent', day: T, choice: 'new' });
  assert.equal(independent.receipt?.volumeU.A, 60);
  assert.deepEqual(prior, opening());
});

// The historical inventory and the current position file are distinct evidence.
test('R3-A | F2 reject changing only L at D7 in the saved receipt despite unchanged accounts', () => {
  for (const choice of choices) {
    const first = succession(opening(), T, choice);
    const copy = structuredClone(first.estate);
    const saved = copy.successionReceipt!;
    const local = saved.inventory.find(a => a.id === 'L')!;
    assert.equal(local.at, 'A');
    local.at = 'B';
    assert.equal(copy.positions.find(p => p.id === 'L')!.at, 'A');
    assert.deepEqual(saved.transfers, first.receipt.transfers);
    assert.deepEqual(saved.volumeU, { P: -60, A: 60, B: 0 });
    assert.deepEqual(raw(copy).map(r => r.net), [17, 155, 30]);
    lines(copy, ['P', 'A', 'B'], [150, 150, 162, 312, 110, 202, 30]);
    const prior = structuredClone(copy);
    assert.throws(() => succession(copy, T, choice), /position.*L/);
    assert.deepEqual(copy, prior);
    assert.deepEqual(succession(first.estate, T, choice), first);
  }
});

test('R3-A | F2 fixed sites come from the register even if both position records agree', () => {
  for (const id of ['I', 'L']) {
    const start = opening();
    start.positions.find(p => p.id === id)!.at = 'B';
    invalid(start, new RegExp('position.*' + id));
    const { estate } = succession(opening(), T, 'retain');
    estate.positions.find(p => p.id === id)!.at = 'B';
    assert.throws(() => succession(estate, T, 'retain'), new RegExp('position.*' + id));
    estate.successionReceipt!.inventory.find(a => a.id === id)!.at = 'B';
    assert.throws(() => succession(estate, T, 'retain'), new RegExp('position.*' + id));
  }
});

test('R3-A | F2 a complete extra asset and position are outside the closed register', () => {
  for (const owner of everyone) {
    const e = opening();
    e.assets.push({ id: 'EXTRA', owner, kind: 'mobile', units: 1, unitValueU: 4 });
    e.positions.push({ id: 'EXTRA', at: 'A' });
    invalid(e, /asset.*EXTRA/);
  }
  // An equal-value substitution preserves both the row count and total.
  const swapped = opening();
  swapped.assets.find(a => a.id === 'L')!.id = 'EXTRA';
  swapped.positions.find(p => p.id === 'L')!.id = 'EXTRA';
  assert.equal(gross(swapped)[5], 202);
  invalid(swapped, /asset.*EXTRA/);
});

test('R3-A | F2 reject an extra entry on replay even when historical and actual inventories match', () => {
  const { estate } = succession(opening(), T, 'new');
  const extra = { id: 'EXTRA', owner: 'P', kind: 'stock', units: 1, unitValueU: 4 } as const;
  estate.successionReceipt!.inventory.push({ ...extra, at: 'B' });
  assert.throws(() => succession(estate, T, 'new'), /Inventory mismatch|asset.*EXTRA/);
  estate.assets.push({ ...extra });
  estate.positions.push({ id: extra.id, at: 'B' });
  const prior = structuredClone(estate);
  assert.throws(() => succession(estate, T, 'new'), /asset.*EXTRA/);
  assert.throws(() => balance(estate, everyone), /asset.*EXTRA/);
  assert.deepEqual(estate, prior);
});

test('R3-A | F2 a later move and stock arrival never change G2 eligibility at T', () => {
  for (const choice of choices) {
    for (const stockAt of ['A', 'B'] as const) {
      const first = succession(opening(stockAt), T, choice);
      const later = withM3Move(first.estate, T, choice, T + 1, 'A');
      const current = later.estate;
      current.positions.find(p => p.id === 'E')!.at = stockAt === 'A' ? 'B' : 'A';
      current.positions.reverse();
      const prior = structuredClone(current);
      const replay = succession(current, T, choice);
      assert.deepEqual(replay.estate, prior);
      assert.deepEqual(replay.receipt, first.receipt);
      assert.equal(replay.receipt.volumeU.A, stockAt === 'A' ? 100 : 60);
      assert.equal(replay.receipt.inventory.find(a => a.id === 'M3')!.at, 'A');
      assert.equal(replay.estate.positions.find(p => p.id === 'M3')!.at, 'B');
      assert.equal(replay.receipt.inventory.find(a => a.id === 'E')!.at, stockAt);
      assert.equal(replay.estate.assets.find(a => a.id === 'E')!.owner, stockAt === 'A' ? 'A' : 'P');
    }
  }
});
