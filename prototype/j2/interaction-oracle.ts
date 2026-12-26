// The control programme is input. The oracle uses no runtime import from
// the driver, production model, clock, ledger or tax calculation.
export interface Interaction {
  seed: number;
  size: number;
  lag: number;
  after: number;
  threshold: 'next' | 'rise' | 'fall' | 'waiting';
  rate: number;
  base: number;
  full: boolean;
  handover: boolean;
  plans: ('stable' | 'exit' | 'stale' | 'renewed' | 'future' | 'later' | 'military')[];
}

// Row-major enumeration gives every pair once. Seed 1 is 2 sites of
// authority with one day of backlog, seed 532 is 20 with 28 days.
export function interaction(seed: number): Interaction {
  if (!Number.isInteger(seed) || seed < 1 || seed > 532) throw new Error('Expected seed 1..532');
  const size = 2 + Math.floor((seed - 1) / 28), lag = 1 + (seed - 1) % 28;
  const variants = ['stable', 'exit', 'stale', 'renewed', 'future', 'later', 'military'] as const;
  const plans: Interaction['plans'] = [seed % 2 ? 'exit' : 'stale', 'stable'];
  for (let i = 2; i < size; i++) plans.push(variants[(seed + i * 5 + size) % variants.length]);
  return { seed, size, lag, after: 6 + lag, plans, base: 1 + seed % 9, rate: 1500 + seed % 11 * 37,
    full: seed % 3 === 0, handover: lag % 5 < 3,
    threshold: (['next', 'rise', 'fall', 'waiting'] as const)[(lag + size) % 4] };
}

export function prediction(s: Interaction) {
  const close = s.after - s.after % 7 + 7;
  const active = s.threshold !== 'waiting';
  const unit = 10000n, max = 9007199254740991n;
  const bank = new Map<string, bigint>();
  const central = s.threshold === 'fall' || s.threshold === 'waiting' ? 49n : 50n;
  bank.set('P/M', central * unit);
  bank.set('B/M', (50n - central) * unit);
  bank.set('P/U', (s.full ? 100n : 99n) * unit);
  let taxes = 0n, committed = 0, refused = 0;
  const targets = s.plans.map((plan, i) => {
    const id = i === 0 ? 'A' : i === 1 ? 'B' : 'T' + (i + 1);
    const denied = plan === 'exit' || plan === 'stale' || plan === 'future';
    const allowed = !denied && plan !== 'later';
    const rate = allowed && active ? s.rate : 0;
    // With zero opening rates only the last seven days can be taxable.
    // Two provinces per territory. B spends 1 U on an external contract.
    const assessed = 14n * BigInt(s.base) * BigInt(rate);
    const beforeTax = i === 1 ? (s.full ? max - 1n : 30n) : 20n;
    const rejected = assessed > (max - beforeTax) * unit;
    const paid = rejected ? 0n : assessed;
    if (rejected) refused++;
    if (allowed) committed++;
    taxes += paid;
    bank.set(id + '/U', beforeTax * unit + paid);
    const finalVersion = plan === 'exit' ? 2 : plan === 'stable' || plan === 'military'
      ? (i === 1 && s.handover ? 3 : 1) : 3;
    return { id, denied, allowed, rate, finalVersion };
  });
  const opening = (100n + (s.full ? max : 30n) + 20n * BigInt(s.size - 1)) * unit;
  return { close, active, end: close + 7, bank, targets, taxes, refused, committed,
    cash: opening + taxes - unit, gdp: BigInt((close + 7) * s.size * 2 * 3) * unit };
}
