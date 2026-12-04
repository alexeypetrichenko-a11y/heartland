import { NOMINAL_DIVISION } from '../strategicLand.ts';

export const RECOVERY_RULES = {
  id: 'mil00r-v1', nominal: NOMINAL_DIVISION, trainingWeeks: 12, refitLimit: 2_500,
  basisPoints: 10_000, openingDepotBp: 200, additionalDepotBp: 500,
  intakeBp: { Hold: 0, Peacetime: 25, Increased: 50 },
  poolBp: { Hold: 0, Peacetime: 100, Increased: 200 },
  increasedCostBp: 15_000, recurringCostBp: 6_000, weeksPerYear: 52,
  equipmentGoods: ['military_vehicles', 'munitions', 'small_arms'],
  equipmentSector: 'military_industry', reservationBp: 40_000, orderPacing: { factor: 2, probeBp: 200 },
  ai: { equipmentHoldBp: 10_000, equipmentResumeBp: 5_000, minimumWeeks: 4, committedStrengthBp: 7_000 },
} as const;

export const QUANTITY = 1_000_000_000; // Nanounits per physical good.
export const MICRO = 1_000_000;
export const LAND_GOODS = RECOVERY_RULES.equipmentGoods;
export type LandGood = typeof LAND_GOODS[number];
export type Policy = keyof typeof RECOVERY_RULES.intakeBp;
export type Priority = 'First' | 'Normal' | 'Hold';

export function check(condition: unknown, detail: string): asserts condition {
  if (!condition) throw new Error('Recovery: ' + detail);
}
export function natural(n: number) {
  check(Number.isSafeInteger(n) && n >= 0, 'expected a non-negative safe integer');
  return n;
}
export function ratio(numerators: number[], denominators: number[], nearest = false) {
  const product = (values: number[]) => values.reduce((a, n) => a * BigInt(natural(n)), 1n);
  const a = product(numerators), b = product(denominators);
  check(b > 0n, 'zero denominator');
  return natural(Number((a + (nearest ? b / 2n : 0n)) / b));
}
export function bp(n: number, share: number) {
  return ratio([n, share], [RECOVERY_RULES.basisPoints]);
}

// Parse the engine number's decimal representation before scaling. This avoids
// e.g. dropping a whole micro-unit from a decimal exactly on the grid.
export function scale(value: number, units: number, nearest = false) {
  check(Number.isFinite(value) && value >= 0, 'invalid economy number');
  const [mantissa, exponent = '0'] = String(value).split('e');
  const [whole, fraction = ''] = mantissa.split('.');
  const power = Number(exponent) - fraction.length;
  const denominator = 10n ** BigInt(Math.max(0, -power));
  const numerator = BigInt(whole + fraction) * BigInt(natural(units)) * 10n ** BigInt(Math.max(0, power));
  return natural(Number((numerator + (nearest ? denominator / 2n : 0n)) / denominator));
}
export function sameKeys(record: object, keys: readonly string[]) {
  check(record && !Array.isArray(record) && typeof record === 'object'
    && Object.keys(record).length === keys.length && keys.every(k => Object.hasOwn(record, k)), 'unexpected or missing keys');
}
export function sum(values: readonly number[]) {
  return values.reduce((a, n) => natural(a + natural(n)), 0);
}
