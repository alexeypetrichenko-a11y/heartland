import { identifier } from '../../src/game/orderSchedule.ts';
import { checkAuthorities, parties, requireThat, unique } from './territory.ts';
import type { World } from './territory.ts';
import {
  Cashbook, accountKey, centralPair, checkMoney, checkWeek, exact, openBook, settleTaxes,
} from './ledger.ts';
import type { Book, Cash, Fact, Money } from './ledger.ts';
import { Budgets } from './budgets.ts';

function column(currency: string) {
  return {
    currency,
    flows: {
      gdp: 0, controlledProduct: 0, income: 0, corporate: 0, consumption: 0, taxes: 0,
      supplierReceipts: 0, expenses: 0, transfersIn: 0, transfersOut: 0, budgetBalance: 0,
    },
    stocks: {
      openingCash: 0, cash: 0, physical: 0, claims: 0, financial: 0,
      assets: 0, debt: 0, net: 0, commitments: 0,
    },
    eliminated: { principal: 0, transfers: 0, purchases: 0, commitments: 0 },
  };
}

function checkCash(expected: Cash[], observed: Cash[], members: Set<string>) {
  const actual = new Cashbook(observed, members);
  const keys = new Set(observed.map(r => accountKey(r.party, r.currency)));
  for (const row of expected) {
    const key = accountKey(row.party, row.currency);
    const value = actual.amount(row.party, row.currency);
    requireThat(keys.delete(key) && value === row.amount,
      'Cash mismatch ' + key + ' expected ' + row.amount + ' observed ' + value);
  }
  requireThat(!keys.size, 'Unexpected cash account ' + keys.values().next().value);
}

// A cash match alone cannot vouch for a zero-tax fact. Reconstruct the
// dated provincial versions from D0 and G1, including returns and same-day changes.
function controlCheck(world: World, book: Book) {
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
  const actors = new Set(parties(world));
  const inside = unique(perimeter, 'perimeter');
  requireThat(inside.size && perimeter.every(id => actors.has(id)), 'Invalid perimeter');
  requireThat(Number.isSafeInteger(firstWeek) && firstWeek > 0 && firstWeek <= Math.max(1, book.weeks.length),
    'Invalid reporting period');
  requireThat(book.weeks.length === Math.floor(world.day / 7), 'Missing settlement or excess week at D' + world.day);
  const current = openBook(world, book.opening);
  const checkControl = controlCheck(world, book);
  const cash = new Cashbook(current.cash, actors);
  const columns = new Map<string, ReturnType<typeof column>>();
  const get = ({ currency }: { currency: string }) => {
    if (!columns.has(currency)) columns.set(currency, column(currency));
    return columns.get(currency)!;
  };
  const eliminated: { kind: string; id: string; currency: string; amount: number }[] = [];
  function eliminate(kind: keyof ReturnType<typeof column>['eliminated'], row: Money & { id: string }) {
    const sums = get(row).eliminated;
    sums[kind] = exact(sums[kind] + row.amount);
    eliminated.push({ kind, id: row.id, currency: row.currency, amount: row.amount });
  }
  function openingCash(rows: Cash[]) {
    for (const row of rows) {
      if (!inside.has(row.party)) continue;
      const s = get(row).stocks;
      s.openingCash = exact(s.openingCash + row.amount);
    }
  }
  if (firstWeek === 1) openingCash(current.cash);
  const sites = world.provinces.filter(p => inside.has(p.territory));
  let population = 0;
  const capacity = new Map<string, number>();
  for (const p of sites) {
    population = exact(population + p.population);
    const { unit, quantity } = p.capacity;
    capacity.set(unit, exact((capacity.get(unit) ?? 0) + quantity));
  }
  const inventory = book.opening.physical.filter(a => inside.has(a.owner));
  for (const asset of inventory) {
    const s = get(asset).stocks;
    s.physical = exact(s.physical + asset.quantity * asset.unitValue);
  }
  const instruments = book.opening.instruments.filter(i => inside.has(i.debtor) || inside.has(i.creditor));
  for (const i of instruments) {
    const s = get(i).stocks;
    if (inside.has(i.creditor) && inside.has(i.debtor)) eliminate('principal', i);
    else if (inside.has(i.creditor)) s.claims = exact(s.claims + i.amount);
    else s.debt = exact(s.debt + i.amount);
  }

  const seen = new Set<string>();
  const budgets = new Budgets(actors);
  function claim(id: string) {
    requireThat(identifier(id) && !seen.has(id), 'Duplicate or invalid receipt ' + id);
    seen.add(id);
  }
  for (const [index, week] of book.weeks.entries()) {
    checkWeek(world, index + 1, week);
    const inPeriod = week.number >= firstWeek;
    for (const f of week.facts) {
      checkControl(f);
      claim(f.id);
      if (!inPeriod) continue;
      const sums = get(f).flows;
      // Location and control are two views of the SAME output.
      if (inside.has(f.territory)) sums.gdp = exact(sums.gdp + f.amount);
      if (!inside.has(f.beneficiary)) continue;
      sums.controlledProduct = exact(sums.controlledProduct + f.amount);
      for (const t of f.taxes) {
        sums[t.kind] = exact(sums[t.kind] + t.amount);
        sums.taxes = exact(sums.taxes + t.amount);
      }
    }
    settleTaxes(cash, week.facts);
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
        if (from) sums.transfersOut = exact(sums.transfersOut + e.amount);
        if (to) sums.transfersIn = exact(sums.transfersIn + e.amount);
      } else {
        if (from) sums.expenses = exact(sums.expenses + e.amount);
        if (to) sums.supplierReceipts = exact(sums.supplierReceipts + e.amount);
      }
    }
    if (week.number + 1 === firstWeek) openingCash(cash.balances());
  }
  checkCash(cash.balances(), book.cash, actors);
  for (const c of budgets.outstanding()) {
    if (!inside.has(c.party)) continue;
    if (inside.has(c.payee)) eliminate('commitments', c);
    else {
      const s = get(c).stocks;
      s.commitments = exact(s.commitments + c.amount);
    }
  }
  for (const row of book.cash) {
    if (!inside.has(row.party)) continue;
    const s = get(row).stocks;
    s.cash = exact(s.cash + row.amount);
  }
  for (const { currency, stocks: s, flows: f } of columns.values()) {
    f.budgetBalance = exact(exact(f.taxes + f.supplierReceipts) - f.expenses);
    const total = BigInt(s.openingCash) + BigInt(f.budgetBalance) + BigInt(f.transfersIn) - BigInt(f.transfersOut);
    requireThat(total === BigInt(s.cash), 'Unreconciled ' + currency);
    s.financial = exact(s.cash + s.claims);
    s.assets = exact(s.financial + s.physical);
    s.net = exact(s.assets - s.debt);
  }
  return structuredClone({
    firstWeek, lastWeek: book.weeks.length, perimeter, population, capacity: Object.fromEntries(capacity),
    inventory, instruments, outstanding: budgets.outstanding().filter(c => inside.has(c.party)),
    budgets: budgets.lines().filter(line => inside.has(line.party)),
    eliminated, columns: [...columns.values()],
  });
}
