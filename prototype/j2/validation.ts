import { identifier } from '../../src/game/orderSchedule.ts';
import { controlCheck, reconcile } from './consolidation.ts';
import type { Economy } from './fiscal.ts';
import { sameInstruction } from './fiscal.ts';
import { checkFacts, checkMoney, taxes } from './ledger.ts';
import { TaxTrail } from './taxTrail.ts';
import { parties, requireThat, unique } from './territory.ts';

// reconcile() checks the postings, the dated tax trail of closed weeks,
// both cash views and the opening inventory. At an import boundary we also
// have receipts, the active policy and an incomplete week. Check all three.
export function checkRemainder(e: Economy) {
  const { world, book, policy, receipts, pending, inputs } = e;
  const contract = book.taxContract;
  requireThat(contract.kind === 'campaign', 'Campaign sources required');
  const current = new Map(contract.initial.map(p => [p.territory, { ...p.rates }]));
  const ids = unique(receipts.map(r => r.instruction.id), 'receipt');
  let cursor = 0;
  for (const w of book.weeks) {
    let posted = 0, voted = 0;
    while (cursor < receipts.length && receipts[cursor].day === w.closeDay) {
      const r = receipts[cursor++], a = r.instruction;
      requireThat(!Object.hasOwn(a, 'parts') && !Object.hasOwn(r, 'parts') &&
        !Object.hasOwn(r, 'amount'), 'Unexpected receipt amount');
      if (a.kind === 'rate' || a.kind === 'pay') {
        requireThat(!Object.hasOwn(a, 'amount') && !Object.hasOwn(a, 'currency'), 'Unexpected instruction amount');
      } else {
        checkMoney(a);
        requireThat(a.amount > 0, 'Invalid receipt amount');
      }
      if (r.result !== 'applied') {
        requireThat(r.effectiveDay === null, 'Refusal with an effective date');
        continue;
      }
      requireThat(r.effectiveDay === w.closeDay + Number(a.kind === 'rate'), 'Invalid effective day');
      if (a.kind === 'rate') {
        const d = w.decisions![voted++];
        requireThat(d && a.id === d.id && a.party === d.territory && a.basisPoints === d.basisPoints &&
          a.tax === d.tax && d.effectiveDay === r.effectiveDay, 'Fiscal decision receipt mismatch');
        current.get(a.party)![a.tax] = a.basisPoints;
      } else {
        const entry = w.entries[posted++];
        requireThat(entry && (entry.kind === 'expense'
          ? a.kind === 'pay' && entry.id === a.id && entry.from === a.party && entry.commitment === a.commitment
          : sameInstruction(entry, a)), 'Posting receipt mismatch ' + a.id);
      }
    }
    requireThat(posted === w.entries.length && voted === w.decisions!.length, 'Missing posting or decision receipt');
  }
  requireThat(cursor === receipts.length, 'Receipt outside settlement');
  const active = unique(policy.map(p => p.territory), 'policy');
  requireThat(active.size === current.size && policy.every(p =>
    taxes.every(t => p.rates[t] === current.get(p.territory)?.[t])), 'Current policy mismatch');
  const after = book.weeks.length * 7;
  checkFacts(world, pending, after, world.day);
  new TaxTrail(world, { kind: 'campaign', initial: policy }).inspect(pending, inputs);
  const control = controlCheck(world, book);
  for (const [i, f] of pending.entries()) {
    requireThat(f.province === world.provinces[i % world.provinces.length].id &&
      f.day === after + 1 + Math.floor(i / world.provinces.length) &&
      identifier(f.id) && !ids.has(f.id), 'Invalid pending identity');
    control(f);
  }
}

export function validateEconomy(e: Economy) {
  const report = reconcile(e.world, e.book, parties(e.world));
  checkRemainder(e);
  return report;
}
