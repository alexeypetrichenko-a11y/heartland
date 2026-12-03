import type { GameState } from '../models.ts';
import type { LandGood, Policy, Priority } from './rules.ts';

/** Explicit fixture inputs. The economy owns prices, funding and all payments. */
export interface OpeningResources {
  countryId: string;
  annualMilitaryBudget: number;
  provinces: { regionId: string; zoneId: string; populationPE: number }[];
  militaryMix: { goodId: string; share: number; sector: string }[];
  buyPrices: Record<string, number>;
}
export interface WeeklyResources {
  week: number;
  fundedShareLastWeek: number;
  priceIndex: number;
  buyPrices: Record<string, number>;
  atWar: boolean;
  marketAccess: boolean;
}
export interface RecoveryBasis {
  establishment: number;
  annualBudgetMicro: number;
  provinces: OpeningResources['provinces'];
  equipmentWeight: number;
  supportWeights: Record<string, number>;
  referencePrice: Record<LandGood, number>;
  setQty: Record<LandGood, number>;
}
export interface RecoveryCountry {
  basis: RecoveryBasis;
  policy: Policy;
  priorities: Record<string, Priority>;
  pipeline: number[];
  depot: number;
  recruited: number;
  issued: number;
  owed: Record<LandGood, number>;
  stock: Record<LandGood, number>;
  roundingSurplus: Record<LandGood, number>; // Delivered fraction of a PE subsequently cut by funding.
  lastDelivered: Record<LandGood, number>;
  supportBacklog: number;
  lastReceiptWeek: number;
  lastFundedShare: number;
  heldWeeks: number;
  fundedWeeks: number;
}
export interface RecoveryState {
  rules: 'mil00r-v1';
  countries: Record<string, RecoveryCountry>;
}
export interface ProcurementLine { goodId: string; quantity: number; maxUnitPrice: number | null }
export type RecoveryEffect =
  | { type: 'replacement-procurement'; countryId: string; requestId: string; lines: ProcurementLine[] }
  | { type: 'military-personnel-cost'; countryId: string; value: number }
  | { type: 'set-mobilization'; zoneId: string; personnel: number };
export interface ReplacementReceipt {
  countryId: string;
  week: number;
  requestId: string;
  fundedShare: number;
  lines: { goodId: string; ordered: number; funded: number; rejected: number; delivered: number; paid: number; maxUnitPrice: number | null }[];
  personnelCost: { planned: number; paid: number; pay: number; goods: number } | null;
}
export interface RecoverySummary {
  week: number; // The settled week, not the new session cursor.
  fundedShare: Record<string, number>;
  replacementReceipts?: ReplacementReceipt[];
}
export interface CountryPlan {
  policy: Policy;
  priorities: Record<string, Priority>;
  intake: number;
  freshSupport: number;
  personnelCost: number;
  lines: ProcurementLine[];
}
export interface RecoveryPlan {
  week: number;
  opening: RecoveryState;
  countries: Record<string, CountryPlan>;
  effects: RecoveryEffect[];
}
export interface AppliedRecovery {
  afterRefits: GameState;
  plan: RecoveryPlan;
}
