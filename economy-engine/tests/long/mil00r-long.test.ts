import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { EconomyState, ExternalEffect } from '../../src/index.ts';
import { advanceEconomyInPlace, auditError, autopilotCommands, deserializeEconomy, hashEconomy, serializeEconomy } from '../../src/index.ts';
import { allNumbers, world } from '../helpers.ts';
import { extraCash, largestWeeklyRise, runModerateShortage, TREASURY_CASH_BOUNDS } from '../mil00r-emulator.ts';

/**
 * MIL-00R-ECONOMY over 10,000 weeks (`npm run test:long`): replacement requests and personnel costs every week for three
 * countries, a world shortage of military goods every 500 weeks, and a reservation price fixed in nominal terms. Money is
 * conserved, every receipt keeps its identities, and a save restored after 5,000 weeks replays the next 500 exactly.
 * The reservation coefficient is the adapter's rules data (4 in mil00r-v1); this run uses 1.25 because military prices in
 * the test world never reach four times their opening level (at most 1.9 in the shortages), so refusals are exercised.
 */
const COUNTRIES = ['ostmark', 'khazir', 'norland'];
const RESERVATION_X = 1.25;

function inputs(state: EconomyState, week: number, reference: number): { commands: ReturnType<typeof autopilotCommands>; effects: ExternalEffect[] } {
  const effects: ExternalEffect[] = [];
  if (week % 500 === 250) for (const zone of state.zones) effects.push({ type: 'destroy-stock', zoneId: zone.id, goodId: 'military', fraction: 0.9 });
  for (const countryId of COUNTRIES) {
    effects.push({ type: 'replacement-procurement', countryId, requestId: `${countryId}:${week}`, lines: [
      { goodId: 'military', quantity: 0.02, maxUnitPrice: RESERVATION_X * reference },
      { goodId: 'services', quantity: 0.01, maxUnitPrice: null },
    ] });
    effects.push({ type: 'military-personnel-cost', countryId, value: 0.05 });
  }
  return { commands: autopilotCommands(state), effects };
}

test('10,000 weeks with replacement procurement: conserved, finite, receipts consistent, save/restore exact', { timeout: 900_000 }, () => {
  const state = world();
  const g = state.config.goods.findIndex(good => good.id === 'military');
  const reference = state.zoneGood.buyPrice[g];
  let worstAudit = 0;
  let receipts = 0;
  let refusedWeeks = 0;
  let deliveredWeeks = 0;
  let checkpoint: string | null = null;
  let tail = '';
  for (let week = 1; week <= 10_000; week++) {
    const sample = week % 50 === 0;
    const report = advanceEconomyInPlace(state, inputs(state, week, reference), { audit: week % 25 === 0, report: sample ? 'full' : 'none' });
    assert.equal(report.replacementReceipts?.length, COUNTRIES.length, `week ${week}`);
    for (const receipt of report.replacementReceipts!) {
      assert.equal(receipt.week, state.turn - 1);
      for (const entry of receipt.lines) {
        assert.ok(entry.delivered <= entry.funded - entry.rejected, `week ${week} ${receipt.countryId} ${entry.goodId}`);
        for (const value of [entry.ordered, entry.funded, entry.rejected, entry.delivered, entry.paid]) assert.ok(Number.isFinite(value) && value >= 0);
        if (entry.goodId === 'military') { if (entry.rejected > 0) refusedWeeks++; if (entry.delivered > 0) deliveredWeeks++; }
      }
      const cost = receipt.personnelCost!;
      assert.ok(Number.isFinite(cost.paid) && cost.paid >= 0 && cost.paid === cost.pay + cost.goods);
      receipts++;
    }
    if (sample) {
      worstAudit = Math.max(worstAudit, auditError(report.audit));
      assert.equal(report.audit.negativeValues, 0, `week ${week}`);
      assert.equal(report.audit.nonFiniteValues, 0, `week ${week}`);
    }
    if (week === 5000) checkpoint = serializeEconomy(state);
    if (week === 5500) tail = hashEconomy(state);
  }
  assert.ok(worstAudit < 1e-9, `worst conservation error ${worstAudit}`);
  assert.ok(allNumbers(state).every(Number.isFinite));
  assert.equal(receipts, 30_000);
  assert.ok(deliveredWeeks > 0 && refusedWeeks > 0, `military lines delivered in ${deliveredWeeks} and refused in ${refusedWeeks} country-weeks`);
  const restored = deserializeEconomy(checkpoint!);
  for (let week = 5001; week <= 5500; week++) advanceEconomyInPlace(restored, inputs(restored, week, reference), { report: 'none' });
  assert.equal(hashEconomy(restored), tail, 'save and restore after 5,000 weeks changes nothing');
  console.log(`# long: worst audit ${worstAudit}; military lines delivered in ${deliveredWeeks} and refused in ${refusedWeeks} country-weeks`);
});

test('proposed treasury-cash bounds hold for every draft.3 country with divisions (moderate shortage, paced orders)', { timeout: 900_000 }, () => {
  // France is the fast suite's fixture (tests/mil00r-pacing.test.ts); these are the other five, with orders and personnel
  // cost scaled by annual military budget. MIL-00R-ECONOMY.md section 6.1 lists the results.
  for (const countryId of ['deu', 'gbr', 'ita', 'pol', 'tur']) {
    const none = runModerateShortage(countryId, 'none');
    const paced = runModerateShortage(countryId, 'paced');
    const rise = largestWeeklyRise(paced.rows);
    const cash = extraCash(paced.rows, none.rows, TREASURY_CASH_BOUNDS.burstThreshold);
    const lending = paced.rows.filter(row => row.week >= 13).reduce((total, row) => total + row.centralBank, 0);
    console.log(`# ${countryId}: largest weekly gross-debt rise ${rise.toFixed(3)} pp; extra cash max ${cash.peak.toFixed(3)} pp, `
      + `mean ${cash.mean.toFixed(3)} pp, longest burst ${cash.longestAbove} weeks, end ${cash.end.toFixed(3)} pp; central-bank lending ${lending}`);
    assert.equal(paced.adapter.weeks, 144, `${countryId}: every receipt applied`);
    assert.equal(lending, 0, `${countryId}: no central-bank lending to the state`);
    assert.ok(rise <= TREASURY_CASH_BOUNDS.weeklyDebtRise, `${countryId}: largest weekly rise ${rise}`);
    assert.ok(cash.peak <= TREASURY_CASH_BOUNDS.peak, `${countryId}: peak ${cash.peak}`);
    assert.ok(cash.mean <= TREASURY_CASH_BOUNDS.mean, `${countryId}: mean ${cash.mean}`);
    assert.ok(cash.longestAbove <= TREASURY_CASH_BOUNDS.longestBurst, `${countryId}: burst ${cash.longestAbove}`);
    assert.ok(cash.end <= TREASURY_CASH_BOUNDS.end, `${countryId}: end ${cash.end}`);
  }
});
