import test from 'node:test';
import assert from 'node:assert/strict';
import { CampaignClock, DAY } from '../../src/game/campaignClock.ts';
import { localControl, nextDay, openDay, synthetic, validateWorld } from './territory.ts';
import type { Change } from './territory.ts';

const clock = () => new CampaignClock({ firstDay: '2028-01-01', speed: 1 });
function control(day: number, province: string, economic = 'Q'): Change {
  return { kind: 'control', id: province + day, day, province, administrative: economic, economic, military: 'P' };
}

test('A · distinct levels, unique identifiers and one physical parent', () => {
  const w = synthetic(360);
  assert.deepEqual([w.powers.length, w.territories.length, w.provinces.length], [1, 360, 720]);
  w.provinces[0].territory = 'absent';
  assert.throws(() => validateWorld(w), /province/);
  w.provinces[0].territory = 'A';
  w.provinces[0].id = 'P';
  assert.throws(() => validateWorld(w), /duplicate/);
});

for (const [returnDay, expected] of [[0, [120, 90]], [4, [160, 50]], [7, [130, 80]]] as const) {
  test('A · F1 dated control, return on D' + returnDay + ' (0 = replay only)', () => {
    const port = clock();
    port.advanceTo(7n * DAY);
    let world = synthetic(1);
    for (const p of world.provinces) p.economic = 'P';
    const totals = [0, 0];
    for (let d = 1; d <= 7; d++) {
      const events = d === 3 ? [control(3, 'Nord')] : d === 6 ? [control(6, 'Sud')] :
        d === returnDay ? [control(d, 'Nord', 'P')] : [];
      world = nextDay(port, day => openDay(world, day, events))!;
      if (d === 4) world = JSON.parse(JSON.stringify(world));
      for (const p of world.provinces) {
        totals[p.economic === 'P' ? 0 : 1] += p.id === 'Nord' ? 10 : 20;
        assert.equal(p.legalOwner, 'P');
        assert.equal(p.military, 'P');
      }
      if (d === 4 && !returnDay) assert.deepEqual(totals, [100, 20]);
    }
    assert.deepEqual(totals, expected);
    assert.equal(world.territories[0].status, 'contested');
    assert.equal(localControl(world, world.territories[0]), false);
    assert.equal(world.provinces[0].version, returnDay ? 3 : 2);
    assert.equal(world.provinces[1].version, 2);
    assert.equal(port.status.confirmed, 7);
  });
}

test('A · isolated occupation, abort, retry and explicit resolution without cession', () => {
  const initial = synthetic();
  const port = clock();
  assert.equal(nextDay(port, d => openDay(initial, d)), null);
  port.advanceTo(3n * DAY);
  const event = { ...control(1, 'Nord'), administrative: 'P', economic: 'A', military: 'Q' };
  assert.throws(() => nextDay(port, day => openDay(initial, day, [event, control(1, 'Sud', 'X')])), /province/);
  assert.deepEqual(initial, synthetic());
  assert.equal(port.status.confirmed, 0);
  const one = nextDay(port, day => openDay(initial, day, [event]))!;
  assert.equal(one.provinces[0].militarySince, 1);
  assert.equal(one.provinces[0].version, 1);
  assert.deepEqual(one.territories, initial.territories);
  const two = nextDay(port, day => openDay(one, day, [control(2, 'Nord')]))!;
  const end: Change = { id: 'peace', kind: 'resolve', day: 3, territory: 'A' };
  assert.throws(() => nextDay(port, day => openDay(two, day, [end])), /Resolution/);
  const three = nextDay(port, day => openDay(two, day, [control(3, 'Nord', 'A'), end]))!;
  assert.equal(three.territories[0].status, 'constituent');
  assert.equal(three.territories[0].mandate.version, 3);
  assert.deepEqual(three.territories[1], initial.territories[1]);
  assert.equal(three.changes.length, 4);
});
