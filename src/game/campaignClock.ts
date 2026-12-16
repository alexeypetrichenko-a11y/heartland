// J1-A. Monotonic time is supplied by the caller. No timers, engine or persistence.
export type Speed = 1 | 2 | 3 | 4 | 5;
export type Limit =
  | { kind: 'active'; nanoseconds: bigint }
  | { kind: 'simulated'; days: number };

export interface ClockOptions {
  firstDay: string; // ISO civil date of D1
  weekPhase?: number; // days already elapsed in the first week at D0 (0..6)
  speed: Speed;
  limit?: Limit;
}

export interface CalendarDay {
  readonly number: number;
  readonly date: string;
  readonly weekEnd: boolean;
  readonly monthEnd: boolean;
}

type PauseSource = 'direct' | 'adopted';
type Phase = 'running' | 'paused' | 'interrupted' | 'interrupted-finalization' | 'finalizing' | 'finished';
type Verdict = Readonly<{ reason: Limit['kind']; day: number }>;

interface Timing {
  nowNs: bigint;
  activeNs: bigint;
  earned: bigint;
  confirmed: number;
  speed: Speed;
  slowUntilNs: bigint | null;
  phase: Phase;
  pauseSource: PauseSource | null;
  verdict: Verdict | null;
}

// A contract unit is divided into 1,000,000 parts. Never round an input interval.
export const DAY = 8_000_000_000n;
const BALLOT_NS = 20_000_000_000n;
const RATES = [0n, 1n, 2n, 4n, 8n, 16n] as const;
const CIVIL_DAY_MS = 86_400_000;

function rate(speed: Speed): bigint {
  if (!Number.isInteger(speed) || speed < 1 || speed > 5) throw new RangeError('Invalid speed');
  return RATES[speed];
}

function ceilDiv(amount: bigint, by: bigint) {
  return (amount + by - 1n) / by;
}

function checkInstant(ns: bigint) {
  if (typeof ns !== 'bigint' || ns < 0n) throw new RangeError('Expected nonnegative nanoseconds');
}

// UTC only encodes Gregorian dates. The local zone and daylight saving never enter the clock.
function calendar(firstDay: string, weekPhase: number) {
  const origin = Date.parse(firstDay + 'T00:00:00.000Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(firstDay) || !Number.isFinite(origin) ||
      new Date(origin).toISOString().slice(0, 10) !== firstDay || firstDay < '0001-01-01') {
    throw new RangeError('Invalid first day');
  }
  if (!Number.isInteger(weekPhase) || weekPhase < 0 || weekPhase > 6) {
    throw new RangeError('Invalid week phase');
  }
  const last = 1 + (Date.UTC(9999, 11, 31) - origin) / CIVIL_DAY_MS;
  const date = (n: number) => new Date(origin + (n - 1) * CIVIL_DAY_MS);
  function day(n: number): CalendarDay {
    return Object.freeze({
      number: n,
      date: date(n).toISOString().slice(0, 10),
      weekEnd: (weekPhase + n) % 7 === 0,
      monthEnd: date(n + 1).getUTCDate() === 1,
    });
  }
  return { last, day };
}

export class CampaignClock {
  readonly #options: ClockOptions;
  readonly #calendar: ReturnType<typeof calendar>;
  #time: Timing;
  #pending: CalendarDay | null = null;

  constructor(options: ClockOptions, nowNs = 0n) {
    checkInstant(nowNs);
    rate(options.speed);
    this.#calendar = calendar(options.firstDay, options.weekPhase ?? 0);
    const limit = options.limit;
    if (limit?.kind === 'active') {
      checkInstant(limit.nanoseconds);
      if (limit.nanoseconds === 0n) throw new RangeError('Empty active limit');
    } else if (limit !== undefined && (limit.kind !== 'simulated' ||
        !Number.isSafeInteger(limit.days) || limit.days < 1 || limit.days > this.#calendar.last)) {
      throw new RangeError('Invalid simulated limit');
    }
    this.#options = { ...options, limit: limit && { ...limit } };
    this.#time = {
      nowNs, activeNs: 0n, earned: 0n, confirmed: 0, speed: options.speed,
      slowUntilNs: null, phase: 'running', pauseSource: null, verdict: null,
    };
  }

  // Next day boundary if no further command arrives. A late day is already due.
  #nextDueInNs(): bigint | null {
    const t = this.#time;
    const missing = BigInt(t.confirmed + 1) * DAY - t.earned;
    if (missing <= 0n) return 0n;
    if (t.phase !== 'running' || t.confirmed === this.#calendar.last) return null;
    const slow = t.slowUntilNs === null ? 0n : t.slowUntilNs - t.nowNs;
    const delay = missing <= slow ? missing : slow + ceilDiv(missing - slow, rate(t.speed));
    const limit = this.#options.limit;
    return limit?.kind === 'active' && t.activeNs + delay > limit.nanoseconds ? null : delay;
  }

  get status() {
    const t = this.#time;
    const due = Number(t.earned / DAY);
    const next = t.phase === 'finished' || t.confirmed === this.#calendar.last
      ? null : this.#calendar.day(t.confirmed + 1);
    return {
      phase: t.phase,
      activeNs: t.activeNs,
      selectedSpeed: t.speed,
      effectiveSpeed: t.phase !== 'running' ? null : t.slowUntilNs === null ? t.speed : 1,
      slowdownRemainingNs: t.slowUntilNs === null ? 0n : t.slowUntilNs - t.nowNs,
      confirmed: t.confirmed,
      date: this.#calendar.day(t.confirmed).date,
      next,
      nextDueInNs: this.#nextDueInNs(),
      due,
      backlog: due - t.confirmed,
      fraction: t.earned % DAY,
      computing: this.#pending !== null,
      verdict: t.verdict,
    };
  }

  // A tick can span a ballot timeout. Split there and cap each segment separately.
  advanceTo(nowNs: bigint) {
    checkInstant(nowNs);
    const t = { ...this.#time };
    if (nowNs < t.nowNs) throw new RangeError('Clock moved backwards');
    const limit = this.#options.limit;
    while (t.phase === 'running' && t.nowNs < nowNs) {
      const stop = t.slowUntilNs !== null && t.slowUntilNs < nowNs ? t.slowUntilNs : nowNs;
      const speed = t.slowUntilNs === null ? rate(t.speed) : 1n;
      const remaining = limit?.kind === 'active' ? limit.nanoseconds - t.activeNs
        : limit?.kind === 'simulated' ? ceilDiv(BigInt(limit.days) * DAY - t.earned, speed)
        : null;
      const capped = remaining !== null && remaining <= stop - t.nowNs;
      const elapsed = capped ? remaining : stop - t.nowNs;
      t.activeNs += elapsed;
      t.nowNs += elapsed;
      // The final simulated boundary may fall between two input nanoseconds.
      t.earned = capped && limit?.kind === 'simulated'
        ? BigInt(limit.days) * DAY : t.earned + elapsed * speed;
      if (t.earned / DAY > BigInt(this.#calendar.last)) throw new RangeError('Civil date overflow');
      if (capped) {
        t.slowUntilNs = null;
        t.phase = 'finalizing';
      } else if (t.nowNs === t.slowUntilNs) {
        t.slowUntilNs = null; // refusal at exactly 20 seconds
      }
    }
    t.nowNs = nowNs;
    this.#time = t;
    this.#finishIfReady();
  }

  setSpeed(nowNs: bigint, seat: 'host' | 'guest', speed: Speed): boolean {
    rate(speed);
    this.advanceTo(nowNs);
    const t = this.#time;
    if (seat !== 'host' || t.slowUntilNs !== null || t.pauseSource === 'adopted' ||
        (t.phase !== 'running' && t.phase !== 'paused')) return false;
    t.speed = speed;
    return true;
  }

  // Synthetic timing signals only. The caller supplies adoption, never individual votes.
  startSlowdown(nowNs: bigint): boolean {
    this.advanceTo(nowNs);
    const t = this.#time;
    if (t.phase !== 'running' || t.slowUntilNs !== null) return false;
    t.slowUntilNs = nowNs + BALLOT_NS;
    return true;
  }

  pause(nowNs: bigint, source: PauseSource): boolean {
    this.advanceTo(nowNs);
    const t = this.#time;
    if (t.phase !== 'running' || (source === 'adopted') !== (t.slowUntilNs !== null)) return false;
    // AST-01. Freeze immediately, even while the outstanding day is being computed.
    t.phase = 'paused';
    // C5. Keep the return speed protected across interruptions and checkpoints.
    t.pauseSource = source;
    t.slowUntilNs = null;
    return true;
  }

  resume(nowNs: bigint): boolean {
    this.advanceTo(nowNs);
    const t = this.#time;
    if (this.#pending || (t.phase !== 'paused' && t.phase !== 'interrupted')) return false;
    t.phase = 'running';
    t.pauseSource = null;
    return true;
  }

  interrupt(nowNs: bigint) {
    this.advanceTo(nowNs);
    this.#pending = null;
    const t = this.#time;
    t.slowUntilNs = null;
    if (t.phase === 'finalizing') t.phase = 'interrupted-finalization';
    if (t.phase === 'running' || t.phase === 'paused') t.phase = 'interrupted';
  }

  // In-memory witness. A restart can use another monotonic origin. Provisional work
  // is never restored, and a reached cap stays locked even across an interruption.
  checkpoint() {
    const saved = { ...this.#time };
    const options = this.#options;
    return (nowNs: bigint) => {
      const restored = new CampaignClock(options, nowNs);
      const phase = saved.phase === 'finished' ? 'finished'
        : saved.phase === 'finalizing' || saved.phase === 'interrupted-finalization' ? 'finalizing'
        : 'paused';
      restored.#time = { ...saved, nowNs, slowUntilNs: null, phase };
      return restored;
    };
  }

  beginDay(): CalendarDay | null {
    const t = this.#time;
    if (this.#pending || (t.phase !== 'running' && t.phase !== 'finalizing') ||
        BigInt(t.confirmed + 1) * DAY > t.earned) return null;
    this.#pending = this.#calendar.day(t.confirmed + 1);
    return this.#pending;
  }

  // Only this exact attempt can publish its date and both markers, or neither.
  settle(day: CalendarDay, result: 'confirm' | 'abort'): boolean {
    if (day !== this.#pending || !this.#pending) return false;
    this.#pending = null;
    if (result === 'confirm') {
      this.#time.confirmed = day.number;
      this.#finishIfReady();
    }
    return true;
  }

  #finishIfReady() {
    const t = this.#time;
    const limit = this.#options.limit;
    if (limit && t.phase === 'finalizing' && BigInt(t.confirmed) === t.earned / DAY) {
      t.verdict = Object.freeze({ reason: limit.kind, day: t.confirmed });
      t.phase = 'finished';
    }
  }
}
