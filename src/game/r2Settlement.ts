// R2 extends one isolated R1 run. Its M balances never enter the civil U ledger.
import type { CalendarDay, Speed } from './campaignClock.ts';
import { R1Bench } from './r1Settlement.ts';

const plan = {
  campaign: 'R1', branch: 'trial', request: 'supply-1', target: 'depot-P',
  good: 'standard', lot: 'lot-1', buyer: 'P', seller: 'V', week: 1,
  currency: 'M', unit: 'piece', unitPrice: 2, ordered: 10, funded: 8,
};
const id = JSON.stringify([plan.campaign, plan.branch, plan.buyer, plan.request, plan.target, plan.lot]);
const closeDay = plan.week * 7;

type Receipt = Readonly<typeof plan & { id: string; delivered: number; paid: number }>;
interface Stock { P: number; V: number; transit: number }
interface Ledger {
  cash: { P: number; V: number };
  stock: Stock;
  dispatched: Stock | null; // Historical checkpoint, never a second spendable inventory.
  receipt: Receipt | null;
}
interface Trial {
  day: CalendarDay;
  candidate?: Ledger;
}

type Answer =
  | { kind: 'settled'; receipt: Receipt }
  | { kind: 'closed' | 'stale' | 'missing' | 'invalid' | 'conflict' | 'prepared' | 'aborted' | 'day' };

// Compare the complete flat records, independently of property order. Never store caller data.
function matches(input: unknown, expected: Record<string, unknown>) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return false;
  const fields = Object.entries(expected);
  return Reflect.ownKeys(input).length === fields.length &&
    fields.every(([key, value]) => Object.getOwnPropertyDescriptor(input, key)?.value === value);
}

function agrees(input: unknown, expected: Receipt) {
  if (!input || typeof input !== 'object') return false;
  const receipts: unknown = Object.getOwnPropertyDescriptor(input, 'receipts')?.value;
  // A single dense array entry has exactly the own keys "0" and "length".
  return Array.isArray(receipts) && receipts.length === 1 && Reflect.ownKeys(receipts).length === 2 &&
    matches(Object.getOwnPropertyDescriptor(receipts, '0')?.value, expected) &&
    matches(input, { id: expected.id, delivered: expected.delivered, paid: expected.paid, receipts });
}

function transfer(previous: Ledger, receipt: Receipt): Ledger {
  const { delivered, paid } = receipt;
  const stock = { ...previous.stock };
  stock.V -= delivered;
  stock.transit += delivered;
  const dispatched = { ...stock };
  stock.transit -= delivered;
  stock.P += delivered;
  const cash = { P: previous.cash.P - paid, V: previous.cash.V + paid };
  if (cash.P + cash.V !== previous.cash.P + previous.cash.V ||
      [dispatched, stock].some(s => s.P + s.V + s.transit !== previous.stock.P + previous.stock.V)) {
    throw new Error('Unbalanced R2 settlement');
  }
  return { cash, stock, dispatched, receipt };
}

export class R2Bench {
  readonly #days: R1Bench;
  readonly #delivered: number;
  #trial: Trial | null = null;
  #ledger: Ledger = {
    cash: { P: 85, V: 0 }, stock: { P: 0, V: 10, transit: 0 }, dispatched: null, receipt: null,
  };

  // The trusted warehouse observation is separate from the proposed batch.
  constructor(speed: Speed, delivered = 6) {
    this.#days = new R1Bench(speed);
    this.#delivered = delivered;
  }

  get time() { return this.#days.time; }
  snapshot() {
    return {
      daily: this.#days.snapshot(), orders: this.#days.orders(), journal: this.#days.journal(),
      ledger: structuredClone(this.#ledger),
    };
  }
  advanceTo(at: bigint) { this.#days.advanceTo(at); }
  interrupt(at: bigint) {
    this.#days.interrupt(at);
    this.#trial = null;
  }
  resume(at: bigint) { return this.#days.resume(at); }

  begin() {
    const day = this.#days.begin();
    if (day) this.#trial = { day };
    return day;
  }

  // The one scheduled lot is due at the end of W1. A replay, even in a later
  // week, consults the committed receipt without consuming another day's token.
  submit(input: unknown): Answer {
    const saved = this.#ledger.receipt;
    if (saved) {
      if (agrees(input, saved)) return { kind: 'settled', receipt: saved };
      const sameId = input && typeof input === 'object' &&
        Object.getOwnPropertyDescriptor(input, 'id')?.value === saved.id;
      return { kind: sameId ? 'conflict' : 'invalid' };
    }
    const trial = this.#trial;
    if (!trial || !trial.day.weekEnd || trial.day.number !== closeDay) return { kind: 'closed' };
    try {
      const delivered = this.#delivered;
      const paid = delivered * plan.unitPrice;
      const receipt = Object.freeze({ id, ...plan, delivered, paid });
      if (!Number.isSafeInteger(delivered) || delivered <= 0 ||
          delivered > plan.funded || plan.funded > plan.ordered ||
          delivered > this.#ledger.stock.V || paid > this.#ledger.cash.P || !agrees(input, receipt)) {
        this.finish(trial.day, false);
        return { kind: trial.candidate ? 'conflict' : 'invalid' };
      }
      trial.candidate ??= transfer(this.#ledger, receipt);
      return { kind: 'prepared' };
    } catch (error) {
      this.finish(trial.day, false);
      throw error;
    }
  }

  finish(day: CalendarDay, confirm = true): Answer {
    const trial = this.#trial;
    if (!trial || trial.day !== day) return { kind: 'stale' };
    this.#trial = null;
    const candidate = trial.candidate;
    if (!confirm || (day.number === closeDay && !candidate)) {
      this.#days.finish(day, false);
      return { kind: confirm ? 'missing' : 'aborted' };
    }
    // R1 owns the only clock, orders and week counters. Prepare even the reply
    // before confirmation. On success only a private assignment remains.
    const reply: Answer = candidate?.receipt
      ? { kind: 'settled', receipt: candidate.receipt } : { kind: 'day' };
    try {
      if (!this.#days.finish(day)) return { kind: 'stale' };
    } catch (error) {
      // On an ambiguous failure, the confirmed cursor distinguishes an unused
      // token from a lost reply. Never run the transfer or confirm a second time.
      if (this.#days.time.confirmed !== day.number) this.#days.finish(day, false);
      else if (candidate) this.#ledger = candidate;
      throw error;
    }
    if (candidate) this.#ledger = candidate;
    return reply;
  }
}
