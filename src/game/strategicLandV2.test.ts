import assert from 'node:assert/strict';
import test from 'node:test';
import { createInitialState } from './initialState.ts';
import { selectCountry } from './selectCountry.ts';
import type { GameState } from './models.ts';
import {
  collectiveReasons, militaryEvents, militarySelection, resolveStrategicLand, stageCollective, startStrategicLand,
  STRATEGIC_LAND_V2, type CollectiveAction, type CollectiveOrder
} from './strategicLand.ts';
import { compareStrategicWeek, readStrategicReport } from './strategicCommandView.ts';

const target = 'amber-plain';
const attack: CollectiveAction = { kind: 'attack', targetRegionId: target };
const withdraw: CollectiveAction = { kind: 'disengage' };
function fixture(attackers: number[], defenders: number[]) {
  const opening = selectCountry(createInitialState(), 'alden');
  opening.divisions = [attackers, defenders].flatMap((side, n) => side.map((manpower, i) => ({
    ...opening.divisions[n], id: (n ? 'd' : 'a') + i, manpower,
  })));
  return startStrategicLand(opening, STRATEGIC_LAND_V2);
}
function command(game: GameState, divisionIds: string[], action: CollectiveAction = attack): CollectiveOrder {
  return {
    id: divisionIds.join('/'), week: game.week, countryId: game.divisions.find(d => d.id === divisionIds[0])!.ownerId,
    action, divisionIds
  };
}
function week(game: GameState, ...orders: CollectiveOrder[]): GameState {
  return { ...game, ...resolveStrategicLand(game, orders), week: game.week + 1 };
}
const fronts = (game: GameState) => game.strategicLand!.fronts;
const unit = (game: GameState, id: string) => game.divisions.find(d => d.id === id)!;
const strength = (game: GameState, id: string) => unit(game, id).manpower;

test('nominal bands, inclusive 6,250 offensive floor, recovery and whole-bundle rejection', () => {
  const values = [6249, 6250, 12499, 12500, 17499, 17500, 22499, 22500, 25000];
  let game = fixture(values, [25000]);
  const ids = values.map((_, i) => 'a' + i);
  const roster = militarySelection(game, 'alden', [...ids, 'd0']);
  assert.deepEqual(roster.map(d => d.band), ['disorganised', 'critical', 'critical', 'severely weakened', 'severely weakened',
    'weakened', 'weakened', 'fully operational', 'fully operational']);
  assert.equal(roster[0].status, 'disorganised');
  assert.equal(game.strategicLand!.readiness.a0.baseline, 25000);
  assert.deepEqual(collectiveReasons(game, command(game, ['a1'])), []);
  game = week(game, command(game, ['a8']));
  const reinforce: CollectiveAction = { kind: 'reinforce', engagementId: fronts(game)[0].id };
  const existing = stageCollective(game, [], command(game, ['a1'], reinforce));
  assert.deepEqual(existing.reasons, []);
  for (const action of [attack, reinforce]) {
    const rejected = stageCollective(game, existing.drafts, command(game, ['a1', 'a0'], action));
    assert.deepEqual(rejected.reasons, [{ divisionId: 'a0', reason: 'Division is disorganised.' }]);
    assert.strictEqual(rejected.drafts, existing.drafts);
  }
  game = week(game, ...existing.drafts);
  // Losses cross the floor on the joining round. No clamping, extra round or change to the incumbent's reference.
  assert.ok(strength(game, 'a1') < 6250);
  assert.equal(fronts(game)[0].committed!.a8, 25000);
  assert.deepEqual(fronts(game)[0].sides[0], ['a8']);
  assert.equal(militaryEvents(game, 'alden').find(e => e.divisionId === 'a1' && e.kind === 'retreat')?.withdrawal, 'disorganised');
  assert.match(collectiveReasons(game, command(game, ['a1']))[0].reason, /recovering/);
});

for (const [pe, rounds] of [[15000, 5], [10000, 7]]) test('three weakened formations at ' + pe + ' capture a full defender', () => {
  let game = fixture([pe, pe, pe], [25000]);
  game = week(game, command(game, ['a0', 'a1', 'a2']));
  assert.equal(fronts(game)[0].committed!.a0, pe);
  while (fronts(game).length && game.week < 15) game = week(game);
  assert.equal(game.week - 1, rounds);
  assert.equal(game.regions.find(r => r.id === target)!.ownerId, 'alden');
  assert.ok(strength(game, 'd0') > 0);
});

test('both sides commit reserves at actual strength and withdraw early joiners on their own loss round', () => {
  const pool = Array(18).fill(25000);
  let game = fixture(pool, pool.map(() => 21740));
  for (const d of game.divisions.filter(d => d.ownerId === 'belora' && !['d0', 'd1'].includes(d.id))) d.regionId = 'silver-hills';
  game = week(game, command(game, ['a0', 'a1']));
  const frontId = fronts(game)[0].id;
  const retired = new Set<string>();
  for (let i = 2; i < pool.length; i++) {
    const before = game;
    const reserve = { kind: 'reinforce', engagementId: frontId } as const;
    game = week(game, command(game, ['a' + i], reserve), command(game, ['d' + i], reserve));
    const front = fronts(game)[0];
    assert.equal(front.id, frontId);
    assert.equal(front.rounds, fronts(before)[0].rounds + 1);
    assert.equal(front.committed!['a' + i], strength(before, 'a' + i));
    for (const event of game.strategicLand!.events.filter(e => e.kind === 'retreat')) {
      const id = event.divisionId!;
      assert.equal(event.withdrawal, 'individual-loss');
      const reference = fronts(before)[0].committed![id];
      assert.ok(strength(before, id) * 100 > reference * 70 && strength(game, id) * 100 <= reference * 70, id);
      assert.ok(!Object.hasOwn(front.committed!, id));
      assert.ok(!front.sides.flat().includes(id));
      assert.equal(game.strategicLand!.readiness[id].eligibleWeek, game.week + 1);
      retired.add(id);
    }
    const report = readStrategicReport(game, 'alden');
    assert.ok(!report.records.some(row => row.title.includes('Belora')));
    if (retired.has('d0')) break;
  }
  assert.ok(['a0', 'a1', 'd0', 'd1'].every(id => retired.has(id)));
});

test('departure drops only its own reference, re-entry costs a week and preserves PE and existing progress', () => {
  let game = fixture([20000, 21000, 23000], [25000, 25000]);
  game = week(game, command(game, ['a0', 'a1']));
  const front = fronts(game)[0];
  const reinforce = { kind: 'reinforce', engagementId: front.id } as const;
  const prior = front.progress;
  const left = strength(game, 'a0');
  assert.match(collectiveReasons(game, command(game, ['a0'], reinforce))[0].reason, /Disengage/);
  game = week(game, command(game, ['a0'], withdraw), command(game, ['a2'], reinforce));
  assert.deepEqual(fronts(game)[0].committed, { a1: 21000, a2: 23000, d0: 25000, d1: 25000 });
  assert.ok(fronts(game)[0].progress < prior);
  assert.equal(strength(game, 'a0'), left);
  assert.match(collectiveReasons(game, command(game, ['a0'], reinforce))[0].reason, /recovering/);
  game = week(game);
  game = week(game, command(game, ['a0'], reinforce));
  assert.equal(fronts(game)[0].rounds, 4);
  assert.equal(fronts(game)[0].committed!.a0, left);
  assert.equal(fronts(game)[0].committed!.a1, 21000);
  const all = [...fronts(game)[0].sides[0]];
  game = week(game, command(game, all, withdraw));
  assert.equal(fronts(game).length, 0);
  assert.deepEqual(militaryEvents(game, 'alden').filter(e => e.kind === 'retreat').map(e => e.divisionId), all);
});

test('uncontested hold and empty capture cause zero losses; a disorganised garrison with an exit steps back before combat', () => {
  for (const defenders of [[], [3000, 6249]]) {
    let game = fixture([6250], defenders);
    game = week(game, command(game, ['a0'], { kind: 'defend' }));
    assert.equal(game.strategicLand!.events.length, 0);
    const before = game.divisions.map(d => d.manpower);
    game = week(game, command(game, ['a0']));
    assert.deepEqual(game.divisions.map(d => d.manpower), before);
    assert.equal(game.regions.find(r => r.id === target)!.ownerId, 'alden');
    assert.ok(!game.strategicLand!.events.some(e => e.kind === 'loss'));
    for (const id of defenders.map((_, i) => 'd' + i)) {
      assert.equal(unit(game, id).regionId, 'silver-hills');
      assert.ok(militaryEvents(game, 'belora').some(e => e.divisionId === id && e.withdrawal === 'disorganised'));
    }
  }
});

test('blocked individual floor trigger fights and incurs real losses; only side qualification starts surrender', () => {
  let game = fixture([25000, 25000, 25000], [6200, 25000]);
  game.regions.find(r => r.id === 'silver-hills')!.ownerId = 'cyrin';
  game = week(game, command(game, ['a0', 'a1', 'a2']));
  let front = fronts(game)[0];
  assert.ok(strength(game, 'd0') < 6200);
  assert.deepEqual(front.enclosed, {});
  assert.equal(front.blocked[1], 0);
  assert.ok(militaryEvents(game, 'belora').some(e => e.kind === 'blocked' && e.divisionId === 'd0'));
  while (!front.enclosed.d0 && game.week < 15) {
    game = week(game);
    front = fronts(game)[0];
  }
  assert.equal(front.enclosed.d0, 1);
  game = week(game);
  for (const id of ['d0', 'd1']) {
    assert.equal(strength(game, id), 0);
    const prisoner = militaryEvents(game, 'belora').find(e => e.kind === 'prisoners' && e.divisionId === id);
    assert.ok(prisoner?.amount && prisoner.amount === game.strategicLand!.readiness[id].prisoners);
  }
});

test('collective and individual thresholds in the same round produce exactly one retreat per unit on either side', () => {
  for (const side of [0, 1] as const) {
    let game = fixture([25000, 25000], [25000, 25000]);
    game = week(game, command(game, ['a0', 'a1']));
    const front = fronts(game)[0];
    for (const [index, id] of front.sides[side].entries()) unit(game, id).manpower = index ? 22000 : 17501;
    game = week(game);
    const retreats = militaryEvents(game, front.countries[side]).filter(e => e.kind === 'retreat');
    assert.deepEqual(retreats.map(e => e.divisionId), front.sides[side]);
    assert.ok(retreats.every(e => e.withdrawal === undefined));
    assert.equal(fronts(game).length, 0);
  }
});

test('reciprocal clash keeps joining PE through simultaneous rounds and honours progress defeat', () => {
  let game = fixture([12500], [12000]);
  const reverse = command(game, ['d0'], { kind: 'attack', targetRegionId: 'alden-vale' });
  const commands = [command(game, ['a0']), reverse];
  assert.deepEqual(week(game, ...commands), week(game, ...commands.reverse()));
  game = week(game, ...commands);
  assert.deepEqual(fronts(game)[0].committed, { a0: 12500, d0: 12000 });
  assert.equal(fronts(game)[0].kind, 'clash');
  fronts(game)[0].progress = -100;
  // Equal sides leave progress at the adverse bound independently of side losses.
  unit(game, 'a0').manpower = strength(game, 'd0');
  const next = week(game);
  assert.equal(fronts(next).length, 0);
  assert.ok(militaryEvents(next, 'alden').some(e => e.kind === 'retreat'));
});

test('both sides voluntarily withdrawing from a reciprocal clash keep their uncontested origins', () => {
  let game = fixture([25000], [25000]);
  game = week(game, command(game, ['a0']), command(game, ['d0'], { kind: 'attack', targetRegionId: 'alden-vale' }));
  game = week(game, command(game, ['d0'], withdraw), command(game, ['a0'], withdraw));
  assert.deepEqual(fronts(game), []);
  assert.equal(unit(game, 'a0').regionId, 'alden-vale');
  assert.equal(unit(game, 'd0').regionId, 'amber-plain');
  assert.equal(game.strategicLand!.events.filter(e => e.kind === 'retreat').length, 2);
});

test('a disorganised defender takes an exit that reopens before another round of losses', () => {
  let game = fixture([25000], [6000, 25000]);
  game.regions.find(r => r.id === 'silver-hills')!.ownerId = 'cyrin';
  game = week(game, command(game, ['a0']));
  assert.ok(fronts(game)[0].sides[1].includes('d0'));
  const survivors = strength(game, 'd0');
  game.regions.find(r => r.id === 'silver-hills')!.ownerId = 'belora';
  game = week(game);
  assert.equal(strength(game, 'd0'), survivors);
  assert.equal(unit(game, 'd0').regionId, 'silver-hills');
  assert.ok(!Object.hasOwn(fronts(game)[0].committed!, 'd0'));
  assert.ok(militaryEvents(game, 'belora').some(e => e.divisionId === 'd0' && e.withdrawal === 'disorganised'));
});

test('repeated voluntary restarts over 156 weeks charge recovery, preserve losses and cannot regain personnel', t => {
  let game = fixture([25000, 25000], [25000, 25000]);
  const ids = ['a0', 'a1'];
  let assaults = 0, withdrawals = 0;
  for (let w = 1; w <= 156; w++) {
    const before = game;
    const front = fronts(game)[0];
    const orders = [];
    if (front) {
      const threshold = front.sides[0].some(id => strength(game, id) * 100 <= front.committed![id] * 84);
      if (threshold) {
        orders.push(command(game, front.sides[0], withdraw));
        withdrawals++;
      }
    } else if (collectiveReasons(game, command(game, ids)).length === 0) {
      orders.push(command(game, ids));
      assaults++;
    }
    game = week(game, ...orders);
    for (const id of ids) {
      assert.ok(strength(game, id) <= strength(before, id));
      if (militaryEvents(before, 'alden').some(e => e.kind === 'retreat' && e.divisionId === id)) {
        assert.match(collectiveReasons(before, command(before, [id]))[0].reason, /recovering/);
        assert.ok(!fronts(game).some(f => f.sides[0].includes(id)));
      }
    }
    if (!front && fronts(game).length) {
      assert.equal(fronts(game)[0].rounds, 1);
      for (const id of ids) assert.equal(fronts(game)[0].committed![id], strength(before, id));
    }
    if ([52, 104, 156].includes(w)) {
      assert.equal(game.regions.find(r => r.id === target)!.ownerId, 'belora');
      t.diagnostic('Week ' + w + ' · ' + assaults + ' assaults · ' + withdrawals + ' voluntary exits · ' +
        ids.reduce((n, id) => n + strength(game, id), 0) + ' attacking PE remaining');
    }
  }
  assert.ok(assaults >= 3 && withdrawals >= 2);
});

test('blocked individuals cannot occupy a vacated target or follow an eligible occupier', () => {
  for (const hasOccupier of [false, true]) {
    let game = fixture([25000, 25000], [25000]);
    game = week(game, command(game, ['a0', 'a1']));
    // Mid-engagement snapshot after the attacking origin and its only friendly exit have fallen.
    for (const id of ['alden-vale', 'reed-coast']) game.regions.find(r => r.id === id)!.ownerId = 'cyrin';
    unit(game, 'a0').manpower = 6300;
    unit(game, 'a1').manpower = hasOccupier ? 16000 : 6300;
    unit(game, 'd0').manpower = 8100;
    fronts(game)[0].committed = { a0: 6500, a1: hasOccupier ? 16500 : 6500, d0: 10000 };
    game = week(game);
    assert.ok(strength(game, 'a0') < 6250);
    assert.equal(unit(game, 'a0').regionId, 'alden-vale');
    assert.equal(unit(game, 'd0').regionId, 'silver-hills');
    assert.equal(game.regions.find(r => r.id === target)!.ownerId, hasOccupier ? 'alden' : 'belora');
    assert.equal(unit(game, 'a1').regionId, hasOccupier ? target : 'alden-vale');
  }
});

// A seeded mid-match checkpoint on the first settlement after suspension.
// All subsequent closures, orders, cooldowns and loss rounds use the resolver.
function suspendedPair(side: 0 | 1) {
  let game = fixture([25000, 25000, 25000, 25000], [25000, 25000]);
  unit(game, 'a3').ownerId = 'cyrin';
  unit(game, 'a3').regionId = 'dawn-ridge';
  game = week(game, command(game, ['a0', 'a1']));
  const front = fronts(game)[0];
  game.week = 7;
  front.suspended = 6;
  front.blocked[side] = 3;
  unit(game, front.sides[side][0]).manpower = 14500;
  assert.ok(front.sides[side].reduce((n, id) => n + strength(game, id), 0) <= 40000);
  return game;
}

for (const side of [0, 1] as const) test('suspension closure holds positions, reports only to participants and preserves recovery, side ' + side, () => {
  const opening = suspendedPair(side);
  const old = fronts(opening)[0];
  const [leaving, staying] = old.sides[side];
  const leave = command(opening, [leaving], { kind: 'disengage', fallbackRegionId: side ? 'silver-hills' : 'reed-coast' });
  const fresh = command(opening, ['a2']);
  opening.strategicLand!.readiness.a3.eligibleWeek = 8;
  const previous = structuredClone(opening);
  assert.match(collectiveReasons(opening, fresh)[0].reason, /rematch/);
  const closed = week(opening, leave, fresh);
  assert.deepEqual(opening, previous);
  assert.deepEqual(closed.regions, opening.regions);
  assert.deepEqual(fronts(closed), []);
  for (const d of opening.divisions) {
    assert.equal(strength(closed, d.id), d.manpower);
    if (d.id !== leaving) {
      assert.equal(unit(closed, d.id).regionId, d.regionId);
      assert.deepEqual(closed.strategicLand!.readiness[d.id], opening.strategicLand!.readiness[d.id]);
    }
  }
  assert.equal(unit(closed, leaving).regionId, side ? 'silver-hills' : 'reed-coast');
  assert.equal(closed.strategicLand!.readiness[leaving].eligibleWeek, 9);
  assert.ok(!closed.strategicLand!.events.some(e => ['loss', 'prisoners', 'capture'].includes(e.kind)));
  for (const viewer of ['alden', 'belora', 'cyrin']) {
    const data = compareStrategicWeek({ ...opening, playerCountryId: viewer }, { ...closed, playerCountryId: viewer }, [leave, fresh])!;
    assert.deepEqual(data.endedTargets, []);
    assert.deepEqual(data.repelledTargets, []);
    const result = readStrategicReport(closed, viewer, data);
    const closure = result.records.filter(r => r.title.includes('engagement ended'));
    if (viewer === 'cyrin') { assert.deepEqual(result.records, []); continue; }
    assert.deepEqual(closure, [{ title: 'Suspended engagement ended at Amber Plain',
      message: 'Remaining formations hold their positions. No territory changed hands in this engagement. Combat will not resume automatically. Another attack requires a new order.',
      region: { id: target, name: 'Amber Plain' } }]);
    assert.ok(!result.records.some(r => /repelled|surrender|victory|defeat|captured/.test(r.title)));
    assert.equal(result.prisoners + result.losses, 0);
  }
  const recoveringAttack = command(closed, [leaving], { kind: 'attack', targetRegionId: side ? 'reed-coast' : 'silver-hills' });
  assert.match(collectiveReasons(closed, recoveringAttack)[0].reason, /recovering/);
  const idle = week(closed);
  assert.deepEqual(fronts(idle), []);
  assert.deepEqual(idle.divisions, closed.divisions);
  assert.equal(militaryEvents(idle, old.countries[side]).length, 0);
  assert.deepEqual(collectiveReasons(idle, { ...recoveringAttack, week: idle.week }), []);
  assert.equal(strength(idle, staying), strength(opening, staying));
});

test('same-front rematch needs a current exit and explicit attack, independently of personal recovery', () => {
  const start = suspendedPair(1);
  let game = week(start, command(start, ['d0'], withdraw));
  const guard = structuredClone(game.strategicLand!.rematches);
  assert.deepEqual(guard?.[0].withdrawalOrigins, [[], [target]]);
  const afterClosure = game;
  const renewed = command(game, ['a0', 'a1']);
  assert.deepEqual(collectiveReasons(game, renewed), []);
  // While the exit is open, replacing and then cancelling the bundle only changes drafts.
  const staged = stageCollective(game, [], renewed);
  const replaced = stageCollective(game, staged.drafts, command(game, ['a0'], { kind: 'defend' }));
  assert.deepEqual(replaced.replaced, [renewed.id]);
  game = week(game, ...replaced.drafts.filter(d => d.id !== 'a0'));
  assert.deepEqual(fronts(game), []);
  assert.deepEqual(game.divisions, afterClosure.divisions);
  assert.deepEqual(game.strategicLand!.rematches, guard);

  const order = command(game, ['a0', 'a1']);
  const blockExit = command(game, ['a3'], { kind: 'attack', targetRegionId: 'silver-hills' });
  const denied = week(game, order, blockExit);
  assert.deepEqual(denied, week(game, blockExit, order));
  assert.deepEqual(militaryEvents(denied, 'alden').filter(e => e.kind === 'rejected').map(e => e.divisionId), ['a0', 'a1']);
  assert.ok(!fronts(denied).some(f => f.target === target));
  assert.deepEqual(denied.strategicLand!.rematches, guard);
  assert.match(collectiveReasons(denied, command(denied, ['a0']))[0].reason, /rematch/);
  // An unrelated attack or movement keeps its ordinary eligibility.
  assert.deepEqual(collectiveReasons(denied, command(denied, ['a0'], { kind: 'move', targetRegionId: 'reed-coast' })), []);
  const reopened = week(denied, command(denied, ['a3'], withdraw));
  assert.deepEqual(fronts(reopened), []);
  assert.deepEqual(reopened.strategicLand!.rematches, guard);
  const newBattle = week(reopened, command(reopened, ['a0', 'a1']));
  assert.equal(fronts(newBattle)[0].rounds, 1);
  assert.equal(newBattle.strategicLand!.rematches, undefined);
  for (const id of ['a0', 'a1', 'd1']) {
    assert.equal(fronts(newBattle)[0].committed![id], strength(reopened, id));
    assert.ok(strength(newBattle, id) < strength(reopened, id));
  }

  // Attacks at the exact first legal week do not penalise a formation that stayed.
  const earliest = week(afterClosure, renewed);
  assert.equal(afterClosure.week, guard![0].suspendedWeek + 2);
  assert.equal(fronts(earliest)[0].rounds, 1);
  assert.match(collectiveReasons(afterClosure, command(afterClosure, ['d0'], { kind: 'attack', targetRegionId: 'reed-coast' }))[0].reason, /recovering/);
});

test('resolver rejects mismatched rules and missing commitments before settlement', () => {
  let game = fixture([25000], [25000]);
  game = week(game, command(game, ['a0']));
  const mismatched = structuredClone(game);
  mismatched.strategicLand!.rules = 'strategic-land-v1';
  assert.throws(() => week(mismatched), /require strategic-land-v2/);
  const missing = structuredClone(game);
  delete fronts(missing)[0].committed;
  assert.throws(() => week(missing), /committed strength/);
  assert.deepEqual(fronts(game)[0].committed, { a0: 25000, d0: 25000 });
});

test('automatic partial withdrawal closes in the same suspended settlement without reporting a repelled assault', () => {
  const opening = suspendedPair(0);
  // One origin is now in enemy hands. Only the more depleted attacker can take an exit.
  unit(opening, 'a1').regionId = 'cedar-basin';
  const after = week(opening);
  assert.deepEqual(fronts(after), []);
  assert.deepEqual(after.regions, opening.regions);
  assert.deepEqual(after.divisions.map(d => d.manpower), opening.divisions.map(d => d.manpower));
  assert.equal(unit(after, 'a1').regionId, 'cedar-basin');
  assert.equal(after.strategicLand!.readiness.a1.eligibleWeek, 1);
  assert.equal(after.strategicLand!.readiness.a0.eligibleWeek, opening.week + 2);
  assert.deepEqual(after.strategicLand!.rematches![0].withdrawalOrigins, [['alden-vale', 'cedar-basin'], []]);
  const comparison = compareStrategicWeek(opening, after, [])!;
  assert.deepEqual(comparison.repelledTargets, []);
  const report = readStrategicReport(after, 'alden', comparison);
  assert.ok(report.records.some(r => r.title.includes('retreated automatically')));
  assert.ok(report.records.some(r => r.title === 'Suspended engagement ended at Amber Plain'));
  assert.ok(!report.records.some(r => /repelled|surrendered|captured/.test(r.title)));
});

test('partial rotations after closure retain personal losses, the continuing commitment and the recovery week', () => {
  const start = suspendedPair(0);
  let game = week(start, command(start, ['a0'], withdraw));
  const initial = strength(game, 'a1');
  game = week(game, command(game, ['a1', 'a2']));
  // Rotate a different participant each time. The engagement may eventually resolve normally.
  for (const [outgoing, incoming] of [['a2', 'a0'], ['a0', 'a2']]) {
    const front = fronts(game)[0];
    const join = { kind: 'reinforce', engagementId: front.id } as const;
    const before = game;
    const previousStrength = strength(game, outgoing);
    game = week(game, command(game, [outgoing], withdraw), command(game, [incoming], join));
    assert.equal(fronts(game)[0].committed!.a1, initial);
    assert.equal(fronts(game)[0].committed![incoming], strength(before, incoming));
    assert.equal(fronts(game)[0].rounds, front.rounds + 1);
    assert.equal(strength(game, outgoing), previousStrength);
    assert.match(collectiveReasons(game, command(game, [outgoing], join))[0].reason, /recovering/);
    game = week(game);
    assert.equal(strength(game, outgoing), previousStrength);
    assert.ok(strength(game, 'a1') < strength(before, 'a1'));
    assert.deepEqual(collectiveReasons(game, command(game, [outgoing], join)), []);
  }
});

test('reciprocal clash rematch protects the same border in both directions', () => {
  let game = fixture([25000, 25000, 25000], [25000, 25000]);
  const reverse = { kind: 'attack', targetRegionId: 'alden-vale' } as const;
  game = week(game, command(game, ['a0', 'a1']), command(game, ['d0', 'd1'], reverse));
  assert.equal(fronts(game)[0].kind, 'clash');
  game.week = 7;
  fronts(game)[0].suspended = 6;
  fronts(game)[0].blocked[0] = 3;
  unit(game, 'a0').manpower = 14500;
  const closed = week(game, command(game, ['a0'], withdraw), command(game, ['a2']));
  assert.deepEqual(fronts(closed), []);
  const guard = closed.strategicLand!.rematches![0];
  assert.equal(guard.clashOrigin, 'alden-vale');
  assert.equal(guard.suspendedWeek, 6);
  assert.ok(militaryEvents(closed, 'alden').some(e => e.kind === 'rejected' && e.divisionId === 'a2'));
  const early = { ...closed, week: guard.suspendedWeek + 1 };
  for (const [id, action] of [['a1', attack], ['d1', reverse]] as const) {
    assert.match(collectiveReasons(early, command(early, [id], action))[0].reason, /rematch/);
    assert.deepEqual(collectiveReasons(closed, command(closed, [id], action)), []);
  }
  const retried = week(closed, command(closed, ['a1']), command(closed, ['d1'], reverse));
  assert.equal(fronts(retried)[0].kind, 'clash');
  assert.equal(fronts(retried)[0].rounds, 1);
  assert.deepEqual(fronts(retried)[0].committed, { a1: strength(closed, 'a1'), d1: strength(closed, 'd1') });
  assert.equal(retried.strategicLand!.rematches, undefined);
});

test('two fronts played from week one reopen the exit before a partial voluntary closure', () => {
  let game = fixture([16900, 16900, 20000, 16500], [24500, 10000, 21300]);
  unit(game, 'a2').regionId = 'reed-coast';
  for (const id of ['d1', 'd2']) unit(game, id).regionId = 'silver-hills';
  game = week(game, command(game, ['a0', 'a1']));
  while (game.week < 5) game = week(game);
  const reinforce = { kind: 'reinforce', engagementId: fronts(game)[0].id } as const;
  game = week(game, command(game, ['a3'], reinforce), command(game, ['d1'], reinforce),
    command(game, ['a2'], { kind: 'attack', targetRegionId: 'silver-hills' }));
  while (game.week < 10) game = week(game);
  const suspended = fronts(game).find(f => f.target === target)!;
  assert.equal(suspended.suspended, 9);
  assert.equal(suspended.blocked[1], 3);
  assert.ok(fronts(game).some(f => f.target === 'silver-hills'));
  const leave = { kind: 'disengage', fallbackRegionId: 'silver-hills' } as const;
  game = week(game, command(game, ['d0'], leave));
  assert.ok(militaryEvents(game, 'belora').some(e => e.kind === 'blocked' && e.divisionId === 'd0'));
  assert.deepEqual(fronts(game).map(f => f.target), [target]);
  const before = game;
  game = week(game, command(game, ['d0'], leave));
  assert.deepEqual(fronts(game), []);
  assert.deepEqual(game.regions, before.regions);
  assert.deepEqual(game.divisions.map(d => d.manpower), before.divisions.map(d => d.manpower));
  assert.ok(game.divisions.every(d => d.id === 'd0' || d.regionId === unit(before, d.id).regionId));
  assert.deepEqual([unit(game, 'd0').regionId, strength(game, 'd0')], ['silver-hills', 17130]);
  assert.deepEqual([unit(game, 'd1').regionId, strength(game, 'd1')], [target, 8115]);
  assert.ok(militaryEvents(game, 'belora').some(e => e.kind === 'suspension-closed'));
  assert.equal(game.strategicLand!.readiness.d0.eligibleWeek, 13);
  assert.deepEqual(fronts(week(game)), []);
});
