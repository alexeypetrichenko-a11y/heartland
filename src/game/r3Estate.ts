// R3 only. F2 is a separate U balance sheet, never a second posting of F1 or R2.
export type Party = 'P' | 'A' | 'B';
export type CurrencyChoice = 'retain' | 'new';
type Location = 'A' | 'B';
export interface Position { id: string; at: Location }
interface Asset {
  id: string;
  owner: Party;
  kind: 'fixed' | 'mobile' | 'stock';
  units: number;
  unitValueU: number;
  destination?: Location;
}
interface Contract {
  id: string;
  debtor: string;
  creditor: string;
  principal: number;
  currency: string;
  day: number;
}
export interface Estate {
  cashU: Record<Party, number>;
  claims: Contract[];
  debts: Contract[];
  assets: Asset[];
  positions: Position[];
  // The confirmed event and the one optional F4 movement survive a detached copy.
  successionReceipt?: Succession['receipt'];
  m3?: { day: number; by: Party; result: 'moved' | 'mandate-lost' };
}
interface Transfer {
  id: string;
  from: 'P';
  to: 'A';
  units: number;
  valueU: number;
}
export interface Succession {
  estate: Estate;
  receipt: {
    id: string;
    day: number;
    currencyChoice: CurrencyChoice;
    inventory: (Asset & Position)[];
    transfers: Transfer[];
    volumeU: Record<Party, number>;
    compensationU: number;
    budgetU: { receipts: number; expenditure: number; balance: number };
    borrowingU: number;
    couponsU: number;
    gdpU: number;
  };
}

function contract(id: string, debtor: string, creditor: string, principal: number): Contract {
  return { id, debtor, creditor, principal, currency: 'U', day: 0 };
}

export function opening(stockAt: Location = 'B'): Estate {
  const title = contract('bond-PA', 'P', 'A', 30);
  const assets: Asset[] = [
    { id: 'I', owner: 'P', kind: 'fixed', units: 1, unitValueU: 48 },
    { id: 'M1', owner: 'P', kind: 'mobile', units: 1, unitValueU: 4 },
    { id: 'M2', owner: 'P', kind: 'mobile', units: 1, unitValueU: 4 },
    { id: 'M3', owner: 'P', kind: 'mobile', units: 1, unitValueU: 4 },
    { id: 'E', owner: 'P', kind: 'stock', units: 10, unitValueU: 4, destination: stockAt === 'B' ? 'A' : 'B' },
    { id: 'L', owner: 'A', kind: 'fixed', units: 1, unitValueU: 50 },
  ];
  return {
    cashU: { P: 100 - 15, A: 20 + 15, B: 30 }, // Internal remittance already settled at D0.
    claims: [contract('loan-XP', 'X', 'P', 12), { ...title }],
    debts: [contract('bond-PY', 'P', 'Y', 90), title, contract('bond-AZ', 'A', 'Z', 20)],
    assets, positions: assets.map(({ id }) => ({ id, at: id === 'E' ? stockAt : 'A' })),
  };
}

// F2 has a fixed register. Cross-checking the surviving rows alone would miss
// removal of BOTH sides of the same title, or loss of an external instrument.
const reference = opening();
const parties = new Set<string>(['P', 'A', 'B']);
// F2 is a closed witness. Its roster and fixed sites come from the scenario,
// independently of both the submitted receipt and the current position file.
const f2Assets = new Map(reference.assets.map(a => [a.id, a]));
const f2Sites = new Map(reference.positions.map(p => [p.id, p.at]));

function book(rows: Contract[], side: 'claims' | 'debts') {
  const index = new Map<string, Contract>();
  for (const row of rows) {
    if (index.has(row.id)) throw new Error('Duplicate ' + side + ' ' + row.id);
    index.set(row.id, row);
  }
  for (const expected of reference[side]) {
    const row = index.get(expected.id);
    if (!row) throw new Error('Missing ' + side + ' ' + expected.id);
    reconcile(expected, row, side + '.' + expected.id);
  }
  if (index.size !== reference[side].length) throw new Error('Unknown entry in ' + side);
  return index;
}

function checkBooks(e: Estate) {
  reconcile(reference.cashU, e.cashU, 'cashU');
  const claims = book(e.claims, 'claims');
  const debts = book(e.debts, 'debts');
  for (const c of claims.values()) {
    if (parties.has(c.debtor)) reconcile(c, debts.get(c.id), 'debts.' + c.id);
  }
  for (const d of debts.values()) {
    if (parties.has(d.creditor)) reconcile(d, claims.get(d.id), 'claims.' + d.id);
  }
}

// Validate the full register even when only one side lies in the reporting perimeter.
export function balance(e: Estate, members: readonly Party[]) {
  checkBooks(e);
  const inside = new Set<string>(members);
  if (inside.size !== members.length || members.some(p => !parties.has(p))) {
    throw new Error('Invalid consolidation perimeter');
  }
  const cash = members.reduce((sum, p) => sum + e.cashU[p], 0);
  const physical = inventory(e).reduce((sum, a) => sum + (inside.has(a.owner) ? a.units * a.unitValueU : 0), 0);
  const claims = e.claims.filter(c => inside.has(c.creditor));
  const debts = e.debts.filter(d => inside.has(d.debtor));
  const total = (list: Contract[]) => list.reduce((sum, c) => sum + c.principal, 0);
  const internal = claims.filter(c => inside.has(c.debtor));
  const eliminated = total(internal);
  const financial = cash + total(claims) - eliminated;
  const assets = financial + physical;
  const debt = total(debts) - eliminated;
  return { cash, physical, financial, assets, debt, net: assets - debt, eliminated };
}

function inventory(e: Pick<Estate, 'assets' | 'positions'>) {
  const locations = new Map<string, Location>();
  for (const p of e.positions) {
    if (!p || (p.at !== 'A' && p.at !== 'B') || locations.has(p.id)) {
      throw new Error('Invalid or duplicate position ' + p?.id);
    }
    locations.set(p.id, p.at);
  }
  const seen = new Set<string>();
  const result = e.assets.map(a => {
    const registered = f2Assets.get(a.id);
    if (!registered) throw new Error('Unknown F2 asset ' + a.id);
    const at = locations.get(a.id);
    if (!at) throw new Error('Missing position ' + a.id);
    if (registered.kind === 'fixed' && at !== f2Sites.get(a.id)) {
      throw new Error('Invalid fixed position ' + a.id);
    }
    if (seen.has(a.id)) throw new Error('Duplicate asset ' + a.id);
    if (!a.id || !parties.has(a.owner) || !Number.isSafeInteger(a.units) || a.units < 1 ||
        !Number.isSafeInteger(a.unitValueU) || a.unitValueU < 1 ||
        !Number.isSafeInteger(a.units * a.unitValueU)) throw new Error('Invalid asset ' + a.id);
    seen.add(a.id);
    return { ...a, at };
  });
  if (seen.size !== locations.size) throw new Error('Unknown asset position');
  for (const id of f2Assets.keys()) {
    if (!seen.has(id)) throw new Error('Missing asset ' + id);
  }
  return result;
}

// Validate every field, including the two sides of the title, not merely the global net.
// Read data properties only. A proposal cannot supply callbacks or replace trusted values.
export function reconcile(expected: unknown, proposed: unknown, field = 'succession'): void {
  if (Object.is(expected, proposed)) return;
  if (!expected || !proposed || typeof expected !== 'object' || typeof proposed !== 'object' ||
      Array.isArray(expected) !== Array.isArray(proposed)) throw new Error('Mismatch ' + field);
  const keys = Reflect.ownKeys(expected);
  if (keys.length !== Reflect.ownKeys(proposed).length) throw new Error('Mismatch ' + field);
  for (const key of keys) {
    const actual = Object.getOwnPropertyDescriptor(proposed, key);
    if (!actual || !('value' in actual)) throw new Error('Mismatch ' + field + '.' + String(key));
    reconcile(Reflect.get(expected, key), actual.value, field + '.' + String(key));
  }
}

function receiptAt(atT: Succession['receipt']['inventory'], day: number,
  currencyChoice: CurrencyChoice): Succession['receipt'] {
  const transfers: Transfer[] = [];
  let value = 0;
  for (const asset of atT) {
    const { destination, ...terms } = f2Assets.get(asset.id)!;
    const { at, destination: route, ...observed } = asset;
    reconcile(terms, observed, 'inventory.' + asset.id);
    // G2 itself uses only ownership and physical presence at T, regardless of type or route.
    if (asset.owner !== 'P' || asset.at !== 'A') continue;
    const valueU = asset.units * asset.unitValueU;
    transfers.push({ id: asset.id, from: 'P', to: 'A', units: asset.units, valueU });
    value += valueU;
  }
  return {
    id: JSON.stringify(['R3', 'trial', 'independence', 'A', day]),
    day, currencyChoice, inventory: atT, transfers, volumeU: { P: -value, A: value, B: 0 },
    compensationU: 0, budgetU: { receipts: 0, expenditure: 0, balance: 0 },
    borrowingU: 0, couponsU: 0, gdpU: 0,
  };
}

export function succession(before: Estate, day: number, currencyChoice: CurrencyChoice): Succession {
  if (!Number.isSafeInteger(day) || day < 1 ||
      (currencyChoice !== 'retain' && currencyChoice !== 'new')) throw new Error('Invalid succession');
  checkBooks(before);
  const saved = before.successionReceipt;
  if (saved) {
    if (saved.day !== day || saved.currencyChoice !== currencyChoice) throw new Error('Succession conflict');
    // Validate the historical record against F2 before considering any later movement.
    const historical = inventory({
      assets: saved.inventory.map(({ at, ...asset }) => asset),
      positions: saved.inventory.map(({ id, at }) => ({ id, at })),
    });
    reconcile(receiptAt(historical, day, currencyChoice), saved, 'receipt');
    const current = inventory(before);
    if (current.length !== saved.inventory.length) throw new Error('Inventory mismatch');
    for (const { at, ...asset } of saved.inventory) {
      const now = current.find(a => a.id === asset.id);
      if (!now) throw new Error('Missing asset ' + asset.id);
      const owner = asset.owner === 'P' && at === 'A' ? 'A' : asset.owner;
      reconcile({ ...asset, owner, at: now.at }, now, 'assets.' + asset.id);
    }
    checkM3(before, saved);
    return { estate: structuredClone(before), receipt: structuredClone(saved) };
  }
  const receipt = receiptAt(inventory(before), day, currencyChoice);
  const estate = structuredClone(before);
  const outgoing = new Set(receipt.transfers.map(t => t.id));
  for (const asset of estate.assets) {
    if (outgoing.has(asset.id)) asset.owner = 'A';
  }
  const { volumeU } = receipt;
  for (const p of ['P', 'A', 'B'] as const) {
    const previous = balance(before, [p]);
    const next = balance(estate, [p]);
    if (next.physical - previous.physical !== volumeU[p] || next.net - previous.net !== volumeU[p]) {
      throw new Error('Unbalanced physical transfer ' + p);
    }
  }
  reconcile(balance(before, ['P', 'A', 'B']), balance(estate, ['P', 'A', 'B']), 'consolidation');
  checkM3(estate, receipt);
  estate.successionReceipt = structuredClone(receipt);
  return { estate, receipt };
}

// Only the political outcome is supplied here. No provincial simulation.
export function resolveEstate(before: Estate, decision:
  | { kind: 'contested' | 'retained' }
  | { kind: 'independent'; day: number; choice: CurrencyChoice }) {
  if (decision.kind === 'independent') return succession(before, decision.day, decision.choice);
  return { estate: structuredClone(before), receipt: null };
}

function checkM3(e: Estate, receipt: Succession['receipt']) {
  const move = e.m3;
  if (!move) return;
  const atT = receipt.inventory.find(a => a.id === 'M3')!;
  const owner = move.day < receipt.day ? atT.owner : e.assets.find(a => a.id === 'M3')!.owner;
  const allowed = owner === move.by;
  const position = e.positions.find(p => p.id === 'M3')!.at;
  if (!Number.isSafeInteger(move.day) || move.day < 1 || !parties.has(move.by) ||
      move.result !== (allowed ? 'moved' : 'mandate-lost') ||
      position !== (allowed ? 'B' : atT.at) ||
      (move.day < receipt.day && atT.at !== position)) throw new Error('Inconsistent M3 outcome');
}

// F4 only. A single scripted M3 move to B, with title checked at execution.
// The scenario returns the state after both events, regardless of their order.
export function withM3Move(before: Estate, day: number, choice: CurrencyChoice,
  due: number, by: Party): Succession {
  if (!Number.isSafeInteger(due) || due < 1 || !parties.has(by)) throw new Error('Invalid M3 order');
  const prior = before.m3;
  if (prior) {
    if (prior.day !== due || prior.by !== by) throw new Error('M3 conflict');
    return succession(before, day, choice);
  }
  function move(e: Estate) {
    const m3 = inventory(e).find(a => a.id === 'M3')!;
    const allowed = m3.owner === by;
    if (allowed) e.positions.find(p => p.id === m3.id)!.at = 'B';
    e.m3 = { day: due, by, result: allowed ? 'moved' : 'mandate-lost' };
  }
  if (due < day) {
    if (before.successionReceipt) throw new Error('M3 date closed');
    const copy = structuredClone(before);
    move(copy);
    return succession(copy, day, choice);
  }
  const result = succession(before, day, choice);
  move(result.estate);
  checkM3(result.estate, result.receipt);
  return result;
}
