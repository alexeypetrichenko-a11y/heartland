import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import type { Speed } from '../../src/game/campaignClock.ts';
import { EconomicAuthority } from './authority.ts';
import type { Session } from './authority.ts';
import { order, receipt, row, witness } from './mutation-witness.ts';

type Point = keyof ReturnType<typeof witness>;
type Mutation = [point: Point, label: string, change: (s: Session) => void];

function swap<T>(list: T[], i: number, j: number) {
  [list[i], list[j]] = [list[j], list[i]];
}

const attacks: Record<string, Mutation[]> = {
  journal: [
    ['six', 'missing last pending request', s => { s.journal.pop(); }],
    ['six', 'request replay at a new sequence', s => {
      s.journal.push({ ...row(s, 'patch'), sequence: ++s.admissions });
    }],
    ['six', 'unknown author', s => { row(s, 'first').author = 'outsider'; }],
    ['six', 'missing initial evidence', s => { Reflect.deleteProperty(s, 'origin'); }],
    ['six', 'pending marked resolved', s => { row(s, 'late').resolution = row(s, 'late').reply; }],
    ['seven', 'missing deferred edit resolution', s => { delete row(s, 'patch').resolution; }],
    ['seven', 'forged original confirmation', s => { row(s, 'late').reply = row(s, 'late').resolution!; }],
    ['seven', 'admission in the future', s => { row(s, 'late').admittedAt = 8; }],
    ['seven', 'false transport gate', s => { row(s, 'late').gate = 'closed'; }],
    ['seven', 'refusal reason', s => { row(s, 'stale').reply = { ok: false, reason: 'frozen' }; }],
  ],
  orders: [
    ['six', 'remove order', s => { s.orders.pop(); }],
    ['six', 'clone order', s => { s.orders.push(order(s, 'first')); }],
    ['six', 'different author', s => { order(s, 'first').author = 'ai'; }],
    ['six', 'replace id', s => { order(s, 'first').id = order(s, 'second').id; }],
    ['six', 'completed too soon', s => { order(s, 'second').state = 'complete'; }],
    ['six', 'cancelled revived', s => { order(s, 'drop').state = 'open'; }],
    ['six', 'split indivisible transfer', s => { order(s, 'first').grouping = 'independent'; }],
    ['six', 'reverse direction', s => { order(s, 'up').targets.reverse(); }],
    ['seven', 'paid revived', s => { order(s, 'second').state = 'open'; }],
    ['seven', 'erase completed group', s => { order(s, 'excluded').state = 'cancelled'; }],
  ],
  priority: [
    ['six', 'reverse queue', s => { s.orders.reverse(); }],
    ['six', 'ignore winning revision', s => { swap(s.orders, 0, s.orders.length - 1); }],
    ['six', 'permuted journal', s => { swap(s.journal, 0, 1); }],
    ['six', 'renumber journal after swap', s => {
      swap(s.journal, 1, 2);
      s.journal.forEach((r, i) => { r.sequence = i + 1; });
    }],
    ['six', 'revision downgrade', s => { order(s, 'first').revision--; }],
    ['six', 'losing edit promoted', s => { Object.assign(row(s, 'edit').request.command, { revision: 2 }); }],
    ['six', 'backdated edit', s => { row(s, 'edit').observedDue = 0; }],
    ['seven', 'swap deferred create and edit', s => {
      const i = s.journal.indexOf(row(s, 'late'));
      swap(s.journal, i, i + 1);
      s.journal.forEach((r, j) => { r.sequence = j + 1; });
    }],
    ['fourteen', 'replace revision and result', s => {
      const o = order(s, 'first');
      o.revision = o.outcomes[0].revision = 1;
    }],
    ['fourteen', 'permute completed orders', s => { swap(s.orders, 0, 1); }],
  ],
  dates: [
    ['six', 'after beyond admission', s => { order(s, 'second').after = 7; }],
    ['six', 'non-weekly deadline', s => { order(s, 'second').due = 8; }],
    ['six', 'postpone both order and acknowledgement', s => {
      order(s, 'second').due = 14;
      Object.assign(row(s, 'second').reply, { due: 14 });
    }],
    ['six', 'missing deadline', s => { order(s, 'first').due = null; }],
    ['six', 'premature trigger', s => { order(s, 'trigger').due = 7; }],
    ['seven', 'lost trigger', s => { order(s, 'trigger').due = null; }],
    ['seven', 'fabricated trigger', s => { order(s, 'waiting').due = 14; }],
    ['seven', 'new threshold', s => { Object.assign(order(s, 'waiting').schedule, { value: 0 }); }],
    ['seven', 'moved dated order', s => { order(s, 'dated').due = 28; }],
    ['seven', 'impossible buffered cursor', s => { row(s, 'late').observedDue = 14; }],
  ],
  mandates: [
    ['six', 'delegate list changed', s => { s.delegates.push('other'); }],
    ['six', 'revocation lost', s => { s.economy.world.territories[2].mandate.seat = 'ai'; }],
    ['six', 'grant to unknown seat', s => { Object.assign(row(s, 'grant').request.command, { seat: 'other' }); }],
    ['six', 'revocation time', s => { s.economy.world.territories[2].mandate.since = 3; }],
    ['seven', 'G1 version rolled back', s => { s.economy.world.territories[2].mandate.version -= 2; }],
    ['seven', 'G1 resolution removed', s => { s.economy.world.changes.pop(); }],
    ['seven', 'revoked delegate upgraded', s => { order(s, 'local').targets[0].version = 5; }],
    ['seven', 'permanent exclusion lifted', s => { delete order(s, 'excluded').denied; }],
    ['seven', 'deferred denial erased twice', s => {
      delete order(s, 'late').denied;
      delete row(s, 'patch').resolution!.denied;
    }],
    ['seven', 'invented contested status', s => { s.economy.world.territories[0].status = 'contested'; }],
  ],
  outcomes: [
    ['seven', 'orphan receipt', s => { order(s, 'second').outcomes = []; }],
    ['seven', 'duplicate', s => { const list = order(s, 'second').outcomes; list.push(list[0]); }],
    ['seven', 'foreign', s => { order(s, 'second').outcomes = order(s, 'first').outcomes; }],
    ['seven', 'partial transfer', s => { order(s, 'second').outcomes[0].targets.pop(); }],
    ['seven', 'wrong day', s => { order(s, 'first').outcomes[0].day = 6; }],
    ['seven', 'wrong due', s => { order(s, 'local').outcomes[0].due = 14; }],
    ['seven', 'bogus lost key', s => { order(s, 'local').outcomes[0].key = 'foreign'; }],
    ['seven', 'outcome for pending condition', s => { order(s, 'waiting').outcomes = order(s, 'local').outcomes; }],
    ['fourteen', 'swapped targets', s => { order(s, 'late').outcomes.reverse(); }],
    ['fourteen', 'lost right turned into payment', s => { order(s, 'late').outcomes[0].result = 'applied'; }],
  ],
  receipts: [
    ['seven', 'missing refusal', s => { s.economy.receipts.pop(); }],
    ['seven', 'duplicate payment', s => { s.economy.receipts.push(receipt(s, 'second')); }],
    ['seven', 'change denial and outcome', s => {
      receipt(s, 'first').result = order(s, 'first').outcomes[0].result = 'numeric-limit';
    }],
    ['seven', 'orphan refusal', s => { receipt(s, 'first').instruction.id = 'foreign'; }],
    ['seven', 'moved refusal', s => { s.economy.receipts.unshift(s.economy.receipts.pop()!); }],
    ['seven', 'unpaid amount', s => { Object.assign(receipt(s, 'first').instruction, { amount: 1 }); }],
    ['seven', 'posted amount and cash', s => {
      const entry = s.economy.book.weeks[0].entries[0];
      Object.assign(receipt(s, 'second').instruction, { amount: ++entry.amount });
      s.economy.book.cash[0].amount--;
      s.economy.book.cash[2].amount++;
    }],
    ['fourteen', 'effect before decision', s => { receipt(s, 'trigger').effectiveDay = 14; }],
    ['fourteen', 'change decision policy and receipt', s => {
      const w = s.economy.book.weeks[1];
      w.decisions![0].basisPoints = s.economy.policy[1].rates.income = 10;
      Object.assign(receipt(s, 'trigger').instruction, { basisPoints: 10 });
    }],
    ['fourteen', 'refusal moved to next close', s => { receipt(s, 'first').day = 14; }],
  ],
};

// These changes describe a different but internally consistent history.
// The external witness was retained before any mutation.
const coherent: Mutation[] = [
  ['six', 'rewrite amount and winning edit', s => {
    Object.assign(order(s, 'first').action, { amount: 91 });
    Object.assign(row(s, 'edit').request.command, { action: order(s, 'first').action });
  }],
  ['six', 'remove pending edit and counter', s => { s.journal.pop(); s.admissions--; }],
  ['seven', 'rewrite debit from request through balances', s => {
    const amount = ++s.economy.book.weeks[0].entries[0].amount;
    Object.assign(receipt(s, 'second').instruction, { amount });
    Object.assign(order(s, 'second').action, { amount });
    Object.assign(row(s, 'second').request.command, { action: order(s, 'second').action });
    s.economy.book.cash[0].amount--;
    s.economy.book.cash[2].amount++;
  }],
];

export function qualifyRestoration(seed: number, speed: Speed) {
  const points = witness(seed, speed);
  const digest = createHash('sha256');
  const counts: Record<string, number> = {};
  function check(category: string, [key, label, mutate]: Mutation) {
    const point = points[key], port = point.timer(0n), status = port.status;
    const image = structuredClone(point.image);
    mutate(image);
    const before = JSON.stringify(image);
    assert.notEqual(before, JSON.stringify(point.image), label);
    let verdict = 'reference';
    if (category === 'external') {
      const accepted = new EconomicAuthority(port, image).snapshot();
      assert.deepEqual(accepted, image);
      assert.notDeepEqual(accepted.journal, point.image.journal);
    } else {
      assert.throws(() => new EconomicAuthority(port, image), (error: unknown) => {
        // An incidental TypeError or assertion is not a validation verdict.
        if (!(error instanceof Error) || error.constructor !== Error) return false;
        verdict = error.message;
        return true;
      }, [seed, speed, category, key, label].join('/'));
    }
    assert.equal(JSON.stringify(image), before);
    assert.deepEqual(port.status, status);
    counts[category] = (counts[category] ?? 0) + 1;
    digest.update(JSON.stringify([seed, speed, category, key, label, before, verdict]) + '\n');
  }
  for (const [family, cases] of Object.entries(attacks)) for (const mutation of cases) check(family, mutation);
  for (const mutation of coherent) check('external', mutation);
  return { seed, speed, intact: 3, counts, sha256: digest.digest('hex') };
}
