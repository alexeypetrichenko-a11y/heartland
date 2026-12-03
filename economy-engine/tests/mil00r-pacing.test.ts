import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { ExternalEffect } from '../src/index.ts';
import { fictionalGameWorld, getMilitaryResources, startEconomyFromSave } from '../src/integration/index.ts';
import {
  AdapterEmulator, extraCash, LAND_EQUIPMENT, largestWeeklyRise, nextWeek, pacedQuantity, runModerateShortage,
  TREASURY_CASH_BOUNDS,
} from './mil00r-emulator.ts';
import type { RunResult } from './mil00r-emulator.ts';

/**
 * MIL-00R-ECONOMY: paced replacement orders (design section 13.3) and the debt spikes they remove. The adapter emulator
 * and the moderate-shortage fixture are in ./mil00r-emulator.ts.
 */

// ---------------------------------------------------------------------------------------------------------------------

test('the approved pacing rule, on worked examples', () => {
  // Opening backlog 100, 10 new: 10 + max(2% x 100, 2 x last delivery), never more than everything owed.
  assert.equal(pacedQuantity(100, 10, 0), 12);
  assert.equal(pacedQuantity(100, 10, 0.5), 12);
  assert.equal(pacedQuantity(100, 10, 5), 20);
  assert.equal(pacedQuantity(100, 10, 80), 110);
  assert.equal(pacedQuantity(0, 10, 0), 10, 'no backlog: exactly the new obligations');
  assert.equal(pacedQuantity(0, 0, 3), 0, 'nothing owed: nothing ordered');
  assert.equal(pacedQuantity(50, 0, 0), 1, 'a Hold week still probes the backlog');
  // The study's historical variant probed the owed balance after the new obligations (2% of 110).
  assert.notEqual(pacedQuantity(100, 10, 0), 10 + 0.02 * 110);
});

test('prolonged shortage, then recovery: owed equipment builds up, is never lost, and arrives once supply returns', () => {
  // Fictional scenario, the player's country Alden; land equipment loses 90% of its yield everywhere in weeks 4-43.
  const save = readFileSync(new URL('../scenarios/fictional-week1.economy.json', import.meta.url), 'utf8');
  let session = startEconomyFromSave(save, fictionalGameWorld('alden'));
  const adapter = new AdapterEmulator('alden', LAND_EQUIPMENT, getMilitaryResources(session, 'alden'), 0.0004, 'paced');
  let peak = 0;
  let owedAtRecovery = 0;
  let clearedWeek = 0;
  for (let week = 1; week <= 110; week++) {
    const effects: ExternalEffect[] = [];
    const shock = week === 4 ? 0.1 : week === 44 ? 10 : 0;
    if (shock) for (const region of session.summary.regions) for (const goodId of LAND_EQUIPMENT) effects.push({ type: 'production-shock', zoneId: region.regionId, goodId, factor: shock, recoveryWeeks: 0 });
    effects.push(...adapter.plan(getMilitaryResources(session, 'alden'), week >= 2 && week <= 70 ? 25 : 0, 0.002));
    session = nextWeek(session, effects);
    adapter.settle(session.summary.replacementReceipts);
    peak = Math.max(peak, adapter.owedSets());
    if (week === 43) owedAtRecovery = adapter.owedSets();
    if (week > 43 && clearedWeek === 0 && adapter.owedSets() < 1e-6) clearedWeek = week;
  }
  console.log(`# shortage: ${owedAtRecovery.toFixed(0)} sets owed when supply returned (peak ${peak.toFixed(0)}); `
    + `${adapter.skipped} lines skipped and ${adapter.rejected} refused at the reservation price; backlog cleared in week ${clearedWeek}`);
  assert.ok(owedAtRecovery > 200 && owedAtRecovery > 0.5 * peak, `a backlog built up during the shortage (${owedAtRecovery} sets owed, peak ${peak})`);
  assert.ok(adapter.skipped + adapter.rejected > 0, 'the reservation price acted during the shortage');
  assert.ok(adapter.owedSets() < 1e-6, `everything owed was delivered after recovery (${adapter.owedSets()} sets left)`);
  assert.ok(Math.abs(adapter.delivered - adapter.obligations) <= 1e-9 * adapter.obligations, 'nothing was lost or created');
});

test('diagnostic fixture: whole-backlog orders reproduce the debt spikes; the approved paced orders remove them', { timeout: 600_000 }, () => {
  const none = runModerateShortage('fra', 'none');
  const backlog = runModerateShortage('fra', 'backlog');
  const paced = runModerateShortage('fra', 'paced');
  const war = (rows: RunResult['rows']) => rows.filter(row => row.week >= 13);

  // Reference: no replacement orders. No central-bank lending to the state at all.
  assert.ok(war(none.rows).every(row => row.centralBank === 0));
  assert.ok(largestWeeklyRise(none.rows) < 0.5);

  // The previously identified defect: ordering everything owed when prices dip under the reservation price.
  const spikes = largestWeeklyRise(backlog.rows);
  const backlogCentralBank = war(backlog.rows).reduce((total, row) => total + row.centralBank, 0);
  assert.ok(spikes > 5, `whole-backlog orders raise gross debt by ${spikes.toFixed(2)} points in a week`);
  assert.ok(backlogCentralBank > 0, 'and make the state borrow from its central bank');

  // The approved remedy (design 8.5): no weekly rise above about 1 point, no central-bank borrowing because of the orders,
  // and gross debt moving with debt net of the treasury's cash: the proposed revised bounds (MIL-00R-ECONOMY.md 6.1).
  const rise = largestWeeklyRise(paced.rows);
  assert.ok(rise <= TREASURY_CASH_BOUNDS.weeklyDebtRise, `largest weekly rise ${rise.toFixed(3)} points`);
  assert.ok(war(paced.rows).every(row => row.centralBank === 0), 'no central-bank borrowing');
  const cash = extraCash(paced.rows, none.rows, TREASURY_CASH_BOUNDS.burstThreshold);
  assert.ok(cash.peak <= TREASURY_CASH_BOUNDS.peak, `extra cash held because of paced orders stays below 1 point of GDP (max ${cash.peak.toFixed(3)})`);
  assert.ok(cash.mean <= TREASURY_CASH_BOUNDS.mean, `and is small on average (${cash.mean.toFixed(3)} points)`);
  assert.ok(cash.longestAbove <= TREASURY_CASH_BOUNDS.longestBurst, `in short bursts (${cash.longestAbove} weeks above 0.25 points)`);
  assert.ok(cash.end <= TREASURY_CASH_BOUNDS.end, `and is small at the end (${cash.end.toFixed(3)} points)`);

  // Paced orders still deliver: the backlog is no larger than with whole-backlog orders by more than a few weeks' intake.
  assert.equal(paced.adapter.weeks, 144);
  assert.ok(paced.adapter.delivered > 0.9 * backlog.adapter.delivered, `paced ${paced.adapter.delivered} against ${backlog.adapter.delivered} sets delivered`);
  console.log(`# fixture: largest weekly gross-debt rise ${spikes.toFixed(2)} pp (whole backlog) -> ${rise.toFixed(3)} pp (paced); `
    + `central-bank borrowing ${backlogCentralBank.toFixed(1)} -> 0; extra cash max ${cash.peak.toFixed(3)} pp, mean ${cash.mean.toFixed(3)} pp, `
    + `longest burst ${cash.longestAbove} weeks, end ${cash.end.toFixed(3)} pp; `
    + `sets delivered ${backlog.adapter.delivered.toFixed(0)} -> ${paced.adapter.delivered.toFixed(0)} of ${paced.adapter.obligations}`);
});
