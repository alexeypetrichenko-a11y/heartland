import type { EconomyCommand, EconomySession, ExternalEffect } from '../../../economy-engine/src/integration/index.ts';
import type { EconomySnapshot, LoadedEconomy } from '../economyBridge.ts';
import type { GameState } from '../models.ts';
import { startStrategicLand, STRATEGIC_LAND_V2 } from '../strategicLand.ts';
import { applyRecovery, planRecovery, recoveryState, settleRecoveryWeek, startRecoveryFixture } from './adapter.ts';
import type { RecoveryOrders } from './adapter.ts';
import { compare } from './equipment.ts';
import { validateFixture } from './checkpoint.ts';
import { check, LAND_GOODS, MICRO, QUANTITY, scale } from './rules.ts';

export interface RecoveryWeekInputs extends RecoveryOrders {
  /** Supply diagnostic inputs, exclusively on the isolated review entry. */
  shocks?: Extract<ExternalEffect, { type: 'production-shock' | 'destroy-stock' }>[];
}

export interface RecoveryIntegration {
  validateGame(game: GameState): void;
  validatePair(game: GameState, session: EconomySession): string;
  advance(game: GameState, session: EconomySession, advanceLand: (state: GameState) => GameState,
    commands: readonly EconomyCommand[], inputs?: RecoveryWeekInputs): { game: GameState; session: EconomySession };
}

// The engine's state fingerprint excludes the weekly report. Keep a compact
// canonical record of the receipts actually consumed so that a mismatched report
// (including its support or personnel payments) cannot accompany a valid state.
function receiptRecord(session: EconomySession) {
  const receipts = [...(session.summary.replacementReceipts ?? [])];
  return JSON.stringify(receipts.sort((a, b) => compare(a.countryId, b.countryId)).map(r => [
    r.countryId, r.week, r.requestId, r.fundedShare,
    [...r.lines].sort((a, b) => compare(a.goodId, b.goodId)).map(l =>
      [l.goodId, l.ordered, l.funded, l.delivered, l.rejected, l.paid, l.maxUnitPrice]),
    r.personnelCost && [r.personnelCost.planned, r.personnelCost.paid, r.personnelCost.pay, r.personnelCost.goods],
  ]));
}

/** Open only from a new, scenario-validated match in the integration runner. */
export function openRecoveryReview(runtime: LoadedEconomy, initial: { game: GameState; economy: EconomySnapshot }) {
  const { api } = runtime;
  const original = initial.economy.session;
  const land = startStrategicLand(initial.game, STRATEGIC_LAND_V2);
  check(!runtime.recovery && api.INTEGRATION_CONTRACT_VERSION === '1.0.0' && original.week === 1
    && land.playerCountryId === original.playerCountryId && land.playerCountryId !== null
    && original.worldFingerprint === (runtime.europe?.identity.worldFingerprint ?? api.worldFingerprint(land)),
    'wrong opening economy or game');
  const ids = [...new Set(land.divisions.map(d => d.ownerId))].sort();
  const zones = original.summary.regions;
  const regionIds = new Set(land.regions.map(r => r.id));
  check(zones.length === regionIds.size && new Set(zones.map(z => z.regionId)).size === zones.length
    && zones.every(z => regionIds.has(z.regionId)), 'incomplete original economic zone map');
  const opening = startRecoveryFixture(land, ids.map(id => {
    const view = api.getMilitaryResources(original, id);
    const home = zones.filter(z => z.legalOwnerId === id);
    const population = home.reduce((n, z) => n + z.population, 0);
    check(home.every(z => z.controllerId === id) && Math.abs(population - view.population) <= 1e-10 * population,
      'inconsistent national opening population');
    return {
      countryId: id, annualMilitaryBudget: view.annualMilitaryBudget, militaryMix: view.militaryMix,
      openingDeflator: view.gdpDeflator, militaryPayShare: original.state.config.params.militaryPayShare, buyPrices: view.buyPrices,
      provinces: home.map(z => ({ regionId: z.regionId, zoneId: z.regionId, populationPE: scale(z.population, MICRO, true) }))
    };
  }));
  // Session states from the immutable engine API never change after publication.
  // Cache only by state identity; a loaded or independently advanced state is rehashed.
  const fingerprints = new WeakMap<EconomySession['state'], string>();
  function fingerprint(s: EconomySession, refresh = false) {
    const cached = fingerprints.get(s.state);
    if (cached && !refresh) return cached;
    const value = api.economyFingerprint(s);
    fingerprints.set(s.state, value);
    return value;
  }
  recoveryState(opening).economyFingerprint = fingerprint(original);
  recoveryState(opening).receiptRecord = receiptRecord(original);
  const playable = runtime.europe?.countries.map(c => c.id);
  const validateGame = (g: GameState) => validateFixture(g, opening, playable);
  function validatePair(g: GameState, s: EconomySession, refresh = false) {
    validateGame(g);
    check(s.worldFingerprint === original.worldFingerprint && s.playerCountryId === g.playerCountryId
      && s.week === g.week && s.state.turn === g.week && s.summary.week === g.week, 'game/economy identity mismatch');
    const pairedFingerprint = fingerprint(s, refresh);
    check(recoveryState(g).economyFingerprint === pairedFingerprint, 'mismatched paired economy fingerprint');
    check(recoveryState(g).receiptRecord === receiptRecord(s), 'mismatched paired receipt report');
    api.validateNationalReports(s);
    const receipts = s.summary.replacementReceipts ?? [];
    const byId = new Map(receipts.map(r => [r.countryId, r]));
    check(byId.size === receipts.length && receipts.every(r => ids.includes(r.countryId)), 'unexpected settled country receipts');
    for (const id of ids) {
      const c = recoveryState(g).countries[id], receipt = byId.get(id);
      check(c.lastFundedShare === api.getCountryEconomy(s, id).budget.fundedShare
        && s.state.config.params.militaryPayShare === c.basis.militaryPayShare
        && (receipt?.requestId ?? null) === c.lastRequestId
        && (!receipt || (receipt.week === c.lastReceiptWeek && receipt.fundedShare === c.lastFundedShare)),
        'settled receipt identity or funding mismatch');
      for (const good of LAND_GOODS) {
        const line = receipt?.lines.find(l => l.goodId === good);
        check(c.lastDelivered[good] === scale(line?.delivered ?? 0, QUANTITY), 'saved physical delivery mismatch');
      }
    }
    const regions = new Map(g.regions.map(r => [r.id, r.ownerId]));
    check(s.summary.regions.length === regions.size && s.state.zones.length === regions.size
      && s.summary.regions.every((z, i) => regions.get(z.regionId) === z.controllerId
        && z.legalOwnerId === zones[i].legalOwnerId && z.regionId === zones[i].regionId
        && s.state.zones[i].id === z.regionId && s.state.countries[s.state.zone.owner[i]].id === z.controllerId),
      'game and economy control mismatch');
    return pairedFingerprint;
  }

  const recovery: RecoveryIntegration = {
    validateGame,
    validatePair: (game, session) => validatePair(game, session, true),
    advance(game, session, advanceLand, commands, inputs = {}) {
      validatePair(game, session);
      const involved = new Set(game.strategicLand!.fronts.flatMap(front => front.countries));
      const resources = Object.fromEntries(ids.map(id => {
        const view = api.getMilitaryResources(session, id);
        return [id, {
          week: view.week, priceIndex: view.gdpDeflator / recoveryState(opening).countries[id].basis.openingDeflator,
          buyPrices: view.buyPrices, hasDomesticMarket: view.population > 0, fundedShareLastWeek: view.fundedShareLastWeek, atWar: involved.has(id),
          marketAccess: api.getCountryEconomy(session, id).marketAccess
        }];
      }));
      const plan = planRecovery(game, resources, inputs);
      const shocks = inputs.shocks ?? [];
      check(shocks.every(e => e.type === 'production-shock' || e.type === 'destroy-stock'), 'unsupported diagnostic supply effect');
      const next = api.advanceWeekTogether({
        game, session, economyCommands: commands, effects: [...shocks, ...plan.effects],
        advanceGame: g => applyRecovery(advanceLand(g), plan).afterRefits
      });
      const settled = settleRecoveryWeek({ afterRefits: next.game, plan }, {
        week: next.session.summary.week - 1,
        fundedShare: Object.fromEntries(ids.map(id => [id, api.getCountryEconomy(next.session, id).budget.fundedShare])),
        replacementReceipts: next.session.summary.replacementReceipts
      });
      recoveryState(settled).economyFingerprint = fingerprint(next.session);
      recoveryState(settled).receiptRecord = receiptRecord(next.session);
      validatePair(settled, next.session);
      return { game: settled, session: next.session };
    }
  };
  validatePair(opening, original);
  return { runtime: { ...runtime, recovery }, game: structuredClone(opening), economy: initial.economy };
}
