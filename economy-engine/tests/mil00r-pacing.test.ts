import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { ExternalEffect, ReplacementReceipt } from '../src/index.ts';
import { cloneEconomy } from '../src/index.ts';
import type { CountryEconomyView, EconomySession, MilitaryResourcesView } from '../src/integration/index.ts';
import {
  advanceWeekTogether, fictionalGameWorld, getMilitaryResources, loadEconomySession, startEconomyFromSave, withPlayerCountry,
} from '../src/integration/index.ts';

/**
 * MIL-00R-ECONOMY: paced replacement orders (design section 13.3) and the debt spikes they remove.
 *
 * Pacing is calculated game-side by the recovery adapter (Codex). This file holds a minimal adapter emulator so the
 * economy side can be verified end to end, through the session API, with the exact approved formula:
 *
 *   order[g] = min(total owed[g], new obligations[g] + max(probeBp x opening owed[g], factor x last week's delivery[g]))
 *
 * where `opening owed` is the backlog before this week's new obligations (the study's historical variant used the owed
 * balance after them), factor 2 and probeBp 200, from the previous week's applied receipt only. Lines whose last
 * buying price is above the reservation price (4 x the match-start price, E-18) are not ordered that week.
 */

const PACE = { factor: 2, probeBp: 200 };
const RESERVATION_X = 4;
const MILITARY_GOODS = ['small_arms', 'munitions', 'military_vehicles', 'military_aircraft', 'naval_vessels'];
const LAND_EQUIPMENT = ['small_arms', 'munitions', 'military_vehicles'];

/** The approved pacing rule for one good. */
function pacedQuantity(openingOwed: number, newObligation: number, lastDelivered: number, rule = PACE): number {
  const totalOwed = openingOwed + newObligation;
  return Math.min(totalOwed, newObligation + Math.max(openingOwed * rule.probeBp / 10000, rule.factor * lastDelivered));
}

interface Pending {
  week: number;
  requestId: string;
  ordered: Record<string, number>;
  supportValue: number;
  supportPrices: Record<string, number>;
}

/**
 * Minimal recovery-adapter emulator: an E-17 ledger (owed per equipment good), the support value backlog, the E-18
 * pre-filter, and either paced or whole-backlog orders. Recruits, credits and refits are not modelled: the economy only
 * sees orders and returns receipts. Every order is checked against the formula when its receipt is applied.
 */
class AdapterEmulator {
  readonly owed: Record<string, number> = {};
  readonly lastDelivered: Record<string, number> = {};
  readonly setQty: Record<string, number> = {};
  readonly reference: Record<string, number>;
  readonly support: { goodId: string; weight: number }[];
  readonly supportPerSet: number;
  readonly deflator0: number;
  supportBacklog = 0;
  obligations = 0;
  delivered = 0;
  weeks = 0;
  skipped = 0;
  rejected = 0;
  private pending: Pending | null = null;

  readonly countryId: string;
  readonly equipment: string[];
  readonly mode: 'paced' | 'backlog' | 'none';

  constructor(countryId: string, equipment: string[], opening: MilitaryResourcesView, setCost: number, mode: 'paced' | 'backlog' | 'none') {
    this.countryId = countryId;
    this.equipment = equipment;
    this.mode = mode;
    this.reference = { ...opening.buyPrices };
    this.deflator0 = opening.gdpDeflator;
    const mix = opening.militaryMix;
    const equipmentShare = mix.filter(entry => equipment.includes(entry.goodId)).reduce((total, entry) => total + entry.share, 0);
    const support = mix.filter(entry => entry.sector !== 'military_industry');
    const supportShare = support.reduce((total, entry) => total + entry.share, 0);
    this.support = support.map(entry => ({ goodId: entry.goodId, weight: entry.share / supportShare }));
    // One set at match-start prices: the equipment part in physical units (fixed), the support part as a value.
    for (const entry of mix) {
      if (!equipment.includes(entry.goodId)) continue;
      this.setQty[entry.goodId] = setCost * entry.share / (equipmentShare + supportShare) / this.reference[entry.goodId];
      this.owed[entry.goodId] = 0;
      this.lastDelivered[entry.goodId] = 0;
    }
    this.supportPerSet = setCost * supportShare / (equipmentShare + supportShare);
  }

  /** Effects for this week: `sets` new funded replacements (their obligations are added now). */
  plan(view: MilitaryResourcesView, sets: number, personnelCost: number): ExternalEffect[] {
    const week = view.week;
    const requestId = `${this.countryId}:${week}`;
    const lines: { goodId: string; quantity: number; maxUnitPrice: number | null }[] = [];
    const ordered: Record<string, number> = {};
    const index = view.gdpDeflator / this.deflator0;
    const supportValue = this.mode === 'none' ? 0 : sets * this.supportPerSet * index + this.supportBacklog;
    if (this.mode !== 'none') {
      this.obligations += sets;
      for (const goodId of this.equipment) {
        const opening = this.owed[goodId];
        const fresh = sets * this.setQty[goodId];
        this.owed[goodId] = opening + fresh;
        const maxUnitPrice = RESERVATION_X * this.reference[goodId];
        // E-18 pre-filter on last week's buying price.
        if (view.buyPrices[goodId] > maxUnitPrice) { this.skipped++; continue; }
        const quantity = this.mode === 'paced' ? pacedQuantity(opening, fresh, this.lastDelivered[goodId]) : this.owed[goodId];
        if (quantity > 0) { lines.push({ goodId, quantity, maxUnitPrice }); ordered[goodId] = quantity; }
      }
    }
    const supportPrices: Record<string, number> = {};
    for (const entry of this.support) {
      supportPrices[entry.goodId] = view.buyPrices[entry.goodId];
      const quantity = supportValue * entry.weight / view.buyPrices[entry.goodId];
      if (quantity > 0) lines.push({ goodId: entry.goodId, quantity, maxUnitPrice: null });
    }
    this.pending = { week, requestId, ordered, supportValue, supportPrices };
    return [
      { type: 'replacement-procurement', countryId: this.countryId, requestId, lines },
      { type: 'military-personnel-cost', countryId: this.countryId, value: personnelCost * index },
    ];
  }

  /** Post-settlement step: apply this week's receipt exactly once. */
  settle(receipts: ReplacementReceipt[] | undefined): ReplacementReceipt {
    const pending = this.pending;
    assert.ok(pending, 'a receipt without an order');
    const receipt = receipts?.find(entry => entry.countryId === this.countryId);
    assert.ok(receipt, `no receipt for week ${pending.week}`);
    assert.equal(receipt.week, pending.week);
    assert.equal(receipt.requestId, pending.requestId);
    assert.ok(receipt.personnelCost !== null);
    let supportPaid = 0;
    for (const entry of receipt.lines) {
      assert.ok(entry.delivered <= entry.funded - entry.rejected);
      assert.ok(Number.isFinite(entry.paid) && entry.paid >= 0);
      if (this.equipment.includes(entry.goodId)) {
        // The economy settles exactly the quantity the formula gave; nothing is added or substituted.
        assert.equal(entry.ordered, pending.ordered[entry.goodId]);
        this.owed[entry.goodId] = Math.max(0, this.owed[entry.goodId] - entry.delivered);
        this.delivered += entry.delivered / this.setQty[entry.goodId] / this.equipment.length;
        if (entry.rejected > 0) this.rejected++;
      } else supportPaid += entry.delivered * pending.supportPrices[entry.goodId];
    }
    for (const goodId of this.equipment) this.lastDelivered[goodId] = receipt.lines.find(entry => entry.goodId === goodId)?.delivered ?? 0;
    this.supportBacklog = Math.max(0, pending.supportValue - supportPaid);
    this.weeks++;
    this.pending = null;
    return receipt;
  }

  owedSets(): number {
    return Math.max(...this.equipment.map(goodId => this.owed[goodId] / this.setQty[goodId]));
  }
}

/** Game state of the combined turn (regions keep their owners: no occupation in these fixtures). */
function gameOf(session: EconomySession) {
  return { week: session.week, regions: session.summary.regions.map(region => ({ id: region.regionId, ownerId: region.controllerId })) };
}

function nextWeek(session: EconomySession, effects: ExternalEffect[]): EconomySession {
  return advanceWeekTogether({ game: gameOf(session), session, effects, advanceGame: game => ({ ...game, week: game.week + 1 }) }).session;
}

function countryView(session: EconomySession, countryId: string): CountryEconomyView {
  return session.summary.countries.find(entry => entry.countryId === countryId)!;
}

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

// ---------------------------------------------------------------------------------------------------------------------
// Diagnostic integration fixture: BASKET-CALIBRATION.md's moderate shortage, France, draft.3 (design 8.5 and 13).

interface RunResult {
  rows: { week: number; debt: number; treasury: number; gdpYear: number; centralBank: number }[];
  adapter: AdapterEmulator;
}

/**
 * France from week 1 of the immutable draft.3 package, through `advanceWeekTogether`. From the turn of week 12 (whose
 * settlement is week 13, the study's war start) every other country refuses to export military goods to France and its
 * military industry keeps 30% of its yield. The adapter adds 100 new sets a week, worth 0.4 at week-1 prices (the
 * study's replacement cost), and a recurring personnel cost of 0.05. 'none' sends the same personnel cost and an empty
 * request, to isolate the effect of the replacement orders.
 */
function runFrance(mode: 'paced' | 'backlog' | 'none'): RunResult {
  const text = readFileSync(new URL('../../scenarios/europe-2023/1.0.0-draft.3/week1.session.json', import.meta.url), 'utf8');
  let session = withPlayerCountry(loadEconomySession(text), 'fra');
  const adapter = new AdapterEmulator('fra', LAND_EQUIPMENT, getMilitaryResources(session, 'fra'), 0.004, mode);
  const rows: RunResult['rows'] = [];
  for (let week = 1; week <= 155; week++) {
    const effects: ExternalEffect[] = [];
    if (week === 12) {
      // Test harness: the embargo is other countries' sanctions, which only they can command (as `set-sanction`).
      const state = cloneEconomy(session.state);
      const c = state.countries.findIndex(country => country.id === 'fra');
      for (let o = 0; o < state.countries.length; o++) {
        if (o === c) continue;
        for (const goodId of MILITARY_GOODS) {
          state.sanctions.push({ imposer: o, target: c, good: state.config.goods.findIndex(good => good.id === goodId), imports: false, exports: true });
        }
      }
      state.sanctions.sort((a, b) => (a.imposer - b.imposer) || (a.target - b.target) || (a.good - b.good));
      session = { ...session, state };
      for (const region of session.summary.regions) {
        if (region.controllerId !== 'fra') continue;
        for (const goodId of MILITARY_GOODS) effects.push({ type: 'production-shock', zoneId: region.regionId, goodId, factor: 0.3, recoveryWeeks: 0 });
      }
    }
    if (week >= 12) effects.push(...adapter.plan(getMilitaryResources(session, 'fra'), 100, 0.05));
    session = nextWeek(session, effects);
    if (week >= 12) adapter.settle(session.summary.replacementReceipts);
    const view = countryView(session, 'fra');
    rows.push({ week: session.week, debt: view.debt, treasury: view.treasury, gdpYear: view.debt / view.debtToGdp, centralBank: view.budget.detail.borrowedFromCentralBank });
  }
  return { rows, adapter };
}

function largestWeeklyRise(rows: RunResult['rows']): number {
  let largest = 0;
  for (let k = 12; k < rows.length; k++) largest = Math.max(largest, 100 * (rows[k].debt / rows[k].gdpYear - rows[k - 1].debt / rows[k - 1].gdpYear));
  return largest;
}

test('diagnostic fixture: whole-backlog orders reproduce the debt spikes; the approved paced orders remove them', { timeout: 600_000 }, () => {
  const none = runFrance('none');
  const backlog = runFrance('backlog');
  const paced = runFrance('paced');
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
  // and gross debt moving with debt net of the treasury's cash (no large idle cash).
  const rise = largestWeeklyRise(paced.rows);
  assert.ok(rise <= 1, `largest weekly rise ${rise.toFixed(3)} points`);
  assert.ok(war(paced.rows).every(row => row.centralBank === 0), 'no central-bank borrowing');
  let cashGap = 0;
  paced.rows.forEach((row, k) => {
    const base = none.rows[k];
    const gross = (row.debt - base.debt) / row.gdpYear;
    const net = (row.debt - row.treasury - (base.debt - base.treasury)) / row.gdpYear;
    cashGap = Math.max(cashGap, 100 * Math.abs(gross - net));
  });
  const last = paced.rows.length - 1;
  const endGap = 100 * Math.abs(paced.rows[last].treasury - none.rows[last].treasury) / paced.rows[last].gdpYear;
  assert.ok(cashGap <= 1, `extra cash held because of paced orders stays below 1 point of GDP (max ${cashGap.toFixed(3)})`);
  assert.ok(endGap <= 0.25, `and is small at the end (${endGap.toFixed(3)} points)`);

  // Paced orders still deliver: the backlog is no larger than with whole-backlog orders by more than a few weeks' intake.
  assert.equal(paced.adapter.weeks, 144);
  assert.ok(paced.adapter.delivered > 0.9 * backlog.adapter.delivered, `paced ${paced.adapter.delivered} against ${backlog.adapter.delivered} sets delivered`);
  console.log(`# fixture: largest weekly gross-debt rise ${spikes.toFixed(2)} pp (whole backlog) -> ${rise.toFixed(3)} pp (paced); `
    + `central-bank borrowing ${backlogCentralBank.toFixed(1)} -> 0; extra cash max ${cashGap.toFixed(3)} pp, end ${endGap.toFixed(3)} pp; `
    + `sets delivered ${backlog.adapter.delivered.toFixed(0)} -> ${paced.adapter.delivered.toFixed(0)} of ${paced.adapter.obligations}`);
});
