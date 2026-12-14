import type { Division, GameState } from '../models.ts';
import { STRATEGIC_LAND_V2 } from '../strategicLand.ts';
import { compare, equipmentCredits, landAmounts, openingBasis, procurement, receive } from './equipment.ts';
import { issueRefits } from './refit.ts';
import { bp, check, LAND_GOODS, MICRO, QUANTITY, natural, RECOVERY_RULES as R, sameKeys, sum } from './rules.ts';
import type { Policy, Priority } from './rules.ts';
import type { AppliedRecovery, CountryPlan, OpeningResources, RecoveryCountry, RecoveryEffect, RecoveryPlan,
  RecoveryState, RecoverySummary, WeeklyResources } from './types.ts';

export function recoveryState(game: GameState) {
  const state = game.strategicLand?.recovery;
  check(game.strategicLand?.rules === STRATEGIC_LAND_V2 && state?.rules === R.id, 'paired recovery fixture required');
  check(state.quantityScale === QUANTITY, 'unsupported experimental equipment quantity scale');
  return state;
}

/** Only an explicit fixture may opt in. Ordinary matches never call this entry point. */
export function startRecoveryFixture(game: GameState, opening: readonly OpeningResources[]): GameState {
  check(game.week === 1 && game.strategicLand?.rules === STRATEGIC_LAND_V2 && !game.strategicLand.recovery, 'new v2 fixture required');
  const actors = [...new Set(game.divisions.map(d => d.ownerId))].sort();
  const byCountry = Object.fromEntries(opening.map(o => [o.countryId, o]));
  sameKeys(byCountry, actors);
  check(opening.length === actors.length, 'duplicate opening country');
  const zones = new Set<string>(), regions = new Set<string>();
  const countries: RecoveryState['countries'] = Object.create(null);
  for (const id of actors) {
    const units = game.divisions.filter(d => d.ownerId === id);
    const basis = openingBasis(byCountry[id], units.length * R.nominal);
    check(basis.provinces.length > 0, 'missing home provinces');
    for (const p of basis.provinces) {
      check(p.zoneId && !zones.has(p.zoneId) && !regions.has(p.regionId)
        && game.regions.some(r => r.id === p.regionId && r.ownerId === id), 'invalid national province');
      zones.add(p.zoneId);
      regions.add(p.regionId);
    }
    const depot = bp(basis.establishment, R.openingDepotBp);
    countries[id] = { basis, policy: 'Peacetime', priorities: Object.fromEntries(units.map(d => d.id).sort().map(key => [key, 'Normal'])),
      pipeline: Array(R.trainingWeeks).fill(0), depot, recruited: 0, issued: 0,
      stock: landAmounts(g => depot * basis.setQty[g]), owed: landAmounts(() => 0), roundingSurplus: landAmounts(() => 0), lastDelivered: landAmounts(() => 0),
      supportBacklog: 0, lastRequestId: null, lastReceiptWeek: 0, lastFundedShare: 1, heldWeeks: 0, fundedWeeks: 0 };
  }
  return { ...game, strategicLand: { ...game.strategicLand, recovery: { rules: R.id, quantityScale: QUANTITY, countries } } };
}

function depotTarget(establishment: number, policy: Policy) {
  return bp(establishment, R.openingDepotBp + (policy === 'Increased' ? R.additionalDepotBp : 0));
}

function aiPolicy(game: GameState, id: string, country: RecoveryCountry, view: WeeklyResources, active: number): Policy {
  const committedIds = new Set(game.strategicLand!.fronts.flatMap(f => f.sides.flat()));
  const committed = game.divisions.filter(d => d.ownerId === id && committedIds.has(d.id));
  const lowStrength = sum(committed.map(d => d.manpower)) < bp(committed.length * R.nominal, R.ai.committedStrengthBp);
  const underlying = view.atWar && (country.basis.establishment - active > country.depot || lowStrength) ? 'Increased' : 'Peacetime';
  const target = depotTarget(country.basis.establishment, underlying);
  const waiting = Math.max(0, country.depot - equipmentCredits(country));
  if (!view.marketAccess || view.fundedShareLastWeek < 1 || waiting > bp(target, R.ai.equipmentHoldBp)) return 'Hold';
  if (country.heldWeeks && (country.heldWeeks < R.ai.minimumWeeks || country.fundedWeeks < R.ai.minimumWeeks
    || waiting > bp(target, R.ai.equipmentResumeBp))) return 'Hold';
  return underlying;
}

export interface RecoveryOrders {
  policy?: Policy;
  priorities?: Record<string, Priority>;
}

/** Apportion whole workers by population. Break equal regional fractions by
 * zone ID so the absolute labour effects sum to exactly the mobilized PE. */
function labourEffects(country: RecoveryCountry, controlled: ReadonlySet<string>, mobilized: number): RecoveryEffect[] {
  const provinces = country.basis.provinces;
  const population = sum(provinces.filter(p => controlled.has(p.regionId)).map(p => p.populationPE));
  const rows = provinces.map(p => {
    const weighted = controlled.has(p.regionId) ? BigInt(p.populationPE) * BigInt(mobilized) : 0n;
    return { zoneId: p.zoneId, workers: population ? Number(weighted / BigInt(population)) : 0,
      remainder: population ? weighted % BigInt(population) : 0n };
  });
  if (population) {
    const remainder = mobilized - sum(rows.map(r => r.workers));
    const ranked = [...rows].sort((a, b) => a.remainder === b.remainder ? compare(a.zoneId, b.zoneId)
      : a.remainder > b.remainder ? -1 : 1);
    for (let i = 0; i < remainder; i++) ranked[i].workers++;
  }
  return rows.map(row => ({ type: 'set-mobilization', zoneId: row.zoneId, personnel: row.workers / MICRO }));
}

export function planRecovery(game: GameState, resources: Record<string, WeeklyResources>, human: RecoveryOrders = {}): RecoveryPlan {
  const opening = recoveryState(game);
  const countries: Record<string, CountryPlan> = Object.create(null);
  const effects: RecoveryEffect[] = [];
  const ids = Object.keys(opening.countries).sort();
  sameKeys(resources, ids);
  const regionById = new Map(game.regions.map(r => [r.id, r]));
  for (const id of ids) {
    const c = opening.countries[id], b = c.basis, v = resources[id];
    check(v.week === game.week && c.lastReceiptWeek === game.week - 1 && v.fundedShareLastWeek === c.lastFundedShare,
      'opening week or prior funding mismatch');
    check(typeof v.marketAccess === 'boolean' && typeof v.atWar === 'boolean', 'missing AI context');
    const units = game.divisions.filter(d => d.ownerId === id);
    const active = sum(units.map(d => d.manpower));
    const isHuman = id === game.playerCountryId;
    const policy = isHuman ? human.policy ?? c.policy : aiPolicy(game, id, c, v, active);
    check(Object.hasOwn(R.intakeBp, policy), 'unknown recruitment policy');
    const priorities = { ...c.priorities };
    if (isHuman) {
      for (const [unit, value] of Object.entries(human.priorities ?? {})) {
        check(Object.hasOwn(priorities, unit) && ['First', 'Normal', 'Hold'].includes(value), 'invalid division priority');
        priorities[unit] = value;
      }
    } else for (const d of units) {
      const area = regionById.get(d.regionId);
      priorities[d.id] = area?.ownerId === id && area.adjacentRegionIds.some(a => regionById.get(a)?.ownerId !== id) ? 'First' : 'Normal';
    }
    const population = sum(b.provinces.map(p => p.populationPE));
    const controlled = b.provinces.filter(p => regionById.get(p.regionId)?.ownerId === id);
    const controlledPop = sum(controlled.map(p => p.populationPE));
    const held = sum([active, c.depot, ...c.pipeline]);
    const gap = Math.max(0, b.establishment + depotTarget(b.establishment, policy) - held);
    const intake = controlledPop ? Math.min(gap, bp(b.establishment, R.intakeBp[policy]),
      Math.max(0, bp(population, R.poolBp[policy]) - c.recruited)) : 0;
    const mobilized = sum([c.recruited, intake]);
    const excess = Math.max(0, held + intake - b.establishment - depotTarget(b.establishment, 'Peacetime'));
    const equipment = procurement(c, policy, intake, excess, v);
    countries[id] = { policy, priorities, intake, ...equipment };
    if (equipment.lines.length) effects.push({ type: 'replacement-procurement', countryId: id,
      requestId: id + ':' + game.week, lines: equipment.lines });
    if (equipment.personnelCost) effects.push({ type: 'military-personnel-cost', countryId: id, value: equipment.personnelCost });
    // The existing set-mobilization effect takes millions of workers. It is an
    // absolute level, and the economy applies its existing 90% workforce cap.
    effects.push(...labourEffects(c, new Set(controlled.map(p => p.regionId)), mobilized));
  }
  return { week: game.week, opening, countries, effects };
}

/** afterLand is the result of the existing v2 turn. No receipt is accessible here. */
export function applyRecovery(afterLand: GameState, plan: RecoveryPlan, present: (d: Division) => boolean = () => true): AppliedRecovery {
  const state = recoveryState(afterLand);
  check(afterLand.week === plan.week + 1 && JSON.stringify(state) === JSON.stringify(plan.opening), 'stale recovery plan');
  const game = { ...afterLand, divisions: afterLand.divisions.map(d => ({ ...d })),
    strategicLand: { ...afterLand.strategicLand!, recovery: structuredClone(state) } };
  for (const [id, c] of Object.entries(recoveryState(game).countries)) {
    const p = plan.countries[id];
    check(c.lastReceiptWeek === plan.week - 1, 'week already applied');
    c.policy = p.policy;
    c.priorities = { ...p.priorities };
    c.heldWeeks = p.policy === 'Hold' ? natural(c.heldWeeks + 1) : 0;
    c.depot = sum([c.depot, c.pipeline.shift()!]);
    c.pipeline.push(p.intake);
    c.recruited = sum([c.recruited, p.intake]);
    c.supportBacklog = sum([c.supportBacklog, p.freshSupport]);
    for (const g of LAND_GOODS) c.owed[g] = sum([c.owed[g], natural(p.intake * c.basis.setQty[g])]);
    issueRefits(game, id, c, present);
  }
  return { afterRefits: game, plan };
}

/** Commit this returned game together with the settled economy, or retain both opening states. */
export function settleRecoveryWeek(applied: AppliedRecovery, summary: RecoverySummary): GameState {
  const { plan, afterRefits } = applied;
  check(summary.week === plan.week && afterRefits.week === summary.week + 1, 'wrong settlement week');
  const ids = Object.keys(plan.countries);
  sameKeys(summary.fundedShare, ids);
  const batch = summary.replacementReceipts === undefined ? [] : summary.replacementReceipts;
  check(Array.isArray(batch), 'invalid replacement receipt batch');
  const receipts = new Map(batch.map(receipt => [receipt.countryId, receipt]));
  check(receipts.size === batch.length, 'duplicate country receipt');
  for (const [id, receipt] of receipts) check(ids.includes(id) && receipt.week === summary.week
    && receipt.requestId === id + ':' + summary.week, 'receipt identity mismatch');
  const game = { ...afterRefits,
    strategicLand: { ...afterRefits.strategicLand!, recovery: structuredClone(recoveryState(afterRefits)) } };
  for (const id of ids.sort(compare)) {
    const c = recoveryState(game).countries[id];
    check(c.lastReceiptWeek === summary.week - 1, 'receipt already settled or missing an earlier week');
    const p = plan.countries[id], opening = plan.opening.countries[id];
    check(c.policy === p.policy && c.pipeline[R.trainingWeeks - 1] === p.intake
      && c.recruited === opening.recruited + p.intake && c.supportBacklog === opening.supportBacklog + p.freshSupport
      && LAND_GOODS.every(g => c.owed[g] === opening.owed[g] + p.intake * c.basis.setQty[g]),
    'receipt does not match the applied weekly plan');
    receive(c, p, summary.fundedShare[id], receipts.get(id));
    c.lastRequestId = receipts.get(id)?.requestId ?? null;
    c.lastReceiptWeek = summary.week;
  }
  return game;
}
