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
