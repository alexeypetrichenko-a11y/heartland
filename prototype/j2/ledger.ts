import { limit, quantity, scaled, whole } from './units.ts';
import type { Adjustment, Mode, Residues } from './fractions.ts';
import { identifier } from '../../src/game/orderSchedule.ts';
import { natural, parties, requireThat, unique, validateWorld } from './territory.ts';
import type { Province, World } from './territory.ts';

export const taxes = ['income', 'corporate', 'consumption'] as const;
export type Tax = typeof taxes[number];
export const ministries = [
  'defence', 'health', 'education', 'social', 'infrastructure', 'research', 'administration', 'security',
] as const;
export type Ministry = typeof ministries[number];

export interface Money { currency: string; amount: number }
export interface Cash extends Money { party: string; parts?: number }
export interface Instrument extends Money {
  id: string;
  type: 'loan' | 'bond';
  debtor: string;
  creditor: string;
  issued: number;
  due: number | null; // null only when no maturity was supplied
}
export interface Physical {
  id: string;
  owner: string;
  province: string;
  kind: string;
  quantity: number;
  unit: string;
  unitValue: number;
  currency: string;
  destination?: string;
}
export interface Opening {
  cash: Cash[];
  instruments: Instrument[]; // one legal contract, two derived views
  physical: Physical[];
}

export interface Levy {
  parts?: number;
  kind: Tax;
  payer: string;
  base: number;
  basisPoints: number;
  amount: number;
}

// One source of value added per province and day. Identities of individual tax
// lines are (fact id, tax kind). The day's beneficiary need not own the site.
export interface Fact extends Money {
  id: string;
  day: number;
  province: string;
  territory: string;
  beneficiary: string;
  version: number;
  taxes: Levy[];
}

export interface Allocation extends Money {
  kind: 'authorize';
  id: string;
  party: string;
  ministry: Ministry;
}
export interface Commitment extends Money {
  kind: 'commit';
  id: string;
  party: string;
  ministry: Ministry;
  payee: string;
  due: number;
}
export interface Expense extends Money {
  kind: 'expense';
  id: string;
  from: string;
  to: string;
  commitment: string;
}
export interface Transfer extends Money {
  kind: 'transfer';
  id: string;
  from: string;
  to: string;
}

export function centralPair(world: World, from: string, to: string) {
  return world.territories.some(t =>
    (t.power === from && t.id === to) || (t.power === to && t.id === from));
}

export type Entry = Allocation | Commitment | Expense | Transfer;
// A compact copy of the input, made before calculating any tax. Its
// positions are fixed by the input contract, never by a fact's category.
export type Source = [
  day: number, province: string, currency: string, valueAdded: number,
  household: string, income: number, firm: string, profit: number, buyer: string, spending: number,
];
export interface Decision {
  id: string;
  territory: string;
  tax: Tax;
  basisPoints: number;
  effectiveDay: number;
}
export interface Policy { territory: string; rates: Record<Tax, number> }
export type TaxContract =
  | { kind: 'historical'; categories: Tax[] }
  | { kind: 'campaign'; initial: Policy[]; mode?: Mode; strictBatch?: true };

export interface TaxRefusal { party: string; currency: string; reason: 'numeric-limit'; amount: string }
export interface Week {
  sources?: Source[];
  decisions?: Decision[];
  taxRefusals?: TaxRefusal[];
  adjustments?: Adjustment[];
  number: number;
  closeDay: number;
  facts: Fact[];
  entries: Entry[]; // after settlement of all seven days, in admission order
}

export interface Book {
  taxContract: TaxContract;
  residues?: Residues;
  opening: Opening;
  origins: Pick<Province, 'id' | 'territory' | 'administrative' | 'economic' | 'version'>[];
  weeks: Week[];
  cash: Cash[];
}

export function exact(amount: number): number {
  requireThat(Number.isSafeInteger(amount), 'Amount exceeds exact integer range');
  return amount;
}

export function checkMoney(m: Money) {
  requireThat(!Object.hasOwn(m, 'parts') && !Object.is(m.amount, -0), 'Unexpected subunits on whole amount');
  requireThat(identifier(m.currency), 'Missing currency');
  natural(m.amount);
}

export const accountKey = (party: string, currency: string) => JSON.stringify([party, currency]);

export class Cashbook {
  readonly #rows = new Map<string, Cash>();

  constructor(cash: Cash[], members: Set<string>) {
    for (const row of cash) {
      requireThat(identifier(row.currency) &&
        Object.keys(row).every(k => ['party', 'currency', 'amount', 'parts'].includes(k)), 'Invalid cash fields');
      scaled(row);
      const key = accountKey(row.party, row.currency);
      requireThat(members.has(row.party) && !this.#rows.has(key), 'Invalid cash account ' + key);
      this.#rows.set(key, { ...row });
    }
  }

  amount(party: string, currency: string) {
    return this.#rows.get(accountKey(party, currency))?.amount ?? 0;
  }

  balance(party: string, currency: string) {
    const row = this.#rows.get(accountKey(party, currency));
    return row ? scaled(row) : 0n;
  }

  credit(party: string, currency: string, value: bigint) {
    if (!value) return;
    const updated = quantity(this.balance(party, currency) + value);
    this.#rows.set(accountKey(party, currency), { party, currency, ...updated });
  }

  paymentFailure(entry: Expense | Transfer, members: Set<string>) {
    const { from, to, currency, amount } = entry;
    if (this.amount(from, currency) < amount) return 'insufficient-funds' as const;
    if (members.has(to) && whole(amount) + this.balance(to, currency) > limit) {
      return 'numeric-limit' as const;
    }
    return null;
  }

  // Check both legs before writing either one. An outside supplier is the only
  // cash payment leaving this book, recorded by its counterparty on the expense.
  pay(entry: Expense | Transfer, members: Set<string>) {
    const { from, to, currency, amount } = entry;
    checkMoney(entry);
    requireThat(amount > 0 && members.has(from) && identifier(to) && to !== from &&
      (entry.kind === 'expense' || members.has(to)), 'Invalid payment ' + entry.id);
    if (this.paymentFailure(entry, members)) return false;
    this.credit(from, currency, -whole(amount));
    if (members.has(to)) this.credit(to, currency, whole(amount));
    return true;
  }

  balances() {
    return Array.from(this.#rows.values(), row => ({ ...row }));
  }
}

export function openBook(world: World, opening: Opening, categories: Tax[] = ['income']): Book {
  validateWorld(world);
  const members = new Set(parties(world));
  const sites = new Set(world.provinces.map(p => p.id));
  const cash = new Cashbook(opening.cash, members).balances();
  unique(opening.instruments.map(i => i.id), 'instrument');
  unique(opening.physical.map(a => a.id), 'physical asset');
  for (const row of opening.instruments) {
    const { creditor, debtor, issued, due } = row;
    checkMoney(row);
    requireThat(identifier(creditor) && identifier(debtor) && creditor !== debtor && row.amount > 0 &&
      (members.has(creditor) || members.has(debtor)) && natural(issued) === 0 &&
      (due === null || natural(due) >= issued) && ['loan', 'bond'].includes(row.type),
      'Invalid instrument ' + row.id);
  }
  for (const asset of opening.physical) {
    requireThat(identifier(asset.currency) && identifier(asset.unit) && identifier(asset.kind) &&
      members.has(asset.owner) && sites.has(asset.province) && natural(asset.quantity) > 0,
      'Invalid physical asset ' + asset.id);
    requireThat(!Object.hasOwn(asset, 'parts') && !Object.hasOwn(asset, 'amount'), 'Unexpected physical amount');
    natural(asset.unitValue); // multiply only in the wide report
  }
  const origins = world.provinces.map(({ id, territory, administrative, economic, version }) =>
    ({ id, territory, administrative, economic, version }));
  unique(categories, 'historical categories');
  requireThat(categories.length && categories.every(t => taxes.includes(t)), 'Invalid historical categories');
  return { opening: structuredClone(opening), origins, cash, weeks: [],
    taxContract: { kind: 'historical', categories: [...categories] } };
}

export function checkWeek(world: World, number: number, week: Week) {
  requireThat(week.number === number && week.closeDay === number * 7 &&
    week.facts.length === 7 * world.provinces.length && week.closeDay <= world.day, 'Incomplete week ' + number);
  checkFacts(world, week.facts, week.closeDay - 7, week.closeDay);
}

export function checkFacts(world: World, facts: Fact[], after: number, through: number) {
  const members = new Set(parties(world));
  const sites = new Map(world.provinces.map(p => [p.id, p.territory]));
  requireThat(facts.length === (through - after) * sites.size, 'Incomplete daily facts');
  const seen = new Set<string>();
  for (const f of facts) {
    const key = JSON.stringify([f.day, f.province]);
    checkMoney(f);
    requireThat(identifier(f.id) && natural(f.day) > after && f.day <= through &&
      sites.has(f.province) && sites.get(f.province) === f.territory && natural(f.version) > 0 &&
      members.has(f.beneficiary) && !seen.has(key), 'Missing or duplicate product ' + key);
    seen.add(key);
    unique(f.taxes.map(t => t.kind), 'tax');
    for (const t of f.taxes) {
      requireThat(Object.keys(t).every(k => ['kind', 'payer', 'base', 'basisPoints', 'amount', 'parts'].includes(k)),
        'Invalid levy fields ' + f.id);
      requireThat(taxes.includes(t.kind) && identifier(t.payer) && !members.has(t.payer) &&
        natural(t.basisPoints) <= 10000 && scaled(t) === BigInt(natural(t.base)) * BigInt(t.basisPoints),
        'Inconsistent tax ' + f.id);
    }
  }
}
