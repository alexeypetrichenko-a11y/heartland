import assert from 'node:assert/strict';
import test from 'node:test';
import { emptyDrafts } from '../game/playerDrafts.ts';
import { collectiveReasons, stageCollective, startStrategicLand } from '../game/strategicLand.ts';
import { createInitialState } from '../game/initialState.ts';
import { selectCountry } from '../game/selectCountry.ts';
import { pendingFormations, updatePendingFormations } from './strategicDrafts.ts';

test('explicit replacement can span individual and collective strategic drafts without rewriting unrelated orders', () => {
  const game = startStrategicLand(selectCountry(createInitialState(), 'alden'));
  const first = game.divisions.find(d => d.ownerId === 'alden')!;
  const second = { ...first, id: 'reserve' };
  game.divisions.push(second);
  game.strategicLand!.readiness[second.id] = { ...game.strategicLand!.readiness[first.id] };
  const individual = { type: 'set-military-order', countryId: 'alden', divisionId: first.id, order: { kind: 'defend' } } as const;
  const bundle = { id: 'individual/' + first.id, countryId: 'alden', week: 1, divisionIds: [second.id], action: { kind: 'defend' } } as const;
  const drafts = { ...emptyDrafts(), military: [individual], collective: [{ ...bundle, divisionIds: [second.id] }] };
  const pending = pendingFormations(drafts, 1);
  assert.equal(new Set(pending.orders.map(order => order.id)).size, 2);
  assert.deepEqual(updatePendingFormations(drafts, pending, pending.orders), drafts);
  const proposed = { ...bundle, id: 'replacement', divisionIds: [first.id, second.id] };
  assert.deepEqual(collectiveReasons(game, proposed), []);
  const valid = stageCollective(game, pending.orders, proposed);
  assert.equal(valid.replaced?.length, 2);
  assert.deepEqual(updatePendingFormations(drafts, pending, valid.drafts), { ...emptyDrafts(), collective: [proposed] });
  const invalid = stageCollective(game, pending.orders, { ...proposed, divisionIds: [first.id, 'missing'] });
  assert.equal(invalid.reasons.length, 1);
  assert.deepEqual(updatePendingFormations(drafts, pending, invalid.drafts), drafts);
});
