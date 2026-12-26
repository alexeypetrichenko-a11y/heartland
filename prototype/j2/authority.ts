import type { CalendarDay } from '../../src/game/campaignClock.ts';
import { deadline, identifier } from '../../src/game/orderSchedule.ts';
import type { Target } from '../../src/game/orderSchedule.ts';
import { fingerprint, instruction, valid } from './commands.ts';
import type { Denial, Order, Outcome, Reply, Request } from './commands.ts';
import { incremental } from './consolidation.ts';
import { validateEconomy } from './validation.ts';
import { seal } from './immutable.ts';
import { accrue, close, sameInstruction } from './fiscal.ts';
import type { Economy, Instruction, Production } from './fiscal.ts';
import { centralPair } from './ledger.ts';
import { localControl, nextDay, requireThat, underLocalMandate, unique } from './territory.ts';
import type { Change, DayPort, World } from './territory.ts';

interface Admission {
  sequence: number;
  author: string;
  admittedAt: number;
  request: Request;
  reply: Reply; // immutable transport acknowledgement
  resolution?: Reply; // settled only after the requested day is available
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
      if (group.every(t => !order.denied?.includes(t.id) && canExecute(order.author, t))) {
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

// A detached image also contains monetary instructions outside the ledger.
// Validate their form and bind the winning revision to the matching journal
// records. No unconfirmed request can silently become an effective order.
function checkInstructions(s: Session, due: number) {
  const active = new Map<string, { action: Order['action']; targets: Target[]; version: number; author: string;
    cancelled: boolean; denied?: string[] }>();
  for (const [i, row] of s.journal.entries()) {
    const { request, reply, resolution, author } = row;
    requireThat(row.sequence === i + 1 && valid(request), 'Invalid journal instruction');
    const pending = reply.ok && reply.pending;
    if (pending) {
      requireThat(request.after <= due && (request.after > s.economy.world.day) === !resolution,
        'Invalid pending admission');
      if (!resolution) continue;
    } else requireThat(!resolution, 'Unexpected admission resolution');
    const result = resolution ?? reply, cmd = request.command;
    if (!result.ok || cmd.kind === 'mandate') continue;
    if (cmd.kind === 'create') {
      requireThat(result.id === orderId(s, author, request.requestId), 'Order identity mismatch');
      active.set(result.id, { action: cmd.action, targets: cmd.targets, version: 1, author,
        cancelled: false, denied: result.denied });
    } else {
      const current = active.get(cmd.id);
      requireThat(current && current.author === author && !current.cancelled &&
        current.version === cmd.revision, 'Invalid journal revision');
      current.version++;
      current.denied = result.denied;
      if (cmd.kind === 'cancel') current.cancelled = true;
      else if (cmd.action) current.action = cmd.action;
    }
  }
  const receipts = new Map(s.economy.receipts.map(r => [r.instruction.id, r]));
  for (const o of s.orders) {
    const expected = active.get(o.id);
    requireThat(expected && expected.author === o.author && expected.version === o.revision &&
      expected.cancelled === (o.state === 'cancelled') && fingerprint(expected.action) === fingerprint(o.action) &&
      fingerprint(expected.targets) === fingerprint(o.targets) && fingerprint(expected.denied) === fingerprint(o.denied) &&
      valid({ requestId: 'image', after: o.after, command: { kind: 'create', targets: o.targets,
        action: o.action, schedule: o.schedule, grouping: o.grouping } }), 'Invalid restored order');
    active.delete(o.id);
    for (const outcome of o.outcomes) {
      const r = receipts.get(outcome.key);
      requireThat(outcome.result === 'mandate-lost' ? !r :
        r && r.day === outcome.day && r.result === outcome.result &&
        sameInstruction(r.instruction, instruction(o, outcome.targets, outcome.key)), 'Order receipt mismatch');
    }
  }
  requireThat(!active.size, 'Missing restored order');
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
      validateEconomy(this.#state.economy);
      checkInstructions(this.#state, port.status.due);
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
    const next = nextDay(this.#port, day => {
      // Only the post-day candidate has the correct control versions. Replay
      // admissions in their original sequence, before publishing that candidate.
      let state = prepare(this.#state, day, data, changes);
      let journal: Admission[] | undefined;
      for (const [i, row] of state.journal.entries()) {
        if (row.request.after !== day.number || !row.reply.ok || !row.reply.pending || row.resolution) continue;
        const decision = this.#decide(state, row.author, structuredClone(row.request));
        state = decision.next ?? state;
        journal ??= state.journal.slice();
        journal[i] = { ...row, resolution: decision.reply };
      }
      return journal ? { ...state, journal } : state;
    });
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
      resolution: (requestId: string): Reply | undefined => {
        if (!current()) return deny('stale-session');
        const row = this.#state.journal.find(j => j.author === seat && j.request.requestId === requestId);
        return structuredClone(row?.resolution ?? row?.reply);
      },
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
    const decision = this.#route(author, request);
    const { reply } = decision;
    if (!preview) {
      const state = decision.next ?? this.#state;
      const row = {
        request: structuredClone(request), reply, author, sequence: state.journal.length + 1, admittedAt: this.#port.status.confirmed,
      };
      this.#state = { ...state, journal: [...state.journal, row] };
    }
    return structuredClone(reply);
  }

  #route(author: string, request: Request): { reply: Reply; next?: Session } {
    const state = this.#state;
    const { after, command: cmd } = request;
    const time = this.#port.status;
    if (time.phase !== 'running' && time.phase !== 'paused') return { reply: deny('closed') };
    if (time.computing || after !== time.due) return { reply: deny('frozen') };
    if (time.confirmed === after) return this.#decide(state, author, request);

    // Buffer the request, never a speculative order, grant or payment. A
    // pending acknowledgement promises neither authority nor execution.
    let id = orderId(state, author, request.requestId);
    let revision = 1, due: number | null = null;
    if (cmd.kind === 'edit' || cmd.kind === 'cancel') {
      const prior = state.orders.find(o => o.id === cmd.id && o.author === author);
      if (prior && prior.state !== 'open') return { reply: deny('terminal') };
      const pendingEdit = prior && state.journal.some(j => j.author === author && j.reply.ok &&
        j.reply.pending && !j.resolution && j.request.command.kind === 'edit' && j.request.command.id === cmd.id);
      if (prior && !pendingEdit && prior.due !== null && prior.due <= after) return { reply: deny('frozen') };
      // Keep J1's conservative lock for a previously admitted individual
      // trigger whose execution window is still being computed.
      if (prior && !pendingEdit && prior.targets.length === 1 && prior.due === null && prior.after < after) {
        return { reply: deny('frozen') };
      }
      id = cmd.id;
      revision = cmd.revision + 1;
    } else if (cmd.kind === 'mandate') {
      revision = cmd.target.version + 1;
      due = after;
    } else {
      if (cmd.schedule.mode === 'date' && cmd.schedule.day <= after) return { reply: deny('date-closed') };
      due = deadline('tax', cmd.schedule, after, 0, undefined);
    }
    return { reply: { ok: true, id, revision, due, cancelled: false, pending: true } };
  }

  #decide(state: Session, author: string, request: Request): { reply: Reply; next?: Session } {
    const fail = (why: Denial) => ({ reply: deny(why) });
    const { world } = state.economy;
    const { after, command: cmd } = request;
    requireThat(after === world.day, 'Admission outside the confirmed boundary');
    const id = orderId(state, author, request.requestId);
    if (cmd.kind === 'mandate') {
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
      if (original.due !== null && original.due <= after) {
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
      const denied = order.targets.filter(t => order.denied?.includes(t.id) || !canAdmit(author, t)).map(t => t.id);
      if (denied.length) {
        if (order.grouping === 'together' || order.targets.length === 1) return fail('unavailable');
        if (denied.length === order.targets.length) {
          return { reply: { ok: false, reason: 'unavailable', denied } };
        }
        order.denied = denied;
      }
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
        const balance = plan.mode === 'when' ? visibleM(state.economy, author, plan) : undefined;
        order.due = deadline('tax', plan, after, 0, balance);
      }
    }
    const reply = {
      ok: true as const, id: order.id, revision: order.revision, due: order.due, cancelled: order.state === 'cancelled',
      ...(order.denied ? { denied: [...order.denied] } : {}),
    };
    return { reply, next: { ...state, orders: [...state.orders.filter(o => o.id !== order.id), order] } };
  }
}
