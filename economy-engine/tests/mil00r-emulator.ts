import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { ExternalEffect, ReplacementReceipt } from '../src/index.ts';
import { cloneEconomy } from '../src/index.ts';
import type { CountryEconomyView, EconomySession, MilitaryResourcesView } from '../src/integration/index.ts';
import { advanceWeekTogether, getMilitaryResources, loadEconomySession, withPlayerCountry } from '../src/integration/index.ts';

/**
 * MIL-00R-ECONOMY test support (not a test file): a minimal recovery-adapter emulator with the approved paced orders,
 * and BASKET-CALIBRATION.md's moderate-shortage fixture on draft.3. Used by tests/mil00r-pacing.test.ts and
 * tests/long/mil00r-long.test.ts.
 *
 * Pacing is calculated game-side by the recovery adapter (Codex). The emulator lets the economy side be verified end to
 * end, through the session API, with the exact approved formula:
 *
 *   order[g] = min(total owed[g], new obligations[g] + max(probeBp x opening owed[g], factor x last week's delivery[g]))
 *
 * where `opening owed` is the backlog before this week's new obligations (the study's historical variant used the owed
 * balance after them), factor 2 and probeBp 200, from the previous week's applied receipt only. Lines whose last
 * buying price is above the reservation price (4 x the match-start price, E-18) are not ordered that week.
 */

export const PACE = { factor: 2, probeBp: 200 };
export const RESERVATION_X = 4;
export const MILITARY_GOODS = ['small_arms', 'munitions', 'military_vehicles', 'military_aircraft', 'naval_vessels'];
export const LAND_EQUIPMENT = ['small_arms', 'munitions', 'military_vehicles'];

/** The approved pacing rule for one good. */
export function pacedQuantity(openingOwed: number, newObligation: number, lastDelivered: number, rule = PACE): number {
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
export class AdapterEmulator {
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

export function nextWeek(session: EconomySession, effects: ExternalEffect[]): EconomySession {
  return advanceWeekTogether({ game: gameOf(session), session, effects, advanceGame: game => ({ ...game, week: game.week + 1 }) }).session;
}

export function countryView(session: EconomySession, countryId: string): CountryEconomyView {
  return session.summary.countries.find(entry => entry.countryId === countryId)!;
}

// ---------------------------------------------------------------------------------------------------------------------
// BASKET-CALIBRATION.md's moderate shortage on draft.3 (design 8.5 and 13).

export interface RunResult {
  rows: { week: number; debt: number; treasury: number; gdpYear: number; centralBank: number }[];
  adapter: AdapterEmulator;
}

/**
 * A country (the study: France) from week 1 of the immutable draft.3 package, through `advanceWeekTogether`. From the
 * turn of week 12 (whose settlement is week 13, the study's war start) every other country refuses to export military
 * goods to it and its military industry keeps 30% of its yield. The adapter adds 100 new sets a week, worth 0.4 at
 * week-1 prices (the study's replacement cost), and a recurring personnel cost of 0.05, both scaled by the country's
 * annual military budget against France's. 'none' sends the same personnel cost and an empty request, to isolate the
 * effect of the replacement orders.
 */
export function runModerateShortage(countryId: string, mode: 'paced' | 'backlog' | 'none'): RunResult {
  const text = readFileSync(new URL('../../scenarios/europe-2023/1.0.0-draft.3/week1.session.json', import.meta.url), 'utf8');
  let session = withPlayerCountry(loadEconomySession(text), countryId);
  // Orders and personnel cost scale with the country's annual military budget (France: exactly the study's values).
  const size = getMilitaryResources(session, countryId).annualMilitaryBudget / getMilitaryResources(session, 'fra').annualMilitaryBudget;
  const adapter = new AdapterEmulator(countryId, LAND_EQUIPMENT, getMilitaryResources(session, countryId), 0.004, mode);
  const rows: RunResult['rows'] = [];
  for (let week = 1; week <= 155; week++) {
    const effects: ExternalEffect[] = [];
    if (week === 12) {
      // Test harness: the embargo is other countries' sanctions, which only they can command (as `set-sanction`).
      const state = cloneEconomy(session.state);
      const c = state.countries.findIndex(country => country.id === countryId);
      for (let o = 0; o < state.countries.length; o++) {
        if (o === c) continue;
        for (const goodId of MILITARY_GOODS) {
          state.sanctions.push({ imposer: o, target: c, good: state.config.goods.findIndex(good => good.id === goodId), imports: false, exports: true });
        }
      }
      state.sanctions.sort((a, b) => (a.imposer - b.imposer) || (a.target - b.target) || (a.good - b.good));
      session = { ...session, state };
      for (const region of session.summary.regions) {
        if (region.controllerId !== countryId) continue;
        for (const goodId of MILITARY_GOODS) effects.push({ type: 'production-shock', zoneId: region.regionId, goodId, factor: 0.3, recoveryWeeks: 0 });
      }
    }
    if (week >= 12) effects.push(...adapter.plan(getMilitaryResources(session, countryId), 100 * size, 0.05 * size));
    session = nextWeek(session, effects);
    if (week >= 12) adapter.settle(session.summary.replacementReceipts);
    const view = countryView(session, countryId);
    rows.push({ week: session.week, debt: view.debt, treasury: view.treasury, gdpYear: view.debt / view.debtToGdp, centralBank: view.budget.detail.borrowedFromCentralBank });
  }
  return { rows, adapter };
}

export function largestWeeklyRise(rows: RunResult['rows']): number {
  let largest = 0;
  for (let k = 12; k < rows.length; k++) largest = Math.max(largest, 100 * (rows[k].debt / rows[k].gdpYear - rows[k - 1].debt / rows[k - 1].gdpYear));
  return largest;
}

/**
 * Proposed revised acceptance bounds for design 8.5 (MIL-00R-ECONOMY.md section 6.1), in points of annual GDP, for the
 * moderate-shortage fixture with paced orders. They replace "gross debt within rounding of debt net of cash", which the
 * engine's general treasury buffer (four weeks of planned spending) cannot meet while orders vary week to week.
 */
export const TREASURY_CASH_BOUNDS = {
  /** Largest weekly rise in gross debt. */
  weeklyDebtRise: 1,
  /** Extra cash caused by the orders, in any week. */
  peak: 1,
  /** Its average from the war start (week 13). */
  mean: 0.3,
  /** Longest run of consecutive weeks above `burstThreshold`. */
  longestBurst: 10,
  burstThreshold: 0.25,
  /** At the last week (156). */
  end: 0.25,
} as const;

/**
 * Extra treasury cash caused by replacement orders: a run with orders against the same run without them ('none': the
 * same personnel cost and an empty request), in points of annual GDP. `peak` and `mean` are the gap between gross debt
 * and debt net of the treasury's cash (design 8.5) from the war start (week 13); `end` is the extra cash at the last
 * week; `longestAbove` is the longest run of consecutive weeks above `threshold` points.
 */
export function extraCash(orders: RunResult['rows'], none: RunResult['rows'], threshold = 0.25) {
  let peak = 0, total = 0, weeks = 0, run = 0, longestAbove = 0;
  orders.forEach((row, k) => {
    const base = none[k];
    const gross = (row.debt - base.debt) / row.gdpYear;
    const net = (row.debt - row.treasury - (base.debt - base.treasury)) / row.gdpYear;
    const gap = 100 * Math.abs(gross - net);
    peak = Math.max(peak, gap);
    if (row.week >= 13) { total += gap; weeks++; }
    run = gap > threshold ? run + 1 : 0;
    longestAbove = Math.max(longestAbove, run);
  });
  const last = orders.length - 1;
  const end = 100 * Math.abs(orders[last].treasury - none[last].treasury) / orders[last].gdpYear;
  return { peak, mean: total / weeks, end, longestAbove };
}
