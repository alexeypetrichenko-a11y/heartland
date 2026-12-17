// Isolated R1 fixture. Only the J1-B authority owns a clock and confirms day tokens.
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

function prepare(ledger: Ledger, day: CalendarDay, orders: Order[]) {
  if (day.number !== ledger.days.length + 1) throw new Error('Out of sequence');
  const move = orders.find(o => o.action.kind === 'move' && o.due === day.number);
  const receipt = move?.outcomes.find(r => r.day === day.number);
  if (!move || move.action.kind !== 'move' || !receipt) throw new Error('Missing daily movement result');
  // A refused move still consumes one military day at the previous position.
  const from = ledger.position;
  if (receipt.result === 'applied') ledger.position = move.action.destination;
  ledger.days.push({
    day: day.number, date: day.date, from, to: ledger.position,
    baseU: BASE_U, rateBps: ledger.activeRateBps,
  });
  if (!day.weekEnd) return;
  closeWeek(ledger, day);
  // Only an applied decision changes the rate for the following week.
  for (const order of orders) {
    if (order.action.kind === 'tax' && order.due === day.number) {
      const tax = order.outcomes.find(r => r.day === day.number);
      if (!tax) throw new Error('Missing fiscal decision');
      if (tax.result === 'applied') ledger.activeRateBps = order.action.basisPoints;
    }
  }
}

class R1Authority extends OrderAuthority {
  confirm(trial: Trial) {
    return this.confirmDay(trial.day, {
      seat: 'P', prepare: orders => prepare(trial.ledger, trial.day, orders),
    });
  }
}

export class R1Bench {
  readonly #book: R1Authority;
  readonly #refuseMoveOn?: number;
  #seat: ReturnType<OrderAuthority['connect']>;
  readonly #rateRequest: Request;
  #trial: Trial | null = null;
  #ledger: Ledger = {
    openingSettledU: 37, gameWeek: 1, economyWeek: 1, civilU: 0,
    activeRateBps: 1000, position: 'origin', days: [], weeks: [],
  };

  constructor(speed: Speed, rateBps = 2000, allowTax = true, refuseMoveOn?: number) {
    this.#refuseMoveOn = refuseMoveOn;
    this.#book = new R1Authority({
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
      if (this.#refuseMoveOn !== undefined) {
        this.#book.setChecks('move', 'patrol', true, day.number !== this.#refuseMoveOn);
      }
      this.#trial = { day, ledger: structuredClone(this.#ledger) };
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
    this.#trial = null;
    if (!confirm) return this.#book.settle(day, 'abort');
    try {
      if (!this.#book.confirm(trial)) return false;
    } catch (error) {
      this.#book.settle(day, 'abort');
      throw error;
    }
    // No reads of the public view, allocations or callbacks after confirmation.
    this.#ledger = trial.ledger;
    return true;
  }
}
