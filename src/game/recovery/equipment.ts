import { bp, check, LAND_GOODS, MICRO, QUANTITY, natural, ratio, RECOVERY_RULES as R, sameKeys, scale, sum } from './rules.ts';
import type { LandGood, Policy } from './rules.ts';
import type { CountryPlan, OpeningResources, ProcurementLine, RecoveryBasis, RecoveryCountry, ReplacementReceipt, WeeklyResources } from './types.ts';

export function landAmounts(value: (good: LandGood) => number) {
  return Object.fromEntries(LAND_GOODS.map(good => [good, natural(value(good))])) as Record<LandGood, number>;
}

export function openingBasis(input: OpeningResources, establishment: number): RecoveryBasis {
  check(Number.isFinite(input.openingDeflator) && input.openingDeflator > 0 && Number.isFinite(input.militaryPayShare)
    && input.militaryPayShare >= 0 && input.militaryPayShare <= 1, 'invalid opening economic inputs');
  const weights = new Map<string, number>();
  const supportWeights: Record<string, number> = Object.create(null);
  let equipmentWeight = 0;
  for (const { goodId, sector, share } of [...input.militaryMix].sort((a, b) => compare(a.goodId, b.goodId))) {
    check(goodId && !weights.has(goodId), 'duplicate or missing mix good');
    const weight = scale(share, MICRO, true);
    weights.set(goodId, weight);
    if (sector === R.equipmentSector) equipmentWeight += weight;
    else if (weight) {
      check(!['military_aircraft', 'naval_vessels', ...LAND_GOODS].includes(goodId), 'military good marked as civilian');
      supportWeights[goodId] = weight;
    }
  }
  check(sum([...weights.values()]) === MICRO && equipmentWeight > 0 && equipmentWeight < MICRO, 'invalid defence basket');
  const requiredWeights = LAND_GOODS.map(g => weights.get(g) ?? 0);
  check(requiredWeights.every(w => w > 0), 'missing required land equipment');
  const annualBudgetMicro = scale(input.annualMilitaryBudget, MICRO, true);
  const referencePrice = landAmounts(g => scale(input.buyPrices[g], MICRO, true));
  const setQty = landAmounts(g => ratio([annualBudgetMicro, equipmentWeight, weights.get(g)!, QUANTITY / MICRO],
    [establishment, sum(requiredWeights), referencePrice[g]], true));
  check(Object.values(setQty).every(q => q > 0), 'equipment set falls below ledger precision');
  const provinces = input.provinces.map(p => ({ regionId: p.regionId, zoneId: p.zoneId, populationPE: natural(p.populationPE) }))
    .sort((a, b) => compare(a.zoneId, b.zoneId));
  return { establishment, provinces, openingDeflator: input.openingDeflator, militaryPayShare: input.militaryPayShare, annualBudgetMicro, equipmentWeight, supportWeights, referencePrice, setQty };
}

export function compare(a: string, b: string) { return a < b ? -1 : a > b ? 1 : 0; }

export function equipmentCredits(country: RecoveryCountry) {
  return Math.min(...LAND_GOODS.map(g => ratio([country.stock[g]], [country.basis.setQty[g]])));
}

/** Country-owned stock only. Surplus of one good cannot improve a missing part
 * of the next set. Progress is a reference-value fraction, in basis points. */
export function equipmentPosition(country: RecoveryCountry) {
  const credits = equipmentCredits(country);
  const limitingGoods = LAND_GOODS.filter(g => ratio([country.stock[g]], [country.basis.setQty[g]]) === credits);
  let partial = 0n, full = 0n;
  for (const g of LAND_GOODS) {
    const quantity = country.basis.setQty[g];
    const rest = country.stock[g] - credits * quantity;
    const price = BigInt(country.basis.referencePrice[g]);
    partial += BigInt(Math.min(quantity, rest)) * price;
    full += BigInt(quantity) * price;
  }
  return { credits, waiting: Math.max(0, country.depot - credits), limitingGoods,
    nextSetBp: Number(partial * BigInt(R.basisPoints) / full) };
}

export function procurement(country: RecoveryCountry, policy: Policy, intake: number, excess: number, view: WeeklyResources) {
  const b = country.basis;
  const index = scale(view.priceIndex, MICRO, true);
  const costWeight = policy === 'Increased' ? bp(MICRO, R.increasedCostBp) : MICRO;
  const freshSupport = ratio([intake, b.annualBudgetMicro, index, costWeight - b.equipmentWeight],
    [b.establishment, MICRO, MICRO], true);
  const personnelCost = ratio([excess, b.annualBudgetMicro, index, R.recurringCostBp],
    [b.establishment, MICRO, R.basisPoints, R.weeksPerYear], true) / MICRO;
  const lines: ProcurementLine[] = [];
  if (view.hasDomesticMarket === false) return { freshSupport, personnelCost, lines };
  for (const g of LAND_GOODS) {
    const price = view.buyPrices[g];
    check(Number.isFinite(price) && price > 0, 'invalid equipment buying price');
    const cap = bp(b.referencePrice[g], R.reservationBp) / MICRO;
    const fresh = natural(intake * b.setQty[g]);
    const opening = country.owed[g];
    const catchUp = Math.max(ratio([opening, R.orderPacing.probeBp], [R.basisPoints]),
      natural(country.lastDelivered[g] * R.orderPacing.factor));
    const quantity = Math.min(sum([fresh, opening]), sum([fresh, catchUp]));
    if (quantity && price <= cap) {
      const encoded = quantity / QUANTITY;
      check(scale(encoded, QUANTITY, true) === quantity, 'physical order exceeds engine quantity precision');
      lines.push({ goodId: g, quantity: encoded, maxUnitPrice: cap });
    }
  }
  const support = sum([freshSupport, country.supportBacklog]);
  for (const [goodId, weight] of Object.entries(b.supportWeights)) {
    const price = scale(view.buyPrices[goodId], MICRO, true);
    const quantity = ratio([support, weight, MICRO], [MICRO - b.equipmentWeight, price], true);
    if (quantity) lines.push({ goodId, quantity: quantity / MICRO, maxUnitPrice: null });
  }
  return { freshSupport, personnelCost, lines: lines.sort((a, b) => compare(a.goodId, b.goodId)) };
}

// The engine clears in double precision. Allow a few ULPs in derived products,
// while requiring exact identity for echoed order quantities and caps.
function near(a: number, b: number) {
  return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Number.EPSILON * 8 * Math.max(Math.abs(a), Math.abs(b));
}
export function receive(country: RecoveryCountry, plan: CountryPlan, share: number, receipt: ReplacementReceipt | undefined) {
  check(Number.isFinite(share) && share >= 0 && share <= 1, 'invalid funded share');
  check(Boolean(receipt) === Boolean(plan.lines.length), 'unexpected or missing replacement receipt');
  const deliveries = landAmounts(() => 0);
  let supportPaid = 0;
  if (receipt) {
    check(receipt.fundedShare === share && Array.isArray(receipt.lines), 'inconsistent receipt funding');
    const byGood = Object.fromEntries(receipt.lines.map(line => [line.goodId, line]));
    sameKeys(byGood, plan.lines.map(line => line.goodId));
    check(receipt.lines.length === plan.lines.length, 'duplicate receipt line');
    for (const order of plan.lines) {
      const line = byGood[order.goodId];
      const { ordered, funded, rejected, delivered, paid, maxUnitPrice } = line;
      check([ordered, funded, rejected, delivered, paid].every(v => Number.isFinite(v) && v >= 0)
        && ordered === order.quantity && maxUnitPrice === order.maxUnitPrice && near(funded, ordered * share)
        && (delivered + rejected <= funded || near(delivered + rejected, funded))
        && (maxUnitPrice !== null || rejected === 0) && (delivered > 0 || paid === 0)
        && (maxUnitPrice === null || paid <= delivered * maxUnitPrice || near(paid, delivered * maxUnitPrice)),
      'invalid replacement receipt line for ' + order.goodId);
      if (maxUnitPrice !== null) {
        const quantity = scale(delivered, QUANTITY);
        check(quantity <= scale(ordered, QUANTITY, true), 'delivery exceeds ordered nanounits');
        deliveries[order.goodId as LandGood] = quantity;
      } else supportPaid = sum([supportPaid, scale(paid, MICRO, true)]);
    }
    const cost = receipt.personnelCost;
    if (plan.personnelCost > 0) {
      check(cost && cost.planned === plan.personnelCost && [cost.paid, cost.pay, cost.goods].every(v => Number.isFinite(v) && v >= 0)
        && near(cost.pay + cost.goods, cost.paid) && Math.abs(cost.pay - cost.planned * country.basis.militaryPayShare * share) <= 1e-12 * cost.pay
        && (share > 0 || cost.paid === 0),
      'inconsistent personnel cost');
    } else check(cost === null, 'unexpected personnel cost');
  }
  const kept = scale(share, plan.intake);
  const cut = plan.intake - kept;
  for (const g of LAND_GOODS) {
    country.lastDelivered[g] = deliveries[g];
    country.stock[g] = sum([country.stock[g], deliveries[g]]);
    const remaining = country.owed[g] - deliveries[g] - natural(cut * country.basis.setQty[g]);
    country.roundingSurplus[g] = sum([country.roundingSurplus[g], Math.max(0, -remaining)]);
    country.owed[g] = Math.max(0, remaining);
  }
  // Support is an expenditure backlog. Only the surviving new cohort carries a
  // new obligation. Receipted support payments discharge that nominal balance.
  const fundedSupport = plan.intake ? ratio([plan.freshSupport, kept], [plan.intake]) : 0;
  country.supportBacklog = Math.max(0, country.supportBacklog - plan.freshSupport + fundedSupport - supportPaid);
  country.pipeline[R.trainingWeeks - 1] = kept;
  country.recruited -= cut;
  country.lastFundedShare = share;
  country.fundedWeeks = share === 1 ? Math.min(R.ai.minimumWeeks, country.fundedWeeks + 1) : 0;
}
