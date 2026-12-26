// No engine calls. The entire script, including daily source records, is a
// pure function of an unsigned, non-zero 32-bit seed.
import type { Action } from './commands.ts';
import type { Policy, Production } from './fiscal.ts';
import type { Mode } from './fractions.ts';
import type { Opening } from './ledger.ts';
import type { Change } from './territory.ts';

export interface Intent {
  id: string;
  after: number;
  targets: string[];
  action: Action;
  author?: 'ai';
  dated?: number;
  when?: '>=' | '<=';
  cancel?: boolean;
}

export interface Script {
  seed: number;
  mode: Mode;
  opening: Opening;
  policy: Policy[];
  days: { production: Production[]; changes: Change[] }[];
  intents: Intent[];
  takeBack: number;
  after: number;
}

export function scenario(seed: number): Script {
  if (!Number.isInteger(seed) || seed <= 0 || seed > 0xffffffff) throw new Error('Invalid seed');
  let state = seed;
  function draw(n: number) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) % n;
  }
  function shuffle<T>(values: T[]) {
    for (let i = values.length - 1; i > 0; i--) {
      const j = draw(i + 1);
      [values[i], values[j]] = [values[j], values[i]];
    }
    return values;
  }
  const up = draw(2) === 0;
  const mode = (['exact', 'carry', 'nearest'] as const)[draw(3)];
  const takeBack = 2 + draw(4), after = draw(2) ? 7 : 13;
  const opening: Opening = {
    cash: [
      { party: 'P', currency: 'U', amount: 20 + draw(100) },
      { party: 'A', currency: 'U', amount: 5 + draw(30) },
      { party: 'B', currency: 'U', amount: 10 + draw(20) },
      { party: 'P', currency: 'M', amount: up ? 49 : 50 },
      { party: 'A', currency: 'M', amount: up ? 1 : 0 },
    ],
    physical: [{ owner: 'A', province: 'Nord', id: 'tool', quantity: 1 + draw(10), unit: 'pieces',
      kind: 'tool', currency: 'U', unitValue: draw(10) }],
    instruments: [
      { type: 'bond', creditor: 'A', debtor: 'P', currency: 'U', issued: 0, due: 35, amount: 1 + draw(20), id: 'ab' },
      { type: 'loan', creditor: 'outside', debtor: 'A', currency: 'M', issued: 0, due: 56, amount: 1 + draw(30), id: 'loan' },
      { type: 'loan', creditor: 'B', debtor: 'bank', currency: 'M', issued: 0, due: 70, amount: 1 + draw(30), id: 'claim' },
    ],
  };
  const policy = ['A', 'B'].map((territory, i) => ({ territory,
    rates: { income: 100 + 1000 * i + draw(800), corporate: draw(1500), consumption: draw(2500) },
  }));
  const exit = 8 + draw(2), back = 11 + draw(2);
  const controlled = draw(2) ? 'Nord' : 'Sud';
  const days: Script['days'] = [];
  for (let d = 1; d <= 28; d++) {
    const changes: Change[] = [];
    if (d === exit || d === back) changes.push({
      day: d, id: 'control/' + d, kind: 'control', province: controlled, military: 'P',
      economic: d === exit ? 'Q' : 'A', administrative: d === exit ? 'Q' : 'P',
    });
    if (d === 13) changes.push({ day: d, id: 'return', kind: 'resolve', territory: 'A' });
    const production = ['Nord', 'Sud', 'B-Nord', 'B-Sud'].map((province, i) => ({
      province, currency: i === 3 || (i === 1 && draw(3) === 0) ? 'M' : 'U',
      valueAdded: draw(400),
      bases: {
        income: { payer: 'household/' + province, base: draw(21) },
        corporate: { payer: 'firm/' + province, base: draw(15) },
        consumption: { payer: 'buyer/' + province + '/' + draw(2), base: draw(13) },
      },
    }));
    days.push({ production, changes });
  }
  const intents: Intent[] = [];
  function rate(id: string, day: number, targets: string[], bps = draw(4001)): Intent {
    return { id, after: day, targets, action: { kind: 'rate', tax: 'income', basisPoints: bps } };
  }
  function transfer(id: string, day: number, from: string, to: string, amount: number, currency = 'U'): Intent {
    return { id, after: day, targets: [from, to], action: { kind: 'transfer', currency, amount } };
  }
  const line = { ministry: 'health', currency: 'U' } as const;
  const amount = 40 + draw(140);
  const budget = (id: string, at: number, action: Action): Intent => ({ id, after: at, targets: ['B'], action });
  const promise = (id: string, due: number, payee: string) => budget(id, 0,
    { kind: 'commit', ...line, amount: 20 + draw(101), due, payee });
  const pay = (id: string, day: number, commitment: string) => budget(id, day, { kind: 'pay', commitment });
  intents.push(rate('prior', 0, ['A', 'B']), budget('grant', 0, { kind: 'authorize', ...line, amount }),
    ...shuffle([promise('clinic', 7, 'hospital'), promise('local', 14, 'A'), promise('reserve', 21, 'lab')]),
    ...shuffle([pay('first', 0, 'clinic'), pay('repeat', 0, 'clinic'), pay('early', 0, 'local'),
      transfer('budget-race', 0, 'B', 'P', 1 + draw(100))]),
    { ...rate('delegated', 0, ['A']), author: 'ai' },
    ...shuffle([rate('opposed1', 6, ['A']), rate('opposed2', 6, ['A']),
      { ...rate('control-loss', 6, ['A', 'B']), dated: 14 },
      { ...rate('cancel', 6, ['B']), cancel: true },
      transfer('out', 6, 'P', 'A', 1 + draw(125)), transfer('in', 6, 'A', 'P', 1 + draw(80)),
      transfer('threshold', 6, up ? 'A' : 'P', up ? 'P' : 'A', 1, 'M')]),
    { ...rate('conditional', after, ['B']), when: draw(2) ? '>=' : '<=' },
    ...shuffle([pay('again', after, 'clinic'), pay('internal', after, 'local'),
      pay('concurrent', after, 'local'), transfer('resupply', after, 'P', 'B', 1 + draw(120))]),
    ...shuffle([rate('new-owner', 14, ['A', 'B']), pay('later', 14, 'reserve'), pay('retry', 14, 'local'),
      transfer('reverse', 14, 'B', 'P', 1 + draw(100)), transfer('out2', 14, 'P', 'B', 1 + draw(100))]),
    rate('last', 21, ['A']), pay('last-pay', 21, 'reserve'));
  return { seed, opening, policy, mode, takeBack, after, days, intents };
}
