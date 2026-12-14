import type { ExternalEffect, ReplacementLine, ReplacementReceipt } from '../../../economy-engine/src/integration/index.ts';
export type { ReplacementReceipt } from '../../../economy-engine/src/integration/index.ts';
import type { GameState } from '../models.ts';
import type { LandGood, Policy, Priority } from './rules.ts';

/** Explicit fixture inputs. The economy owns prices, funding and all payments. */
export interface OpeningResources {
  countryId: string;
  annualMilitaryBudget: number;
  openingDeflator: number;
  militaryPayShare: number;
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
  hasDomesticMarket?: boolean; // No country buying prices when its last zone is lost.
}
export interface RecoveryBasis {
  establishment: number;
  annualBudgetMicro: number;
  openingDeflator: number;
  militaryPayShare: number;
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
  lastRequestId: string | null;
  lastReceiptWeek: number;
  lastFundedShare: number;
  heldWeeks: number;
  fundedWeeks: number;
}
export interface RecoveryState {
  rules: 'mil00r-v1';
  quantityScale: 1_000_000_000;
  economyFingerprint?: string; // Set on both boundaries of an integrated week.
  receiptRecord?: string; // Canonical record of the integrated economy report just applied.
  countries: Record<string, RecoveryCountry>;
}
export type ProcurementLine = ReplacementLine;
export type RecoveryEffect = Extract<ExternalEffect, { type: 'replacement-procurement' | 'military-personnel-cost' | 'set-mobilization'}>;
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
