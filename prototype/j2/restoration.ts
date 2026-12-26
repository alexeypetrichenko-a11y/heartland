import type { CalendarDay } from '../../src/game/campaignClock.ts';
import type { Session } from './authority.ts';
import { valid } from './commands.ts';
import type { Reply, Request } from './commands.ts';
import { start } from './fiscal.ts';
import type { Economy } from './fiscal.ts';
import { openDay, requireThat, unique } from './territory.ts';

// Physical cursor at receipt, distinct from the caller's requested "after".
// Preserve only the gate observed by the live protocol, not a second clock.
export interface AdmissionTime {
  admittedAt: number;
  observedDue: number;
  gate: 'ready' | 'closed' | 'computing';
}

interface Rules {
  route(s: Session, seat: string, r: Request, time: AdmissionTime): { reply: Reply; next?: Session };
  resolveDeferred(s: Session, day: number): Session;
  finish(s: Session, accrued: Economy, day: Pick<CalendarDay, 'number' | 'weekEnd'>): Session;
}

// JSON records: object key order is irrelevant, array order and missing fields
// matter. Never compare a subset of the fields of a reply, result or receipt.
function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) ? !Array.isArray(b) || a.length !== b.length :
    Object.getPrototypeOf(a) !== Object.prototype || Object.getPrototypeOf(b) !== Object.prototype) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(k =>
    Object.hasOwn(b, k) && same(Reflect.get(a, k), Reflect.get(b, k)));
}

function checkJournal(s: Session, due: number) {
  const { origin, campaign, branch, delegates, journal, admissions } = s;
  requireThat(origin && origin.world.day === 0 && origin.world.changes.length === 0 &&
    origin.campaign === campaign && origin.branch === branch && same(origin.delegates, delegates),
    'Missing or inconsistent campaign origin');
  const seats = unique([...delegates, ...origin.world.powers.map(p => p.player)], 'initial seat');
  requireThat(origin.world.territories.every(t => seats.has(t.mandate.seat)), 'Unknown initial mandate');
  requireThat(Array.isArray(journal) && journal.length === admissions, 'Missing or extra admission');
  const requests = new Set<string>();
  let confirmed = 0, observed = 0;
  for (const [i, row] of journal.entries()) {
    const { admittedAt, observedDue, gate, author, request } = row;
    requireThat(row.sequence === i + 1 && valid(request) && seats.has(author), 'Invalid journal instruction');
    const key = JSON.stringify([author, request.requestId]);
    requireThat(!requests.has(key), 'Duplicate journal request');
    requests.add(key);
    requireThat(Number.isSafeInteger(admittedAt) && confirmed <= admittedAt && admittedAt <= s.economy.world.day &&
      Number.isSafeInteger(observedDue) && observed <= observedDue && admittedAt <= observedDue && observedDue <= due &&
      (gate === 'ready' || gate === 'closed' || (gate === 'computing' && admittedAt < observedDue)),
      'Invalid journal chronology');
    confirmed = admittedAt;
    observed = observedDue;
  }
}

function checkOrders(actual: Session, expected: Session) {
  requireThat(Array.isArray(actual.orders) && actual.orders.length === expected.orders.length,
    'Missing or extra restored order');
  for (const [i, order] of expected.orders.entries()) {
    const found = actual.orders[i];
    requireThat(found?.id === order.id, 'Order priority or identity mismatch');
    requireThat(found.after === order.after, 'Order submission mismatch');
    requireThat(found.due === order.due, 'Order deadline mismatch');
    requireThat(found.state === order.state, 'Order state mismatch');
    requireThat(same(found.outcomes, order.outcomes), 'Order outcomes mismatch');
    requireThat(same(found, order), 'Invalid restored order');
  }
}

// Called after the accounting and tax checks. Opening data, controls, dated
// requests and checked daily facts are evidence, not proof of authenticity.
// Never call the port, publish a candidate, repair the image or trust a
// reported refusal, execution, admission decision or trigger as an input.
export function verifyDetached(image: Session, due: number, rules: Rules) {
  checkJournal(image, due);
  const { world, book, receipts } = image.economy;
  const contract = book.taxContract;
  requireThat(contract.kind === 'campaign', 'Missing campaign policy');
  const initial = start(image.origin.world, book.opening, contract.initial, contract.mode);
  requireThat(same(initial.book.origins, book.origins), 'Inconsistent opening control');
  let shadow: Session = { ...image, economy: initial, orders: [], journal: [], admissions: 0 };
  let event = 0;
  for (let day = 0; day <= world.day; day++) {
    if (day > 0) {
      const boundary = { number: day, weekEnd: day % 7 === 0 };
      const from = event;
      while (world.changes[event]?.day === day) event++;
      const prior = shadow.economy;
      const next = event === from ? { ...prior.world, day }
        : openDay(prior.world, boundary, world.changes.slice(from, event));
      // Settlement needs only the validated facts of the closing week.
      // Intermediate days still sample conditions and apply control changes.
      const week = boundary.weekEnd ? book.weeks[day / 7 - 1] : undefined;
      shadow = rules.finish(shadow, { ...prior, world: next,
        pending: week?.facts ?? [], inputs: week?.sources ?? [] }, boundary);
      if (week) {
        const closed = shadow.economy.book.weeks.at(-1)!;
        requireThat(same(closed.entries, week.entries) && same(closed.decisions, week.decisions),
          'Order receipt or posting mismatch');
      }
      shadow = rules.resolveDeferred(shadow, day);
    }
    // A buffered request resolves after the day's effects, before new
    // synchronous commands at that same confirmed boundary.
    while (image.journal[shadow.admissions]?.admittedAt === day) {
      const row = image.journal[shadow.admissions];
      const { author, request, sequence, admittedAt, observedDue, gate } = row;
      const decision = rules.route(shadow, author, request, row);
      requireThat(same(decision.reply, row.reply), 'Journal acknowledgement mismatch');
      shadow = decision.next ?? shadow;
      shadow.journal.push({ author, request, sequence, admittedAt, observedDue, gate, reply: decision.reply });
      shadow.admissions++;
    }
  }
  requireThat(same(shadow.journal, image.journal), 'Journal resolution mismatch');
  requireThat(same(shadow.economy.world, world), 'Restored control or mandate mismatch');
  checkOrders(image, shadow);
  requireThat(same(shadow.economy.receipts, receipts), 'Order receipt mismatch');
}
