// Closed-form oracle for scenarios.ts ONLY. No runtime imports, no economic,
// authority, clock, ledger, tax or consolidation helpers from the prototype.
import type { Script, Intent } from './scenarios.ts';
import type { Decision } from './ledger.ts';

const denomination = 10000n;
const units = (amount: number) => BigInt(amount) * denomination;

export function orderName(seed: number, name: string, author = 'player') {
  return JSON.stringify(['bis-' + seed, 'trial', author, name]);
}
export function posting(seed: number, name: string, ids: string[], author = 'player') {
  return JSON.stringify([orderName(seed, name, author), ids]);
}

function currency() {
  return { income: 0n, corporate: 0n, consumption: 0n, gdp: 0n, expenses: 0n, transfers: 0n, internal: 0n,
    rounding: 0n, assessed: 0n };
}

export function oracle(s: Script) {
  const sums: Record<string, ReturnType<typeof currency>> = { U: currency(), M: currency() };
  const cash = new Map(s.opening.cash.map(c => [c.party + '/' + c.currency, units(c.amount)]));
  const rates = new Map(s.policy.map(p => [p.territory, { ...p.rates }]));
  const commitments = new Map<string, { amount: bigint; due: number; payee: string; paid: boolean }>();
  const beneficiaries: Record<string, string> = { Nord: 'A', Sud: 'A', 'B-Nord': 'B', 'B-Sud': 'B' };
  const residuals = new Map<string, bigint>();
  const decisions: Decision[] = [];
  const outcomes: { name: string; day: number; result: string }[] = [];
  let authorized = 0n, committed = 0n, spent = 0n;
  const balance = (key: string) => cash.get(key) ?? 0n;
  const credit = (key: string, value: bigint) => { if (value) cash.set(key, balance(key) + value); };
  let conditionDay: number | null = null;

  function apply(op: Intent, ids: string[], day: number) {
    const a = op.action;
    // The scenario explicitly schedules three invalidations: handover,
    // revocation and civil transfer with return. Each invalidates the old A title.
    if (ids[0] === 'A' && ['prior', 'delegated', 'control-loss'].includes(op.id)) return 'mandate-lost';
    if (a.kind === 'rate') {
      rates.get(ids[0])![a.tax] = a.basisPoints;
      decisions.push({ id: posting(s.seed, op.id, ids, op.author), territory: ids[0],
        tax: a.tax, effectiveDay: day + 1, basisPoints: a.basisPoints });
    } else if (a.kind === 'transfer') {
      const [from, to] = ids.map(x => x + '/' + a.currency);
      const n = units(a.amount);
      if (balance(from) < n) return 'insufficient-funds';
      credit(from, -n);
      credit(to, n);
      sums[a.currency].transfers += n;
    } else if (a.kind === 'authorize') authorized += units(a.amount);
    else if (a.kind === 'commit') {
      const n = units(a.amount);
      if (committed + n > authorized) return 'over-budget';
      commitments.set(op.id, { due: a.due, amount: n, paid: false, payee: a.payee });
      committed += n;
    } else {
      const contract = commitments.get(a.commitment);
      if (!contract) return 'unknown-commitment';
      if (contract.paid) return 'already-paid';
      if (day < contract.due) return 'not-due';
      if (balance('B/U') < contract.amount) return 'insufficient-funds';
      credit('B/U', -contract.amount);
      if (contract.payee === 'A') {
        credit('A/U', contract.amount);
        sums.U.internal += contract.amount;
      } else sums.U.expenses += contract.amount;
      spent += contract.amount;
      contract.paid = true;
    }
    return 'applied';
  }

  for (const end of [7, 14, 21, 28]) {
    const segments = new Map<string, { amount: bigint; bank: string; tax: 'income' | 'corporate' | 'consumption';
      code: string }>();
    for (let d = end - 6; d <= end; d++) {
      const input = s.days[d - 1];
      for (const ev of input.changes) if (ev.kind === 'control') beneficiaries[ev.province] = ev.economic;
      for (const p of input.production) {
        const territory = p.province.startsWith('B-') ? 'B' : 'A';
        const party = beneficiaries[p.province], code = p.currency;
        sums[code].gdp += units(p.valueAdded);
        for (const tax of ['income', 'corporate', 'consumption'] as const) {
          const { base, payer } = p.bases[tax];
          const id = JSON.stringify([party, code, p.province, tax, payer]);
          const amount = BigInt(rates.get(territory)![tax]) * BigInt(base);
          const accrued = segments.get(id)?.amount ?? 0n;
          segments.set(id, { amount: amount + accrued, bank: party + '/' + code, tax, code });
        }
      }
    }
    for (const [id, g] of segments) {
      let paid = g.amount;
      sums[g.code].assessed += paid;
      if (s.mode === 'nearest') {
        let n = (paid + 5000n) / denomination;
        if (n * denomination - paid === 5000n && n % 2n) n--;
        paid = n * denomination;
        sums[g.code].rounding += paid - g.amount;
      }
      if (s.mode === 'carry') {
        const owed = paid + (residuals.get(id) ?? 0n);
        const part = owed % denomination;
        if (part > 0n) residuals.set(id, part);
        else residuals.delete(id);
        paid = owed - part;
      }
      credit(g.bank, paid);
      sums[g.code][g.tax] += paid;
    }
    for (const op of s.intents) {
      if (op.cancel) continue;
      const due = op.when ? conditionDay : op.dated ?? 7 * (1 + Math.floor(op.after / 7));
      if (end !== due) continue;
      const groups = op.action.kind === 'transfer' ? [op.targets] : op.targets.map(t => [t]);
      for (const ids of groups) {
        const name = posting(s.seed, op.id, ids, op.author);
        outcomes.push({ name, day: end, result: apply(op, ids, end) });
      }
    }
    // P/M changes exactly once in the script. Its post-D7 balance remains
    // valid for either logical submission day, including after a long backlog.
    if (end === 7) {
      const conditional = s.intents.find(i => i.when);
      if (conditional && (conditional.when === '>=' ? balance('P/M') >= units(50) : balance('P/M') <= units(49))) {
        conditionDay = 14;
      }
    }
  }
  const open = [...commitments].filter(([, c]) => !c.paid);
  const external = open.reduce((n, [, c]) => n + (c.payee === 'A' ? 0n : c.amount), 0n);
  return { sums, cash, residuals, rates, outcomes, decisions, conditionDay, authorized, committed, spent,
    external, open: open.map(([id]) => posting(s.seed, id, ['B'])) };
}
