import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceTurn } from './advanceTurn.ts';
import { createInitialState } from './initialState.ts';
import { selectCountry } from './selectCountry.ts';
import { validateSavedGame } from './saveValidation.ts';
import { collectiveReasons, startStrategicLand, STRATEGIC_LAND_V2 } from './strategicLand.ts';
import type { GameState } from './models.ts';
import { applyRecovery, planRecovery, recoveryState, settleRecoveryWeek, startRecoveryFixture } from './recovery/adapter.ts';
import type { RecoveryOrders } from './recovery/adapter.ts';
import { restoreRecoveryFixture, saveRecoveryFixture } from './recovery/checkpoint.ts';
import { equipmentCredits, equipmentPosition, landAmounts, procurement, receive } from './recovery/equipment.ts';
import { LAND_GOODS, MICRO, QUANTITY, scale } from './recovery/rules.ts';
import type { OpeningResources, RecoveryPlan, RecoverySummary, ReplacementReceipt, WeeklyResources } from './recovery/types.ts';

const goods = [['small_arms', 6], ['munitions', 12], ['military_vehicles', 15], ['military_aircraft', 14],
  ['naval_vessels', 10], ['fuel', 23], ['food', 20]] as const;
const mix = goods.map(([goodId, percent], i) => ({ goodId, share: percent / 100, sector: i < 5 ? 'military_industry' : 'civilian' }));
const prices = Object.fromEntries(goods.map(([g]) => [g, 1]));

function fixture(strengths = [20_000, 20_000, 20_000], population = 1_000_000) {
  const base = selectCountry(createInitialState(), 'alden');
  const first = base.divisions[0];
  base.divisions = [...strengths.map((manpower, i) => ({ ...first, id: 'a' + i, manpower })), ...base.divisions.slice(1)];
  base.divisions.slice(strengths.length).forEach(d => { d.manpower = 25_000; });
  const land = startStrategicLand(base, STRATEGIC_LAND_V2);
  const resources: OpeningResources[] = base.countries.map(({ id }) => ({
    openingDeflator: 1, militaryPayShare: 0.35, countryId: id, militaryMix: mix, buyPrices: prices, annualMilitaryBudget: 33 * 25_000 * base.divisions.filter(d => d.ownerId === id).length,
    provinces: base.regions.filter(r => r.ownerId === id).map((r, i) => ({ regionId: r.id, zoneId: r.id, populationPE: population * (i ? 0.75 : 0.25) })),
  }));
  return startRecoveryFixture(land, resources);
}
const country = (game: GameState, id = 'alden') => recoveryState(game).countries[id];
function resources(game: GameState): Record<string, WeeklyResources> {
  return Object.fromEntries(Object.entries(recoveryState(game).countries).map(([id, c]) => [id, {
    week: game.week, fundedShareLastWeek: c.lastFundedShare, priceIndex: 1, buyPrices: { ...prices }, atWar: false, marketAccess: true,
  }]));
}

/** Simulate only the typed settlement answer. These tests have no economy adapter or clearing model. */
function summary(plan: RecoveryPlan, share = 1, fill: (g: string) => number = () => 1): RecoverySummary & { replacementReceipts: ReplacementReceipt[] } {
  const receipts: ReplacementReceipt[] = [];
  for (const [id, p] of Object.entries(plan.countries)) {
    if (!p.lines.length) continue;
    receipts.push({ countryId: id, week: plan.week, requestId: id + ':' + plan.week, fundedShare: share,
      lines: p.lines.map(({ goodId, quantity, maxUnitPrice }) => {
        const funded = quantity * share, delivered = funded * fill(goodId);
        return { goodId, ordered: quantity, funded, rejected: 0, delivered, paid: delivered, maxUnitPrice };
      }),
      personnelCost: p.personnelCost ? { planned: p.personnelCost, paid: p.personnelCost * share, pay: p.personnelCost * share * 0.35, goods: p.personnelCost * share * 0.65 } : null,
    });
  }
  return { week: plan.week, fundedShare: Object.fromEntries(Object.keys(plan.countries).map(id => [id, share])), replacementReceipts: receipts };
}
function turn(game: GameState, choices: RecoveryOrders = {}, share = 1, fill?: (g: string) => number) {
  const plan = planRecovery(game, resources(game), choices);
  return settleRecoveryWeek(applyRecovery(advanceTurn(game), plan), summary(plan, share, fill));
}
const allHold = { a0: 'Hold', a1: 'Hold', a2: 'Hold' } as const;

test('opening credits, versioned reference basket, Increased premium and national limits', () => {
  const game = fixture(), c = country(game), b = c.basis;
  assert.equal(b.establishment, 75_000);
  assert.equal(b.equipmentWeight, 570_000);
  assert.deepEqual(b.setQty, { military_vehicles: 8_550_000_000, munitions: 6_840_000_000, small_arms: 3_420_000_000 });
  assert.equal(c.depot, 1500);
  assert.equal(equipmentCredits(c), 1500);
  assert.deepEqual(c.owed, landAmounts(() => 0));
  const peace = planRecovery(game, resources(game)).countries.alden;
  assert.equal(peace.intake, 187);
  const inc = planRecovery(game, resources(game), { policy: 'Increased' }).countries.alden;
  assert.equal(inc.intake, 375);
  assert.equal(peace.freshSupport, 187 * 33 * 430_000);
  assert.equal(inc.freshSupport, 375 * 33 * 930_000);
  assert.deepEqual(inc.lines.map(l => l.goodId), ['food', 'fuel', ...LAND_GOODS]);
  assert.ok(inc.lines.every(l => l.maxUnitPrice === (l.goodId === 'food' || l.goodId === 'fuel' ? null : 4)));
  assert.equal(scale(1.000001, MICRO), 1_000_001);
  assert.equal(scale(1.0000019, MICRO), 1_000_001);
  assert.equal(scale(0.00000000199, QUANTITY), 1);
  assert.equal(scale(9_000_000, QUANTITY), 9_000_000_000_000_000);
  assert.throws(() => scale(9_007_200, QUANTITY), /safe integer/);
  assert.equal(planRecovery(game, resources(game), { policy: 'Hold' }).countries.alden.intake, 0);
  const quiet = planRecovery(game, resources(game), { policy: 'Hold' });
  assert.equal(summary(quiet).replacementReceipts.length, 0);
  assert.equal(country(settleRecoveryWeek(applyRecovery(advanceTurn(game), quiet),
    { week: 1, fundedShare: { alden: 1, belora: 1, cyrin: 1 } })).lastReceiptWeek, 1);
});

test('12-week graduation, funding corrections, pool conservation and occupied national labour', () => {
  const opening = fixture(undefined, 20_000);
  let game = turn(opening, { priorities: allHold }, 0.5);
  assert.equal(country(game).pipeline[11], 93);
  assert.equal(country(game).recruited, 93);
  game.regions.find(r => r.id === 'reed-coast')!.ownerId = 'belora';
  const plan = planRecovery(game, resources(game), { policy: 'Hold' });
  assert.deepEqual(plan.effects.filter(e => e.type === 'set-mobilization' && ['alden-vale', 'reed-coast'].includes(e.zoneId)),
    [{ type: 'set-mobilization', zoneId: 'alden-vale', personnel: 93 / MICRO }, { type: 'set-mobilization', zoneId: 'reed-coast', personnel: 0 }]);
  for (let week = 2; week <= 12; week++) game = turn(game, { policy: 'Hold' });
  assert.equal(country(game).depot, 1500);
  game = turn(game);
  assert.equal(country(game).depot, 1593);
  assert.equal(country(game).pipeline.reduce((a, b) => a + b), 0);
  assert.equal(planRecovery(game, resources(game), { policy: 'Peacetime' }).countries.alden.intake, 107);
  game = turn(game, { policy: 'Increased' }); // 400 total PE at the higher pool limit.
  assert.equal(country(game).recruited, 400);
  for (const policy of ['Hold', 'Peacetime', 'Increased'] as const) {
    assert.equal(planRecovery(game, resources(game), { policy }).countries.alden.intake, 0);
    game = turn(game, { policy });
  }
  const occupied = fixture();
  occupied.regions.filter(r => r.ownerId === 'alden').forEach(r => { r.ownerId = 'belora'; });
  assert.equal(planRecovery(occupied, resources(occupied)).countries.alden.intake, 0);
});

test('Hold preserves procurement, labour, trainees, opening stock and recurring cost on the extra reserve', () => {
  let game = fixture([25_000, 25_000, 25_000]);
  for (let w = 0; w < 10; w++) game = turn(game, { policy: 'Increased' }, 1, () => 0);
  const c = country(game), held = planRecovery(game, resources(game), { policy: 'Hold' });
  assert.equal(c.recruited, 3750);
  assert.equal(held.countries.alden.intake, 0);
  assert.equal(held.countries.alden.personnelCost, Math.round(3750 * 33 * 0.6 / 52 * MICRO) / MICRO);
  assert.ok(held.effects.some(e => e.type === 'military-personnel-cost'));
  const next = settleRecoveryWeek(applyRecovery(advanceTurn(game), held), summary(held, 1, () => 0));
  assert.deepEqual(country(next).owed, c.owed);
  assert.deepEqual(country(next).stock, c.stock);
  assert.equal(country(next).supportBacklog, c.supportBacklog);
  assert.equal(country(next).recruited, c.recruited);
  assert.equal(country(next).pipeline.reduce((a, b) => a + b), c.recruited);
});

test('physical deliveries credit the next week, limit sets by the scarcest good and keep old debt through funding cuts', () => {
  const opening = fixture();
  let game = turn(opening, {}, 1, g => g === 'military_vehicles' ? 0 : 1);
  assert.equal(country(game).issued, 1500);
  assert.equal(equipmentCredits(country(game)), 0);
  assert.equal(country(game).owed.military_vehicles, 187 * 8_550_000_000);
  // Only W1 delivered quantities drive the W2 pacing. A deferred line remains owed.
  let view = resources(game);
  view.alden.buyPrices.military_vehicles = 4.000001;
  let plan = planRecovery(game, view);
  assert.ok(!plan.countries.alden.lines.some(l => l.goodId === 'military_vehicles'));
  game = settleRecoveryWeek(applyRecovery(advanceTurn(game), plan), summary(plan, 0.5));
  assert.equal(country(game).owed.military_vehicles, (187 + 93) * 8_550_000_000);
  assert.equal(country(game).stock.military_vehicles, 0);
  view = resources(game);
  view.alden.buyPrices.military_vehicles = 4;
  plan = planRecovery(game, view);
  const c = country(game), fresh = plan.countries.alden.intake * c.basis.setQty.military_vehicles;
  assert.equal(plan.countries.alden.lines.find(l => l.goodId === 'military_vehicles')!.quantity,
    (fresh + Math.floor(c.owed.military_vehicles * 0.02)) / QUANTITY);
  const answer = summary(plan);
  const line = answer.replacementReceipts[0].lines.find(l => l.goodId === 'military_vehicles')!;
  line.delivered /= 2;
  line.rejected = line.funded - line.delivered;
  line.paid = line.delivered * 4;
  const before = applyRecovery(advanceTurn(game), plan);
  const next = settleRecoveryWeek(before, answer);
  assert.equal(country(next).issued, country(before.afterRefits).issued);
  assert.equal(country(next).stock.military_vehicles, scale(line.delivered, QUANTITY));
  const follow = planRecovery(next, resources(next), { policy: 'Hold' });
  assert.equal(follow.countries.alden.lines.find(l => l.goodId === 'military_vehicles')!.quantity,
    Math.min(country(next).owed.military_vehicles, 2 * scale(line.delivered, QUANTITY)) / QUANTITY);
  assert.equal(equipmentCredits(country(next)), Math.floor(scale(line.delivered, QUANTITY) / 8_550_000_000));
  assert.equal(saveRecoveryFixture(next, opening), JSON.stringify(next));
});

test('complete-set and personnel consumption, proportional shares, priority, cap and unissued integer remainders', () => {
  let game = fixture([5000, 20_000, 25_000]);
  let next = turn(game, { policy: 'Hold' });
  assert.deepEqual(next.divisions.slice(0, 3).map(d => d.manpower), [6200, 20_300, 25_000]);
  next = turn(game, { policy: 'Hold', priorities: { a1: 'First', a0: 'Hold' } });
  assert.deepEqual(next.divisions.slice(0, 3).map(d => d.manpower), [5000, 21_500, 25_000]);
  game = fixture([10_000, 10_000, ...Array(9).fill(25_000)]); // 5,500 opening PE.
  next = turn(game, { policy: 'Hold' });
  assert.deepEqual(next.divisions.slice(0, 2).map(d => d.manpower), [12_500, 12_500]);
  assert.equal(country(next).depot, 500);
  assert.equal(equipmentCredits(country(next)), 500);
  game = fixture([10_000, 9999, 5000]);
  next = turn(game, { priorities: { a0: 'First', a1: 'First' } });
  assert.equal(country(next).issued, 1499);
  assert.equal(country(next).depot, 1);
  assert.equal(next.divisions[2].manpower, 5000);
});

test('W deliveries first eligible W+1, even with already trained personnel waiting', () => {
  let game = fixture();
  for (let i = 0; i < 13; i++) game = turn(game, {}, 1, () => 0);
  assert.ok(country(game).depot > 0);
  assert.equal(equipmentCredits(country(game)), 0);
  const issued = country(game).issued;
  game = turn(game); // delivery week
  assert.equal(country(game).issued, issued);
  assert.ok(equipmentCredits(country(game)) > 0);
  game = turn(game, { policy: 'Hold' });
  assert.ok(country(game).issued > issued);
});

test('actual v2 engagements freeze commitments, withdrawal settles before refit, recovery week permits refit', () => {
  const opening = fixture([20_000]);
  const order = { id: 'group', week: 1, countryId: 'alden', divisionIds: ['a0'], action: { kind: 'attack', targetRegionId: 'amber-plain' } } as const;
  const attack = { ...order, divisionIds: [...order.divisionIds] };
  let plan = planRecovery(opening, resources(opening), { policy: 'Hold' });
  let land = advanceTurn(opening, [], false, [attack]);
  assert.equal(land.strategicLand!.fronts.length, 1);
  const a = applyRecovery(land, plan);
  assert.deepEqual(a.afterRefits.divisions, land.divisions);
  assert.deepEqual(a.afterRefits.strategicLand!.fronts, land.strategicLand!.fronts);
  const suspended = structuredClone(land);
  suspended.strategicLand!.fronts[0].suspended = 1;
  assert.equal(country(applyRecovery(suspended, plan).afterRefits).issued, 0);
  let game = settleRecoveryWeek(a, summary(plan));
  plan = planRecovery(game, resources(game));
  land = advanceTurn(game, [], false, [{ ...attack, week: 2, action: { kind: 'disengage' } }]);
  assert.ok(land.strategicLand!.events.some(e => e.kind === 'retreat' && e.divisionId === 'a0'));
  game = settleRecoveryWeek(applyRecovery(land, plan), summary(plan));
  const strength = game.divisions[0].manpower;
  assert.equal(strength, land.divisions[0].manpower);
  assert.ok(collectiveReasons(game, { ...attack, week: game.week }).length > 0);
  const next = turn(game);
  assert.equal(next.divisions[0].manpower, strength + 500);
  assert.deepEqual(next.strategicLand!.readiness.a0, game.strategicLand!.readiness.a0);
  assert.deepEqual(collectiveReasons(next, { ...attack, week: next.week }), []);
  assert.equal(saveRecoveryFixture(next, opening), JSON.stringify(next));
});

test('refit requires regional presence and a controlled land path home, with no refit for prisoners or isolated positions', () => {
  const opening = fixture([19_417]);
  const plan = planRecovery(opening, resources(opening));
  const land = advanceTurn(opening);
  assert.equal(country(applyRecovery(land, plan, () => false).afterRefits).issued, 0);
  const abroad = structuredClone(land);
  abroad.divisions[0].regionId = 'amber-plain';
  assert.equal(country(applyRecovery(abroad, plan).afterRefits).issued, 0); // host controls it
  abroad.regions.find(r => r.id === 'amber-plain')!.ownerId = 'alden';
  assert.equal(country(applyRecovery(abroad, plan).afterRefits).issued, 500); // captured province adjoining home
  abroad.regions.find(r => r.id === 'alden-vale')!.ownerId = 'belora';
  abroad.regions.find(r => r.id === 'cedar-basin')!.ownerId = 'alden';
  assert.equal(country(applyRecovery(abroad, plan).afterRefits).issued, 0); // friendly pocket, disconnected from home
  const surrounded = structuredClone(land);
  surrounded.regions.find(r => r.id === 'reed-coast')!.ownerId = 'belora';
  assert.equal(country(applyRecovery(surrounded, plan).afterRefits).issued, 0);
  land.strategicLand!.readiness.a0.prisoners = land.divisions[0].manpower;
  land.divisions[0].manpower = 0;
  const next = applyRecovery(land, plan).afterRefits;
  assert.equal(next.divisions[0].manpower, 0);
  assert.deepEqual(next.strategicLand!.readiness.a0, land.strategicLand!.readiness.a0);
});

test('R-37 responds to repeated sustained shortages, ignores a short shortage, and resumes only when equipped', () => {
  let game = fixture(), switches: [number, string][] = [];
  game.divisions.find(d => d.ownerId === 'belora')!.manpower = 2500;
  let previous = 'Peacetime';
  for (let week = 1; week <= 156; week++) {
    const c = country(game, 'belora');
    const waiting = Math.max(0, c.depot - equipmentCredits(c));
    const plan = planRecovery(game, resources(game));
    const level = plan.countries.belora.policy;
    if (level !== previous) {
      switches.push([week, level]);
      if (level === 'Hold') assert.ok(waiting > 500);
      else assert.ok(waiting <= 250 && c.heldWeeks >= 4);
      previous = level;
    }
    const shortage = week <= 4 || (week >= 15 && week <= 58) || (week >= 83 && week <= 124);
    game = settleRecoveryWeek(applyRecovery(advanceTurn(game), plan), summary(plan, 1, g => shortage && g === 'small_arms' ? 0 : 1));
  }
  assert.deepEqual(switches.map(([, p]) => p), ['Hold', 'Peacetime', 'Hold', 'Peacetime']);
  assert.ok(switches[0][0] > 15);
});

test('exact AI equipment thresholds, four settled Hold weeks, war, market loss, and four fully funded weeks', () => {
  let game = fixture();
  const c = country(game, 'belora');
  c.stock = landAmounts(() => 0);
  assert.equal(planRecovery(game, resources(game)).countries.belora.policy, 'Peacetime'); // exactly 100%
  c.depot++;
  assert.equal(planRecovery(game, resources(game)).countries.belora.policy, 'Hold');
  c.policy = 'Hold'; c.heldWeeks = 4; c.fundedWeeks = 4; c.depot = 251;
  assert.equal(planRecovery(game, resources(game)).countries.belora.policy, 'Hold');
  c.depot = 250;
  assert.equal(planRecovery(game, resources(game)).countries.belora.policy, 'Peacetime');
  c.heldWeeks = 3;
  assert.equal(planRecovery(game, resources(game)).countries.belora.policy, 'Hold');
  game = fixture();
  game.divisions.find(d => d.ownerId === 'belora')!.manpower = 5000;
  let view = resources(game);
  view.belora.atWar = true;
  assert.equal(planRecovery(game, view).countries.belora.policy, 'Increased');
  view.belora.marketAccess = false;
  assert.equal(planRecovery(game, view).countries.belora.policy, 'Hold');
  game = turn(game, { policy: 'Increased' }, 0.8);
  for (let w = 0; w < 4; w++) {
    const plan = planRecovery(game, resources(game));
    assert.equal(plan.countries.belora.policy, 'Hold');
    assert.equal(plan.countries.alden.policy, 'Increased'); // human retains control
    game = settleRecoveryWeek(applyRecovery(advanceTurn(game), plan), summary(plan));
  }
  assert.equal(planRecovery(game, resources(game)).countries.belora.policy, 'Peacetime');
});

test('malformed, unsolicited, duplicate, stale and missing receipts refuse the complete week', () => {
  const game = fixture(), frozen = JSON.stringify(game);
  game.divisions.find(d => d.ownerId === 'belora')!.manpower = 2000;
  const start = JSON.stringify(game);
  const plan = planRecovery(game, resources(game)), applied = applyRecovery(advanceTurn(game), plan);
  const before = JSON.stringify(applied.afterRefits);
  const invalid: ((s: ReturnType<typeof summary>) => void)[] = [
    s => { s.week++; }, s => { s.replacementReceipts.pop(); }, s => { s.replacementReceipts.push(s.replacementReceipts[0]); },
    s => { s.replacementReceipts[1].requestId = 'belora:99'; }, s => { s.replacementReceipts[0].week--; },
    s => { s.replacementReceipts[0].countryId = 'outsider'; }, s => { delete s.fundedShare.belora; },
    s => { s.fundedShare.alden = 0.4; }, s => { s.replacementReceipts[0].lines.pop(); },
    s => { s.replacementReceipts[0].lines.push(s.replacementReceipts[0].lines[0]); }, s => { s.replacementReceipts[0].lines[0].ordered++; },
    s => { s.replacementReceipts[0].lines[0].funded = 0; }, s => { s.replacementReceipts[0].lines[0].paid = NaN; },
    s => { s.replacementReceipts[0].lines[0].delivered *= 1.1; }, s => { s.replacementReceipts[0].lines[0].delivered = 0; },
    s => { s.replacementReceipts[0].lines[0].rejected = 0.01; }, s => { s.replacementReceipts[0].lines[0].maxUnitPrice = 4; },
    s => { s.replacementReceipts[0].lines[2].paid *= 5; }, s => { s.fundedShare.cyrin = Infinity; },
    s => { s.replacementReceipts[0].personnelCost = { planned: 1, paid: 1, pay: 0, goods: 1 }; },
  ];
  for (const corrupt of invalid) {
    const s = summary(plan);
    corrupt(s);
    assert.throws(() => settleRecoveryWeek(applied, s));
    assert.equal(JSON.stringify(game), start);
    assert.equal(JSON.stringify(applied.afterRefits), before);
  }
  const alternative = planRecovery(game, resources(game), { policy: 'Increased' });
  assert.throws(() => settleRecoveryWeek({ ...applied, plan: alternative }, summary(alternative)), /applied weekly plan/);
  const answer = summary(plan);
  const settled = settleRecoveryWeek(applied, answer);
  assert.throws(() => settleRecoveryWeek({ ...applied, afterRefits: settled }, answer));
  assert.throws(() => applyRecovery(advanceTurn(settled), plan));
  assert.throws(() => saveRecoveryFixture(applied.afterRefits, JSON.parse(frozen)));
  const reverse = structuredClone(answer);
  reverse.replacementReceipts.reverse().forEach(receipt => receipt.lines.reverse());
  assert.equal(JSON.stringify(settleRecoveryWeek(applied, reverse)), JSON.stringify(settled));
});

test('checkpoint replays 156 weeks deterministically and rejects corrupt ledgers and unmatched versions', () => {
  const opening = fixture();
  function run(from: GameState, end: number) {
    let game = from;
    while (game.week <= end) {
      game = turn(game, { policy: game.week % 11 < 6 ? 'Increased' : 'Peacetime' },
        game.week % 7 === 0 ? 0.733 : 1, good => good === 'munitions' ? 0.41 : 1);
      saveRecoveryFixture(game, opening);
    }
    return game;
  }
  const midway = run(opening, 52);
  const next = run(midway, 156);
  const checkpoint = saveRecoveryFixture(midway, opening);
  assert.equal(JSON.stringify(run(restoreRecoveryFixture(checkpoint, opening), 156)), JSON.stringify(next));
  assert.throws(() => validateSavedGame(midway, opening), /isolated/);
  const corruptions: ((g: GameState) => void)[] = [
    g => { country(g).stock.small_arms++; }, g => { country(g).recruited++; },
    g => { country(g).pipeline.pop(); }, g => { country(g).depot = -1; },
    g => { country(g).basis.referencePrice.munitions++; }, g => { country(g).lastDelivered.munitions = -1; },
    g => { country(g).lastReceiptWeek--; }, g => { country(g).priorities.other = 'First'; },
    g => { g.strategicLand!.rules = 'strategic-land-v1'; }, g => { delete g.strategicLand!.recovery; },
    g => { country(g).supportBacklog = 0.5; }, g => { country(g).fundedWeeks = 9; },
  ];
  for (const corrupt of corruptions) {
    const invalid = JSON.parse(checkpoint);
    corrupt(invalid);
    assert.throws(() => restoreRecoveryFixture(JSON.stringify(invalid), opening));
  }
  assert.equal(saveRecoveryFixture(midway, opening), checkpoint);
  const ordinary = selectCountry(createInitialState(), 'alden');
  for (const isolated of [ordinary, startStrategicLand(ordinary), startStrategicLand(ordinary, STRATEGIC_LAND_V2)]) {
    const json = JSON.stringify(isolated);
    assert.equal(JSON.stringify(validateSavedGame(JSON.parse(json))), json);
    assert.equal(JSON.stringify(advanceTurn(isolated)), JSON.stringify(advanceTurn(validateSavedGame(JSON.parse(json)))));
    assert.throws(() => planRecovery(isolated, {}));
  }
});

test('section 4.4 reference quantities, market prices, partial vehicle delivery, price gate, funding cut and Hold', () => {
  function workedExample(vehicles: number, vehiclePrice: number, share = 1) {
    const game = fixture([20_000]), c = country(game);
    c.basis.setQty = { small_arms: 2 * QUANTITY, munitions: 5 * QUANTITY, military_vehicles: QUANTITY };
    c.basis.referencePrice = { small_arms: 3 * MICRO, munitions: 2 * MICRO, military_vehicles: 10 * MICRO };
    c.depot = 100;
    c.stock = landAmounts(() => 0);
    const v = resources(game).alden;
    v.buyPrices = { ...v.buyPrices, small_arms: 3, munitions: 2, military_vehicles: vehiclePrice };
    const intake = 100;
    const plan = { ...procurement(c, 'Peacetime', intake, 0, v), intake, priorities: c.priorities, policy: c.policy };
    c.recruited = intake;
    c.pipeline[11] = intake;
    c.owed = landAmounts(g => intake * c.basis.setQty[g]);
    c.supportBacklog = plan.freshSupport;
    const receipt: ReplacementReceipt = { countryId: 'alden', week: 1, requestId: 'alden:1', fundedShare: share, personnelCost: null,
      lines: plan.lines.map(l => {
        const funded = l.quantity * share;
        const delivered = l.goodId === 'military_vehicles' ? vehicles : funded;
        return { goodId: l.goodId, ordered: l.quantity, maxUnitPrice: l.maxUnitPrice, funded, rejected: 0,
          delivered, paid: delivered * v.buyPrices[l.goodId] };
      }) };
    receive(c, plan, share, receipt);
    return { c, v, paid: receipt.lines.filter(l => l.maxUnitPrice !== null).reduce((n, l) => n + l.paid, 0) };
  }
  for (const [price, paid] of [[10, 2600], [20, 3600]]) {
    const full = workedExample(100, price);
    assert.deepEqual([equipmentCredits(full.c), full.paid], [100, paid]);
  }
  const { c, v, paid } = workedExample(40, 10);
  assert.equal(paid, 2000);
  assert.equal(c.owed.military_vehicles, 60 * QUANTITY);
  assert.deepEqual(equipmentPosition(c), { credits: 40, waiting: 60, nextSetBp: 6153, limitingGoods: ['military_vehicles'] });
  v.buyPrices.military_vehicles = 44;
  assert.equal(procurement(c, 'Hold', 0, 0, v).lines.some(l => l.goodId === 'military_vehicles'), false);
  v.buyPrices.military_vehicles = 38;
  const line = procurement(c, 'Hold', 0, 0, v).lines.find(l => l.goodId === 'military_vehicles')!;
  assert.deepEqual(line, { goodId: 'military_vehicles', quantity: 60, maxUnitPrice: 40 });
  const partlyFunded = workedExample(80, 10, 0.8);
  assert.equal(partlyFunded.c.recruited, 80);
  assert.equal(partlyFunded.c.pipeline[11], 80);
  assert.equal(equipmentCredits(partlyFunded.c), 80);
});

test('same-tier shares survive roster and ID permutations, and caps release capacity to the next eligible units', () => {
  const opening = fixture([1000, 24_000, 24_500, ...Array(9).fill(25_000)]);
  const reorganised = structuredClone(opening);
  reorganised.divisions.reverse();
  const c = country(reorganised);
  const rename = { a0: 'z', a1: 'y', a2: 'x' };
  for (const [from, to] of Object.entries(rename)) {
    reorganised.divisions.find(d => d.id === from)!.id = to;
    c.priorities[to] = c.priorities[from];
    delete c.priorities[from];
    reorganised.strategicLand!.readiness[to] = reorganised.strategicLand!.readiness[from];
    delete reorganised.strategicLand!.readiness[from];
  }
  const next = turn(opening), other = turn(reorganised);
  const strengths = (g: GameState, ids: string[]) => ids.map(id => g.divisions.find(d => d.id === id)!.manpower);
  assert.deepEqual(strengths(next, Object.keys(rename)), [3500, 25_000, 25_000]);
  assert.deepEqual(strengths(next, Object.keys(rename)), strengths(other, Object.values(rename)));
  assert.equal(country(other).depot, country(next).depot);
});

test('exhausted AI pool survives market Hold and recovery without new recruits', () => {
  let game = fixture(undefined, 20_000);
  game.divisions.find(d => d.ownerId === 'belora')!.manpower = 2500;
  for (let week = 1; week <= 24; week++) {
    const v = resources(game);
    v.belora.marketAccess = week <= 5 || week > 14;
    const p = planRecovery(game, v);
    if (week > 5) assert.equal(p.countries.belora.intake, 0);
    game = settleRecoveryWeek(applyRecovery(advanceTurn(game), p), summary(p));
  }
  assert.equal(country(game, 'belora').recruited, 200);
  assert.equal(country(game, 'belora').policy, 'Peacetime');
});

test('pacing rounds the outgoing probe down to whole nanounits and ignores new obligations in its base', () => {
  const opening = fixture(), c = country(opening);
  c.owed.munitions = 128;
  const p = planRecovery(opening, resources(opening), { policy: 'Increased' }).countries.alden;
  assert.equal(p.lines.find(l => l.goodId === 'munitions')!.quantity, (p.intake * c.basis.setQty.munitions + 2) / QUANTITY);
});

test('fractional funding forgives only unfulfilled new obligations and keeps physically delivered fractions', () => {
  const opening = fixture();
  const next = turn(opening, {}, 0.5);
  const c = country(next);
  assert.equal(c.pipeline[11], 93);
  assert.equal(c.recruited, 93);
  for (const g of LAND_GOODS) {
    assert.equal(c.stock[g], 93.5 * c.basis.setQty[g]);
    assert.equal(c.owed[g], 0);
    assert.equal(c.roundingSurplus[g], 0.5 * c.basis.setQty[g]);
  }
  assert.equal(equipmentCredits(c), 93);
  assert.equal(saveRecoveryFixture(next, opening), JSON.stringify(next));
});

test('labour effects balance to whole workers, correct a funding cut on the next plan and exclude occupied zones', () => {
  const opening = fixture();
  const levels = (p: RecoveryPlan) => p.effects.flatMap(e => e.type === 'set-mobilization' && ['alden-vale', 'reed-coast'].includes(e.zoneId)
    ? [Math.round(e.personnel * MICRO)] : []);
  assert.deepEqual(levels(planRecovery(opening, resources(opening))), [47, 140]);
  const next = turn(opening, {}, 0.5);
  assert.deepEqual(levels(planRecovery(next, resources(next), { policy: 'Hold' })), [23, 70]);
  next.regions.find(r => r.id === 'alden-vale')!.ownerId = 'cyrin';
  assert.deepEqual(levels(planRecovery(next, resources(next), { policy: 'Hold' })), [0, 93]);
});

test('a funded refit crosses the v2 offensive floor without modifying the nominal baseline', () => {
  const opening = fixture([6249]);
  const order = { id: 'check', countryId: 'alden', divisionIds: ['a0'], week: 1,
    action: { kind: 'attack' as const, targetRegionId: 'amber-plain' } };
  assert.ok(collectiveReasons(opening, order).some(r => r.reason.includes('disorganised')));
  const next = turn(opening, { policy: 'Hold' });
  assert.equal(next.divisions[0].manpower, 6749);
  assert.deepEqual(next.strategicLand!.readiness.a0, opening.strategicLand!.readiness.a0);
  assert.deepEqual(collectiveReasons(next, { ...order, week: 2 }), []);
});

test('D1 validates the funded cash component using the configured split and accepts clearing above plan', () => {
  const opening = fixture([25_000]);
  country(opening).basis.militaryPayShare = 0.29;
  const plan = planRecovery(opening, resources(opening), { policy: 'Increased' });
  const applied = applyRecovery(advanceTurn(opening), plan);
  for (const share of [1, 0.45, 0]) {
    const s = summary(plan, share);
    const cost = s.replacementReceipts.find(r => r.countryId === 'alden')!.personnelCost!;
    cost.pay = cost.planned * 0.29 * share;
    cost.goods = cost.planned * share;
    cost.paid = cost.pay + cost.goods;
    if (share) assert.ok(cost.paid > cost.planned * share);
    assert.doesNotThrow(() => settleRecoveryWeek(applied, s));
    cost.goods += share ? 0 : 1;
    cost.pay += share ? 1e-4 : 0;
    cost.paid = cost.pay + cost.goods;
    assert.throws(() => settleRecoveryWeek(applied, s), /personnel cost/);
  }
});
