import type { CalendarDay } from '../../src/game/campaignClock.ts';
import { deadline, identifier } from '../../src/game/orderSchedule.ts';
import type { Target } from '../../src/game/orderSchedule.ts';
import { fingerprint, instruction, valid } from './commands.ts';
import type { Denial, Order, Outcome, Reply, Request } from './commands.ts';
import { incremental } from './consolidation.ts';
import { seal } from './immutable.ts';
import { accrue, close } from './fiscal.ts';
import type { Economy, Instruction, Production } from './fiscal.ts';
import { centralPair } from './ledger.ts';
import { localControl, nextDay, requireThat, underLocalMandate, unique } from './territory.ts';
import type { Change, DayPort, World } from './territory.ts';

interface Admission {
  sequence: number;
  author: string;
  admittedAt: number;
  request: Request;
  reply: Reply;
}

export interface Session {
  campaign: string;
  branch: string;
  delegates: string[];
  economy: Economy;
  orders: Order[];
  journal: Admission[];
}

export function session(economy: Economy, campaign: string, branch: string, delegates: string[]): Session {
  return { campaign, branch, delegates, economy, orders: [], journal: [] };
}

const deny = (reason: Denial): Reply => ({ ok: false, reason });
const orderId = (s: Session, seat: string, req: string) => JSON.stringify([s.campaign, s.branch, seat, req]);

// Build once for a batch. Never reuse admission rights at execution.
function rights(w: World) {
  const scopes = new Map(w.territories.map(t => [t.id, t]));
  for (const p of w.provinces) {
    const t = scopes.get(p.territory);
    if (t && !underLocalMandate(p, t)) scopes.delete(t.id);
  }
  return (seat: string, target: Target) => {
    const t = scopes.get(target.id);
    if (t) return t.mandate.seat === seat && t.mandate.version === target.version;
    return target.version === 1 && w.powers.some(p => p.id === target.id && p.player === seat);
  };
}

// J1-B's optional treasury test is denominated in M. Never relabel U as M.
// Access is a scenario right, fixed by the central M account at D0. Creating
// a balance later cannot give a seat access to an otherwise hidden indicator.
function indicator(e: Economy, seat: string) {
  const power = e.world.powers.find(p => p.player === seat);
  return power && e.book.opening.cash.some(c => c.party === power.id && c.currency === 'M')
    ? power.id : undefined;
}

function visibleM(e: Economy, seat: string, schedule: Order['schedule']) {
  const id = indicator(e, seat);
  const cash = id === undefined ? undefined : e.book.cash.find(c => c.party === id && c.currency === 'M');
  if (!cash) return undefined;
  // J1 thresholds are whole M. For x <= n use ceil(x), for x >= n use
  // floor(x). Both comparisons stay exact, even close to the safe limit.
  return cash.amount + Number(Boolean(cash.parts) && schedule.mode === 'when' && schedule.comparison === '<=');
}

function prepare(previous: Session, day: CalendarDay, data: readonly Production[], changes: readonly Change[]): Session {
  const accrued = accrue(previous.economy, day, data, changes);
  const instructions: Instruction[] = [];
  const awaiting = new Map<string, Outcome>();
  const canExecute = day.weekEnd ? rights(accrued.world) : null;
  const orders = previous.orders.map(order => {
    if (order.state !== 'open' || order.after >= day.number || order.due !== day.number) return order;
    requireThat(canExecute, 'Inconsistent economic deadline');
    const groups = order.grouping === 'together' ? [order.targets] : order.targets.map(t => [t]);
    const outcomes = groups.map(group => {
      const targets = group.map(t => t.id);
      const key = JSON.stringify([order.id, targets]);
      const outcome: Outcome = {
        key, targets, revision: order.revision, day: day.number, due: day.number, result: 'mandate-lost',
      };
      if (group.every(t => canExecute(order.author, t))) {
        requireThat(!awaiting.has(key), 'Repeated effect ' + key);
        instructions.push(instruction(order, targets, key));
        awaiting.set(key, outcome);
      }
      return outcome;
    });
    return { ...order, outcomes, state: 'complete' as const };
  });
  const economy = day.weekEnd ? close(accrued, instructions) : accrued;
  for (const receipt of economy.receipts.slice(previous.economy.receipts.length)) {
    const key = receipt.instruction.id;
    const outcome = awaiting.get(key);
    requireThat(outcome, 'Unexpected receipt ' + key);
    outcome.result = receipt.result;
    awaiting.delete(key);
  }
  requireThat(!awaiting.size, 'Missing economic receipt');
  // after=N describes the post-DN state. A backlogged admission must
  // observe *that* candidate, even when N immediately precedes a close.
  // Never run the decision on N. The first true sample fixes the next term.
  for (const [i, order] of orders.entries()) {
    if (order.state !== 'open' || order.after > day.number || order.due !== null) continue;
    const due = deadline('tax', order.schedule, day.number, 0, visibleM(economy, order.author, order.schedule));
    if (due !== null) orders[i] = { ...order, due };
  }
  if (day.weekEnd) seal(economy.book.weeks.at(-1)!);
  return { ...previous, economy, orders };
}

// This capability is never exported. Only checkpoint.resume can pass a
// reference to an existing private root instead of cloning caller data.
const privateRoot = Symbol('in-memory branch');

// One trusted driver injects J1 days and binds the seats. Only the handles
// returned by connect go to participants. No route accepts a caller's author.
export class EconomicAuthority {
  readonly #port: DayPort;
  readonly #tokens = new Map<string, symbol>();
  #state: Session;
  #reader?: { key: string; read: ReturnType<typeof incremental> };

  constructor(port: DayPort, initial: Session, key?: typeof privateRoot) {
    const { campaign, branch, economy, delegates } = initial;
    requireThat(identifier(campaign) && identifier(branch) && port.status.confirmed === economy.world.day &&
      !port.status.computing, 'Wrong campaign boundary');
    unique([...delegates, ...economy.world.powers.map(p => p.player)], 'seat');
    this.#port = port;
    this.#state = key === privateRoot ? initial : structuredClone(initial);
    if (key !== privateRoot) {
      const { book } = this.#state.economy;
      seal(book.opening);
      seal(book.taxContract);
      seal(book.origins);
      for (const w of book.weeks) seal(w);
    }
  }

  snapshot() { return structuredClone(this.#state); }

  // Capture an immutable-by-ownership root. All updates replace records,
  // closed blocks are deeply frozen and no handle exposes a state reference.
  // J1 time belongs to the caller, including any outstanding backlog.
  checkpoint() {
    const root = this.#state;
    requireThat(!this.#port.status.computing && this.#port.status.confirmed === root.economy.world.day,
      'Unstable checkpoint');
    return Object.freeze({
      day: root.economy.world.day,
      resume: (port: DayPort) => new EconomicAuthority(port, root, privateRoot),
      export: () => structuredClone(root),
    });
  }

  recent(count = 1) {
    requireThat(Number.isSafeInteger(count) && count >= 0, 'Invalid recent window');
    const { world, book, pending, receipts } = this.#state.economy;
    const start = Math.max(0, book.weeks.length - count);
    let i = receipts.length;
    while (i && receipts[i - 1].day > start * 7) i--;
    return structuredClone({ day: world.day, cash: book.cash, weeks: book.weeks.slice(start),
      receipts: receipts.slice(i), pending });
  }

  statement(members: readonly string[]) {
    const { world, book } = this.#state.economy;
    const key = JSON.stringify(members);
    if (this.#reader?.key !== key) this.#reader = { key, read: incremental(world, book, members) };
    try {
      return this.#reader.read(world, book);
    } catch (error) {
      this.#reader = undefined;
      throw error;
    }
  }

  step(data: readonly Production[], changes: readonly Change[] = []) {
    const next = nextDay(this.#port, day => prepare(this.#state, day, data, changes));
    if (!next) return false;
    this.#state = next;
    return true;
  }

  connect(seat: string) {
    const state = this.#state;
    requireThat(state.delegates.includes(seat) || state.economy.world.powers.some(p => p.player === seat),
      'Unknown seat');
    const token = Symbol();
    this.#tokens.set(seat, token);
    const current = () => this.#tokens.get(seat) === token;
    const send = (input: unknown, preview: boolean) => current()
      ? this.#receive(seat, input, preview) : deny('stale-session');
    return Object.freeze({
      preview: (input: unknown) => send(input, true),
      submit: (input: unknown) => send(input, false),
      orders: () => current() ? structuredClone(this.#state.orders.filter(o => o.author === seat)) : [],
      targets: (): Target[] => {
        if (!current()) return [];
        const { powers, territories } = this.#state.economy.world;
        const mine = powers.filter(p => p.player === seat).map(p => p.id);
        return [
          ...mine.map(id => ({ id, version: 1 })),
          ...territories.filter(t => mine.includes(t.power) || t.mandate.seat === seat)
            .map(t => ({ id: t.id, version: t.mandate.version })),
        ];
      },
    });
  }

  #receive(author: string, input: unknown, preview: boolean): Reply {
    let request: unknown;
    try { request = structuredClone(input); } catch { return deny('invalid-request'); }
    if (!valid(request)) return deny('invalid-request');
    const { requestId } = request;
    const known = this.#state.journal.find(j => j.author === author && j.request.requestId === requestId);
    if (known) {
      return fingerprint(known.request) === fingerprint(request) ? structuredClone(known.reply) : deny('request-reused');
    }
    const decision = this.#decide(author, request);
    const { reply } = decision;
    if (!preview) {
      const state = decision.next ?? this.#state;
      const row = {
        request, reply, author, sequence: state.journal.length + 1, admittedAt: this.#port.status.confirmed,
      };
      this.#state = { ...state, journal: [...state.journal, row] };
    }
    return structuredClone(reply);
  }

  #decide(author: string, request: Request): { reply: Reply; next?: Session } {
    const fail = (why: Denial) => ({ reply: deny(why) });
    const state = this.#state;
    const { world } = state.economy;
    const { after, command: cmd } = request;
    const time = this.#port.status;
    if (time.phase !== 'running' && time.phase !== 'paused') return fail('closed');
    if (time.computing || after !== time.due) return fail('frozen');
    const id = orderId(state, author, request.requestId);
    if (cmd.kind === 'mandate') {
      // A direct handover changes the current boundary. Never backdate it into a backlog.
      if (time.due !== time.confirmed) return fail('frozen');
      const t = world.territories.find(t => t.id === cmd.target.id);
      if (!t || !world.powers.some(p => p.id === t.power && p.player === author) ||
          (cmd.seat !== author && !state.delegates.includes(cmd.seat))) return fail('unavailable');
      if (t.mandate.version !== cmd.target.version || t.mandate.seat === cmd.seat) return fail('conflict');
      if (cmd.seat !== author && !localControl(world, t)) return fail('unavailable');
      const revision = t.mandate.version + 1;
      const mandate = { seat: cmd.seat, version: revision, since: after };
      const territories = world.territories.map(row => row === t ? { ...row, mandate } : row);
      return {
        reply: { ok: true, id, revision, due: after, cancelled: false },
        next: { ...state, economy: { ...state.economy, world: { ...world, territories } } },
      };
    }

    let order: Order;
    if (cmd.kind === 'create') {
      order = {
        id, after, author, state: 'open', revision: 1, outcomes: [], due: null,
        schedule: cmd.schedule, grouping: cmd.grouping, action: cmd.action, targets: cmd.targets,
      };
    } else {
      const original = state.orders.find(o => o.id === cmd.id && o.author === author);
      if (!original) return fail('unavailable');
      if (original.state !== 'open') return fail('terminal');
      if (original.due === null ? original.after < after && time.confirmed < after : original.due <= after) {
        return fail('frozen');
      }
      if (original.revision !== cmd.revision) return fail('conflict');
      order = { ...original, after, revision: original.revision + 1 };
      if (cmd.kind === 'cancel') order.state = 'cancelled'; // even after losing the mandate
      else {
        if (cmd.action && cmd.action.kind !== order.action.kind) return fail('invalid-request');
        if (cmd.action) order.action = cmd.action;
        if (cmd.schedule) {
          if (order.action.kind !== 'rate' && cmd.schedule.mode !== 'next') return fail('invalid-request');
          order.schedule = cmd.schedule;
        }
      }
    }
    if (cmd.kind !== 'cancel') {
      const canAdmit = rights(world);
      if (!order.targets.every(t => canAdmit(author, t))) return fail('unavailable');
      if (order.action.kind === 'rate' && order.targets.some(t => world.powers.some(p => p.id === t.id))) {
        return fail('invalid-request');
      }
      if (order.action.kind === 'transfer' && !centralPair(world, order.targets[0].id, order.targets[1].id)) {
        return fail('invalid-request');
      }
      if (cmd.kind === 'create' || cmd.schedule) {
        const plan = order.schedule;
        if (plan.mode === 'date' && plan.day <= after) return fail('date-closed');
        if (plan.mode === 'when' && indicator(state.economy, author) === undefined) {
          return fail('indicator-unavailable');
        }
        // Receipt is immutable. A null due during catch-up means observation
        // pending. The authoritative order acquires its due on confirmation.
        const balance = plan.mode === 'when' && time.confirmed === after
          ? visibleM(state.economy, author, plan) : undefined;
        order.due = deadline('tax', plan, after, 0, balance);
      }
    }
    const reply = {
      ok: true as const, id: order.id, revision: order.revision, due: order.due, cancelled: order.state === 'cancelled',
    };
    return { reply, next: { ...state, orders: [...state.orders.filter(o => o.id !== order.id), order] } };
  }
}
