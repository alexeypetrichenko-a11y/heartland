import { natural, requireThat } from './territory.ts';

// All tax rates are integral basis points and all supplied bases are whole
// units. No binary floating point conversion is needed, even for display.
export const unit = 10000n;
export const limit = BigInt(Number.MAX_SAFE_INTEGER) * unit;
export const whole = (amount: number) => BigInt(amount) * unit;

export interface Quantity { amount: number; parts?: number }

export function scaled(row: Quantity) {
  // Validate the representation before combining the fields. In particular
  // (0,10000) and (2,-10000) are not valid encodings of one unit.
  const part = Object.hasOwn(row, 'parts') ? row.parts : 0;
  requireThat(Object.hasOwn(row, 'amount') && !Object.is(row.amount, -0) &&
    typeof part === 'number' && Number.isSafeInteger(part) && !Object.is(part, -0) &&
    part >= 0 && part < 10000, 'Invalid subunits');
  const value = whole(natural(row.amount)) + BigInt(part);
  requireThat(value <= limit, 'Invalid subunits');
  return value;
}

export function quantity(value: bigint): Quantity {
  requireThat(value >= 0n && value <= limit, 'Amount exceeds exact integer range');
  const parts = Number(value % unit);
  return { amount: Number(value / unit), ...(parts ? { parts } : {}) };
}

export function decimal(value: bigint): string {
  const x = value < 0n ? -value : value;
  const fraction = String(x % unit).padStart(4, '0').replace(/0+$/, '');
  return (value < 0n ? '-' : '') + String(x / unit) + (fraction ? '.' + fraction : '');
}

export function display(value: bigint) {
  return value % unit === 0n && value >= -limit && value <= limit ? Number(value / unit) : decimal(value);
}
