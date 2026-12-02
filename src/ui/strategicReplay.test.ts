import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as api from '../../economy-engine/src/integration/index.ts';
import { advanceGameWeek } from '../game/economyBridge.ts';
import { readEuropeScenario, startEuropeGame } from '../game/europeScenario.ts';
import type { GameState } from '../game/models.ts';
import { emptyDrafts } from '../game/playerDrafts.ts';
import { decodeGameSave, encodeGameSave, restoreGameSave } from '../game/saveFormat.ts';
import { collectivePreview, militaryEvents, militarySelection, stageCollective, startStrategicLand, type CollectiveOrder } from '../game/strategicLand.ts';
import { readStrategicReport } from '../game/strategicCommandView.ts';
import { readWeeklyReport } from './weeklyReport.ts';

const europe = await readEuropeScenario({ api }, name => readFile(new URL('../../scenarios/europe-2023/1.0.0-draft.3/' + name, import.meta.url)));
const runtime = { api, europe };
const division = (number: number) => 'fra-ne-division-' + number;

function coordinated(game: GameState, id: string, divisionIds: string[], action: CollectiveOrder['action']): CollectiveOrder {
  return { id, countryId: 'fra', divisionIds, week: game.week, action };
}

function activeMatch() {
  const opening = startEuropeGame(runtime, 'fra');
  const game = startStrategicLand(opening.game);
  const attack = coordinated(game, 'opening-attack', [division(1), division(2)], { kind: 'attack', targetRegionId: 'deu-bw' });
  return advanceGameWeek(runtime, game, opening.economy, [], [], [attack]);
}

test('European strategic save restores pending reinforcement and withdrawal, latest report and identical next settlement', async () => {
  const active = activeMatch();
  const front = active.game.strategicLand!.fronts[0];
  const reinforce = coordinated(active.game, 'send-reserve', [division(3)], { kind: 'reinforce', engagementId: front.id });
  const withdraw = coordinated(active.game, 'bring-home', [division(1)], { kind: 'disengage', fallbackRegionId: 'fra-idf' });
  const staged = stageCollective(active.game, stageCollective(active.game, [], reinforce).drafts, withdraw);
  assert.deepEqual(staged.reasons, []);
  assert.deepEqual(staged.drafts, [reinforce, withdraw]);

  const record = await encodeGameSave(runtime, { ...active, drafts: { ...emptyDrafts(), collective: [...staged.drafts] } });
  assert.equal(JSON.parse(record).version, 2);
  const restored = restoreGameSave(runtime, await decodeGameSave(record, async () => europe));
  assert.deepEqual(restored.drafts.collective, [reinforce, withdraw]);
  assert.deepEqual(restored.game.strategicLand!.fronts, [front]);
  const issued = readStrategicReport(active.game, 'fra', active.economy.previous?.strategic);
  assert.equal(issued.losses, militaryEvents(active.game, 'fra').reduce((n, e) => n + (e.kind === 'loss' ? e.amount! : 0), 0));
  assert.ok(issued.losses > 0);
  assert.ok(issued.records.length > 0);
  const latest = readWeeklyReport(active.game, active.economy)!;
  for (const event of issued.records) {
    assert.ok(latest.militaryEvents.some(entry => entry.title === event.title && entry.message === event.message));
  }
  assert.deepEqual(readWeeklyReport(restored.game, restored.economy), readWeeklyReport(active.game, active.economy));

  const replay = advanceGameWeek(runtime, restored.game, restored.economy, [], [], restored.drafts.collective);
  const original = advanceGameWeek(runtime, active.game, active.economy, [], [], [...staged.drafts]);
  assert.deepEqual(replay.game, original.game);
  assert.equal(api.economyFingerprint(replay.economy.session), api.economyFingerprint(original.economy.session));
  assert.deepEqual(readWeeklyReport(replay.game, replay.economy), readWeeklyReport(original.game, original.economy));
  const nextReport = readWeeklyReport(replay.game, replay.economy)!;
  assert.equal(nextReport.week, 2);
  assert.ok(nextReport.militaryEvents.some(event => event.title.includes('reinforced')));
  assert.ok(nextReport.militaryEvents.some(event => event.title.includes('disengaged as ordered')));
  const after = await encodeGameSave(runtime, { ...replay, drafts: emptyDrafts() });
  const reloaded = restoreGameSave(runtime, await decodeGameSave(after, async () => europe));
  assert.deepEqual(readWeeklyReport(reloaded.game, reloaded.economy), nextReport);

  // Earlier strategic v2 envelopes store the retreat event, but omit the order attribution.
  const envelope = JSON.parse(after);
  const oldData = JSON.parse(envelope.payload);
  assert.ok(oldData.previous.comparison.values.strategic);
  delete oldData.previous.comparison.values.strategic;
  const payload = JSON.stringify(oldData);
  const checksum = createHash('sha256').update(payload).digest('hex');
  const earlier = await decodeGameSave(JSON.stringify({ ...envelope, payload, checksum }), async () => europe);
  const compatible = restoreGameSave(runtime, earlier);
  assert.deepEqual(compatible.game, replay.game);
  assert.equal(api.economyFingerprint(compatible.economy.session), api.economyFingerprint(replay.economy.session));
  const historical = readWeeklyReport(compatible.game, compatible.economy)!;
  const withdrawingName = replay.game.divisions.find(d => d.id === division(1))!.name;
  assert.ok(historical.militaryEvents.some(event => event.title === withdrawingName + ' retreated'));
  assert.ok(!historical.militaryEvents.some(event => event.title.includes('reinforced') || event.title.includes('as ordered')));
  const resumedFront = replay.game.strategicLand!.fronts[0];
  assert.equal(resumedFront.id, front.id);
  assert.equal(resumedFront.rounds, front.rounds + 1);
  assert.deepEqual([...resumedFront.sides[0]].sort(), [division(2), division(3)]);
  const [retired] = militarySelection(replay.game, 'fra', [division(1)]);
  assert.equal(retired.status, 'recovering');
  assert.equal(retired.regionId, 'fra-idf');
  assert.ok(militaryEvents(replay.game, 'fra').some(e => e.kind === 'retreat' && e.divisionId === division(1)));
  const following = advanceGameWeek(runtime, reloaded.game, reloaded.economy, []);
  const [disengaged] = militarySelection(following.game, 'fra', [division(1)]);
  assert.equal(disengaged.strength, retired.strength);
  assert.equal(disengaged.engagementId, undefined);
  assert.ok(!militaryEvents(following.game, 'fra').some(e => e.kind === 'loss' && e.divisionId === division(1)));
});

test('changing hidden opponent personnel, losses and prisoners cannot change the viewer’s preview or latest report', () => {
  const { game, economy } = activeMatch();
  const secret = structuredClone(game);
  const front = secret.strategicLand!.fronts[0];
  const [opponentId] = front.sides[1];
  const opponent = secret.divisions.find(d => d.id === opponentId)!;
  opponent.manpower = 13;
  secret.strategicLand!.events = secret.strategicLand!.events.filter(e => e.countryId !== opponent.ownerId);
  secret.strategicLand!.events.push({ kind: 'prisoners', countryId: opponent.ownerId, divisionId: opponentId, amount: 24681 });
  const reinforce = coordinated(game, 'send-reserve', [division(3)], { kind: 'reinforce', engagementId: front.id });
  assert.deepEqual(collectivePreview(secret, 'fra', reinforce), collectivePreview(game, 'fra', reinforce));
  assert.deepEqual(militarySelection(secret, 'fra', [opponentId]), []);
  assert.deepEqual(militaryEvents(secret, 'fra'), militaryEvents(game, 'fra'));
  assert.deepEqual(readWeeklyReport(secret, economy), readWeeklyReport(game, economy));
});

test('France Weeks 4–6 at Nord-Ovest reproduce the checkpoint and distinguish individual and collective withdrawal', async () => {
  const opening = startEuropeGame(runtime, 'fra');
  const [twelve, thirteen, fourteen] = ['fra-ara-division-1', 'fra-ara-division-2', 'fra-se-division-1'];
  const participants = [twelve, thirteen, fourteen];
  let match = { ...opening, game: startStrategicLand(opening.game) };
  while (match.game.week < 4) match = advanceGameWeek(runtime, match.game, match.economy, []);

  const defenders = match.game.divisions.filter(d => d.ownerId === 'ita' && d.regionId === 'ita-no');
  assert.ok(defenders.length > 0);
  assert.deepEqual(militarySelection(match.game, 'fra', defenders.map(d => d.id)), []);
  const attack = coordinated(match.game, 'nord-ovest', [twelve, fourteen], { kind: 'attack', targetRegionId: 'ita-no' });
  match = advanceGameWeek(runtime, match.game, match.economy, [], [], [attack]);
  const front = match.game.strategicLand!.fronts[0];
  assert.deepEqual([...front.sides[1]].sort(), defenders.map(d => d.id).sort());
  assert.equal(militarySelection(match.game, 'fra', [twelve, fourteen]).reduce((sum, d) => sum + d.strength, 0), 47000);

  const reinforce = coordinated(match.game, 'reserve', [thirteen], { kind: 'reinforce', engagementId: front.id });
  const checkpoint = await encodeGameSave(runtime, { ...match, drafts: { ...emptyDrafts(), collective: [reinforce] } });
  const restored = restoreGameSave(runtime, await decodeGameSave(checkpoint, async () => europe));
  const replay = advanceGameWeek(runtime, restored.game, restored.economy, [], [], restored.drafts.collective);
  const original = advanceGameWeek(runtime, match.game, match.economy, [], [], [reinforce]);
  assert.deepEqual(replay.game, original.game);
  assert.deepEqual(readWeeklyReport(replay.game, replay.economy), readWeeklyReport(original.game, original.economy));
  assert.equal(replay.game.week, 6);
  assert.deepEqual(militarySelection(replay.game, 'fra', participants).map(d => d.strength), [22090, 23500, 22090]);

  for (const requested of [[twelve], participants]) {
    const order = coordinated(replay.game, 'withdraw', requested, { kind: 'disengage' });
    const preview = collectivePreview(replay.game, 'fra', order);
    assert.deepEqual(preview.reasons, []);
    assert.deepEqual(preview.selected.map(d => d.id), requested);
    const staged = stageCollective(replay.game, [], order);
    assert.deepEqual(staged.drafts, [order]);
    const settled = advanceGameWeek(runtime, replay.game, replay.economy, [], [], staged.drafts);
    const events = militaryEvents(settled.game, 'fra');
    assert.deepEqual(events.filter(e => e.kind === 'retreat').map(e => e.divisionId).sort(), [...requested].sort());
    const report = readWeeklyReport(settled.game, settled.economy)!;
    const names = requested.map(id => settled.game.divisions.find(d => d.id === id)!.name);
    assert.deepEqual(report.militaryEvents.filter(e => e.title.endsWith('disengaged as ordered')).map(e => e.title).sort(),
      names.map(name => name + ' disengaged as ordered').sort());
    const continuing = participants.filter(id => !requested.includes(id));
    const fronts = settled.game.strategicLand!.fronts;
    assert.deepEqual(fronts.flatMap(f => f.sides[0]).sort(), continuing);
    assert.deepEqual(events.filter(e => e.kind === 'loss').map(e => e.divisionId).sort(), continuing);
    if (continuing.length) {
      assert.equal(fronts[0].id, front.id);
      assert.equal(fronts[0].rounds, 3);
      assert.deepEqual(militarySelection(settled.game, 'fra', continuing).map(d => [d.status, d.strength]),
        [['engaged', 22090], ['engaged', 20765]]);
    }
    assert.deepEqual(militarySelection(settled.game, 'fra', requested).map(d => [d.status, d.strength]),
      militarySelection(replay.game, 'fra', requested).map(d => ['recovering', d.strength]));
  }
});

test('v2 full-map fallback avoids a simultaneously contested province and preserves the Polish save and report', async () => {
  const opening = startEuropeGame(runtime, 'pol');
  assert.equal(opening.game.strategicLand, undefined);
  const oldMatch = startStrategicLand(opening.game);
  assert.equal(oldMatch.strategicLand!.rules, 'strategic-land-v1');
  assert.throws(() => startStrategicLand(oldMatch, 'strategic-land-v2'), /new match/);
  // Synthetic weakened garrisons on the actual 46-province movement graph. The package stays immutable.
  const game = startStrategicLand(structuredClone(opening.game), 'strategic-land-v2');
  const garrison = game.divisions.filter(d => d.regionId === 'deu-no');
  assert.equal(garrison.length, 2);
  garrison.forEach(d => { d.manpower = 6000; });
  const primary = 'pol-pza-division-1', support = 'pol-pdz-division-1';
  const attack = (unit: string, targetRegionId: string): CollectiveOrder => ({
    id: unit, countryId: 'pol', week: 1, divisionIds: [unit], action: { kind: 'attack', targetRegionId },
  });
  const orders = [attack(primary, 'deu-no'), attack(support, 'deu-mo')];
  const next = advanceGameWeek(runtime, game, opening.economy, [], [], orders);
  assert.deepEqual(next.game, advanceGameWeek(runtime, game, opening.economy, [], [], [...orders].reverse()).game);
  const exits = game.regions.find(r => r.id === 'deu-no')!.adjacentRegionIds;
  assert.ok(exits.includes('deu-mo') && exits.includes('deu-nor'));
  for (const defender of garrison) {
    const survivor = next.game.divisions.find(d => d.id === defender.id)!;
    assert.equal(survivor.regionId, 'deu-nor');
    assert.equal(survivor.manpower, 6000);
  }
  assert.equal(next.game.regions.find(r => r.id === 'deu-no')!.ownerId, 'pol');
  assert.ok(!readWeeklyReport(next.game, next.economy)!.militaryEvents.some(e => e.title.includes('Germany · Division')));
  const front = next.game.strategicLand!.fronts[0];
  const withdraw: CollectiveOrder = { id: 'exit', countryId: 'pol', week: next.game.week,
    divisionIds: [support], action: { kind: 'disengage' } };
  const drafts = { ...emptyDrafts(), collective: [withdraw] };
  const save = await encodeGameSave(runtime, { ...next, drafts });
  const restored = restoreGameSave(runtime, await decodeGameSave(save, async () => europe));
  assert.deepEqual(restored.game.strategicLand, next.game.strategicLand);
  assert.equal(restored.game.strategicLand!.rules, 'strategic-land-v2');
  assert.deepEqual(restored.drafts, drafts);
  assert.deepEqual(readWeeklyReport(restored.game, restored.economy), readWeeklyReport(next.game, next.economy));
  const settled = advanceGameWeek(runtime, restored.game, restored.economy, [], [], restored.drafts.collective);
  assert.deepEqual(settled, advanceGameWeek(runtime, next.game, next.economy, [], [], [withdraw]));
  assert.ok(!settled.game.strategicLand!.fronts.some(f => f.id === front.id));

  const failAfterMilitary: typeof api.advanceWeekTogether = input => {
    const proposed = input.advanceGame(input.game);
    assert.deepEqual(proposed, settled.game);
    throw new Error('injected after v2 settlement');
  };
  assert.throws(() => advanceGameWeek({ ...runtime, api: { ...api, advanceWeekTogether: failAfterMilitary } },
    restored.game, restored.economy, [], [], restored.drafts.collective), /injected after v2/);
  assert.equal(await encodeGameSave(runtime, restored), save);

  const envelope = JSON.parse(save);
  for (const corrupt of [
    (land: NonNullable<GameState['strategicLand']>) => { delete land.fronts[0].committed; },
    (land: NonNullable<GameState['strategicLand']>) => { land.fronts[0].committed![support] = 0; },
    (land: NonNullable<GameState['strategicLand']>) => { land.fronts[0].committed![support] = 25001; },
    (land: NonNullable<GameState['strategicLand']>) => { land.fronts[0].committed![support] = 24999.5; },
    (land: NonNullable<GameState['strategicLand']>) => { land.fronts[0].committed![primary] = 25000; },
    (land: NonNullable<GameState['strategicLand']>) => { delete land.fronts[0].committed![support]; land.fronts[0].committed![primary] = 25000; },
    (land: NonNullable<GameState['strategicLand']>) => { land.readiness[support].baseline = 25001; },
    (land: NonNullable<GameState['strategicLand']>) => { land.rules = 'strategic-land-v1'; },
    (land: NonNullable<GameState['strategicLand']>) => { land.rules = 'unknown' as never; },
  ]) {
    const data = JSON.parse(envelope.payload);
    corrupt(data.game.strategicLand);
    const payload = JSON.stringify(data);
    const tampered = JSON.stringify({ ...envelope, payload, checksum: createHash('sha256').update(payload).digest('hex') });
    await assert.rejects(() => decodeGameSave(tampered, async () => europe), /invalid|unsupported/i);
  }
});

test('v2 SAVE-01 before and after suspended closure preserves the report, recovery and rematch conditions', async () => {
  const opening = startEuropeGame(runtime, 'fra');
  let session = { ...opening, game: startStrategicLand(opening.game, 'strategic-land-v2') };
  while (session.game.week < 6) session = advanceGameWeek(runtime, session.game, session.economy, []);
  const attack = coordinated(session.game, 'frontier', [division(1), division(2)], { kind: 'attack', targetRegionId: 'deu-bw' });
  session = advanceGameWeek(runtime, session.game, session.economy, [], [], [attack]);
  const front = session.game.strategicLand!.fronts[0];
  front.suspended = 6;
  front.blocked[0] = 3;
  session.game.divisions.find(d => d.id === division(1))!.manpower = 14500;
  const leave = coordinated(session.game, 'individual-exit', [division(1)], { kind: 'disengage', fallbackRegionId: 'fra-idf' });
  const before = await encodeGameSave(runtime, { ...session, drafts: { ...emptyDrafts(), collective: [leave] } });
  const load = async (record: string) => restoreGameSave(runtime, await decodeGameSave(record, async () => europe));
  const resumed = await load(before);
  const closed = advanceGameWeek(runtime, session.game, session.economy, [], [], [leave]);
  const replay = advanceGameWeek(runtime, resumed.game, resumed.economy, [], [], resumed.drafts.collective);
  const encode = (match: typeof closed) => encodeGameSave(runtime, { ...match, drafts: emptyDrafts() });
  const after = await encode(closed);
  assert.equal(await encode(replay), after);
  const restored = await load(after);
  const report = readWeeklyReport(restored.game, restored.economy)!;
  assert.deepEqual(report, readWeeklyReport(closed.game, closed.economy));
  const closure = report.militaryEvents.filter(e => e.title.includes('engagement ended'));
  assert.equal(closure.length, 1);
  assert.match(closure[0].message, /hold their positions.*No territory changed hands.*not resume automatically.*new order/);
  assert.equal(closure[0].engagementId, undefined);
  assert.deepEqual(restored.game.regions, resumed.game.regions);
  assert.deepEqual(restored.game.divisions.map(d => d.manpower), resumed.game.divisions.map(d => d.manpower));
  assert.deepEqual(restored.game.strategicLand!.rematches, closed.game.strategicLand!.rematches);
  assert.equal(restored.game.strategicLand!.readiness[division(1)].eligibleWeek, 9);
  const renewed = coordinated(restored.game, 'fresh-order', [division(2)], attack.action);
  assert.deepEqual(stageCollective(restored.game, [], renewed).reasons, []);
  const again = advanceGameWeek(runtime, restored.game, restored.economy, [], [], [renewed]);
  assert.equal(again.game.strategicLand!.fronts[0].committed![division(2)], restored.game.divisions.find(d => d.id === division(2))!.manpower);
  assert.equal(await encode(again), await encode(advanceGameWeek(runtime, closed.game, closed.economy, [], [], [renewed])));

  // Rechecksum malformed snapshots so corruption is caught by semantic validation.
  const envelope = JSON.parse(after);
  type Land = NonNullable<GameState['strategicLand']>;
  for (const corrupt of [
    (land: Land) => { land.rules = 'strategic-land-v1'; },
    (land: Land) => { delete land.rematches; },
    (land: Land) => { land.rematches![0].suspendedWeek = restored.game.week; },
    (land: Land) => { land.rematches![0].withdrawalOrigins = [['unknown'], []]; },
    (land: Land) => { land.rematches!.push(land.rematches![0]); },
    (land: Land) => { land.events.find(e => e.kind === 'suspension-closed')!.countryId = 'ita'; },
    (land: Land) => { land.events.find(e => e.kind === 'suspension-closed')!.amount = 42; },
    (land: Land) => { land.events = land.events.filter(e => !(e.kind === 'suspension-closed' && e.countryId === 'deu')); },
  ]) {
    const data = JSON.parse(envelope.payload);
    corrupt(data.game.strategicLand);
    const payload = JSON.stringify(data);
    await assert.rejects(() => load(JSON.stringify({ ...envelope, payload, checksum: createHash('sha256').update(payload).digest('hex') })), /invalid|incomplete/i);
  }
  assert.equal(await encode(closed), after);
});
