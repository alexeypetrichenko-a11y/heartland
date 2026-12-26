import { immutable } from './immutable.ts';
import { identifier } from '../../src/game/orderSchedule.ts';
import { checkAuthorities, parties, requireThat, unique, validateWorld } from './territory.ts';
import type { World } from './territory.ts';
import {
  Cashbook, accountKey, centralPair, checkMoney, checkWeek, openBook,
} from './ledger.ts';
import type { Book, Cash, Fact, Money } from './ledger.ts';
import { method, settleTaxes } from './fractions.ts';
import type { Residues } from './fractions.ts';
import { decimal, display, scaled, whole } from './units.ts';
import { TaxTrail } from './taxTrail.ts';
import { Budgets } from './budgets.ts';

function column(currency: string) {
  return {
    currency,
    flows: {
      gdp: 0n, controlledProduct: 0n, income: 0n, corporate: 0n, consumption: 0n, taxes: 0n,
      supplierReceipts: 0n, expenses: 0n, transfersIn: 0n, transfersOut: 0n, budgetBalance: 0n,
    },
    stocks: {
      openingCash: 0n, cash: 0n, physical: 0n, claims: 0n, financial: 0n,
      assets: 0n, debt: 0n, net: 0n, commitments: 0n,
    },
    eliminated: { principal: 0n, transfers: 0n, purchases: 0n, commitments: 0n },
  };
}

// Keep JSON-safe numbers in the normal range and use a decimal string
// beyond it. Every valuation and intermediate sum below is exact.
function present(value: bigint) {
  return value >= BigInt(Number.MIN_SAFE_INTEGER) && value <= BigInt(Number.MAX_SAFE_INTEGER)
    ? Number(value) : value.toString();
}
function amounts<T extends Record<string, bigint>>(row: T, format = display) {
  return Object.fromEntries(Object.entries(row).map(([k, v]) => [k, format(v)])) as
    { [K in keyof T]: number | string };
}

function checkCash(expected: Cash[], observed: Cash[], members: Set<string>) {
  const actual = new Cashbook(observed, members);
  const keys = new Set(observed.map(r => accountKey(r.party, r.currency)));
  for (const row of expected) {
    const key = accountKey(row.party, row.currency);
    const value = actual.balance(row.party, row.currency);
    requireThat(keys.delete(key) && value === scaled(row),
      'Cash mismatch ' + key + ' expected ' + decimal(scaled(row)) + ' observed ' + decimal(value));
  }
  requireThat(!keys.size, 'Unexpected cash account ' + keys.values().next().value);
}

// A cash match alone cannot vouch for a zero-tax fact. Reconstruct the
// dated provincial versions from D0 and G1, including returns and same-day changes.
export function controlCheck(world: World, book: Book) {
  const territories = new Map(world.territories.map(t => [t.id, t]));
  const trace = new Map(book.origins.map(p => [p.id, [{ ...p, day: 0 }]]));
  requireThat(trace.size === world.provinces.length && trace.size === book.origins.length, 'Invalid origins');
  for (const e of world.changes) {
    if (e.kind === 'resolve') continue;
    const history = trace.get(e.province);
    requireThat(history, 'Missing province ' + e.province);
    const last = history.at(-1)!;
    checkAuthorities(world, territories.get(last.territory)!, e.administrative, e.economic);
    if (last.administrative !== e.administrative || last.economic !== e.economic) {
      history.push({ ...last, administrative: e.administrative, economic: e.economic,
        version: last.version + 1, day: e.day });
    }
  }
  for (const p of world.provinces) {
    const final = trace.get(p.id)?.at(-1);
    requireThat(final && final.version === p.version && final.economic === p.economic &&
      final.administrative === p.administrative && final.territory === p.territory, 'Control mismatch ' + p.id);
  }
  return (f: Fact) => {
    const history = trace.get(f.province)!;
    let i = history.length - 1;
    while (i > 0 && history[i].day > f.day) i--;
    const expected = history[i];
    requireThat(f.beneficiary === expected.economic && f.version === expected.version, 'Control mismatch ' + f.id);
  };
}

// Report the whole book, a single account or a proper subset, in original units.
// Reconstruct *all* cash accounts even when a party is outside the perimeter.
// firstWeek affects flows and opening cash only. Stocks are observed once at close.
export function reconcile(world: World, book: Book, perimeter: readonly string[], firstWeek = 1) {
  return replay(world, book, perimeter, firstWeek)(world, book).report;
}

// One append-only reader for a fixed perimeter. A detached snapshot must go
// through reconcile() and cannot masquerade as an already checked prefix.
export function incremental(world: World, book: Book, members: readonly string[]) {
  return replay(world, book, [...members], 1, true);
}

function geography(w: World) {
  return JSON.stringify([w.powers, w.provisional, w.territories.map(t => [t.id, t.power]),
    w.provinces.map(p => [p.id, p.territory, p.population, p.capacity])]);
}

function replay(world: World, book: Book, perimeter: readonly string[], firstWeek: number, shared = false) {
  const actors = new Set(parties(world));
  const inside = unique(perimeter, 'perimeter');
  requireThat(inside.size && perimeter.every(id => actors.has(id)), 'Invalid perimeter');
  requireThat(Number.isSafeInteger(firstWeek) && firstWeek > 0 && firstWeek <= Math.max(1, book.weeks.length),
    'Invalid reporting period');
  requireThat(book.weeks.length === Math.floor(world.day / 7), 'Missing settlement or excess week at D' + world.day);
  const current = openBook(world, book.opening);
  const cash = new Cashbook(current.cash, actors);
  let columns = new Map<string, ReturnType<typeof column>>();
  const get = ({ currency }: { currency: string }) => {
    if (!columns.has(currency)) columns.set(currency, column(currency));
    return columns.get(currency)!;
  };
  let eliminated: { kind: string; id: string; currency: string; amount: number }[] = [];
  function eliminate(kind: keyof ReturnType<typeof column>['eliminated'], row: Money & { id: string }) {
    const sums = get(row).eliminated;
    sums[kind] += whole(row.amount);
    eliminated.push({ kind, id: row.id, currency: row.currency, amount: row.amount });
  }
  function openingCash(rows: Cash[]) {
    for (const row of rows) {
      if (!inside.has(row.party)) continue;
      const s = get(row).stocks;
      s.openingCash += scaled(row);
    }
  }
  if (firstWeek === 1) openingCash(current.cash);
  const sites = world.provinces.filter(p => inside.has(p.territory));
  let population = 0n;
  const capacity = new Map<string, bigint>();
  for (const p of sites) {
    population += BigInt(p.population);
    const { unit, quantity } = p.capacity;
    capacity.set(unit, (capacity.get(unit) ?? 0n) + BigInt(quantity));
  }
  const inventory = book.opening.physical.filter(a => inside.has(a.owner));
  for (const asset of inventory) {
    const s = get(asset).stocks;
    s.physical += BigInt(asset.quantity) * whole(asset.unitValue);
  }
  const instruments = book.opening.instruments.filter(i => inside.has(i.debtor) || inside.has(i.creditor));
  for (const i of instruments) {
    const s = get(i).stocks;
    if (inside.has(i.creditor) && inside.has(i.debtor)) eliminate('principal', i);
    else if (inside.has(i.creditor)) s.claims += whole(i.amount);
    else s.debt += whole(i.amount);
  }

  const seen = new Set<string>();
  const budgets = new Budgets(actors);
  const trail = new TaxTrail(world, book.taxContract);
  const mode = method(book.taxContract);
  let balance: Residues = [];
  function claim(id: string) {
    requireThat(identifier(id) && !seen.has(id), 'Duplicate or invalid receipt ' + id);
    seen.add(id);
  }
  const location = shared ? geography(world) : '';
  const header = [book.opening, book.origins, book.taxContract];
  const prefix: Book['weeks'] = [];
  let previousChanges = '[]', changeCount = 0, through = 0;
  let valid = true;

  return (world: World, book: Book) => {
    requireThat(valid, 'Discard failed reader');
    valid = false;
    const start = through;
    if (shared) {
      validateWorld(world);
      const roots = [book.opening, book.origins, book.taxContract];
      requireThat(geography(world) === location && roots.every((r, i) => r === header[i] && immutable(r)) &&
        prefix.every((w, i) => w === book.weeks[i]) && book.weeks.length === Math.floor(world.day / 7) &&
        previousChanges === JSON.stringify(world.changes.slice(0, changeCount)) &&
        world.changes.slice(changeCount).every(c => c.day > through * 7), 'History is not an immutable extension');
      changeCount = world.changes.length;
      previousChanges = JSON.stringify(world.changes);
    }
    const checkControl = controlCheck(world, book);
    for (let index = through; index < book.weeks.length; index++) {
      const week = book.weeks[index];
      if (shared) {
        requireThat(immutable(week), 'Unsealed week');
        prefix.push(week);
      }
      checkWeek(world, index + 1, week);
      const { refusals, adjustments, residues } = settleTaxes(cash, week.facts, mode, balance);
      balance = residues;
      const observed = week.adjustments === undefined ? [] : week.adjustments;
      requireThat(Array.isArray(observed) && adjustments.length === observed.length && adjustments.every((a, i) =>
        Object.keys(a).length === Object.keys(observed[i]).length &&
        Object.entries(a).every(([k, v]) => Object.is(observed[i][k as keyof typeof a], v))),
        'Tax adjustment mismatch W' + week.number);
      const rejected = new Set(refusals.map(r => accountKey(r.party, r.currency)));
      const recorded = week.taxRefusals === undefined ? [] : week.taxRefusals;
      requireThat(Array.isArray(recorded) && recorded.length === refusals.length && refusals.every((r, i) => {
        const row = recorded[i];
        return Object.keys(row).length === 4 && row.party === r.party && row.currency === r.currency &&
          row.reason === r.reason && row.amount === r.amount;
      }), 'Tax refusal mismatch W' + week.number);
      const inPeriod = week.number >= firstWeek;
      for (const f of week.facts) {
        checkControl(f);
        claim(f.id);
        if (!inPeriod) continue;
        const sums = get(f).flows;
        // Location and control are two views of the SAME output.
        if (inside.has(f.territory)) sums.gdp += whole(f.amount);
        if (!inside.has(f.beneficiary)) continue;
        sums.controlledProduct += whole(f.amount);
        if (rejected.size && rejected.has(accountKey(f.beneficiary, f.currency))) continue;
        for (const t of f.taxes) {
          const value = scaled(t);
          sums[t.kind] += value;
          sums.taxes += value;
        }
      }
      if (inPeriod) for (const a of adjustments) {
        if (!inside.has(a.party)) continue;
        const delta = BigInt(a.before - a.after + a.rounding);
        const sums = get(a).flows;
        sums[a.tax] += delta;
        sums.taxes += delta;
      }
      trail.week(week, claim);
      for (const e of week.entries) {
        claim(e.id);
        checkMoney(e);
        budgets.record(e, week.closeDay);
        if (e.kind === 'authorize' || e.kind === 'commit') continue;
        requireThat(e.kind === 'transfer' || e.kind === 'expense', 'Unknown posting');
        requireThat(e.kind !== 'transfer' || centralPair(world, e.from, e.to), 'Invalid transfer pair');
        requireThat(cash.pay(e, actors), 'Overdraft ' + e.id);
        if (!inPeriod) continue;
        const from = inside.has(e.from), to = inside.has(e.to);
        const sums = get(e).flows;
        if (from && to) eliminate(e.kind === 'transfer' ? 'transfers' : 'purchases', e);
        else if (e.kind === 'transfer') {
          if (from) sums.transfersOut += whole(e.amount);
          if (to) sums.transfersIn += whole(e.amount);
        } else {
          if (from) sums.expenses += whole(e.amount);
          if (to) sums.supplierReceipts += whole(e.amount);
        }
      }
      if (week.number + 1 === firstWeek) openingCash(cash.balances());
    }
    const stored = book.residues === undefined ? [] : book.residues;
    requireThat(Array.isArray(stored) && stored.length === balance.length &&
      balance.every(([key, n], i) => Array.isArray(stored[i]) && stored[i].length === 2 &&
        stored[i][0] === key && stored[i][1] === n), 'Tax residue mismatch');
    checkCash(cash.balances(), book.cash, actors);
    through = book.weeks.length;
    // End-of-window stocks and open obligations must not be accumulated
    // twice. Materialise them on private columns, outside the running sums.
    const accumulated = columns, settled = eliminated;
    columns = structuredClone(accumulated);
    eliminated = [...settled];
    for (const c of budgets.outstanding()) {
      if (!inside.has(c.party)) continue;
      if (inside.has(c.payee)) eliminate('commitments', c);
      else {
        const s = get(c).stocks;
        s.commitments += whole(c.amount);
      }
    }
    for (const row of book.cash) {
      if (!inside.has(row.party)) continue;
      const s = get(row).stocks;
      s.cash += scaled(row);
    }
    for (const { currency, stocks: s, flows: f } of columns.values()) {
      f.budgetBalance = f.taxes + f.supplierReceipts - f.expenses;
      const total = s.openingCash + f.budgetBalance + f.transfersIn - f.transfersOut;
      requireThat(total === s.cash, 'Unreconciled ' + currency);
      s.financial = s.cash + s.claims;
      s.assets = s.financial + s.physical;
      s.net = s.assets - s.debt;
    }
    const report = structuredClone({
      firstWeek, lastWeek: book.weeks.length, perimeter, population: present(population), capacity: amounts(Object.fromEntries(capacity), present),
      inventory, instruments, outstanding: budgets.outstanding().filter(c => inside.has(c.party)),
      budgets: budgets.lines().filter(line => inside.has(line.party)),
      eliminated, columns: [...columns.values()].map(c => ({
        currency: c.currency, stocks: amounts(c.stocks), flows: amounts(c.flows), eliminated: amounts(c.eliminated),
      })),
    });
    columns = accumulated;
    eliminated = settled;
    valid = true;
    return { report, scanned: through - start };
  };
}
