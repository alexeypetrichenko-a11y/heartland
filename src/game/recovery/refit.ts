import type { Division, GameState } from '../models.ts';
import { militarySelection } from '../strategicLand.ts';
import { equipmentCredits } from './equipment.ts';
import { LAND_GOODS, ratio, RECOVERY_RULES as R, sum } from './rules.ts';
import type { RecoveryCountry } from './types.ts';

/** Visit only friendly-controlled land connected to a controlled home province. */
function suppliedRegions(game: GameState, countryId: string, country: RecoveryCountry) {
  const controlled = new Map(game.regions.filter(r => r.ownerId === countryId).map(r => [r.id, r]));
  const queue = country.basis.provinces.map(p => p.regionId).filter(id => controlled.has(id));
  const supplied = new Set(queue);
  for (let i = 0; i < queue.length; i++) {
    for (const id of controlled.get(queue[i])!.adjacentRegionIds) {
      if (!controlled.has(id) || supplied.has(id)) continue;
      supplied.add(id);
      queue.push(id);
    }
  }
  return new Set([...supplied].filter(id => controlled.get(id)!.adjacentRegionIds.some(other => controlled.has(other))));
}

/** Saturate capped claims, then round the remaining proportional shares down.
 * Fractional remainders stay in the depot independently of formation IDs. */
function allocateTier(units: Division[], available: number) {
  let remaining = units.map(unit => ({ unit, need: R.nominal - unit.manpower }));
  let spent = 0;
  while (remaining.length && spent < available) {
    const total = sum(remaining.map(r => r.need));
    const budget = Math.min(available - spent, total);
    const claims = remaining.map(r => ratio([budget, r.need], [total]));
    const capped = remaining.filter((_, i) => claims[i] >= R.refitLimit);
    if (!capped.length) {
      remaining.forEach(({ unit }, i) => { unit.manpower += claims[i]; });
      spent += sum(claims);
      break;
    }
    const saturated = new Set(capped);
    for (const { unit } of capped) { unit.manpower += R.refitLimit; spent += R.refitLimit; }
    remaining = remaining.filter(r => !saturated.has(r));
  }
  return spent;
}

/** Mutates only the private post-land working copy in applyRecovery. */
export function issueRefits(game: GameState, countryId: string, country: RecoveryCountry, present: (d: Division) => boolean) {
  const units = game.divisions.filter(d => d.ownerId === countryId && d.manpower > 0 && d.manpower < R.nominal);
  const views = militarySelection(game, countryId, units.map(d => d.id), present);
  const supplied = suppliedRegions(game, countryId, country);
  const retreating = new Set(game.strategicLand!.events.filter(e => e.kind === 'retreat').map(e => e.divisionId));
  const eligible = new Set(views.filter(v => v.regionId && supplied.has(v.regionId) && !v.engagementId
    && v.status !== 'surrendered' && !retreating.has(v.id)).map(v => v.id));
  const available = Math.min(country.depot, equipmentCredits(country));
  let issued = 0;
  for (const tier of ['First', 'Normal'] as const) {
    const candidates = units.filter(d => eligible.has(d.id) && country.priorities[d.id] === tier);
    const demand = sum(candidates.map(d => Math.min(R.nominal - d.manpower, R.refitLimit)));
    const allocated = allocateTier(candidates, available - issued);
    issued += allocated;
    if (allocated < demand) break;
  }
  country.issued = sum([country.issued, issued]);
  country.depot -= issued;
  for (const g of LAND_GOODS) country.stock[g] -= issued * country.basis.setQty[g];
}
