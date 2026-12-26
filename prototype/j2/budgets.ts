import { identifier } from '../../src/game/orderSchedule.ts';
import { exact, ministries } from './ledger.ts';
import type { Allocation, Book, Commitment, Entry, Expense, Ministry } from './ledger.ts';
import { requireThat } from './territory.ts';

interface BudgetLine {
  party: string;
  ministry: Ministry;
  currency: string;
  authorized: number;
  committed: number; // cumulative, including paid commitments
  spent: number;
}

export type BudgetFailure = 'numeric-limit' | 'invalid-budget' | 'over-budget' | 'unknown-commitment' |
  'already-paid' | 'not-due' | 'mismatched-expense';

const key = (row: Allocation | Commitment) => JSON.stringify([row.party, row.ministry, row.currency]);

// Appropriations are additive test envelopes, carried until explicitly spent.
// An obligation is settled in full once. No calendar trigger spends cash.
export class Budgets {
  readonly #lines = new Map<string, BudgetLine>();
  readonly #contracts = new Map<string, Commitment>();
  readonly #paid = new Set<string>();
  readonly #parties: Set<string>;

  constructor(parties: Set<string>) { this.#parties = parties; }

  check(row: Entry, day: number): BudgetFailure | null {
    if (row.kind === 'transfer') return null;
    if (!identifier(row.id) || !identifier(row.currency) ||
        !Number.isSafeInteger(row.amount) || row.amount <= 0) return 'invalid-budget';
    if (row.kind === 'expense') {
      const c = this.#contracts.get(row.commitment);
      if (!c || c.party !== row.from) return 'unknown-commitment';
      if (this.#paid.has(c.id)) return 'already-paid';
      if (c.due > day) return 'not-due';
      if (c.payee !== row.to || c.amount !== row.amount || c.currency !== row.currency) return 'mismatched-expense';
      return null;
    }
    if (!this.#parties.has(row.party) || !ministries.includes(row.ministry)) return 'invalid-budget';
    if (row.kind === 'authorize') {
      const current = this.#lines.get(key(row))?.authorized ?? 0;
      return row.amount > Number.MAX_SAFE_INTEGER - current ? 'numeric-limit' : null;
    }
    if (row.kind !== 'commit' || !identifier(row.payee) || row.payee === row.party ||
        !Number.isSafeInteger(row.due) || row.due < day || this.#contracts.has(row.id)) return 'invalid-budget';
    const line = this.#lines.get(key(row));
    return !line || line.authorized - line.committed < row.amount ? 'over-budget' : null;
  }

  record(row: Entry, day: number) {
    if (row.kind === 'transfer') return;
    const reason = this.check(row, day);
    requireThat(!reason, 'Unmatched budget ' + row.id + ' ' + reason);
    if (row.kind === 'expense') {
      const c = this.#contracts.get(row.commitment)!;
      this.#paid.add(c.id);
      const line = this.#lines.get(key(c))!;
      line.spent = exact(line.spent + c.amount);
      return;
    }
    const id = key(row);
    const line = this.#lines.get(id) ?? {
      party: row.party, ministry: row.ministry, currency: row.currency, authorized: 0, committed: 0, spent: 0,
    };
    if (row.kind === 'authorize') line.authorized = exact(line.authorized + row.amount);
    else {
      this.#contracts.set(row.id, row);
      line.committed = exact(line.committed + row.amount);
    }
    this.#lines.set(id, line);
  }

  expense(party: string, id: string, commitment: string): Expense | null {
    const c = this.#contracts.get(commitment);
    if (!c || c.party !== party) return null;
    return { kind: 'expense', id, commitment, from: party, to: c.payee, amount: c.amount, currency: c.currency };
  }

  outstanding() { return [...this.#contracts.values()].filter(c => !this.#paid.has(c.id)); }

  lines() {
    return [...this.#lines.values()].map(l => ({
      ...l, available: l.authorized - l.committed, payable: l.committed - l.spent,
    }));
  }

  static from(parties: Set<string>, book: Book) {
    const budgets = new Budgets(parties);
    for (const w of book.weeks) for (const e of w.entries) budgets.record(e, w.closeDay);
    return budgets;
  }
}
