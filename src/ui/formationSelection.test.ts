import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import * as api from '../../economy-engine/src/integration/index.ts';
import { readEuropeScenario, startEuropeGame } from '../game/europeScenario.ts';
import { advanceGameWeek } from '../game/economyBridge.ts';
import { emptyDrafts } from '../game/playerDrafts.ts';
import { decodeGameSave, encodeGameSave, restoreGameSave } from '../game/saveFormat.ts';
import { campaignUnits, openingNumbers, selectedFormations } from './formationSelection.ts';

const scenario = await readEuropeScenario({ api }, name => readFile(new URL('../../scenarios/europe-2023/1.0.0-draft.3/' + name, import.meta.url)));
const runtime = { europe: scenario, api };
test('national serials preserve opening identity across reordering, movement, combat and save restore', async () => {
  const numbers = openingNumbers(scenario.fixture.divisions);
  assert.deepEqual(openingNumbers(scenario.fixture.divisions.slice().reverse()), numbers);
  for (const country of scenario.countries) {
    const { game } = startEuropeGame(runtime, country.id);
    const serials = campaignUnits(game).map(unit => numbers.get(unit.id)).sort((a,b) => a! - b!);
    assert.deepEqual(serials, serials.map((_, i) => i + 1));
  }
  const { game, economy } = startEuropeGame(runtime, 'fra');
  const turn = advanceGameWeek(runtime, game, economy, [
    { type: 'set-military-order', countryId: 'fra', divisionId: 'fra-ne-division-1', order: { kind: 'move', targetRegionId: 'fra-idf' } },
    { type: 'set-military-order', countryId: 'fra', divisionId: 'fra-ne-division-2', order: { kind: 'attack', targetRegionId: 'deu-bw' } },
  ]);
  const restored = restoreGameSave(runtime, await decodeGameSave(await encodeGameSave(runtime, { ...turn, drafts: emptyDrafts() }), async () => scenario));
  for (const unit of campaignUnits(restored.game)) assert.equal(numbers.get(unit.id), Number(game.divisions.find(d => d.id === unit.id)!.name.split(' ').at(-1)));
  const selected = selectedFormations(campaignUnits(restored.game), restored.game.divisions.map(unit => unit.id));
  assert.equal(selected.strength, restored.game.divisions.filter(d => d.ownerId === 'fra').reduce((sum, d) => sum + d.manpower, 0));
  assert.ok(selected.roster.every(unit => game.divisions.find(d => d.id === unit.id)?.ownerId === 'fra'));
});

test('enemy movements are invisible to map selection and an embarked formation has no land anchor', () => {
  const { game } = startEuropeGame(runtime, 'fra');
  const changed = { ...game, divisions: game.divisions.map(unit => unit.ownerId === 'fra' ? unit : { ...unit, manpower: 1, regionId: 'fra-idf' }) };
  assert.deepEqual(campaignUnits(changed), campaignUnits(game));
  const embarked = campaignUnits(game, unit => unit.id !== 'fra-ne-division-1').find(unit => unit.id === 'fra-ne-division-1');
  assert.equal(embarked?.status, 'in-transit');
  assert.equal(embarked.regionId, null);
});
