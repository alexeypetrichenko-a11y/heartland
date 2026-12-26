import { accountKey } from './ledger.ts';
import type { Cashbook, Fact, Tax, TaxContract, TaxRefusal } from './ledger.ts';
import { requireThat } from './territory.ts';
import { decimal, limit, scaled, unit } from './units.ts';

export type Mode = 'exact' | 'carry' | 'nearest';
export type Residues = [key: string, parts: number][];
interface Identity { party: string; currency: string; province: string; tax: Tax; payer: string }
export interface Adjustment extends Identity {
  // assessed and posted are decimal currency amounts. The other three
  // numbers are ten-thousandths, signed only for rounding.
  assessed: string;
  posted: string;
  before: number;
  after: number;
  rounding: number;
}
interface Group extends Identity { total: bigint }
interface Batch { party: string; currency: string; total: bigint; groups: Map<string, Group> }

export function method(contract: TaxContract) {
  const mode = contract.kind === 'campaign' ? contract.mode ?? 'exact' : 'exact';
  requireThat(mode === 'exact' || mode === 'carry' || mode === 'nearest', 'Unknown fraction method');
  return mode;
}

// A whole week is collected atomically per beneficiary and currency.
// B and C operate separately per provincial taxpayer and category. They never
// move a residue to the new controller, another payer or another currency.
export function settleTaxes(cash: Cashbook, facts: Fact[], mode: Mode, initial: Residues = []) {
  const batches = new Map<string, Batch>();
  const remaining = new Map(initial);
  const adjustments: Adjustment[] = [];
  const refusals: TaxRefusal[] = [];
  for (const f of facts) {
    const { beneficiary: party, currency, province } = f;
    const account = accountKey(party, currency);
    const batch = batches.get(account) ?? { party, currency, total: 0n, groups: new Map<string, Group>() };
    for (const t of f.taxes) {
      const value = scaled(t);
      if (value === 0n) continue;
      if (mode === 'exact') batch.total += value;
      else {
        const { payer, kind: tax } = t;
        const key = JSON.stringify([party, currency, province, tax, payer]);
        const group = batch.groups.get(key) ?? { party, currency, province, tax, payer, total: 0n };
        group.total += value;
        batch.groups.set(key, group);
      }
    }
    batches.set(account, batch);
  }
  for (const batch of batches.values()) {
    const { party, currency } = batch;
    const candidates = new Map<string, Adjustment>();
    for (const [key, { total, ...identity }] of batch.groups) {
      const before = remaining.get(key) ?? 0;
      const due = total + BigInt(before);
      const quotient = due / unit, rem = due % unit;
      const increment = mode === 'nearest' && (rem > 5000n || (rem === 5000n && quotient % 2n === 1n));
      const posted = (quotient + BigInt(increment)) * unit;
      const after = mode === 'carry' ? Number(rem) : 0;
      const rounding = mode === 'nearest' ? Number(posted - due) : 0;
      if (before || after || rounding) candidates.set(key, { ...identity, assessed: decimal(total),
        posted: decimal(posted), before, after, rounding });
      batch.total += posted;
    }
    if (cash.balance(party, currency) + batch.total > limit) {
      refusals.push({ party, currency, reason: 'numeric-limit', amount: decimal(batch.total) });
      continue; // neither the receipt nor the prior residues were consumed
    }
    cash.credit(party, currency, batch.total);
    for (const [key, change] of candidates) {
      if (change.after) remaining.set(key, change.after);
      else remaining.delete(key);
      adjustments.push(change);
    }
  }
  return { adjustments, refusals, residues: [...remaining.entries()] };
}
