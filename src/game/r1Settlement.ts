// Private R1 fixture. Only the J1-B authority owns a clock and confirms day tokens.
import { OrderAuthority } from './orderAuthority.ts';
import type { CalendarDay, Speed } from './campaignClock.ts';
import type { Order } from './orderAuthority.ts';
import type { Request } from './orderSchedule.ts';

interface DailyFact {
  day: number;
  date: string;
  from: string;
  to: string;
  baseU: number;
  rateBps: number;
}

interface Week {
  firstDay: number;
  closeDay: number;
  weekLeft: number;
  revenueU: number;
  cumulativeU: number;
}

interface Ledger {
  openingSettledU: number;
  gameWeek: number;
  economyWeek: number;
  civilU: number;
  activeRateBps: number;
  position: string;
  days: DailyFact[];
  weeks: Week[];
}

interface Trial {
  day: CalendarDay;
  moveId: string;
  ledger: Ledger;
}

const BASE_U = 100;
const PERIOD = 7;

function closeWeek(ledger: Ledger, day: CalendarDay) {
  const prior = ledger.weeks.at(-1)?.closeDay ?? 0;
  const facts = ledger.days.slice(prior);
  if (facts.length !== PERIOD || day.number !== prior + PERIOD ||
      facts.some((f, i) => f.day !== prior + i + 1)) {
    throw new Error('Invalid weekly interval');
  }
  // Tax is valued at the rate in force on each day, never at the next rate.
  const scaled = facts.reduce((sum, f) => sum + f.baseU * f.rateBps, 0);
  if (scaled % 10000 !== 0) throw new Error('R1 requires whole units');
  const revenueU = scaled / 10000;
  ledger.civilU += revenueU;
  ledger.weeks.push({
    firstDay: prior + 1, closeDay: day.number, weekLeft: ledger.gameWeek,
    revenueU, cumulativeU: ledger.civilU,
  });
  ledger.gameWeek++;
  ledger.economyWeek++;
}

function prepare(previous: Ledger, day: CalendarDay, orders: Order[]): Trial {
  if (day.number !== previous.days.length + 1) throw new Error('Out of sequence');
  const move = orders.find(o => o.action.kind === 'move' && o.due === day.number && o.state === 'open');
  if (!move || move.action.kind !== 'move') throw new Error('Missing daily movement');
  const ledger = structuredClone(previous);
  // One military transition per civil day. The new position feeds the next movement.
  const from = ledger.position;
  ledger.position = move.action.destination;
  ledger.days.push({
    day: day.number, date: day.date, from, to: ledger.position,
    baseU: BASE_U, rateBps: previous.activeRateBps,
  });
  if (day.weekEnd) closeWeek(ledger, day);
  return { day, moveId: move.id, ledger };
}

export class R1Bench {
  readonly #book: OrderAuthority;
  #seat: ReturnType<OrderAuthority['connect']>;
  readonly #rateRequest: Request;
  #trial: Trial | null = null;
  #ledger: Ledger = {
    openingSettledU: 37, gameWeek: 1, economyWeek: 1, civilU: 0,
    activeRateBps: 1000, position: 'origin', days: [], weeks: [],
  };

  constructor(speed: Speed, rateBps = 2000, allowTax = true) {
    this.#book = new OrderAuthority({
      campaign: 'R1', branch: 'trial', seats: ['P'],
      clock: { firstDay: '2028-01-01', weekPhase: 0, speed },
    });
    this.#seat = this.#book.connect('P');
    const unit = this.#book.grant('move', 'patrol', 'P');
    const province = this.#book.grant('tax', 'district', 'P');
    for (let n = 1; n <= 14; n++) {
      const admission = this.#seat.submit({
        requestId: 'march-' + n, after: 0,
        command: {
          kind: 'create', targets: [unit], grouping: 'independent',
          action: { kind: 'move', destination: 'post-' + n }, schedule: { mode: 'date', day: n },
        },
      });
      if (!admission.ok || admission.due !== n) throw new Error('Move not admitted');
    }
    this.#rateRequest = {
      requestId: 'next-rate', after: 0,
      command: {
        kind: 'create', targets: [province], grouping: 'independent',
        action: { kind: 'tax', basisPoints: rateBps }, schedule: { mode: 'next' },
      },
    };
    const rate = this.retryTax();
    if (!rate.ok || rate.due !== PERIOD) throw new Error('Tax not admitted');
    this.#book.setChecks('tax', province.id, true, allowTax);
  }

  get time() { return this.#book.clock.status; }
  snapshot() { return structuredClone(this.#ledger); }
  journal() { return this.#book.journal(); }
  orders() { return this.#seat.orders(); }
  retryTax() { return this.#seat.submit(this.#rateRequest); }
  advanceTo(at: bigint) { this.#book.clock.advanceTo(at); }

  begin() {
    if (this.#ledger.days.length >= 14) return null;
    const day = this.#book.clock.beginDay();
    if (!day) return null;
    try {
      this.#trial = prepare(this.#ledger, day, this.orders());
      return day;
    } catch (error) {
      this.#book.settle(day, 'abort');
      throw error;
    }
  }

  interrupt(at: bigint) {
    this.#book.clock.interrupt(at);
    this.#trial = null;
  }

  resume(at: bigint) {
    if (!this.#book.clock.resume(at)) return false;
    this.#seat = this.#book.connect('P');
    return true;
  }

  finish(day: CalendarDay, confirm = true) {
    const trial = this.#trial;
    if (!trial || trial.day !== day) return false;
    if (!this.#book.settle(day, confirm ? 'confirm' : 'abort')) return false;
    this.#trial = null;
    if (!confirm) return true;
    const orders = this.orders();
    const moved = orders.find(o => o.id === trial.moveId);
    if (!moved?.outcomes.some(r => r.day === day.number && r.result === 'applied')) {
      // A refused move leaves the unit where it started. No failure after clock commit.
      trial.ledger.position = this.#ledger.position;
      trial.ledger.days[day.number - 1].to = this.#ledger.position;
    }
    // The closed week already uses the old rate. Only a fresh applied order can
    // change the next day's rate. Replayed acknowledgements never post revenue.
    for (const order of orders) {
      if (order.action.kind === 'tax' && day.weekEnd &&
          order.outcomes.some(r => r.day === day.number && r.result === 'applied')) {
        trial.ledger.activeRateBps = order.action.basisPoints;
      }
    }
    this.#ledger = trial.ledger;
    return true;
  }
}
