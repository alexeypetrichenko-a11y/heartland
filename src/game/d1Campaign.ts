// J1-D1. Closed S1/S2 fixture. Never opens a real save slot or a production engine.
import { DAY } from './campaignClock.ts';
import type { Speed } from './campaignClock.ts';
import { OrderAuthority } from './orderAuthority.ts';
import { digest, publish, unpack } from './d1Storage.ts';
import type { BranchStore } from './d1Storage.ts';

export interface Identity { campaign: string; branch: string }
type Channel = 'manual' | 'automatic';
// Existing manual forks have no channel marker.
interface Origin { branch: string; after: number; automatic?: true }
interface Fact { day: number; date: string; incomeU: number }
interface Close { id: string; day: number; week: number; revenueU: number }
type Kind = 'start' | 'fork' | 'day' | 'manual';

function key(id: Identity) {
  if (![id.campaign, id.branch].every(v => typeof v === 'string' && v.trim().length)) {
    throw new Error('D1 invalid campaign or branch');
  }
  return JSON.stringify(['D1', id.campaign, id.branch]);
}
function operation(id: Identity, kind: string, n: number) {
  return JSON.stringify([id.campaign, id.branch, kind, n]);
}
function duration(speed: Speed) { return DAY >> BigInt(speed - 1); }

// This fixture accepts only complete civil days at a fixed speed. The sole J1-B
// authority runs privately. A failed write discards it, never exposing its cursor.
class Witness {
  readonly #book: OrderAuthority;
  readonly #seat: ReturnType<OrderAuthority['connect']>;
  readonly #campaign: string;
  readonly #origins: Origin[];
  readonly #speed: Speed;
  readonly #pending: Fact[] = [];
  readonly #weeks: Close[] = [];
  #rate = 1000;
  #civilU = 0;

  constructor(campaign: string, origins: Origin[], speed: Speed) {
    this.#campaign = campaign;
    this.#origins = origins;
    this.#speed = speed;
    // The D0 admission keeps its original identity when a later manual point forks.
    this.#book = new OrderAuthority({
      campaign, branch: origins[0].branch, seats: ['P'],
      clock: { firstDay: '2028-01-01', speed },
    });
    this.#seat = this.#book.connect('P');
    const district = this.#book.grant('tax', 'district', 'P');
    const rate = this.#seat.submit({
      requestId: 'next-rate', after: 0,
      command: {
        kind: 'create', targets: [district], grouping: 'independent',
        action: { kind: 'tax', basisPoints: 2000 }, schedule: { mode: 'next' },
      },
    });
    if (!rate.ok || rate.due !== 7) throw new Error('D1 admission failed');
  }

  step(n: number) {
    const clock = this.#book.clock;
    clock.advanceTo(BigInt(n) * duration(this.#speed));
    const token = clock.beginDay();
    if (!token || token.number !== n || !this.#book.settle(token, 'confirm')) throw new Error('D1 invalid day');
    this.#pending.push({ day: n, date: token.date, incomeU: this.#rate / 100 });
    if (!token.weekEnd) return;
    if (this.#pending.length !== 7) throw new Error('D1 invalid week');
    const revenueU = this.#pending.reduce((sum, f) => sum + f.incomeU, 0);
    const origin = this.#origins.filter(o => o.after < n).at(-1)!;
    const id = operation({ campaign: this.#campaign, branch: origin.branch }, 'close', n);
    this.#weeks.push({ id, day: n, week: this.#weeks.length + 1, revenueU });
    this.#civilU += revenueU;
    this.#pending.length = 0;
    for (const order of this.#seat.orders()) {
      if (order.action.kind === 'tax' && order.outcomes.some(o => o.day === n && o.result === 'applied')) {
        this.#rate = order.action.basisPoints;
      }
    }
  }

  point() {
    const t = this.#book.clock.status;
    return {
      scenario: 'D1-fixed-2028', rules: 1, day: t.confirmed, date: t.date,
      timing: { speed: this.#speed, activeNs: t.activeNs.toString(), due: t.due, fraction: t.fraction.toString() },
      admission: this.#book.journal(), orders: this.#seat.orders(),
      openingSettledU: 37, civilU: this.#civilU, rateBps: this.#rate,
      gameWeek: this.#weeks.length + 1, economyWeek: this.#weeks.length + 1,
      weeks: structuredClone(this.#weeks), pending: structuredClone(this.#pending),
    };
  }
}

type Point = ReturnType<Witness['point']>;
interface Slot { id: string; point: Point }
interface Receipt {
  sequence: number;
  id: string;
  kind: Kind;
  day: number;
  pointHash: string;
  closeId: string | null;
}
interface Image {
  id: Identity;
  origins: Origin[];
  automatic: Slot[];
  manual: Slot[];
  recovery: Slot;
  journal: Receipt[];
}

// All references in this candidate are private. Publication serializes the whole
// catalogue, so an evicted slot cannot disappear before the new point is visible.
function append(image: Image, kind: Kind, point: Point) {
  const { day } = point;
  const closes = kind === 'day' && day % 7 === 0;
  const receipt: Receipt = {
    sequence: image.journal.length + 1, id: operation(image.id, kind, day), kind, day,
    pointHash: digest(JSON.stringify(point)), closeId: closes ? point.weeks.at(-1)!.id : null,
  };
  if (kind === 'manual') {
    image.manual.push({ id: receipt.id, point });
  } else {
    image.recovery = { id: operation(image.id, 'recovery', day), point };
    if (closes) {
      image.automatic = [...image.automatic.slice(-4), { id: operation(image.id, 'automatic', day), point }];
    }
  }
  image.journal.push(receipt);
  return receipt;
}

function initial(id: Identity, origins: Origin[], point: Point): Image {
  const image: Image = {
    id: { ...id }, origins, automatic: [], manual: [], journal: [],
    recovery: { id: operation(id, 'recovery', point.day), point },
  };
  append(image, origins.length === 1 ? 'start' : 'fork', point);
  return image;
}

// Reconstruct the complete expected catalogue in a single pass through the closed
// witness. Only the dates of manual requests are inputs, never the saved balances,
// receipts, orders or pending facts (even if their stored checksums agree).
function check(data: unknown, id: Identity): Image {
  const image = data as Image;
  if (!image || key(image.id) !== key(id) || !Array.isArray(image.origins) ||
      image.origins.at(-1)?.branch !== id.branch) throw new Error('D1 branch mismatch');
  const { origins, journal } = image;
  const p = image.recovery.point;
  const first = origins.at(-1)!.after;
  if (!Number.isSafeInteger(p.day) || p.day < first || p.day > 43 || !Array.isArray(journal) ||
      new Set(origins.map(o => o.branch)).size !== origins.length ||
      origins.some((o, i) => typeof o.branch !== 'string' || !o.branch.trim() ||
        !Number.isSafeInteger(o.after) || (i === 0 ? o.after !== 0 : o.after < origins[i - 1].after) ||
        (o.automatic !== undefined && (o.automatic !== true || !i ||
          o.after <= origins[i - 1].after || o.after % 7 !== 0)))) {
    throw new Error('D1 inconsistent branch history');
  }
  const manual = new Set(journal.filter(r => r.kind === 'manual').map(r => r.day));
  const runtime = new Witness(id.campaign, origins, p.timing.speed);
  for (let day = 1; day <= first; day++) runtime.step(day);
  const expected = initial(id, origins, runtime.point());
  if (manual.has(first)) append(expected, 'manual', expected.recovery.point);
  for (let day = first + 1; day <= p.day; day++) {
    runtime.step(day);
    const point = runtime.point();
    append(expected, 'day', point);
    if (manual.has(day)) append(expected, 'manual', point);
  }
  if (JSON.stringify(expected) !== JSON.stringify(image)) {
    throw new Error('D1 inconsistent catalogue, recovery or journal');
  }
  return image;
}

function read(store: BranchStore, id: Identity) {
  const k = key(id);
  const bytes = store.read(k);
  if (bytes === null) throw new Error('D1 missing branch');
  return { bytes, image: check(unpack(bytes, k), id) };
}

// Rebuild only the isolated witness. No publication or external side effect during replay.
function replay(image: Image, p: Point) {
  const runtime = new Witness(image.id.campaign, image.origins, p.timing.speed);
  for (let n = 1; n <= p.day; n++) runtime.step(n);
  if (JSON.stringify(runtime.point()) !== JSON.stringify(p)) throw new Error('D1 inconsistent replay');
  return runtime;
}

export class D1Campaign {
  readonly #store: BranchStore;
  readonly #id: Identity;
  #runtime: Witness | null = null;
  #next = 0n;
  #last = 0n;
  #head: string;

  private constructor(store: BranchStore, id: Identity, head: string) {
    this.#store = store;
    this.#id = { ...id };
    this.#head = head;
  }

  static #initialize(store: BranchStore, id: Identity, origins: Origin[], point: Point) {
    const image = initial(id, origins, point);
    const head = publish(store, key(id), null, image, data => check(data, id));
    return new D1Campaign(store, id, head);
  }

  static create(store: BranchStore, id: Identity, speed: Speed) {
    const origins = [{ branch: id.branch, after: 0 }];
    return this.#initialize(store, id, origins, new Witness(id.campaign, origins, speed).point());
  }

  static recover(store: BranchStore, id: Identity) {
    const { bytes, image } = read(store, id);
    replay(image, image.recovery.point);
    return new D1Campaign(store, id, bytes);
  }

  static fork(store: BranchStore, source: Identity, day: number, branch: string, channel: Channel = 'manual') {
    if (!Number.isSafeInteger(day) || (channel !== 'manual' && channel !== 'automatic')) {
      throw new Error('D1 invalid fork request');
    }
    const { image } = read(store, source);
    const id = { campaign: source.campaign, branch };
    const k = key(id);
    const origin: Origin = { branch, after: day };
    if (channel === 'automatic') origin.automatic = true;
    const origins = [...image.origins, origin];
    // The target may have advanced since a lost reply. Compare its original
    // fork receipt, even if the source automatic slot has since rotated out.
    const bytes = store.read(k);
    if (bytes !== null) {
      const existing = check(unpack(bytes, k), id);
      const receipt = existing.journal[0];
      const input = image.journal.find(r => r.day === day &&
        (channel === 'manual' ? r.kind === 'manual' : r.kind === 'day' && r.closeId !== null));
      if (receipt.kind !== 'fork' || receipt.pointHash !== input?.pointHash ||
          JSON.stringify(existing.origins) !== JSON.stringify(origins)) {
        throw new Error('D1 unexpected branch head');
      }
      return new D1Campaign(store, id, bytes);
    }
    const slot = image[channel].find(s => s.id === operation(source, channel, day));
    if (!slot) throw new Error('D1 missing ' + channel + ' point');
    return this.#initialize(store, id, origins, slot.point);
  }

  get paused() { return this.#runtime === null; }
  snapshot() { return read(this.#store, this.#id).image; }

  // The wall clock starts afresh. No offline interval is added to active time.
  resume(at: bigint) {
    if (!this.paused || at < 0n) throw new Error('D1 invalid resume');
    const { bytes, image } = read(this.#store, this.#id);
    const point = image.recovery.point;
    this.#runtime = replay(image, point);
    this.#head = bytes;
    this.#last = at;
    this.#next = at + duration(point.timing.speed);
  }

  #write(image: Image, kind: 'manual' | 'day', point: Point) {
    const receipt = append(image, kind, point);
    this.#head = publish(this.#store, key(this.#id), this.#head, image, data => check(data, this.#id));
    return receipt;
  }

  manual() {
    try {
      const image = this.snapshot();
      const p = image.recovery.point;
      const known = image.journal.find(r => r.id === operation(this.#id, 'manual', p.day));
      return known ?? this.#write(image, 'manual', p);
    } catch (error) {
      this.#runtime = null;
      throw error;
    }
  }

  // A retry is a receipt lookup even after a restart. Never reinterpret it as D(n+1).
  advance(day: number, at: bigint): Receipt | null {
    if (!Number.isSafeInteger(day) || day < 1 || day > 43) throw new Error('D1 invalid day');
    try {
      const image = this.snapshot();
      const known = image.journal.find(r => r.id === operation(this.#id, 'day', day));
      if (known) return known;
      if (day !== image.recovery.point.day + 1) throw new Error('D1 nonsequential day');
      if (!this.#runtime) return null;
      if (at < this.#last) throw new Error('D1 non-monotone instant');
      this.#last = at;
      if (at < this.#next) return null;
      this.#runtime.step(day);
      const point = this.#runtime.point();
      this.#next += duration(point.timing.speed);
      return this.#write(image, 'day', point);
    } catch (error) {
      // Includes an ambiguous acknowledgement. Only the store can report the outcome.
      this.#runtime = null;
      throw error;
    }
  }
}
