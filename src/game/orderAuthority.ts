import { CampaignClock } from './campaignClock.ts';
import type { CalendarDay, ClockOptions } from './campaignClock.ts';
import { deadline, identifier, validRequest } from './orderSchedule.ts';
import type { Action, Request, Schedule, Target } from './orderSchedule.ts';

type Domain = Action['kind'];
type Failure = 'mandate-lost' | 'target-gone' | 'indicator-unavailable' |
  'insufficient-funds' | 'infeasible';
type Denial = 'invalid-request' | 'stale-session' | 'request-reused' | 'unavailable' |
  'conflict' | 'terminal' | 'closed' | 'frozen' | 'date-closed' | 'indicator-unavailable';

export type Reply =
  | { ok: false; reason: Denial }
  | { ok: true; id: string; revision: number; due: number | null; cancelled: boolean };

interface Entry {
  sequence: number;
  author: string;
  admittedAt: number;
  request: Request;
  reply: Reply;
}

// A successful receipt IS the fictitious effect. There are no external callbacks or debits.
export interface Outcome {
  key: string;
  targets: string[];
  revision: number;
  due: number | null;
  day: number;
  result: 'applied' | Failure;
}

export interface Order {
  id: string;
  author: string;
  revision: number;
  targets: Target[];
  grouping: 'independent' | 'together';
  action: Action;
  schedule: Schedule;
  after: number;
  due: number | null;
  state: 'open' | 'cancelled' | 'complete';
  outcomes: Outcome[];
}

// Each revision takes effect strictly after its own input boundary. Keep only
// revisions still needed by closed, unconfirmed days, oldest first.
interface Timeline {
  latest: Order;
  closed: Order[];
}

function seatOrders(orders: Map<string, Timeline>, seat: string): Order[] {
  return structuredClone([...orders.values()].map(t => t.latest).filter(order => order.author === seat));
}

interface Scope {
  owner: string | null;
  version: number;
  exists: boolean;
  funded: boolean;
  feasible: boolean;
}

interface Facts {
  scopes: Map<string, Scope>;
  treasury: Map<string, number>;
}

interface Options {
  campaign: string;
  branch: string;
  seats: readonly string[];
  clock: ClockOptions;
}

const deny = (reason: Denial): Reply => ({ ok: false, reason });
const scopeKey = (kind: Domain, id: string) => JSON.stringify([kind, id]);

// Only validated JSON commands reach this comparison. Object key order is irrelevant.
function fingerprint(request: Request) {
  return JSON.stringify(request, (_, value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]));
  });
}

export class OrderAuthority {
  readonly #clock: CampaignClock;
  readonly #weekPhase: number;
  readonly #namespace: readonly string[];
  readonly #seats: Set<string>;
  readonly #connections = new Map<string, symbol>();
  readonly clock: Omit<CampaignClock, 'settle' | 'checkpoint'>;
  #facts: Facts = { scopes: new Map(), treasury: new Map() };
  #trial: Facts | null = null;
  readonly #journal = new Map<string, Entry>();
  #orders = new Map<string, Timeline>();

  constructor(options: Options) {
    this.#seats = new Set(options.seats);
    if (!identifier(options.campaign) || !identifier(options.branch) ||
        !this.#seats.size || this.#seats.size !== options.seats.length ||
        !options.seats.every(identifier)) throw new RangeError('Invalid campaign or seats');
    this.#namespace = [options.campaign, options.branch];
    this.#clock = new CampaignClock(options.clock);
    this.#weekPhase = options.clock.weekPhase ?? 0;
    // Expose only the timing controls. Confirmation must pass through this authority.
    const clock = this.#clock;
    this.clock = Object.freeze({
      get status() { return clock.status; },
      advanceTo: clock.advanceTo.bind(clock),
      setSpeed: clock.setSpeed.bind(clock),
      startSlowdown: clock.startSlowdown.bind(clock),
      pause: clock.pause.bind(clock),
      resume: clock.resume.bind(clock),
      beginDay: clock.beginDay.bind(clock),
      interrupt: (nowNs: bigint) => {
        clock.interrupt(nowNs);
        this.#trial = null;
      },
    });
  }

  // Scenario inputs supplied during an attempt are visible to that attempt only.
  #inputsForWrite(): Facts {
    if (!this.#clock.status.computing) return this.#facts;
    return this.#trial ??= structuredClone(this.#facts);
  }

  journal(): Entry[] {
    return structuredClone([...this.#journal.values()]);
  }

  // Only the authority binds seats. Neither a request nor a view accepts a caller-supplied author.
  connect(seat: string) {
    if (!this.#seats.has(seat)) throw new RangeError('Unknown seat');
    const token = Symbol();
    this.#connections.set(seat, token);
    const current = () => this.#connections.get(seat) === token;
    const send = (request: unknown, preview: boolean) => current()
      ? this.#receive(seat, request, preview) : deny('stale-session');
    return Object.freeze({
      preview: (request: unknown) => send(request, true),
      submit: (request: unknown) => send(request, false),
      orders: () => current() ? seatOrders(this.#orders, seat) : [],
    });
  }

  // Synthetic inputs only. Regranting the same seat never recycles a version.
  grant(kind: Domain, id: string, owner: string | null): Target {
    if (!identifier(id) || (owner !== null && !this.#seats.has(owner))) {
      throw new RangeError('Invalid mandate');
    }
    const key = scopeKey(kind, id);
    const { scopes } = this.#inputsForWrite();
    const previous = scopes.get(key);
    const version = (previous?.version ?? 0) + 1;
    scopes.set(key, {
      funded: previous?.funded ?? true, feasible: previous?.feasible ?? true,
      exists: true, owner, version,
    });
    return { id, version };
  }

  removeTarget(kind: Domain, id: string) {
    const target = this.#scope(kind, id);
    target.exists = false;
    target.owner = null;
  }

  #scope(kind: Domain, id: string): Scope {
    const target = this.#inputsForWrite().scopes.get(scopeKey(kind, id));
    if (!target) throw new RangeError('Unknown scenario target');
    return target;
  }

  setChecks(kind: Domain, id: string, funded: boolean, feasible: boolean) {
    const scope = this.#scope(kind, id);
    scope.funded = funded;
    scope.feasible = feasible;
  }

  // Null removes permission to observe the indicator. Zero is a visible balance.
  observe(seat: string, millions: number | null) {
    if (!this.#seats.has(seat) || (millions !== null && !Number.isSafeInteger(millions))) {
      throw new RangeError('Invalid observation');
    }
    const { treasury } = this.#inputsForWrite();
    if (millions === null) treasury.delete(seat);
    else treasury.set(seat, millions);
  }

  #receive(author: string, input: unknown, preview: boolean): Reply {
    // Validate a detached data snapshot before looking up the request or any private order.
    let request: unknown;
    try {
      request = structuredClone(input);
    } catch {
      return deny('invalid-request');
    }
    if (!validRequest(request)) return deny('invalid-request');
    const key = JSON.stringify([...this.#namespace, author, request.requestId]);
    const known = this.#journal.get(key);
    if (known) {
      return fingerprint(known.request) === fingerprint(request)
        ? structuredClone(known.reply) : deny('request-reused');
    }

    const decision = this.#decide(author, key, request);
    const reply: Reply = 'ok' in decision ? decision : {
      ok: true, id: decision.id, revision: decision.revision,
      due: decision.due, cancelled: decision.state === 'cancelled',
    };
    if (!preview) {
      this.#journal.set(key, {
        sequence: this.#journal.size + 1, author, admittedAt: this.#clock.status.confirmed,
        request, reply,
      });
      if (!('ok' in decision)) {
        const previous = this.#orders.get(decision.id);
        const closed = previous?.closed ?? [];
        // Edits at the same boundary replace only the prospective revision.
        // Even a latched deadline still requires daily visibility and target checks.
        if (previous && previous.latest.after < decision.after && this.#clock.status.confirmed < decision.after) {
          closed.push(previous.latest);
        }
        // Map iteration follows the admission sequence of the winning revisions.
        this.#orders.delete(decision.id);
        this.#orders.set(decision.id, { latest: decision, closed });
      }
    }
    return structuredClone(reply);
  }

  #decide(author: string, key: string, request: Request): Order | Reply {
    const { command: cmd, after } = request;
    const time = this.#clock.status;
    if (time.phase !== 'running' && time.phase !== 'paused') return deny('closed');
    if (time.computing || after !== time.due) return deny('frozen');
    let order: Order;
    if (cmd.kind === 'create') {
      order = {
        id: key, author, revision: 1, after, targets: cmd.targets, grouping: cmd.grouping,
        action: cmd.action, schedule: cmd.schedule, due: null, state: 'open', outcomes: [],
      };
    } else {
      const current = this.#orders.get(cmd.id)?.latest;
      if (!current || current.author !== author) return deny('unavailable');
      if (current.state !== 'open') return deny('terminal');
      // A pending observation in an already closed interval could itself have
      // armed an order there. Do not let a later edit rewrite that history.
      if (current.due === null
        ? current.after < time.due && time.confirmed < time.due
        : current.due <= time.due) return deny('frozen');
      if (cmd.revision !== current.revision) return deny('conflict');
      order = { ...current, after, revision: current.revision + 1 };
      // The author may cancel after losing the mandate, but cannot edit or revive it.
      if (cmd.kind === 'cancel') return { ...order, state: 'cancelled' };
      if (cmd.action && cmd.action.kind !== current.action.kind) return deny('invalid-request');
      if (cmd.action) order.action = cmd.action;
      if (cmd.schedule) {
        order.schedule = cmd.schedule;
        order.due = null;
      }
    }
    for (const target of order.targets) {
      const scope = this.#facts.scopes.get(scopeKey(order.action.kind, target.id));
      if (!scope?.exists || scope.owner !== author || scope.version !== target.version) {
        return deny('unavailable');
      }
    }
    const plan = order.schedule;
    const balance = this.#facts.treasury.get(author);
    if (plan.mode === 'when' && balance === undefined) return deny('indicator-unavailable');
    if (cmd.kind === 'create' || cmd.schedule) {
      if (plan.mode === 'date' && plan.day <= after) return deny('date-closed');
      order.due = deadline(order.action.kind, plan, after, this.#weekPhase, balance);
    }
    return order;
  }

  // Opening changes and feasibility are supplied by the scenario before confirmation.
  // Prepare on copies. Only a genuine, unconsumed J1-A day token may publish them.
  settle(day: CalendarDay, result: 'confirm' | 'abort'): boolean {
    if (result === 'abort') {
      if (!this.#clock.settle(day, 'abort')) return false;
      this.#trial = null;
      return true;
    }
    return this.confirmDay(day);
  }

  // A trusted in-memory fixture may prepare a private candidate from a detached
  // seat projection. All fallible work must finish before the clock commits.
  protected confirmDay(day: CalendarDay, stage?: { seat: string; prepare(orders: Order[]): void }): boolean {
    const facts = this.#trial ?? this.#facts;
    const next = new Map(this.#orders);
    for (const kind of ['move', 'tax'] as const) {
      for (const { latest, closed } of this.#orders.values()) {
        const order = closed[0] ?? latest;
        if (order.state !== 'open' || order.action.kind !== kind || day.number <= order.after) continue;
        const resolved = this.#resolve(order, day, facts, latest.outcomes);
        if (!closed.length || resolved.state === 'complete') {
          // A terminal result on an earlier day supersedes all prospective edits.
          next.set(order.id, { latest: resolved, closed: [] });
        } else {
          // Carry individual target refusals across revisions. Consume the closed
          // interval only in the candidate map, never on a failed confirmation.
          const until = (closed[1] ?? latest).after;
          next.set(order.id, {
            latest: { ...latest, outcomes: resolved.outcomes },
            closed: day.number === until ? closed.slice(1) : closed,
          });
        }
      }
    }
    if (stage) stage.prepare(seatOrders(next, stage.seat));
    if (!this.#clock.settle(day, 'confirm')) return false;
    this.#facts = facts;
    this.#trial = null;
    this.#orders = next;
    return true;
  }

  #resolve(order: Order, day: CalendarDay, facts: Facts, confirmed: Outcome[]): Order {
    const balance = facts.treasury.get(order.author);
    const dueNow = order.due === day.number;
    if (dueNow && order.action.kind === 'tax' && !day.weekEnd) {
      throw new Error('Tax date disagrees with campaign clock');
    }
    const groups = order.grouping === 'together' ? [order.targets] : order.targets.map(t => [t]);
    const outcomes = [...confirmed];
    const resolved = new Set(outcomes.map(item => item.key));
    for (const group of groups) {
      const targets = group.map(t => t.id);
      const key = JSON.stringify([order.id, targets]);
      if (resolved.has(key)) continue;
      const failure = this.#check(order, group, dueNow, facts);
      if (!failure && !dueNow) continue;
      outcomes.push({
        key, targets, revision: order.revision, day: day.number,
        due: order.due, result: failure ?? 'applied',
      });
    }
    if (outcomes.length === groups.length) return { ...order, outcomes, state: 'complete' };
    // A crossing after D7 can arm D14, never D7. A latched date survives a later fall.
    const due = order.due ?? deadline(order.action.kind, order.schedule, day.number, this.#weekPhase, balance);
    return { ...order, due, outcomes };
  }

  #check(order: Order, group: Target[], due: boolean, facts: Facts): Failure | null {
    if (order.schedule.mode === 'when' && !facts.treasury.has(order.author)) {
      return 'indicator-unavailable';
    }
    for (const target of group) {
      const scope = facts.scopes.get(scopeKey(order.action.kind, target.id));
      if (!scope?.exists) return 'target-gone';
      if (!due) continue;
      if (scope.owner !== order.author || scope.version !== target.version) return 'mandate-lost';
      if (!scope.funded) return 'insufficient-funds';
      if (!scope.feasible) return 'infeasible';
    }
    return null;
  }
}
