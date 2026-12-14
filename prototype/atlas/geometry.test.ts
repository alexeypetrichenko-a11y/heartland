import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { greatCircle } from './measure.ts';
import { island } from './island.ts';
import { createInitialState } from '../../src/game/initialState.ts';

test('Short great-circle crossing, poles and antipodes', () => {
  assert.equal(greatCircle([179, 0], [-179, 0]).km, 222);
  assert.equal(greatCircle([0, 90], [90, 90]).km, 0);
  assert.equal(greatCircle([0, 0], [180, 0]).km, 20015);
  assert.equal(greatCircle([-121, 31], [-121, 31]).km, 0);
  const arc = greatCircle([0, 0], [90, 0]);
  assert.equal(arc.km, 10008);
  assert.ok(Math.abs(arc.path[60][0] - 45) < 1e-8);
});
test('Fictional geometry fits the texture bounds', () => {
  for (const a of island)
    for (const ring of a.rings)
      for (const [lon, lat] of ring) {
        assert.ok(lon >= -56 && lon <= -30 && lat >= 26 && lat <= 42);
      }
});
test('Shared coastline segments match the game adjacency graph', () => {
  const game = createInitialState();
  const segments = island.map((a) => {
    const lines = new Set<string>();
    for (const ring of a.rings) {
      for (let i = 1; i < ring.length; i++) lines.add([ring[i - 1].join(','), ring[i].join(',')].sort().join('|'));
    }
    return { id: a.id, lines };
  });
  assert.deepEqual(
    segments.map((s) => s.id),
    game.regions.map((r) => r.id),
  );
  for (const a of segments) {
    const links = segments.filter((b) => a !== b && [...a.lines].some((l) => b.lines.has(l))).map((b) => b.id);
    assert.deepEqual(links.sort(), [...game.regions.find((r) => r.id === a.id)!.adjacentRegionIds].sort());
  }
});
