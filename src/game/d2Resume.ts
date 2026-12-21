// J1-D2 S3. Closed D0..D14 witness, one seat, no production save or engine.
// The only authority that can consume a day token is J1-B. Recovery rebuilds
// private candidates from active intervals and accepted inputs, never from totals.
import { DAY } from './campaignClock.ts';
import type { CalendarDay, Speed } from './campaignClock.ts';
import { digest, publish, unpack } from './d1Storage.ts';
import type { BranchStore } from './d1Storage.ts';
import { OrderAuthority } from './orderAuthority.ts';
import type { Order, Reply } from './orderAuthority.ts';
import type { Request } from './orderSchedule.ts';

const campaign = 'D2-2028';
const branch = 'original';
export const recoveryKey = JSON.stringify(['D2', campaign, branch]);
const sessionKey = JSON.stringify(['D2-session', campaign, branch]);
const identity = { campaign, branch, version: 1, seat: 'P', firstDay: '2028-01-01' } as const;
const rights = [['tax', 'district'], ['move', 'cancel'], ['move', 'blocked'], ['move', 'edit']] as const;
const dataHash = digest(JSON.stringify([identity, rights, 'R1', 37, 1000, 2000, 50]));
type Event = { ns: string } | { confirm: number } | { request: Request };
interface Fact { day: number; date: string; rateBps: number; incomeU: number }
interface Receipt { id: string; day: number; amountU: number; cumulativeU: number }
interface Ledger {
  openingSettledU: number;
  civilU: number;
  rateBps: number;
  gameWeek: number;
  economyWeek: number;
  position: string;
  observations: number[];
  pending: Fact[];
  days: Fact[];
  receipts: Receipt[];
}

function settle(ledger: Ledger, day: CalendarDay, orders: Order[], observed: number) {
  const n = day.number;
  if (ledger.days.length !== n - 1) throw new Error('D2 invalid daily sequence');
  ledger.observations.push(observed);
  const rateBps = ledger.rateBps;
  const fact = { day: n, date: day.date, rateBps, incomeU: rateBps / 100 };
  ledger.days.push(fact);
  ledger.pending.push(fact);
  // R1 values each day at its current rate. The new policy follows the close.
  if (day.weekEnd) {
    if (ledger.pending.length !== 7 || ledger.receipts.length + 1 !== n / 7) {
      throw new Error('D2 invalid settlement interval');
    }
    const amountU = ledger.pending.reduce((sum, f) => sum + f.incomeU, 0);
    ledger.civilU += amountU;
    ledger.receipts.push({ id: recoveryKey + '/D' + n, day: n, amountU, cumulativeU: ledger.civilU });
    ledger.gameWeek++;
    ledger.economyWeek++;
    ledger.pending = [];
  }
  for (const order of orders) {
    if (!order.outcomes.some(o => o.day === n && o.result === 'applied')) continue;
    if (order.action.kind === 'move') ledger.position = order.action.destination;
    else ledger.rateBps = order.action.basisPoints;
  }
}

class Authority extends OrderAuthority {
  commit(day: CalendarDay, ledger: Ledger, observed: number) {
    return this.confirmDay(day, { seat: 'P', prepare: orders => settle(ledger, day, orders, observed) });
  }
}

function accepted(reply: Reply) {
  if (!reply.ok) throw new Error('D2 admission rejected ' + reply.reason);
  return reply;
}

// Object keys have no ordering semantics. Array order, including events, matters.
export function canonical(value: unknown): string {
  return JSON.stringify(value, (_, item) => {
    if (typeof item === 'bigint') return item.toString();
    if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
    return Object.fromEntries(Object.keys(item).sort().map(k => [k, item[k]]));
  });
}

export class D2Resume {
  readonly #store: BranchStore;
  readonly #book: Authority;
  readonly #seat: ReturnType<Authority['connect']>;
  readonly #events: Event[] = [];
  readonly #mandates: { kind: string; id: string; version: number; seat: string }[] = [];
  #generation: number;
  #head: string | null = null;
  #now = 0n;
  #ledger: Ledger = {
    openingSettledU: 37, civilU: 0, rateBps: 1000, gameWeek: 1, economyWeek: 1,
    position: 'origin', observations: [], pending: [], days: [], receipts: [],
  };

  private constructor(store: BranchStore, speed: Speed, generation: number) {
    this.#store = store;
    this.#generation = generation;
    this.#book = new Authority({ campaign, branch, seats: ['P'], clock: { firstDay: identity.firstDay, speed } });
    this.#seat = this.#book.connect('P');
    this.#book.observe('P', 49);
    for (const [kind, id] of rights) {
      const target = this.#book.grant(kind, id, 'P');
      this.#mandates.push({ kind, ...target, seat: 'P' });
      accepted(this.#seat.submit({
        requestId: id, after: 0,
        command: {
          kind: 'create', targets: [target], grouping: 'independent',
          action: kind === 'tax' ? { kind, basisPoints: 2000 } : { kind, destination: id + '-post' },
          schedule: kind === 'tax'
            ? { mode: 'when', indicator: 'treasury', comparison: '>=', value: 50, unit: 'M' }
            : { mode: 'date', day: id === 'blocked' ? 4 : id === 'cancel' ? 5 : 6 },
        },
      }));
    }
  }

  static create(store: BranchStore, speed: Speed) {
    if (store.read(recoveryKey) !== null || store.read(sessionKey) !== null) {
      throw new Error('D2 branch already exists');
    }
    return new D2Resume(store, speed, 1);
  }

  get generation() { return this.#generation; }
  get time() { return this.#book.clock.status; }

  state() {
    const t = this.time;
    return {
      identity: { ...identity }, dataHash, day: t.confirmed, date: t.date, next: t.next,
      mandates: structuredClone(this.#mandates), journal: this.#book.journal(), orders: this.#seat.orders(),
      treasuryM: this.#ledger.observations.at(-1) ?? 49, blockedFeasible: t.confirmed !== 4,
      ledger: structuredClone(this.#ledger),
    };
  }

  // Session generation and the absolute monotone origin are not simulation data.
  point() {
    const t = this.time;
    return { state: this.state(), timing: {
      ...t, activeNs: String(t.activeNs), fraction: String(t.fraction),
      slowdownRemainingNs: String(t.slowdownRemainingNs),
      nextDueInNs: t.nextDueInNs === null ? null : String(t.nextDueInNs),
      returnSpeed: t.selectedSpeed,
    } };
  }

  elapse(ns: bigint) {
    if (ns < 0n || (this.time.phase === 'running' &&
      this.time.activeNs + ns > (14n * DAY >> BigInt(this.time.selectedSpeed - 1)))) {
      throw new Error('D2 invalid interval');
    }
    this.#book.clock.advanceTo(this.#now + ns);
    this.#now += ns;
    if (ns && this.time.phase === 'running') this.#events.push({ ns: String(ns) });
  }

  pause() {
    if (!this.#book.clock.pause(this.#now, 'direct')) throw new Error('D2 cannot pause');
  }

  resume() {
    if (!this.#book.clock.resume(this.#now)) throw new Error('D2 cannot resume');
  }

  // Only edits and cancellations are variable inputs in this fixed scenario.
  // Retransmission uses the original J1-B admission, including the original reply.
  submit(generation: number, request: Request): Reply {
    if (generation !== this.#generation) return { ok: false, reason: 'stale-session' };
    const known = this.#book.journal().some(e => e.request.requestId === request.requestId);
    if (!known && request.command.kind === 'create') throw new Error('D2 fixed roster');
    const result = this.#seat.submit(request);
    if (!known) this.#events.push({ request: structuredClone(request) });
    return result;
  }

  confirm(n: number) {
    if (n !== this.time.confirmed + 1 || n > 14) throw new Error('D2 nonsequential day');
    const day = this.#book.clock.beginDay();
    if (!day) throw new Error('D2 day not due or paused');
    try {
      const input = n === 6 ? 50 : 49;
      this.#book.observe('P', input);
      this.#book.setChecks('move', 'blocked', true, n !== 4);
      const next = structuredClone(this.#ledger);
      if (!this.#book.commit(day, next, input)) throw new Error('D2 confirmation failed');
      this.#ledger = next;
    } catch (error) {
      this.#book.settle(day, 'abort');
      throw error;
    }
    this.#events.push({ confirm: n });
  }

  #image() {
    return { format: 'D2-S3', version: 1, generation: this.#generation,
      events: structuredClone(this.#events), point: this.point() };
  }

  static #replay(store: BranchStore, data: unknown) {
    const image = data as { format: string; version: number; generation: number;
      events: Event[]; point: ReturnType<D2Resume['point']> };
    if (image?.format !== 'D2-S3' || image.version !== 1 || !Number.isSafeInteger(image.generation) ||
        image.generation < 1 || !Array.isArray(image.events) || !image.point?.timing) {
      throw new Error('D2 invalid recovery format');
    }
    const runtime = new D2Resume(store, image.point.timing.selectedSpeed, image.generation);
    for (const event of image.events) {
      if ('ns' in event && typeof event.ns === 'string' && /^[1-9][0-9]{0,11}$/.test(event.ns)) {
        runtime.elapse(BigInt(event.ns));
      } else if ('confirm' in event) runtime.confirm(event.confirm);
      else if ('request' in event) runtime.submit(image.generation, event.request);
      else throw new Error('D2 invalid recovery event');
    }
    if (image.point.timing.phase === 'paused') runtime.pause();
    if (canonical(runtime.#image()) !== canonical(image)) throw new Error('D2 inconsistent recovery replay');
    return runtime;
  }

  checkpoint() {
    try {
      this.#head = publish(this.#store, recoveryKey, this.#head, this.#image(),
        data => D2Resume.#replay(this.#store, data));
    } catch (error) {
      if (this.time.phase === 'running') this.pause();
      throw error;
    }
  }

  static recover(store: BranchStore, requested?: number) {
    const head = store.read(recoveryKey);
    if (head === null) throw new Error('D2 missing recovery point');
    const runtime = D2Resume.#replay(store, unpack(head, recoveryKey));
    // Single session owner. A recovery can itself crash before any new checkpoint.
    // Keep the last issued generation independent of the saved simulation point.
    const previous = store.read(sessionKey);
    const issued = previous === null ? runtime.generation : unpack(previous, sessionKey);
    if (typeof issued !== 'number' || !Number.isSafeInteger(issued) || issued < runtime.generation) {
      throw new Error('D2 invalid session record');
    }
    const generation = requested === undefined ? issued + 1 : requested;
    if (!Number.isSafeInteger(generation) || generation <= issued) {
      throw new Error('D2 stale generation');
    }
    if (runtime.time.phase === 'running') runtime.pause();
    // Do not expose a session without confirmation. Lost ACKs can burn a number.
    publish(store, sessionKey, previous, generation, value => {
      if (value !== generation) throw new Error('D2 invalid reservation');
    });
    runtime.#generation = generation;
    runtime.#head = head;
    return runtime;
  }
}
