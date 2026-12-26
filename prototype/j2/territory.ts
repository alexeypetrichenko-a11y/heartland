import type { CalendarDay, CampaignClock } from '../../src/game/campaignClock.ts';
import { deadline, identifier } from '../../src/game/orderSchedule.ts';

export interface Power {
  id: string;
  player: string;
}

export interface Mandate {
  seat: string;
  version: number;
  since: number;
}

export interface Territory {
  id: string;
  power: string;
  legalOwner: string;
  status: 'constituent' | 'contested';
  mandate: Mandate;
}

export interface Province {
  id: string;
  territory: string;
  legalOwner: string;
  administrative: string;
  economic: string;
  military: string;
  version: number;
  since: number;
  militarySince: number;
  population: number;
  capacity: { quantity: number; unit: string };
}

export type Change =
  | { kind: 'control'; id: string; day: number; province: string;
      administrative: string; economic: string; military: string }
  | { kind: 'resolve'; id: string; day: number; territory: string };

export interface World {
  day: number;
  powers: Power[];
  territories: Territory[];
  provinces: Province[];
  provisional: string[];
  changes: Change[];
}

export function requireThat(ok: unknown, detail: string): asserts ok {
  if (!ok) throw new Error(detail);
}

export function natural(n: number) {
  requireThat(Number.isSafeInteger(n) && n >= 0, 'Invalid quantity ' + n);
  return n;
}

export function unique(ids: readonly string[], label: string) {
  const values = new Set(ids);
  requireThat(ids.every(identifier) && values.size === ids.length, 'Invalid or duplicate ' + label);
  return values;
}

export function parties(world: World) {
  return [...world.powers.map(p => p.id), ...world.territories.map(t => t.id), ...world.provisional];
}

export function checkAuthorities(world: World, t: Territory, administrative: string, economic: string) {
  requireThat([administrative, economic].every(a => a === t.id || a === t.power || world.provisional.includes(a)),
    'Invalid province authority in ' + t.id);
}

export function validateWorld(world: World) {
  const actors = unique(parties(world), 'actor');
  const powers = new Set(world.powers.map(p => p.id));
  const territories = new Map(world.territories.map(t => [t.id, t]));
  const parents = new Set(world.provinces.map(p => p.territory));
  unique([...actors, ...world.provinces.map(p => p.id)], 'geography');
  unique(world.changes.map(c => c.id), 'change');
  natural(world.day);
  let previous = 0;
  for (const change of world.changes) {
    requireThat(natural(change.day) > 0 && change.day >= previous && change.day <= world.day, 'Invalid change order');
    previous = change.day;
  }
  requireThat(powers.size && territories.size && world.powers.every(p => identifier(p.player)), 'Invalid power');
  for (const t of world.territories) {
    requireThat(powers.has(t.power) && actors.has(t.legalOwner) && parents.has(t.id) &&
      identifier(t.mandate.seat) && natural(t.mandate.version) > 0 && natural(t.mandate.since) <= world.day &&
      ['constituent', 'contested'].includes(t.status), 'Invalid territory ' + t.id);
  }
  for (const p of world.provinces) {
    const t = territories.get(p.territory);
    requireThat(t && actors.has(p.legalOwner) && actors.has(p.military) &&
      natural(p.since) <= world.day && natural(p.militarySince) <= world.day && natural(p.version) > 0 &&
      identifier(p.capacity.unit), 'Invalid province ' + p.id);
    checkAuthorities(world, t, p.administrative, p.economic);
    natural(p.population);
    natural(p.capacity.quantity);
  }
}

// Fixture values only. A and B have no national copy of their local population or capacity.
export function synthetic(count = 2): World {
  requireThat(natural(count) >= 1, 'Empty world');
  const territories: Territory[] = Array.from({ length: count }, (_, i) => ({
    id: i === 0 ? 'A' : i === 1 ? 'B' : 'T' + (i + 1),
    power: 'P', legalOwner: 'P', status: 'constituent', mandate: { seat: 'player', since: 0, version: 1 },
  }));
  const provinces = territories.flatMap(({ id }, index) => ['Nord', 'Sud'].map((name, half) => ({
    id: index ? id + '-' + name : name, territory: id, legalOwner: 'P',
    administrative: 'P', economic: id, military: 'P', since: 0, militarySince: 0, version: 1,
    population: (half + 1) * 1000 + index,
    capacity: { quantity: 10 + half, unit: 'pieces/week' },
  })));
  const world = {
    day: 0, powers: [{ id: 'P', player: 'player' }], territories, provinces, provisional: ['Q'], changes: [],
  };
  validateWorld(world);
  return world;
}

// A territory-wide instruction needs the whole local mandate. The other provinces
// keep their own dated titles and beneficiaries even during a partial contest.
export function underLocalMandate(p: Province, t: Territory) {
  return [p.administrative, p.economic].every(a => a === t.id || a === t.power);
}

export function localControl(world: World, t: Territory) {
  return world.provinces.every(p => p.territory !== t.id || underLocalMandate(p, t));
}

export function openDay(previous: World, day: Pick<CalendarDay, 'number' | 'weekEnd'>,
                        changes: readonly Change[] = []): World {
  requireThat(day.number === previous.day + 1 &&
    day.weekEnd === (deadline('tax', { mode: 'next' }, previous.day, 0, undefined) === day.number),
    'Unexpected J1 boundary (fixture starts with a full week)');
  const next = structuredClone(previous);
  next.day = day.number;
  for (const event of changes) {
    requireThat(event.day === day.number, 'Misdated change ' + event.id);
    if (event.kind === 'control') {
      const p = next.provinces.find(p => p.id === event.province);
      requireThat(p, 'Missing province ' + event.province);
      const t = next.territories.find(t => t.id === p.territory)!;
      checkAuthorities(next, t, event.administrative, event.economic);
      requireThat(parties(next).includes(event.military), 'Invalid province occupation ' + p.id);
      const civil = event.administrative !== p.administrative || event.economic !== p.economic;
      requireThat(civil || event.military !== p.military, 'Empty change ' + event.id);
      if (event.military !== p.military) {
        p.military = event.military;
        p.militarySince = event.day;
      }
      if (civil) {
        p.administrative = event.administrative;
        p.economic = event.economic;
        p.since = event.day;
        p.version++;
        t.status = 'contested';
        t.mandate = { ...t.mandate, since: event.day, version: t.mandate.version + 1 };
      }
    } else {
      const t = next.territories.find(t => t.id === event.territory);
      requireThat(event.kind === 'resolve' && t?.status === 'contested' && localControl(next, t),
        'Resolution requires return of civil control');
      t.status = 'constituent';
    }
    next.changes.push(structuredClone(event));
  }
  if (changes.length) validateWorld(next);
  return next;
}

// The driver owns the J1 clock. A calculation failure leaves the same day due.
// prepare must build a private candidate and never publish partial effects.
export type DayPort = Pick<CampaignClock, 'beginDay' | 'settle' | 'status'>;

export function nextDay<T>(port: DayPort, prepare: (day: CalendarDay) => T): T | null {
  const day = port.beginDay();
  if (!day) return null;
  let candidate: T;
  try {
    candidate = prepare(day);
  } catch (error) {
    port.settle(day, 'abort');
    throw error;
  }
  try {
    requireThat(port.settle(day, 'confirm'), 'Stale day token');
  } catch (error) {
    // As in J1-C R2, a lost reply is not proof of failure. With one writer
    // and a readable J1 cursor we can publish the already prepared result.
    if (port.status.confirmed === day.number) return candidate;
    port.settle(day, 'abort');
    throw error;
  }
  return candidate;
}
