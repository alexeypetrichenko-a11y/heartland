// Offline review, supplied with data kept outside the book by the caller.
// This does not certify the provenance of those data or make a save authentic.
import { isDeepStrictEqual as same } from 'node:util';
import type { Mode } from './fractions.ts';
import { reconcile } from './consolidation.ts';
import type { Economy, Production } from './fiscal.ts';
import type { Decision, Policy } from './ledger.ts';
import { scaled } from './units.ts';
import { checkRemainder } from './validation.ts';
import { parties, requireThat } from './territory.ts';
import type { Change, World } from './territory.ts';

export interface FiscalReference {
  mode?: Mode;
  world: World;
  policy: Policy[];
  days: readonly { production: readonly Production[]; changes: readonly Change[] }[];
  accepted: readonly Decision[]; // including the last close, even before its first taxable day
}

export function auditFiscal(e: Economy, ref: FiscalReference) {
  const { book, world, pending, receipts } = e;
  const report = reconcile(world, book, parties(world));
  const tail = world.day % 7 * world.provinces.length;
  requireThat(ref.world.day === 0 && ref.days.length === world.day &&
    book.taxContract.kind === 'campaign' && (book.taxContract.mode ?? 'exact') === (ref.mode ?? 'exact') &&
    same(book.taxContract.initial, ref.policy) &&
    pending.length === tail && e.inputs.length === tail, 'Reference boundary or policy mismatch');
  const sites = new Map(ref.world.provinces.map(p => [p.id, { ...p }]));
  const origins = ref.world.provinces.map(({ id, territory, administrative, economic, version }) =>
    ({ id, territory, administrative, economic, version }));
  requireThat(same(book.origins, origins) && same(world.changes, ref.days.flatMap(d => d.changes)),
    'Reference origins or control mismatch');

  const voted = receipts.flatMap(r => {
    const a = r.instruction;
    if (a.kind !== 'rate' || r.result !== 'applied') return [];
    requireThat(r.effectiveDay === r.day + 1 && r.day % 7 === 0, 'Invalid effective day');
    return [{ id: a.id, territory: a.party, tax: a.tax, basisPoints: a.basisPoints, effectiveDay: r.effectiveDay }];
  });
  requireThat(same(voted, ref.accepted) && same(voted, book.weeks.flatMap(w => w.decisions!)),
    'Reference decision mismatch');
  const policy = ref.policy.map(p => ({ territory: p.territory, rates: { ...p.rates } }));
  const rates = new Map(policy.map(p => [p.territory, p.rates]));
  let cursor = 0;
  for (let day = 1; day <= world.day; day++) {
    const input = ref.days[day - 1];
    const week = book.weeks[Math.floor((day - 1) / 7)];
    const observations = week?.facts ?? pending;
    const sources = week?.sources ?? e.inputs;
    const byId = new Map(input.production.map(p => [p.province, p]));
    requireThat(byId.size === sites.size && input.production.length === sites.size, 'Invalid reference coverage');
    for (const change of input.changes) {
      requireThat(change.day === day, 'Misdated reference change');
      if (change.kind !== 'control') continue;
      const p = sites.get(change.province)!;
      if (p.economic !== change.economic || p.administrative !== change.administrative) p.version++;
      p.economic = change.economic;
      p.administrative = change.administrative;
    }
    let i = (day - 1) % 7 * sites.size;
    for (const p of sites.values()) {
      const expected = byId.get(p.id)!;
      const f = observations[i], s = sources[i++];
      const row = rates.get(p.territory)!;
      requireThat(f.province === p.id && f.territory === p.territory && f.day === day &&
        f.id === JSON.stringify(['production', day, p.id]) && f.beneficiary === p.economic &&
        f.version === p.version && f.currency === expected.currency && f.amount === expected.valueAdded &&
        f.taxes.length === 3 && s.length === 10 && s[0] === day && s[1] === p.id && s[2] === expected.currency &&
        s[3] === expected.valueAdded, 'External observation mismatch D' + day + '/' + p.id);
      let k = 0;
      for (const tax of ['income', 'corporate', 'consumption'] as const) {
        const { base, payer } = expected.bases[tax], t = f.taxes[k];
        requireThat(t.kind === tax && t.base === base && t.payer === payer && t.basisPoints === row[tax] &&
          s[4 + 2 * k] === payer && s[5 + 2 * k] === base &&
          BigInt(base) * BigInt(row[tax]) === scaled(t),
          'External tax mismatch D' + day + '/' + p.id + '/' + tax);
        k++;
      }
    }
    while (ref.accepted[cursor]?.effectiveDay === day + 1) {
      const d = ref.accepted[cursor++];
      rates.get(d.territory)![d.tax] = d.basisPoints;
    }
  }
  requireThat(cursor === ref.accepted.length && same(e.policy, policy), 'Current policy mismatch');
  checkRemainder(e);
  return report;
}
