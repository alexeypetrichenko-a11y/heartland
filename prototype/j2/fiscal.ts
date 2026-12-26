import type { CalendarDay } from '../../src/game/campaignClock.ts';
import { identifier } from '../../src/game/orderSchedule.ts';
import { Budgets } from './budgets.ts';
import type { BudgetFailure } from './budgets.ts';
import { Cashbook, centralPair, checkFacts, checkWeek, openBook, taxes } from './ledger.ts';
import type { Allocation, Book, Commitment, Entry, Fact, Opening, Policy, Source, Tax, Transfer, Week } from './ledger.ts';
import { method, settleTaxes } from './fractions.ts';
import type { Mode } from './fractions.ts';
import { quantity } from './units.ts';
import { natural, openDay, parties, requireThat, unique } from './territory.ts';
import type { Change, World } from './territory.ts';

export type { Policy } from './ledger.ts';

export interface Production {
  province: string;
  currency: string;
  valueAdded: number;
  bases: Record<Tax, { payer: string; base: number }>;
}

export interface Rate {
  kind: 'rate';
  id: string;
  party: string;
  tax: Tax;
  basisPoints: number;
}

export type Instruction = Rate | Allocation | Commitment | Transfer |
  { kind: 'pay'; id: string; party: string; commitment: string };
export type Result = 'applied' | BudgetFailure | 'invalid-policy' | 'invalid-transfer' | 'insufficient-funds';

export interface Receipt {
  instruction: Instruction;
  day: number;
  effectiveDay: number | null;
  result: Result;
}

export interface Economy {
  world: World;
  book: Book;
  policy: Policy[];
  pending: Fact[];
  inputs: Source[];
  receipts: Receipt[];
}

export function start(world: World, opening: Opening, policy: Policy[], mode?: Mode): Economy {
  const territories = unique(policy.map(p => p.territory), 'policy');
  requireThat(world.day === 0 && territories.size === world.territories.length &&
    world.territories.every(t => territories.has(t.id)), 'Missing initial policy');
  for (const p of policy) for (const kind of taxes) {
    requireThat(natural(p.rates[kind]) <= 10000, 'Invalid initial rate');
  }
  const book = openBook(world, opening);
  book.taxContract = { kind: 'campaign', initial: structuredClone(policy), ...(mode ? { mode } : {}) };
  method(book.taxContract);
  return {
    world: structuredClone(world), book, policy: policy.map(p => ({ territory: p.territory, rates: { ...p.rates } })),
    pending: [], inputs: [], receipts: [],
  };
}

// A production observation is already value added. No inference from taxes,
// purchases, debt, transfers or the sum of national and local series.
export function accrue(previous: Economy, day: CalendarDay, data: readonly Production[], changes: readonly Change[] = []) {
  const world = openDay(previous.world, day, changes);
  const observations = new Map(data.map(row => [row.province, row]));
  requireThat(data.length === world.provinces.length && observations.size === data.length,
    'Expected one observation per province');
  const policies = new Map(previous.policy.map(p => [p.territory, p.rates]));
  const members = new Set(parties(world));
  const pending = previous.pending.slice();
  const inputs = previous.inputs.slice();
  for (const p of world.provinces) {
    const row = observations.get(p.id);
    const rates = policies.get(p.territory);
    requireThat(row && rates && identifier(row.currency), 'Missing daily input ' + p.id);
    const { income, corporate, consumption } = row.bases;
    requireThat(!Object.hasOwn(row, 'parts') && taxes.every(kind => !Object.hasOwn(row.bases[kind], 'parts')),
      'Unexpected subunits on production');
    inputs.push([day.number, p.id, row.currency, row.valueAdded, income.payer, income.base,
      corporate.payer, corporate.base, consumption.payer, consumption.base]);
    pending.push({
      id: JSON.stringify(['production', day.number, p.id]), day: day.number, province: p.id,
      territory: p.territory, beneficiary: p.economic, version: p.version,
      currency: row.currency, amount: natural(row.valueAdded),
      taxes: taxes.map(kind => {
        const { payer, base } = row.bases[kind];
        const basisPoints = rates[kind];
        requireThat(identifier(payer) && !members.has(payer), 'Invalid taxpayer ' + p.id);
        const scaled = BigInt(natural(base)) * BigInt(basisPoints);
        return { kind, payer, base, basisPoints, ...quantity(scaled) };
      }),
    });
  }
  return { ...previous, world, pending, inputs };
}

// Flat, data-only requests. The effect identity is separate from the revision.
// The trusted sandbox supplies validated instructions, never an arbitrary callback.
export function sameInstruction(a: Instruction, b: Instruction) {
  return Object.keys(a).length === Object.keys(b).length &&
    Object.entries(a).every(([k, v]) => Object.hasOwn(b, k) && Object.is(b[k as keyof Instruction], v));
}

// No day token is required to retrieve a lost acknowledgement. A conflict
// never overwrites the original success or refusal, even in a later week.
export function lookup(state: Economy, instruction: Instruction) {
  const match = state.receipts.find(r => r.instruction.id === instruction.id);
  if (!match) return { kind: 'new' } as const;
  if (!sameInstruction(match.instruction, instruction)) return { kind: 'conflict' } as const;
  return { kind: 'known', receipt: structuredClone(match) } as const;
}

export function close(accrued: Economy, instructions: readonly Instruction[]): Economy {
  const { world, book, pending } = accrued;
  const week: Week = { number: book.weeks.length + 1, closeDay: world.day,
    facts: pending, entries: [], sources: accrued.inputs, decisions: [] };
  checkWeek(world, week.number, week);
  const members = new Set(parties(world));
  const budgets = Budgets.from(members, book);
  const cash = new Cashbook(book.cash, members);
  const { refusals, adjustments, residues } = settleTaxes(cash, pending, method(book.taxContract), book.residues);
  if (adjustments.length) week.adjustments = adjustments;
  if (refusals.length) week.taxRefusals = refusals;
  // A scenario can reuse one template for several territories. Copy each
  // schedule separately, even if an incoming snapshot preserved aliases.
  const policy = accrued.policy.map(p => ({ territory: p.territory, rates: { ...p.rates } }));
  const byTerritory = new Map(policy.map(p => [p.territory, p.rates]));
  const receipts = accrued.receipts.slice();
  const prior = new Map(receipts.map(r => [r.instruction.id, r]));

  function apply(instruction: Instruction): Result {
    if (instruction.kind === 'rate') {
      const rates = byTerritory.get(instruction.party);
      const { tax, basisPoints } = instruction;
      if (!rates || !taxes.includes(tax) || !Number.isSafeInteger(basisPoints) ||
          basisPoints < 0 || basisPoints > 10000) return 'invalid-policy';
      week.decisions!.push({ id: instruction.id, territory: instruction.party, tax,
        basisPoints, effectiveDay: world.day + 1 });
      rates[tax] = basisPoints;
      return 'applied';
    }
    if (instruction.kind === 'transfer' && (!centralPair(world, instruction.from, instruction.to) ||
        !identifier(instruction.currency) || !Number.isSafeInteger(instruction.amount) ||
        instruction.amount <= 0)) return 'invalid-transfer';
    const e: Entry | null = instruction.kind === 'pay'
      ? budgets.expense(instruction.party, instruction.id, instruction.commitment) : instruction;
    if (!e) return 'unknown-commitment';
    const failure = budgets.check(e, world.day);
    if (failure) return failure;
    if (e.kind === 'expense' || e.kind === 'transfer') {
      const denial = cash.paymentFailure(e, members);
      if (denial) return denial;
      requireThat(cash.pay(e, members), 'Payment check changed');
    }
    budgets.record(e, world.day);
    week.entries.push({ ...e }); // posting and receipt must survive separate review
    return 'applied';
  }

  for (const instruction of structuredClone(instructions)) {
    requireThat(identifier(instruction.id), 'Missing request identity');
    requireThat(!Object.hasOwn(instruction, 'parts'), 'Unexpected subunits on instruction');
    const known = prior.get(instruction.id);
    if (known) {
      requireThat(sameInstruction(known.instruction, instruction), 'Request conflict ' + instruction.id);
      continue;
    }
    const result = apply(instruction);
    const receipt: Receipt = {
      instruction, day: world.day, result,
      effectiveDay: result === 'applied' ? world.day + Number(instruction.kind === 'rate') : null,
    };
    prior.set(instruction.id, receipt);
    receipts.push(receipt);
  }
  return {
    world, pending: [], inputs: [], policy, receipts,
    book: { ...book, ...(residues.length || book.residues ? { residues } : {}), weeks: [...book.weeks, week], cash: cash.balances() },
  };
}

export function economicDay(previous: Economy, day: CalendarDay, data: readonly Production[],
                            instructions: readonly Instruction[] = [], changes: readonly Change[] = []): Economy {
  requireThat(day.weekEnd || !instructions.length, 'Economic instructions require a weekly boundary');
  // Direct callers can pass an edited partial week between two days.
  checkFacts(previous.world, previous.pending, previous.book.weeks.length * 7, previous.world.day);
  const candidate = accrue(previous, day, data, changes);
  const contract = previous.book.taxContract;
  const legacy = contract.kind === 'campaign' && contract.strictBatch === true;
  if (legacy) requireThat(!candidate.pending.slice(previous.pending.length)
    .some(f => f.taxes.some(t => t.parts)), 'Fractional test amount in strict batch');
  if (!day.weekEnd) return candidate;
  const result = close(candidate, instructions);
  // Preserve the original low-level, strict batch witness. It has no frozen
  // command queue. EconomicAuthority uses close() and keeps business refusals.
  for (const r of result.receipts.slice(previous.receipts.length)) {
    if (legacy && r.instruction.kind === 'transfer' && r.result === 'numeric-limit') {
      throw new Error('Transfer exceeds exact integer range');
    }
  }
  return result;
}
