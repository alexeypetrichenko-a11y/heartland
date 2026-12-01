import assert from 'node:assert/strict';
import test from 'node:test';
import { reportBaseline } from './reportBaseline.ts';
import { createInitialState } from './initialState.ts';
import { selectCountry } from './selectCountry.ts';
import { resolveStrategicLand, startStrategicLand, type CollectiveOrder } from './strategicLand.ts';
import { compareStrategicWeek, readStrategicEngagements, readStrategicReport, strategicOrderRoutes } from './strategicCommandView.ts';

function encounter() {
  const opening = selectCountry(createInitialState(), 'alden');
  opening.regions.find(region => region.id === 'reed-coast')!.adjacentRegionIds.push('amber-plain');
  opening.divisions.push({ ...opening.divisions[0], id: 'a2', name: 'Alden Second', regionId: 'reed-coast' });
  const start = startStrategicLand(opening);
  const order: CollectiveOrder = { countryId: 'alden', week: 1, id: 'attack', divisionIds: ['alden-first', 'a2'],
    action: { kind: 'attack', targetRegionId: 'amber-plain' } };
  const after = { ...start, ...resolveStrategicLand(start, [order]), week: 2 };
  return { start, order, after };
}

test('orders project owned regional routes, active assaults and confirmed fallback separately', () => {
  const { start, order, after } = encounter();
  assert.deepEqual(strategicOrderRoutes(start, 'alden', [order]).map(r => [r.kind, r.origin, r.destination]), [
    ['attack', 'alden-vale', 'amber-plain'], ['attack', 'reed-coast', 'amber-plain'],
  ]);
  assert.deepEqual(strategicOrderRoutes(start, 'belora', [order]), []);
  const leave: CollectiveOrder = { ...order, week: after.week, divisionIds: ['alden-first'],
    action: { kind: 'disengage', fallbackRegionId: 'reed-coast' } };
  const pending = strategicOrderRoutes(after, 'alden', [leave]);
  assert.deepEqual(pending.filter(r => r.kind === 'withdraw'), [{ kind: 'withdraw', destination: 'alden-vale' }]);
  assert.equal(pending.filter(r => r.kind === 'active').length, 2);
  assert.equal(pending.some(r => r.kind === 'retreat'), false);
  assert.deepEqual(strategicOrderRoutes(after, 'belora', []), [{ kind: 'active', destination: 'amber-plain' }]);
  const next = { ...after, ...resolveStrategicLand(after, [leave]), week: 3 };
  assert.deepEqual(strategicOrderRoutes(next, 'alden', []).filter(r => r.kind === 'retreat'), [{ kind: 'retreat', destination: 'reed-coast' }]);
  const observations = compareStrategicWeek(after, next, [leave]);
  assert.ok(readStrategicReport(next, 'alden', observations).records.some(r => r.title.includes('disengaged as ordered') && r.region?.id === 'reed-coast'));
  assert.ok(readStrategicReport(next, 'alden').records.some(r => r.title.includes('retreated') && r.region?.id === 'reed-coast'));
});

test('hidden progress, enemy personnel, prisoners and unrelated events cannot change friendly views or overlay geometry', () => {
  const { after } = encounter();
  const view = () => ({
    fronts: readStrategicEngagements(after, 'alden'),
    reports: readStrategicReport(after, 'alden'),
    routes: strategicOrderRoutes(after, 'alden', []),
  });
  const original = view();
  assert.equal(original.fronts[0].rounds, 1);
  assert.equal(original.fronts[0].durationWeeks, 1);
  assert.equal(original.fronts[0].strength, after.divisions.filter(d => d.ownerId === 'alden').reduce((n, d) => n + d.manpower, 0));
  assert.ok(original.fronts[0].losses > 0);
  assert.equal(original.fronts[0].losses, original.reports.losses);
  const front = after.strategicLand!.fronts[0];
  front.progress = -99;
  after.divisions.find(d => d.ownerId === 'belora')!.manpower = 987654;
  after.strategicLand!.events.push({ kind: 'prisoners', countryId: 'belora', divisionId: 'belora-first', amount: 987654 });
  after.strategicLand!.events.push({ kind: 'retreat', countryId: 'cyrin', regionId: 'dawn-ridge' });
  assert.deepEqual(view(), original);
  assert.equal(readStrategicReport(after, 'belora').prisoners, 987654);
  assert.deepEqual(readStrategicEngagements(after, 'cyrin'), []);
  assert.deepEqual(strategicOrderRoutes(after, 'alden', [], () => false), []);
});

test('suspended friendly front shows distinct badge and duration including idle weeks, without a fallback line', () => {
  const { after } = encounter();
  after.strategicLand!.fronts[0].suspended = after.week - 1;
  after.week += 3;
  const [front] = readStrategicEngagements(after, 'alden');
  assert.equal(front.status, 'suspended');
  assert.equal(front.durationWeeks, 4);
  assert.equal(front.rounds, 1);
  assert.ok(strategicOrderRoutes(after, 'alden', []).every(r => r.kind === 'suspended' && r.destination === 'amber-plain'));
  assert.match(readStrategicReport(after, 'alden').records[0].title, /Suspended engagement · Amber Plain/);
});

test('a repelled assault requires confirmed surviving automatic withdrawal and unchanged hostile control', () => {
  const opening = selectCountry(createInitialState(), 'alden');
  opening.divisions.find(d => d.ownerId === 'belora')!.manpower *= 2;
  const start = startStrategicLand(opening);
  const attack: CollectiveOrder = { id: 'one', countryId: 'alden', week: 1, divisionIds: ['alden-first'],
    action: { kind: 'attack', targetRegionId: 'amber-plain' } };
  let before = start, after = { ...start, ...resolveStrategicLand(start, [attack]), week: 2 };
  while (after.strategicLand!.fronts.length && after.week < 20) {
    before = after;
    after = { ...before, ...resolveStrategicLand(before, []), week: before.week + 1 };
  }
  const summary = compareStrategicWeek(before, after, [])!;
  const records = readStrategicReport(after, 'alden', summary).records;
  assert.ok(records.some(row => /Assault repelled at Amber Plain/.test(row.title)));
  assert.ok(records.some(row => /retreated automatically/.test(row.title) && /Remaining strength: [1-9]/.test(row.message)));
  assert.ok(records.every(row => !row.engagementId));
  const leave: CollectiveOrder = { ...attack, id: 'leave', week: before.week, action: { kind: 'disengage' } };
  const ordered = { ...before, ...resolveStrategicLand(before, [leave]), week: before.week + 1 };
  assert.deepEqual(compareStrategicWeek(before, ordered, [leave])!.repelledTargets, []);
  const capturedElsewhere = structuredClone(after);
  capturedElsewhere.regions.find(region => region.id === 'amber-plain')!.ownerId = 'cyrin';
  assert.deepEqual(compareStrategicWeek(before, capturedElsewhere, [])!.repelledTargets, []);
  after.strategicLand!.events = after.strategicLand!.events.filter(e => e.kind !== 'retreat');
  assert.deepEqual(compareStrategicWeek(before, after, [])!.repelledTargets, []);
});

test('pinned and encircled labels use only the viewer’s formation and side', () => {
  const { after } = encounter();
  const front = after.strategicLand!.fronts[0];
  const normal = readStrategicEngagements(after, 'alden');
  front.blocked[1] = 2;
  front.enclosed['belora-first'] = 1;
  assert.deepEqual(readStrategicEngagements(after, 'alden'), normal);
  assert.match(readStrategicEngagements(after, 'belora')[0].progressLabel, /Encircled/);
  front.blocked[0] = 1;
  assert.match(readStrategicEngagements(after, 'alden')[0].progressLabel, /Pinned/);
});

test('optional report comparison rejects foreign formations, wrong weeks, oversize and duplicate evidence', () => {
  const { start, order, after } = encounter();
  const valid = compareStrategicWeek(start, after, [order])!;
  assert.deepEqual(reportBaseline({ strategic: valid }, after).strategic, valid);
  for (const changes of [
    { countryId: 'belora' }, { week: 4 }, { orderedWithdrawals: ['belora-first'] },
    { endedTargets: ['amber-plain', 'amber-plain'] }, { lostControl: Array(200).fill('amber-plain') },
    { repelledTargets: ['not-a-province'] },
    { reinforcements: [{ divisionId: 'belora-first', regionId: 'amber-plain' }] },
  ]) assert.equal(reportBaseline({ strategic: { ...valid, ...changes } }, after).strategic, undefined);
});
