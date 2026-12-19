// R3-B: an isolated two-week witness. Only OrderAuthority can confirm a day.
import { DAY } from './campaignClock.ts';
import type { CalendarDay, Speed } from './campaignClock.ts';
import { OrderAuthority } from './orderAuthority.ts';
import type { Order } from './orderAuthority.ts';
import type { Action, Request, Target } from './orderSchedule.ts';
import { opening, reconcile, succession, withM3Move } from './r3Estate.ts';
import type { CurrencyChoice, Estate } from './r3Estate.ts';

export interface Scenario {
  provincial?: boolean; // Default: Nord on D3, Sud on D6.
  returnNorth?: 4 | 7;
  resolveAt?: 7 | 8; // F4: end the contest without independence, on both provinces.
  independence?: 7 | 8;
  currency?: CurrencyChoice;
  stockAt?: 'A' | 'B';
  moveByP?: 'before' | 'at';
}

const provinces = ['Nord', 'Sud'] as const;
type Province = typeof provinces[number];
type Seat = 'P' | 'provisional' | 'A';
type Amounts = Record<Seat, number>;
const product = { Nord: 10, Sud: 20 };

interface Mandate extends Target { owner: Seat; day: number }
interface Change extends Mandate { province: Province }
interface Fact {
  id: string;
  day: number;
  date: string;
  province: Province;
  beneficiary: Seat;
  version: number;
  amountU: number;
}
interface Week {
  id: string;
  day: number;
  week: number;
  factIds: string[];
  amountsU: Amounts;
  totalU: number;
}
interface Ledger {
  control: Record<Province, Mandate>;
  changes: Change[];
  status: 'central' | 'contested' | 'independent';
  jurisdiction: { taxA: Mandate; taxB: Mandate; moveA: Mandate; moveB: Mandate; mobile: Mandate };
  facts: Fact[];
  weeks: Week[];
  gameWeek: number;
  economyWeek: number;
  decisions: { key: string; target: string; effectiveDay: number; basisPoints: number }[];
  // A separate one-piece test for the indivisible operation, outside F1 and F2.
  cargo: { A: number; B: number };
  estate: Estate;
}

export type Cut = 'before-control' | 'after-control' | 'before-succession' | 'after-succession' |
  'before-close' | 'after-close' | 'before-confirm' | 'lost-reply';

function inject(cut: Cut | undefined, point: Cut) {
  if (cut === point) throw new Error('R3 interruption ' + point);
}

class Authority extends OrderAuthority {
  commit(day: CalendarDay, seat: Seat, prepare: (orders: Order[]) => void) {
    return this.confirmDay(day, { seat, prepare });
  }
}

function closeWeek(s: Ledger, day: CalendarDay) {
  const week = s.gameWeek;
  const first = (week - 1) * 7 + 1;
  const facts = s.facts.slice((first - 1) * provinces.length);
  if (s.economyWeek !== week || day.number !== first + 6 || facts.length !== 14 ||
      s.weeks.length !== week - 1 || new Set(facts.map(f => f.id)).size !== 14) {
    throw new Error('Invalid provincial interval');
  }
  const amountsU: Amounts = { P: 0, provisional: 0, A: 0 };
  for (const [i, f] of facts.entries()) {
    if (f.day !== first + Math.floor(i / 2) || f.province !== provinces[i % 2] ||
        f.amountU !== product[f.province]) throw new Error('Invalid provincial fact');
    amountsU[f.beneficiary] += f.amountU;
  }
  const totalU = amountsU.P + amountsU.provisional + amountsU.A;
  s.weeks.push({
    id: 'R3/trial/F1/W' + week, day: day.number, week, factIds: facts.map(f => f.id), amountsU, totalU,
  });
  s.gameWeek++;
  s.economyWeek++;
}

function settle(s: Ledger, day: CalendarDay, orders: Order[], cut?: Cut) {
  const n = day.number;
  for (const order of orders) {
    if (order.due !== n || order.action.kind !== 'move') continue;
    const [outcome] = order.outcomes;
    if (order.outcomes.length !== 1 || outcome.day !== n) throw new Error('Missing movement result');
    if (order.grouping === 'together') {
      if (outcome.result === 'applied') {
        if (s.cargo.A !== 1 || s.cargo.B !== 0) throw new Error('Cargo already moved');
        s.cargo = { A: 0, B: 1 };
      }
      continue;
    }
    const by = order.author === 'A' ? 'A' : 'P';
    const receipt = s.estate.successionReceipt;
    if (receipt) {
      // The title at T has already changed. Reuse the historical R3-A receipt.
      s.estate = withM3Move(s.estate, receipt.day, receipt.currencyChoice, n, by).estate;
    } else {
      // An earlier move must be visible on its own day, without anticipating independence.
      if (by !== 'P' || s.estate.m3 || outcome.result !== 'applied') throw new Error('Invalid early move');
      s.estate.positions.find(p => p.id === 'M3')!.at = 'B';
      s.estate.m3 = { day: n, by, result: 'moved' };
    }
    if (s.estate.m3?.result !== (outcome.result === 'applied' ? 'moved' : 'mandate-lost')) {
      throw new Error('Title and movement disagree');
    }
  }
  if (s.facts.length !== 2 * (n - 1)) throw new Error('Out of sequence');
  for (const province of provinces) {
    const { owner, version } = s.control[province];
    s.facts.push({
      id: 'R3/trial/D' + n + '/' + province, day: n, date: day.date, province,
      beneficiary: owner, version, amountU: product[province],
    });
  }
  if (day.weekEnd) {
    inject(cut, 'before-close');
    closeWeek(s, day);
    inject(cut, 'after-close');
    // Preserve the verdict rendered at this close. No tax decision rewrites F1.
    for (const order of orders) {
      if (order.due !== n || order.action.kind !== 'tax') continue;
      for (const outcome of order.outcomes) {
        if (outcome.result !== 'applied') continue;
        s.decisions.push({
          key: outcome.key, target: outcome.targets[0], effectiveDay: n + 1,
          basisPoints: order.action.basisPoints,
        });
      }
    }
  }
  inject(cut, 'before-confirm');
}

export class R3Bench {
  readonly #book: Authority;
  readonly #scenario: Scenario;
  readonly #p: ReturnType<OrderAuthority['connect']>;
  readonly #a: ReturnType<OrderAuthority['connect']>;
  readonly #tax: Request;
  #state: Ledger;
  #trial: CalendarDay | null = null;
  #later: Request | null = null;

  constructor(speed: Speed, scenario: Scenario = {}) {
    const c = this.#scenario = structuredClone(scenario);
    if ((c.provincial !== undefined && typeof c.provincial !== 'boolean') ||
        (c.returnNorth !== undefined && (c.provincial === false || ![4, 7].includes(c.returnNorth))) ||
        (c.resolveAt !== undefined && (![7, 8].includes(c.resolveAt) || c.provincial === false ||
          c.independence !== undefined || c.returnNorth !== undefined)) ||
        (c.independence !== undefined && ![7, 8].includes(c.independence)) ||
        (c.moveByP !== undefined && (!c.independence || !['before', 'at'].includes(c.moveByP))) ||
        (c.currency !== undefined && !['retain', 'new'].includes(c.currency)) ||
        (c.stockAt !== undefined && !['A', 'B'].includes(c.stockAt))) throw new Error('Invalid R3 scenario');
    this.#book = new Authority({
      campaign: 'R3', branch: 'trial', seats: ['P', 'provisional', 'A'],
      clock: { firstDay: '2028-01-01', speed },
    });
    this.#p = this.#book.connect('P');
    this.#a = this.#book.connect('A');
    const control = { Nord: this.#grant('tax', 'Nord'), Sud: this.#grant('tax', 'Sud') };
    const jurisdiction = {
      taxA: this.#grant('tax', 'A'), taxB: this.#grant('tax', 'B'),
      moveA: this.#grant('move', 'A'), moveB: this.#grant('move', 'B'), mobile: this.#grant('move', 'M3'),
    };
    this.#state = {
      control, changes: [], status: 'central', jurisdiction, facts: [], weeks: [],
      gameWeek: 1, economyWeek: 1, decisions: [], cargo: { A: 1, B: 0 }, estate: opening(c.stockAt),
    };
    const fiscal = c.provincial === false ? [jurisdiction.taxA, jurisdiction.taxB] : [control.Nord, control.Sud];
    this.#tax = this.#admit('tax', fiscal, { kind: 'tax', basisPoints: 2000 }, 7);
    if (c.provincial === false) {
      this.#admit('cargo', [jurisdiction.moveA, jurisdiction.moveB], { kind: 'move', destination: 'B' }, 7, 'together');
    }
    if (c.moveByP && c.independence) {
      this.#admit('early-M3', [jurisdiction.mobile], { kind: 'move', destination: 'B' },
        c.independence - (c.moveByP === 'before' ? 1 : 0));
    }
  }

  #grant(kind: Action['kind'], id: string, owner: Seat = 'P', day = 0): Mandate {
    return { ...this.#book.grant(kind, id, owner), owner, day };
  }

  #admit(requestId: string, rights: Mandate[], action: Action, day: number, grouping: Order['grouping'] = 'independent') {
    const targets = rights.map(({ id, version }) => ({ id, version }));
    const request: Request = {
      requestId, after: 0, command: { kind: 'create', targets, grouping, action, schedule: { mode: 'date', day } },
    };
    const reply = this.#p.submit(request);
    if (!reply.ok || reply.due !== day) throw new Error('Order not admitted ' + requestId);
    return request;
  }

  get time() { return this.#book.clock.status; }
  advanceTo(at: bigint) { this.#book.clock.advanceTo(at); }
  interrupt(at: bigint) {
    this.#book.clock.interrupt(at);
    this.#trial = null;
  }
  resume(at: bigint) { return this.#book.clock.resume(at); }
  retryTax() { return this.#p.submit(this.#tax); }

  // Explicit new instruction by A at the first open boundary after independence.
  moveAfter(requestId = 'later-M3') {
    // A retry keeps its J1-B receipt, even for a refusal or after the movement.
    const known = this.#book.journal().find(e => e.author === 'A' && e.request.requestId === requestId);
    if (known) return this.#a.submit(known.request);
    const { mobile } = this.#state.jurisdiction;
    const event = this.#state.estate.successionReceipt;
    if (this.#later || !event || this.#state.estate.m3 || mobile.owner !== 'A' || this.time.due !== event.day ||
        this.time.computing) throw new Error('M3 unavailable');
    const request: Request = {
      requestId, after: event.day, command: {
        kind: 'create', targets: [{ id: mobile.id, version: mobile.version }], grouping: 'independent',
        action: { kind: 'move', destination: 'B' }, schedule: { mode: 'next' },
      },
    };
    const reply = this.#a.submit(request);
    if (reply.ok) this.#later = request;
    return reply;
  }

  snapshot() {
    const { confirmed, date } = this.time;
    return {
      version: 1, confirmed, date, scenario: structuredClone(this.#scenario),
      ledger: structuredClone(this.#state), journal: this.#book.journal(),
      orders: [...this.#p.orders(), ...this.#a.orders()],
    };
  }

  begin() {
    if (this.time.confirmed >= 14) return null;
    const day = this.#book.clock.beginDay();
    if (day) this.#trial = day;
    return day;
  }

  #open(s: Ledger, n: number, cut?: Cut) {
    const c = this.#scenario;
    function change(province: Province, right: Mandate) {
      s.control[province] = right;
      s.changes.push({ province, ...right });
    }
    if (c.provincial !== false && (n === 3 || n === 6 || n === c.returnNorth)) {
      inject(cut, 'before-control');
      const province = n === 6 ? 'Sud' : 'Nord';
      const owner = n === c.returnNorth ? 'P' : 'provisional';
      change(province, this.#grant('tax', province, owner, n));
      s.status = 'contested';
      inject(cut, 'after-control');
    }
    if (n === c.resolveAt) {
      inject(cut, 'before-control');
      // Only prospective provincial rights change. Prior facts and property titles stand.
      for (const p of provinces) change(p, this.#grant('tax', p, 'P', n));
      s.status = 'central';
      inject(cut, 'after-control');
      return;
    }
    if (c.independence !== n) return;
    inject(cut, 'before-succession');
    if (s.estate.successionReceipt) throw new Error('Repeated succession');
    s.estate = succession(s.estate, n, c.currency ?? 'retain').estate;
    s.status = 'independent';
    for (const p of provinces) change(p, this.#grant('tax', p, 'A', n));
    const j = s.jurisdiction;
    j.taxA = this.#grant('tax', 'A', 'A', n);
    j.moveA = this.#grant('move', 'A', 'A', n);
    if (s.estate.assets.find(a => a.id === 'M3')!.owner === 'A') j.mobile = this.#grant('move', 'M3', 'A', n);
    inject(cut, 'after-succession');
  }

  finish(day: CalendarDay, cut?: Cut) {
    if (day !== this.#trial || !this.#trial) return false;
    this.#trial = null;
    let candidate: Ledger | undefined;
    try {
      const next = structuredClone(this.#state);
      this.#open(next, day.number, cut);
      // A's only order is a post-T movement on D8 or D9. P has no order due then.
      const seat = this.#later && day.number === this.#later.after + 1 ? 'A' : 'P';
      if (!this.#book.commit(day, seat, orders => {
        settle(next, day, orders, cut);
        candidate = next;
      })) return false;
      this.#state = next;
    } catch (error) {
      if (candidate && this.time.confirmed === day.number) this.#state = candidate;
      else this.#book.settle(day, 'abort');
      throw error;
    }
    inject(cut, 'lost-reply');
    return true;
  }

  // In-memory replay of this closed fixture only. No disk format or second confirmation path.
  checkpoint() {
    const saved = this.snapshot();
    const timing = this.time;
    if (timing.computing || timing.phase !== 'running') throw new Error('Not a stable boundary');
    // The constructor reproduces P's admissions. A can only submit post-T M3 requests.
    const movements = saved.journal.filter(e => e.author === 'A');
    return (at: bigint) => {
      const copy = new R3Bench(timing.selectedSpeed, saved.scenario);
      const duration = DAY >> BigInt(timing.selectedSpeed - 1);
      for (let n = 1; n <= timing.confirmed; n++) {
        copy.advanceTo(duration * BigInt(n));
        const day = copy.begin();
        if (!day || !copy.finish(day)) throw new Error('Replay failed');
        for (const { admittedAt, request, reply } of movements) {
          if (admittedAt !== n) continue;
          // Recreate a closed admission at zero elapsed time. Never submit it in an open phase.
          if (!reply.ok) {
            if (reply.reason !== 'closed') throw new Error('Unexpected M3 refusal');
            copy.interrupt(copy.time.activeNs);
          }
          reconcile(reply, copy.moveAfter(request.requestId), 'M3 admission');
          if (!reply.ok && !copy.resume(copy.time.activeNs)) throw new Error('M3 replay resume failed');
        }
      }
      copy.advanceTo(timing.activeNs);
      reconcile(saved, copy.snapshot(), 'checkpoint');
      reconcile(timing, copy.time, 'clock');
      copy.interrupt(timing.activeNs);
      if (!copy.resume(at)) throw new Error('Replay resume failed');
      return copy;
    };
  }
}
