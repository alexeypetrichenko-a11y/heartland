// Entirely synthetic data. Coefficients and quantities here are test inputs.
import type { Mode } from './fractions.ts';
import { start } from './fiscal.ts';
import type { Policy, Production } from './fiscal.ts';
import type { Cash, Tax } from './ledger.ts';
import { synthetic } from './territory.ts';
import type { World } from './territory.ts';

export const zero = { income: 0, corporate: 0, consumption: 0 };

export function fixture(world = synthetic(), rates: Record<string, Record<Tax, number>> = {}, cash: Cash[] = [
  { party: 'P', currency: 'U', amount: 100 },
  { party: 'A', currency: 'U', amount: 20 },
  { party: 'B', currency: 'U', amount: 30 },
], mode?: Mode) {
  const policy: Policy[] = world.territories.map(t => ({
    territory: t.id, rates: { ...(Object.hasOwn(rates, t.id) ? rates[t.id] : zero) },
  }));
  const e = start(world, { cash, physical: [], instruments: [] }, policy, mode);
  // Only for the original all-or-nothing economicDay fixture. New direct
  // clients use start() or specify a mode. The authority always settles.
  if (!mode && e.book.taxContract.kind === 'campaign') e.book.taxContract.strictBatch = true;
  return e;
}

export function production(world: World, valueAdded = 0, income = 0, corporate = 0, consumption = 0): Production[] {
  return world.provinces.map(p => ({
    province: p.id, currency: 'U', valueAdded,
    bases: {
      income: { payer: 'households/' + p.id, base: income },
      corporate: { payer: 'firms/' + p.id, base: corporate },
      consumption: { payer: 'consumers/' + p.id, base: consumption },
    },
  }));
}
