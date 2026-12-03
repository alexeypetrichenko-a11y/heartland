/**
 * MIL-00R / MIL-ECO design study: isolated war-economy scenarios on the europe-2023 1.0.0-draft.3 economy.
 *
 *   node --experimental-strip-types docs/military/tools/mileco_scenarios.ts \
 *     [--study revision2|readiness|review|equipment|ai|basket|calibration] [--jobs N] [--out file.json] [--md file.md]
 *
 * Studies: revision2 (default; SCENARIOS.md), readiness (READINESS-ECONOMY.md), review (ECONOMIC-REVIEW.md),
 * equipment (EQUIPMENT.md: delivery models A/B/C and national Hold) and ai (AI-RECRUITMENT.md: R-37 with the
 * approved E-17 physical accounting and E-18 reservation price), basket (BASKET-REVIEW.md: replacement basket and AI
 * hysteresis for the final review of PR #49), calibration (BASKET-CALIBRATION.md: the selected 57% basket, the debt trace,
 * paced orders, other countries and R-37 under 57%). Each study's runs are isolated and repeatable.
 *
 * Review-only tool. It changes no production code, no economy engine file and no scenario package. It reads the
 * immutable draft.3 week-1 save and advances the UNCHANGED economy engine with effects and commands that already
 * exist (`set-mobilization`, `military-procurement`, `set-spending`, `set-sanction`, `stability-modifier`,
 * `occupy-zone`, `destroy-capacity`). A small integer manpower layer below stands in for the proposed MIL-00R
 * settlement step (planRecovery before the week, applyRecovery after land combat). Combat is a fixed attrition
 * fixture (engaged divisions lose a share of their strength each week and retreat at 80%), not the land resolver
 * and not a map campaign: the approved resolver is cross-checked separately by mil00r_engine_check.ts.
 *
 * Every number in P0 is an illustrative gameplay assumption for owner review, not an adopted rule.
 * Runs are deterministic; every economy week runs with the conservation audit, which throws on failure.
 * Internal: `--run <index>` runs one specification and prints its JSON (used by the job pool).
 */
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { resolve } from 'node:path';
import { advanceEconomy, autopilotCommands, cloneEconomy, hashEconomy } from '../../../economy-engine/src/index.ts';
import type { EconomyCommand, EconomyState, ExternalEffect, TurnReport } from '../../../economy-engine/src/index.ts';
import { loadEconomySession } from '../../../economy-engine/src/integration/index.ts';
import { NOMINAL, mayAttack, openFront, ruleSet, settleFront, type MirrorFront } from './mil00r_land_rules.ts';

const ROOT = resolve(import.meta.dirname, '../../..');
const PKG = resolve(ROOT, 'scenarios/europe-2023/1.0.0-draft.3');
const SELF = resolve(import.meta.dirname, 'mileco_scenarios.ts');
const LAST_WEEK = 156;
const CHECKPOINTS = [52, 104, 156] as const;
const PLAYABLE = ['fra', 'deu', 'gbr', 'ita', 'pol', 'tur'];
/** Illustrative small country: Czechia's economy with an army assumed by the median rule (not in the scenario). */
const SMALL = 'cze';
/** Countries on fixed fiscal policy in every run (no autopilot), so only the military inputs differ. */
const FIXED = [...PLAYABLE, SMALL];

// ---------------------------------------------------------------------------------------------------------
// P0: illustrative parameters (all gameplay assumptions unless stated). bp = basis points (1/10,000).
// ---------------------------------------------------------------------------------------------------------
type PolicyId = 'peacetime' | 'increased' | 'partial' | 'general';
/** National recruitment level: the four P0 policies, plus Hold (owner direction 2026-11-30; kept outside P0). */
type LevelId = PolicyId | 'hold';
interface Policy {
  /** Weekly training intake capacity, bp of the base establishment. */
  intakeBp: number;
  /** Multiplier on the one-time recruitment and training cost (compressed training, overtime). */
  costX: number;
  /** Cumulative recruits allowed from the civilian population, bp of the population. */
  poolBp: number;
  /** Trained replacements kept in the depot, bp of the base establishment. */
  depotBp: number;
  /** New divisions allowed above the base establishment, bp of the base division count. */
  expansionBp: number;
  /** Trained reservists called up (cumulative), bp of the base establishment. */
  callBp: number;
  /** Stability modifier applied while the policy is in force (engine `stability-modifier`). */
  stability: number;
}
interface Params {
  full: number; readinessBp: number; retreatBp: number; refitBp: number; trainingWeeks: number; startDepotBp: number;
  lossBp: number; recruitCostYears: number; callupCostYears: number; extraCostFactor: number; trainedReserveBp: number;
  callupWeeks: number; formingWeeks: number; demobWeeks: number; intakeX: number;
  labour: boolean; money: boolean; stability: boolean;
  policies: Record<PolicyId, Policy>;
  /**
   * Revision 3 (absent in P0, so revision 2 results are unchanged): 'engine' makes every engaged division fight a
   * 1 v 1 front against a fresh defender of opponentPct% of a full division, with the engine's arithmetic (the
   * mirror in mil00r_land_rules.ts, checked against the resolver), under the named rule set.
   */
  fixture?: 'engine'; rules?: string; opponentPct?: number;
  /** Economic review (absent in P0): annual cap on one-time replacement spending, % of week-1 GDP. */
  costCapPct?: number;
  /** Economic review: the focal country's government orders are served first (`set-procurement-priority`). */
  procurementPriority?: boolean;
  /** Economic review: record military pay, for a GDP measure that counts it as government output. */
  sna?: boolean;
  /**
   * Equipment study (absent in P0): how undelivered replacement equipment affects deployable replacements.
   * 'backlog' (A): money only; 'proportional' (B): a trained replacement deploys only once its own equipment is
   * delivered; 'separate' (C): a national equipment reserve with its own stock target, one set per deployment.
   */
  equipment?: 'backlog' | 'proportional' | 'separate';
  /** Equipment study: check that national Hold keeps cohorts, reserves, orders and recurring costs. */
  verifyHold?: boolean;
  /** Equipment study: maximum unit price as a multiple of the reference price (absent: PRICE_CAP_X; 0: no maximum). */
  priceCapX?: number;
  /**
   * AI study (absent in P0): the approved E-17 physical delivery accounting. A national ledger per required
   * equipment good (owed and delivered physical quantities), credits limited by the scarcest required good, and the
   * E-18 reservation price on those goods. 'land': small arms, munitions and military vehicles are required;
   * 'all': all five military-industry goods. The rest of the one-time cost is a value order with a backlog (R-19).
   */
  physical?: {
    gating: 'land' | 'all';
    /**
     * Basket study (absent: the PR #49 proposal, all five military-industry goods bought, gating as above).
     * 'land57': only the three land goods are bought, carrying the whole military-industry share of the cost (57%);
     * 'landmix': aircraft and naval goods are removed and the whole mix is re-weighted (land 33/76, civilian 43/76);
     * 'land33': only the three land goods are bought as equipment, at their own share of the mix (33%); the aircraft and
     * naval share moves to the civilian support goods (67%), so each set needs the same land equipment as the proposal.
     * Both keep the approved total one-time cost; every bought equipment good is required.
     */
    basket?: 'land57' | 'landmix' | 'land33';
    /** Basket study: record land-equipment prices and delivery fill. */
    detail?: boolean;
  };
  /**
   * AI study: the R-37 AI recruitment rule. Recruitment: Hold while trained replacements waiting for equipment exceed
   * the depot target of the underlying level, or while spending is not fully funded (R-17); recruitment resumes when
   * waiting is at most resumeBp of that target, after at least minWeeks on Hold and minWeeks of full funding.
   */
  ai?: { resumeBp: number; minWeeks: number };
  /** AI study: multiplier on every recruitable pool (exhausted-pool test). */
  poolX?: number;
  /** Calibration study: extra checkpoint fields (spending, deliveries, prices). */
  calib?: boolean;
  /**
   * Calibration study (debt remedy test): pace replacement-equipment orders. Each week a good is ordered up to this
   * week's new obligations plus the larger of probeBp of what is owed and factor x last week's delivery.
   */
  pace?: { factor: number; probeBp: number };
  /** Calibration study: record a weekly trace of the focal country's debt, GDP, budget and replacement flows. */
  trace?: boolean;
}
const P0: Params = {
  full: 25000,            // approved M-2: personnel equivalents (PE) of a full-strength division
  readinessBp: 9000,      // proposed bar for a new attack under recovery rules (PR #42 R-3)
  retreatBp: 8000,        // approved MIL-00 retreat floor
  refitBp: 1000,          // refit per division per week, bp of its baseline (PR #42 R-2)
  trainingWeeks: 12,      // PR #42 R-4
  startDepotBp: 200,      // PR #42 R-5
  lossBp: 345,            // weekly loss of an engaged division at parity: min(600, floor(300 x 1.15)) (approved MIL-00 arithmetic)
  recruitCostYears: 1,    // one-time cost per recruit, years of the week-1 military budget per PE (PR #42 R-7)
  callupCostYears: 0.25,  // one-time cost per reservist called up (issue, transport, refresher)
  extraCostFactor: 0.6,   // recurring cost of personnel above funded strength, share of the per-PE military budget
  trainedReserveBp: 5000, // trained reservists available to call up, bp of the base establishment
  callupWeeks: 4,         // reservists arrive over this many weeks
  formingWeeks: 8,        // a new division forms over this many weeks from 25,000 trained PE in the depot
  demobWeeks: 20,         // demobilisation releases the excess over this many weeks
  intakeX: 1,             // sensitivity multiplier on every intake capacity
  labour: true, money: true, stability: true,
  policies: {
    peacetime: { intakeBp: 25, costX: 1.0, poolBp: 100, depotBp: 200, expansionBp: 0, callBp: 0, stability: 0 },
    increased: { intakeBp: 50, costX: 1.5, poolBp: 200, depotBp: 700, expansionBp: 0, callBp: 0, stability: 0 },
    partial: { intakeBp: 100, costX: 1.5, poolBp: 300, depotBp: 1000, expansionBp: 2000, callBp: 2000, stability: -2 },
    general: { intakeBp: 200, costX: 2.0, poolBp: 600, depotBp: 1500, expansionBp: 6000, callBp: 5000, stability: -6 },
  },
};
/**
 * Hold: no new recruitment. Recruits in training finish, the depot and reservists already called keep serving,
 * undelivered orders stay owed, and recurring costs continue while the personnel serve.
 */
const HOLD: Policy = { intakeBp: 0, costX: 1, poolBp: 0, depotBp: 0, expansionBp: 0, callBp: 0, stability: 0 };
const policyOf = (p: Params, id: LevelId): Policy => id === 'hold' ? HOLD : p.policies[id];
const MILITARY_GOODS = ['small_arms', 'munitions', 'military_vehicles', 'military_aircraft', 'naval_vessels'];
/** AI study: the military-industry goods a land division's replacements need (E-17 'land' gating). */
const LAND_GOODS = ['small_arms', 'munitions', 'military_vehicles'];
const OIL = ['crude_oil', 'natural_gas', 'fuels'];
const DUAL_USE = ['electronic_components', 'semiconductors', 'strategic_minerals'];

// ---------------------------------------------------------------------------------------------------------
// Scenarios: a weekly schedule of policy, engaged divisions and economic shocks for one focal country.
// ---------------------------------------------------------------------------------------------------------
interface Week {
  policy: LevelId; engaged: number; lossBp?: number; milShareX?: number;
  /** Equipment study: a production shock on the five military goods in the focal country's provinces, applied once. */
  militaryShock?: { factor: number; recoveryWeeks: number };
  /** Equipment study: multiply the military goods' yield by this factor once (ends a shock). */
  militaryRestore?: number;
  /** Equipment study: the focal country may not borrow this week (funding shortfall). */
  noBorrowing?: boolean;
  /** AI study: yield of the five military goods in the focal country's provinces, relative to normal (changes applied as shocks). */
  militaryYield?: number;
  embargoMilitary?: boolean; embargoDualUse?: boolean; embargoOil?: boolean; occupy?: boolean; destroy?: number;
  /** Economic review: an embargo on these goods by every other country ('all') or by every other European country. */
  embargoGoods?: string[]; embargoBy?: 'all' | 'europe';
  /** Personnel of planned expansion counted as funded inside the (raised) military budget. */
  fundedExpansion?: boolean; expansionBp?: number;
}
type Schedule = (week: number) => Week;
const war = (from: number, to: number, inWar: Week, peace: Week = { policy: 'peacetime', engaged: 0 }): Schedule =>
  week => week >= from && week <= to ? inWar : peace;
interface ScenarioDef { id: string; title: string; schedule: Schedule; text: string }
const SCENARIOS: ScenarioDef[] = [
  { id: 'peacetime', title: 'Peacetime economy', schedule: () => ({ policy: 'peacetime', engaged: 0 }),
    text: 'No war. Peacetime recruitment policy. This run is the baseline for every comparison.' },
  { id: 'limited', title: 'Limited military conflict', schedule: war(20, 31, { policy: 'peacetime', engaged: 2 }),
    text: 'Two divisions engaged for 12 weeks (weeks 20-31), then peace. Peacetime recruitment throughout.' },
  { id: 'prolonged', title: 'Prolonged conventional conflict', schedule: war(13, LAST_WEEK, { policy: 'increased', engaged: 3 }),
    text: 'Three divisions engaged continuously from week 13 to the end. Increased recruitment.' },
  { id: 'attrition', title: 'High military attrition', schedule: war(13, LAST_WEEK, { policy: 'increased', engaged: 3, lossBp: 600 }),
    text: 'As prolonged, at the approved 6% weekly loss cap instead of 3.45%.' },
  { id: 'partial', title: 'Partial mobilisation', schedule: war(13, LAST_WEEK, { policy: 'partial', engaged: 5 }),
    text: 'Five divisions engaged from week 13. Partial mobilisation: reservists called, new divisions allowed.' },
  { id: 'general', title: 'General mobilisation', schedule: war(13, LAST_WEEK, { policy: 'general', engaged: 8 }),
    text: 'Eight divisions engaged from week 13. General mobilisation.' },
  { id: 'embargo', title: 'Military import restrictions', schedule: war(13, LAST_WEEK, { policy: 'increased', engaged: 3, embargoMilitary: true }),
    text: 'As prolonged, and from week 13 every other country refuses to sell the five military goods to the focal country.' },
  { id: 'expansion', title: 'Debt-financed military expansion', schedule: week => ({
      policy: 'increased', engaged: 0, milShareX: week < 13 ? 1 : Math.min(2, 1 + (week - 12) / 26),
      fundedExpansion: true, expansionBp: 2500,
    }),
    text: 'No war. From week 13 the military budget share doubles over 26 weeks with taxes unchanged (deficit-financed); the army adds 25% more divisions, recruited at the increased intake and paid inside the larger budget.' },
  { id: 'demobilisation', title: 'Recovery after demobilisation', schedule: war(13, 64, { policy: 'general', engaged: 8 }),
    text: 'General mobilisation war in weeks 13-64, ceasefire in week 65, then peacetime recruitment and demobilisation of everything above the peacetime strength over 20 weeks.' },
];
const EXTRAS: ScenarioDef[] = [
  { id: 'occupation', title: 'Prolonged conflict, frontier province occupied', schedule: week => ({ policy: week >= 13 ? 'increased' : 'peacetime', engaged: week >= 13 ? 3 : 0, occupy: week >= 40 }),
    text: 'As prolonged; from week 40 Germany occupies Nord-Est (moderate policy).' },
  { id: 'damage', title: 'High attrition with infrastructure destruction', schedule: week => ({ policy: week >= 13 ? 'increased' : 'peacetime', engaged: week >= 13 ? 3 : 0, lossBp: 600, destroy: week >= 13 && week <= 38 ? 0.01 : 0 }),
    text: 'As high attrition; 1% of every plant in Nord-Est destroyed each week in weeks 13-38.' },
  { id: 'dual-use', title: 'Military and dual-use import restrictions', schedule: war(13, LAST_WEEK, { policy: 'increased', engaged: 3, embargoMilitary: true, embargoDualUse: true }),
    text: 'As military import restrictions, and every other country also refuses to sell electronic components, semiconductors and strategic minerals.' },
  { id: 'oil', title: 'Prolonged conflict with an energy embargo', schedule: week => ({ policy: week >= 13 ? 'increased' : 'peacetime', engaged: week >= 13 ? 3 : 0, embargoOil: week >= 26 && week <= 78 }),
    text: 'As prolonged; every other country refuses to sell crude oil, natural gas and refined fuels in weeks 26-78.' },
];

/** Revision 3 readiness study. */
const READINESS: ScenarioDef[] = [
  { id: 'prolonged', title: 'Prolonged conflict', schedule: war(13, LAST_WEEK, { policy: 'increased', engaged: 3 }),
    text: 'Three divisions engaged from week 13 to the end, each in a 1 v 1 front against a fresh full-strength defender. Increased recruitment.' },
  { id: 'shortfall', title: 'Prolonged conflict with insufficient replacements', schedule: war(13, LAST_WEEK, { policy: 'peacetime', engaged: 3 }),
    text: 'As prolonged, with Peacetime recruitment only (half the intake).' },
  { id: 'exhausted', title: 'Exhausted recruitment reserves', schedule: war(13, LAST_WEEK, { policy: 'increased', engaged: 3 }),
    text: 'As prolonged, with every recruitable pool cut to 5% of its P0 size (Increased: 0.1% of the population), so it runs out during the war.' },
  { id: 'attrition-1v2', title: 'High attrition (1 v 2 fronts)', schedule: war(13, LAST_WEEK, { policy: 'increased', engaged: 3 }),
    text: 'As prolonged, but each engaged division faces a fresh defender twice its nominal strength.' },
];
/** Economic review. */
const REVIEW: ScenarioDef[] = [
  { id: 'general-embargo', title: 'General mobilisation under a military-goods embargo', schedule: war(13, LAST_WEEK, { policy: 'general', engaged: 8, embargoMilitary: true }),
    text: 'General mobilisation war from week 13; every other country refuses to sell the five military goods.' },
  { id: 'general-dual-europe', title: 'General mobilisation under a European dual-use embargo', schedule: war(13, LAST_WEEK, { policy: 'general', engaged: 8, embargoGoods: DUAL_USE, embargoBy: 'europe' }),
    text: 'General mobilisation war from week 13; every other European country refuses to sell electronic components, semiconductors and strategic minerals.' },
  { id: 'sanction-dual-world', title: 'Worldwide dual-use embargo, no war', schedule: week => ({ policy: 'peacetime', engaged: 0, embargoGoods: week >= 13 ? DUAL_USE : undefined, embargoBy: 'all' }),
    text: 'No war. From week 13 every other country, including the four rest-of-world blocs, refuses to sell electronic components, semiconductors and strategic minerals.' },
  { id: 'sanction-dual-europe', title: 'European dual-use embargo, no war', schedule: week => ({ policy: 'peacetime', engaged: 0, embargoGoods: week >= 13 ? DUAL_USE : undefined, embargoBy: 'europe' }),
    text: 'As above, by the other European countries only; the four rest-of-world blocs keep selling.' },
  { id: 'sanction-semis-world', title: 'Worldwide semiconductor embargo, no war', schedule: week => ({ policy: 'peacetime', engaged: 0, embargoGoods: week >= 13 ? ['semiconductors'] : undefined, embargoBy: 'all' }),
    text: 'No war. From week 13 every other country refuses to sell semiconductors only.' },
  { id: 'sanction-minerals-world', title: 'Worldwide strategic-minerals embargo, no war', schedule: week => ({ policy: 'peacetime', engaged: 0, embargoGoods: week >= 13 ? ['strategic_minerals'] : undefined, embargoBy: 'all' }),
    text: 'No war. From week 13 every other country refuses to sell strategic minerals only.' },
  { id: 'sanction-electronics-world', title: 'Worldwide electronic-components embargo, no war', schedule: week => ({ policy: 'peacetime', engaged: 0, embargoGoods: week >= 13 ? ['electronic_components'] : undefined, embargoBy: 'all' }),
    text: 'No war. From week 13 every other country refuses to sell electronic components only.' },
  { id: 'sanction-dual-world-26', title: 'Worldwide dual-use embargo for 26 weeks', schedule: week => ({ policy: 'peacetime', engaged: 0, embargoGoods: week >= 13 && week <= 38 ? DUAL_USE : undefined, embargoBy: 'all' }),
    text: 'As the worldwide dual-use embargo, lifted after week 38.' },
];
/** Equipment-shortage study (France unless stated; rule set C; Increased recruitment; three divisions engaged from week 13). */
const war3 = (patch: (week: number) => Partial<Week>): Schedule => week => week >= 13 ? { policy: 'increased', engaged: 3, ...patch(week) } : { policy: 'peacetime', engaged: 0 };
const EQUIPMENT: ScenarioDef[] = [
  { id: 'equip-none', title: 'No shortage', schedule: war3(() => ({})),
    text: 'Prolonged war with every order delivered (reference).' },
  { id: 'equip-moderate', title: 'Moderate shortage absorbed by prices', schedule: war3(() => ({ embargoMilitary: true, militaryShock: { factor: 0.3, recoveryWeeks: 0 } })),
    text: 'From week 13 the military industry keeps 30% of its yield for the rest of the match, and every other country refuses to sell military goods.' },
  { id: 'equip-prolonged', title: 'Prolonged shortage (partial deliveries)', schedule: war3(() => ({ embargoMilitary: true, militaryShock: { factor: 0.1, recoveryWeeks: 0 } })),
    text: 'From week 13 the military industry keeps 10% of its yield for the rest of the match, and the embargo never ends.' },
  { id: 'equip-recovery', title: 'Shortage, then recovery', schedule: war3(week => ({ embargoMilitary: week <= 64, militaryShock: { factor: 0.1, recoveryWeeks: 0 }, militaryRestore: week >= 65 ? 10 : undefined })),
    text: 'As the prolonged shortage until week 64; in week 65 the military industry\'s yield is restored and the embargo ends.' },
  { id: 'equip-funding', title: 'Funding shortfall', schedule: war3(week => ({ noBorrowing: week >= 26 && week <= 78 })),
    text: 'No equipment shortage, but the government may not borrow in weeks 26-78, so planned spending is only partly paid.' },
  { id: 'equip-hold', title: 'Hold during a shortage', schedule: week => week < 13 ? { policy: 'peacetime', engaged: 0 } : {
      policy: week <= 52 ? 'increased' : week <= 104 ? 'hold' : 'increased', engaged: 3, embargoMilitary: week <= 64, militaryShock: { factor: 0.1, recoveryWeeks: 0 }, militaryRestore: week >= 65 ? 10 : undefined },
    text: 'As shortage then recovery, with national Hold in weeks 53-104 between two periods of Increased recruitment.' },
];
/** AI study (R-37): shortage on (industry at 10% of its yield, worldwide arms embargo) or off. */
const supply = (short: boolean): Partial<Week> => short ? { embargoMilitary: true, militaryYield: 0.1 } : { militaryYield: 1 };
const AI_SCENARIOS: ScenarioDef[] = [
  { id: 'ai-none', title: 'No shortage', schedule: war3(() => supply(false)),
    text: 'Prolonged war with normal supply (control: the AI rule should never act).' },
  { id: 'ai-temporary', title: 'Temporary shortage', schedule: war3(week => supply(week <= 36)),
    text: 'From week 13 to week 36 the military industry keeps 10% of its yield and every other country refuses to sell military goods; both end in week 37.' },
  { id: 'ai-prolonged', title: 'Prolonged shortage', schedule: war3(() => supply(true)),
    text: 'From week 13 the military industry keeps 10% of its yield and the embargo never ends.' },
  { id: 'ai-recovery', title: 'Shortage, then recovery', schedule: war3(week => supply(week <= 64)),
    text: 'As the prolonged shortage until week 64; supply is restored in week 65.' },
  { id: 'ai-funding', title: 'Funding shortfall', schedule: war3(week => ({ ...supply(false), noBorrowing: week >= 26 && week <= 78 })),
    text: 'Normal supply, but the government may not borrow in weeks 26-78, so planned spending is only partly paid.' },
  { id: 'ai-pool', title: 'Exhausted manpower pool', schedule: war3(week => supply(week <= 64)),
    text: 'Shortage then recovery, with every recruitable pool cut to 5% of its P0 size (France under Increased: about 66,000 PE), so the pool runs out during the war.' },
  { id: 'ai-cycles', title: 'Repeated long shortages', schedule: war3(week => supply((week >= 13 && week <= 60) || (week >= 85 && week <= 132))),
    text: 'Two 48-week shortages (weeks 13-60 and 85-132), each followed by 24 weeks of normal supply. Long enough for waiting to pass the depot target; the 24-week temporary shortage is not.' },
];
/** Basket study: a moderate shortage (industry at 30% of its yield and a worldwide arms embargo, from week 13 on). */
const BASKET_SCENARIOS: ScenarioDef[] = [
  { id: 'basket-moderate', title: 'Moderate shortage', schedule: war3(() => ({ embargoMilitary: true, militaryYield: 0.3 })),
    text: 'From week 13 the military industry keeps 30% of its yield and every other country refuses to sell military goods, for the rest of the match.' },
  { id: 'basket-threshold', title: 'Shortage near the threshold', schedule: war3(() => ({ embargoMilitary: true, militaryYield: 0.25 })),
    text: 'As the moderate shortage, with the military industry at 25% of its yield: waiting settles close to the depot target.' },
];
const ALL_SCENARIOS = () => [...SCENARIOS, ...EXTRAS, ...READINESS, ...REVIEW, ...EQUIPMENT, ...AI_SCENARIOS, ...BASKET_SCENARIOS];

// ---------------------------------------------------------------------------------------------------------
// Run specifications.
// ---------------------------------------------------------------------------------------------------------
interface Spec { key: string; scenario: string; country: string; params: Params; note?: string; small?: number }
const variant = (patch: Partial<Params>): Params => ({ ...P0, ...patch });
type Study = 'revision2' | 'readiness' | 'review' | 'equipment' | 'ai' | 'basket' | 'calibration';
const scaledPools = (factor: number) => Object.fromEntries(Object.entries(P0.policies).map(([k, v]) => [k, { ...v, poolBp: v.poolBp * factor }])) as Record<PolicyId, Policy>;
/** Rule sets compared in every readiness scenario and country. */
const READINESS_RULES = ['A80-E90', 'A80', 'B20', 'C'];
function readinessSpecs(): Spec[] {
  const fx = (rules: string, patch: Partial<Params> = {}): Params => variant({ fixture: 'engine', rules, opponentPct: 100, ...patch });
  const scenarioPatch = (id: string): Partial<Params> => id === 'exhausted' ? { policies: scaledPools(0.05) } : id === 'attrition-1v2' ? { opponentPct: 200 } : {};
  const out: Spec[] = [{ key: 'baseline', scenario: 'peacetime', country: 'fra', params: fx('C') }];
  for (const sc of READINESS) for (const rules of READINESS_RULES) for (const c of [...PLAYABLE, SMALL]) {
    out.push({ key: `${sc.id}:${rules}:${c}`, scenario: sc.id, country: c, params: fx(rules, scenarioPatch(sc.id)), small: c === SMALL ? 1 : undefined });
  }
  for (const rules of ['B10', 'B30', 'B40', 'A60', 'C-x10', 'C-x30', 'C-x40', 'C-E10', 'C-E40', 'C-E50', 'C-E70', 'C-E90', 'C-F15', 'C-R2', 'C-R4']) {
    out.push({ key: `sensitivity:prolonged:${rules}`, scenario: 'prolonged', country: 'fra', params: fx(rules), note: rules });
  }
  for (const rules of ['A60', 'B40', 'C-E10', 'C-E40', 'C-E50', 'C-E70', 'C-E90']) {
    out.push({ key: `sensitivity:shortfall:${rules}`, scenario: 'shortfall', country: 'fra', params: fx(rules), note: rules });
  }
  out.push({ key: 'determinism', scenario: 'prolonged', country: 'fra', params: fx('C'), note: 'repeat of prolonged:C:fra' });
  return out;
}
function reviewSpecs(): Spec[] {
  const fx = (patch: Partial<Params> = {}): Params => variant({ fixture: 'engine', rules: 'C', opponentPct: 100, sna: true, ...patch });
  const out: Spec[] = [{ key: 'baseline', scenario: 'peacetime', country: 'fra', params: fx() }];
  for (const cap of [0, 0.25, 0.5, 1]) out.push({ key: `cap:prolonged:${cap}`, scenario: 'prolonged', country: 'fra', params: fx(cap ? { costCapPct: cap } : {}), note: `cap ${cap || 'none'}` });
  for (const cap of [0, 1, 2]) out.push({ key: `cap:general:${cap}`, scenario: 'general', country: 'fra', params: fx(cap ? { costCapPct: cap } : {}), note: `cap ${cap || 'none'}` });
  for (const c of ['pol', SMALL]) for (const priority of [false, true]) {
    out.push({ key: `delivery:${c}:${priority ? 'priority' : 'normal'}`, scenario: 'general-embargo', country: c, params: fx({ procurementPriority: priority }), small: c === SMALL ? 2 : undefined, note: priority ? 'priority' : 'normal' });
  }
  for (const c of ['fra', SMALL]) out.push({ key: `delivery:${c}:dual-europe`, scenario: 'general-dual-europe', country: c, params: fx(), small: c === SMALL ? 2 : undefined });
  out.push({ key: 'accounting:expansion', scenario: 'expansion', country: 'fra', params: fx() });
  for (const sc of ['sanction-dual-world', 'sanction-dual-europe', 'sanction-semis-world', 'sanction-minerals-world', 'sanction-electronics-world', 'sanction-dual-world-26']) out.push({ key: `${sc}:fra`, scenario: sc, country: 'fra', params: fx() });
  for (const sc of ['sanction-dual-world', 'sanction-dual-europe']) out.push({ key: `${sc}:pol`, scenario: sc, country: 'pol', params: fx() });
  out.push({ key: 'determinism', scenario: 'general', country: 'fra', params: fx(), note: 'repeat of cap:general:0' });
  return out;
}
const EQUIPMENT_MODELS = ['backlog', 'proportional', 'separate'] as const;
function equipmentSpecs(): Spec[] {
  const fx = (equipment: Params['equipment'], patch: Partial<Params> = {}): Params => variant({ fixture: 'engine', rules: 'C', opponentPct: 100, equipment, ...patch });
  const out: Spec[] = [{ key: 'baseline', scenario: 'peacetime', country: 'fra', params: fx('backlog') }];
  for (const sc of ['equip-none', 'equip-moderate', 'equip-prolonged', 'equip-recovery', 'equip-funding']) for (const m of EQUIPMENT_MODELS) {
    out.push({ key: `${sc}:${m}:fra`, scenario: sc, country: 'fra', params: fx(m) });
  }
  for (const m of EQUIPMENT_MODELS) out.push({ key: `equip-prolonged:${m}:${SMALL}`, scenario: 'equip-prolonged', country: SMALL, params: fx(m), small: 1 });
  for (const m of EQUIPMENT_MODELS) out.push({ key: `equip-hold:${m}:fra`, scenario: 'equip-hold', country: 'fra', params: fx(m, { verifyHold: true }) });
  // The maximum unit price switched off: evidence for the price-formation question in ECO-REVIEW-01.
  out.push({ key: 'equip-prolonged:proportional:fra:nocap', scenario: 'equip-prolonged', country: 'fra', params: fx('proportional', { priceCapX: 0 }), note: 'no maximum unit price' });
  out.push({ key: 'determinism', scenario: 'equip-recovery', country: 'fra', params: fx('proportional'), note: 'repeat of equip-recovery:proportional:fra' });
  return out;
}
/** R-37: Hold above the depot target, resume at half of it, at least four weeks in Hold (and four fully funded weeks). */
const AI_RULE = { resumeBp: 5000, minWeeks: 4 };
const AI_POLICIES = ['human', 'ai'] as const;
function aiSpecs(): Spec[] {
  const fx = (patch: Partial<Params> = {}): Params => variant({ fixture: 'engine', rules: 'C', opponentPct: 100, physical: { gating: 'land' }, ...patch });
  const out: Spec[] = [{ key: 'baseline', scenario: 'peacetime', country: 'fra', params: fx() }];
  for (const sc of AI_SCENARIOS) for (const pol of AI_POLICIES) {
    out.push({ key: `${sc.id}:${pol}`, scenario: sc.id, country: 'fra', params: fx({ ...(pol === 'ai' ? { ai: AI_RULE } : {}), ...(sc.id === 'ai-pool' ? { poolX: 0.05 } : {}) }) });
  }
  out.push({ key: 'ai-prolonged:human:all', scenario: 'ai-prolonged', country: 'fra', params: fx({ physical: { gating: 'all' } }), note: 'all five military-industry goods required' });
  out.push({ key: 'determinism', scenario: 'ai-cycles', country: 'fra', params: fx({ ai: AI_RULE }), note: 'repeat of ai-cycles:ai' });
  return out;
}
/** Final review of PR #49: the replacement basket and the R-37 hysteresis (France, human or AI as stated). */
const BASKETS = ['proposed', 'land33', 'land57', 'landmix'] as const;
const BASKET_RUNS = ['ai-none', 'basket-moderate', 'ai-prolonged', 'ai-recovery'];
const HYSTERESIS_RUNS = ['basket-moderate', 'basket-threshold', 'ai-recovery', 'ai-cycles'];
const NO_HYSTERESIS = { resumeBp: 10000, minWeeks: 0 };
function basketSpecs(): Spec[] {
  const fx = (physical: Params['physical'], patch: Partial<Params> = {}): Params => variant({ fixture: 'engine', rules: 'C', opponentPct: 100, physical, ...patch });
  const out: Spec[] = [{ key: 'baseline', scenario: 'peacetime', country: 'fra', params: fx({ gating: 'land' }) }];
  for (const b of BASKETS) for (const sc of BASKET_RUNS) {
    out.push({ key: `basket:${b}:${sc}`, scenario: sc, country: 'fra', params: fx({ gating: 'land', detail: true, ...(b === 'proposed' ? {} : { basket: b }) }) });
  }
  for (const sc of HYSTERESIS_RUNS) for (const h of ['rule', 'none'] as const) {
    out.push({ key: `hysteresis:${h}:${sc}`, scenario: sc, country: 'fra', params: fx({ gating: 'land' }, { ai: h === 'rule' ? AI_RULE : NO_HYSTERESIS }) });
  }
  out.push({ key: 'determinism', scenario: 'ai-recovery', country: 'fra', params: fx({ gating: 'land', detail: true, basket: 'land57' }), note: 'repeat of basket:land57:ai-recovery' });
  return out;
}
/** Final basket calibration (PR #49): 33/43/57% baskets in France, the 57% basket elsewhere, R-37 under 57%, debt trace. */
const CAL_BASKETS = ['land33', 'landmix', 'land57'] as const;
const CAL_SCENARIOS = ['ai-none', 'basket-moderate', 'ai-prolonged', 'ai-recovery', 'ai-funding'];
const CROSS_COUNTRIES = [...PLAYABLE.filter(x => x !== 'fra'), SMALL];
const CROSS_SCENARIOS = ['ai-none', 'basket-moderate', 'ai-recovery'];
const AI57_SCENARIOS = [...AI_SCENARIOS.map(x => x.id), 'basket-moderate', 'basket-threshold'];
/** Debt remedy test: order at most new obligations plus the larger of 2% of what is owed and twice last week's delivery. */
const PACE_RULE = { factor: 2, probeBp: 200 };
const PACED_SCENARIOS = ['ai-none', 'basket-moderate', 'ai-prolonged', 'ai-recovery'];
/** The recommended configuration: 57% basket, paced orders and the R-37 AI together. */
const AI_PACED_SCENARIOS = ['basket-moderate', 'ai-prolonged', 'ai-recovery', 'ai-cycles', 'basket-threshold'];
function calibrationSpecs(): Spec[] {
  const fx = (basket: 'land33' | 'landmix' | 'land57', patch: Partial<Params> = {}): Params =>
    variant({ fixture: 'engine', rules: 'C', opponentPct: 100, physical: { gating: 'land', detail: true, basket }, calib: true, ...patch });
  const out: Spec[] = [{ key: 'baseline', scenario: 'peacetime', country: 'fra', params: fx('land57', { trace: true }) }];
  for (const b of CAL_BASKETS) for (const sc of CAL_SCENARIOS) {
    out.push({ key: `cal:${b}:${sc}`, scenario: sc, country: 'fra', params: fx(b, sc === 'basket-moderate' ? { trace: true } : {}) });
  }
  for (const c of CROSS_COUNTRIES) for (const sc of CROSS_SCENARIOS) {
    out.push({ key: `cross:${c}:${sc}`, scenario: sc, country: c, params: fx('land57'), small: c === SMALL ? 1 : undefined });
  }
  for (const sc of AI57_SCENARIOS) for (const pol of AI_POLICIES) {
    out.push({ key: `ai57:${sc}:${pol}`, scenario: sc, country: 'fra', params: fx('land57', { ...(pol === 'ai' ? { ai: AI_RULE } : {}), ...(sc === 'ai-pool' ? { poolX: 0.05 } : {}) }) });
  }
  for (const sc of PACED_SCENARIOS) {
    out.push({ key: `paced:${sc}`, scenario: sc, country: 'fra', params: fx('land57', { pace: PACE_RULE, ...(sc === 'basket-moderate' ? { trace: true } : {}) }) });
  }
  for (const sc of AI_PACED_SCENARIOS) out.push({ key: `ai57p:${sc}`, scenario: sc, country: 'fra', params: fx('land57', { ai: AI_RULE, pace: PACE_RULE }) });
  out.push({ key: 'determinism', scenario: 'basket-moderate', country: 'fra', params: fx('land57', { trace: true }), note: 'repeat of cal:land57:basket-moderate' });
  return out;
}
function specsFor(study: Study): Spec[] {
  return study === 'readiness' ? readinessSpecs() : study === 'review' ? reviewSpecs() : study === 'equipment' ? equipmentSpecs() : study === 'ai' ? aiSpecs() : study === 'basket' ? basketSpecs() : study === 'calibration' ? calibrationSpecs() : specs();
}
function specs(): Spec[] {
  const out: Spec[] = [{ key: 'baseline', scenario: 'peacetime', country: 'fra', params: P0 }];
  for (const s of SCENARIOS.slice(1)) for (const c of PLAYABLE) out.push({ key: `${s.id}:${c}`, scenario: s.id, country: c, params: P0 });
  // The small country fights smaller wars: one division engaged (prolonged), two (general mobilisation).
  out.push({ key: `prolonged:${SMALL}`, scenario: 'prolonged', country: SMALL, params: P0, small: 1 });
  out.push({ key: `general:${SMALL}`, scenario: 'general', country: SMALL, params: P0, small: 2 });
  out.push({ key: `embargo:${SMALL}`, scenario: 'embargo', country: SMALL, params: P0, small: 1 });
  out.push({ key: `dual-use:${SMALL}`, scenario: 'dual-use', country: SMALL, params: P0, small: 1 });
  for (const s of EXTRAS) out.push({ key: `${s.id}:fra`, scenario: s.id, country: 'fra', params: P0 });
  const sens: [string, string, Partial<Params>][] = [
    ['training 6 weeks', 'prolonged', { trainingWeeks: 6 }],
    ['training 26 weeks', 'prolonged', { trainingWeeks: 26 }],
    ['intake x0.5', 'prolonged', { intakeX: 0.5 }],
    ['intake x2', 'prolonged', { intakeX: 2 }],
    ['recruit cost 0.5 year', 'prolonged', { recruitCostYears: 0.5 }],
    ['recruit cost 2 years', 'prolonged', { recruitCostYears: 2 }],
    ['readiness bar 80%', 'prolonged', { readinessBp: 8001 }],
    ['readiness bar 95%', 'prolonged', { readinessBp: 9500 }],
    ['refit 5% a week', 'prolonged', { refitBp: 500 }],
    ['no starting depot', 'prolonged', { startDepotBp: 0 }],
    ['labour withdrawal off', 'prolonged', { labour: false }],
    ['money off', 'prolonged', { money: false }],
    ['extra personnel cost 0.35', 'general', { extraCostFactor: 0.35 }],
    ['extra personnel cost 1.0', 'general', { extraCostFactor: 1 }],
    ['no stability modifier', 'general', { stability: false }],
    ['pool x0.25', 'general', {
      policies: Object.fromEntries(Object.entries(P0.policies).map(([k, v]) => [k, { ...v, poolBp: v.poolBp / 4 }])) as Record<PolicyId, Policy>,
    }],
    ['no reservists', 'general', { trainedReserveBp: 0 }],
  ];
  for (const [note, scenario, patch] of sens) out.push({ key: `sensitivity:${note}`, scenario, country: 'fra', params: variant(patch), note });
  out.push({ key: 'determinism', scenario: 'general', country: 'fra', params: P0, note: 'repeat of general:fra' });
  return out;
}

// ---------------------------------------------------------------------------------------------------------
// Manpower layer (prototype of the proposed MIL-00R settlement). Integer PE throughout.
// ---------------------------------------------------------------------------------------------------------
interface Division { m: number; base: number; eligible: number; refitFrom: number; engaged: boolean; expansion: boolean; retreat: number | null; front?: MirrorFront }
interface Military {
  baseDivs: number; est: number; funded0: number; population: number;
  divs: Division[]; forming: number[]; depot: number; pipeline: number[];
  poolUsed: number; reserveLeft: number; callTarget: number; callQueue: number; callPerWeek: number;
  recruits: number; called: number; released: number; losses: number; replenished: number;
  lastIntake: number; demobilising: boolean; demobPerWeek: number; policy: LevelId;
  recoveries: number[]; demand: number; met: number; engagedWeeks: number; engagedLoss: number;
  /** Engine fixture: captures, losses inflicted, commitments and their strength, engaged weeks below 70% and 50%. */
  captures: number; inflicted: number; commits: number; commitSum: number; weak70: number; weak50: number;
}
const held = (k: Military) => k.divs.reduce((n, d) => n + d.m, 0) + k.depot + k.pipeline.reduce((n, x) => n + x, 0) + k.forming.length * P0.full;
const mobilized = (k: Military) => k.recruits + k.called - k.released;
const floorDiv = (a: number, b: number) => Math.floor(a / b);

function startMilitary(divisions: number, population: number, p: Params): Military {
  const est = divisions * p.full;
  const depot = floorDiv(est * p.startDepotBp, 10000);
  return {
    baseDivs: divisions, est, funded0: est + depot, population,
    divs: Array.from({ length: divisions }, () => ({ m: p.full, base: p.full, eligible: 1, refitFrom: 1, engaged: false, expansion: false, retreat: null })),
    forming: [], depot, pipeline: new Array(p.trainingWeeks).fill(0),
    poolUsed: 0, reserveLeft: floorDiv(est * p.trainedReserveBp, 10000), callTarget: 0, callQueue: 0, callPerWeek: 0,
    recruits: 0, called: 0, released: 0, losses: 0, replenished: 0, lastIntake: 0, demobilising: false, demobPerWeek: 0, policy: 'peacetime',
    recoveries: [], demand: 0, met: 0, engagedWeeks: 0, engagedLoss: 0,
    captures: 0, inflicted: 0, commits: 0, commitSum: 0, weak70: 0, weak50: 0,
  };
}

const expansionDivs = (k: Military, policy: Policy, wk: Week) => floorDiv(k.baseDivs * (wk.expansionBp ?? policy.expansionBp), 10000);
const depotTarget = (k: Military, policy: Policy) => floorDiv(k.est * policy.depotBp, 10000);
/** Personnel the existing military budget already pays for: the starting force, plus a budget-funded expansion. */
const fundedStrength = (k: Military, policy: Policy, wk: Week) => k.funded0 + (wk.fundedExpansion ? expansionDivs(k, policy, wk) * P0.full : 0);

/** planRecovery: this week's call-up arrivals and training intake, before the economy and land settle. */
function planRecovery(k: Military, p: Params, wk: Week, capPe = Number.POSITIVE_INFINITY) {
  const policy = policyOf(p, wk.policy);
  // Policy change: schedule reservist call-ups; a step down to peacetime with excess starts demobilisation.
  if (wk.policy !== k.policy) {
    const before = k.policy;
    k.policy = wk.policy;
    if (wk.policy === 'peacetime' && before !== 'peacetime') {
      // Calls not yet answered are cancelled; everything the peacetime force does not need is released
      // over demobWeeks: the depot above its peacetime level, new divisions, and recruits still training.
      k.callQueue = 0;
      const releasable = held(k) - k.baseDivs * p.full - depotTarget(k, p.policies.peacetime);
      k.demobilising = releasable > 0;
      k.demobPerWeek = Math.max(1, Math.ceil(releasable / p.demobWeeks));
    }
  }
  const callGoal = Math.min(floorDiv(k.est * policy.callBp, 10000), k.callTarget + k.reserveLeft - k.callQueue);
  if (callGoal > k.callTarget) {
    k.callQueue += callGoal - k.callTarget;
    k.callTarget = callGoal;
    k.callPerWeek = Math.ceil(k.callQueue / p.callupWeeks);
  }
  const arrivals = Math.min(k.callQueue, k.callPerWeek, k.reserveLeft);
  k.callQueue -= arrivals;
  k.reserveLeft -= arrivals;
  k.called += arrivals;
  const target = (k.baseDivs + expansionDivs(k, policy, wk)) * p.full + depotTarget(k, policy);
  const need = Math.max(0, target - held(k) - arrivals - k.callQueue);
  const capacity = Math.floor(floorDiv(k.est * policy.intakeBp, 10000) * p.intakeX);
  const poolBp = p.poolX === undefined ? policy.poolBp : Math.floor(policy.poolBp * p.poolX);
  const poolLeft = Math.max(0, floorDiv(Math.floor(k.population) * poolBp, 10000) - k.poolUsed);
  const intake = k.demobilising ? 0 : Math.min(need, capacity, poolLeft, capPe);
  k.recruits += intake;
  k.poolUsed += intake;
  k.lastIntake = intake;
  return { intake, arrivals, policy };
}

/** The economy paid only part of planned spending: shrink last week's cohort by the same share. */
function correctCohort(k: Military, funded: number) {
  if (!(funded < 1) || k.lastIntake === 0) return 0;
  const keep = Math.floor(k.lastIntake * funded);
  const cut = k.lastIntake - keep;
  k.pipeline[k.pipeline.length - 1] -= cut;
  k.recruits -= cut;
  k.poolUsed -= cut;
  return cut;
}

/** May this division start an attack this week (or next, when `ahead`)? */
function canAttack(d: Division, p: Params, week: number) {
  if (d.engaged || d.eligible > week) return false;
  return p.fixture === 'engine' ? mayAttack(ruleSet(p.rules!), d.m) : d.m * 10000 >= d.base * p.readinessBp;
}

/**
 * Revision 3 fixture: each engaged division fights its own 1 v 1 front against a fresh defender, with the engine's
 * arithmetic and the rule set's retreat, withdrawal and eligibility rules. A captured province is followed by a new
 * front against a fresh defender the next week, if the division may still attack.
 */
function settleEngine(k: Military, p: Params, wk: Week, week: number) {
  const rules = ruleSet(p.rules!);
  const opponent = Math.floor(NOMINAL * (p.opponentPct ?? 100) / 100);
  const leave = (d: Division, retreat: boolean) => {
    d.engaged = false; d.front = undefined;
    if (retreat) { d.eligible = week + rules.recoveryWeeks + 1; d.refitFrom = week + 1; d.retreat = week; }
    else { d.eligible = week + 1; d.refitFrom = week + 1; }
  };
  let engaged = k.divs.filter(d => d.engaged);
  if (engaged.length > wk.engaged) for (const d of [...engaged].sort((a, b) => a.m - b.m).slice(0, engaged.length - wk.engaged)) leave(d, true);
  engaged = k.divs.filter(d => d.engaged);
  if (engaged.length < wk.engaged) {
    const ready = k.divs.map((d, i) => ({ d, i })).filter(({ d }) => canAttack(d, p, week)).sort((a, b) => (b.d.m - a.d.m) || (a.i - b.i));
    for (const { d } of ready.slice(0, wk.engaged - engaged.length)) {
      d.engaged = true;
      k.commits++;
      k.commitSum += d.m;
    }
  }
  engaged = k.divs.filter(d => d.engaged);
  k.demand += wk.engaged;
  k.met += engaged.length;
  for (const d of engaged) {
    if (!d.front) d.front = openFront(rules, [d.m], [opponent]);
    const r = settleFront(rules, d.front);
    d.m = d.front.att[0].m;
    k.losses += r.attackerLoss;
    k.engagedLoss += r.attackerLoss;
    k.inflicted += r.defenderLoss;
    if (r.attackerLoss > 0) {
      k.engagedWeeks += 1;
      if (d.m * 100 < NOMINAL * 70) k.weak70++;
      if (d.m * 100 < NOMINAL * 50) k.weak50++;
    }
    if (r.outcome === 'attacker-retreats' || r.outcome === 'both-retreat') leave(d, true);
    else if (r.outcome === 'defender-retreats') { k.captures++; leave(d, false); }
  }
}

/** Land combat fixture: fill the engaged slots, apply weekly losses, retreat at the floor. */
function settleCombat(k: Military, p: Params, wk: Week, week: number) {
  if (p.fixture === 'engine') return settleEngine(k, p, wk, week);
  const lossBp = wk.lossBp ?? p.lossBp;
  const engagedNow = () => k.divs.filter(d => d.engaged);
  let engaged = engagedNow();
  if (engaged.length > wk.engaged) {
    const leave = [...engaged].sort((a, b) => a.m - b.m).slice(0, engaged.length - wk.engaged);
    for (const d of leave) { d.engaged = false; d.eligible = week + 2; d.refitFrom = week + 1; }
  }
  engaged = engagedNow();
  if (engaged.length < wk.engaged) {
    const ready = k.divs.map((d, i) => ({ d, i }))
      .filter(({ d }) => !d.engaged && d.eligible <= week && d.m * 10000 >= d.base * p.readinessBp)
      .sort((a, b) => (b.d.m - a.d.m) || (a.i - b.i));
    for (const { d } of ready.slice(0, wk.engaged - engaged.length)) d.engaged = true;
  }
  engaged = engagedNow();
  k.demand += wk.engaged;
  k.met += engaged.length;
  for (const d of engaged) {
    const loss = floorDiv(d.m * lossBp, 10000);
    d.m -= loss;
    k.losses += loss;
    k.engagedLoss += loss;
    k.engagedWeeks += 1;
    if (d.m * 10000 <= d.base * p.retreatBp) { d.engaged = false; d.eligible = week + 2; d.refitFrom = week + 1; d.retreat = week; }
  }
}

/** applyRecovery: graduates, call-up arrivals, refits, new divisions and demobilisation, after land combat. */
/**
 * applyRecovery: graduates, call-up arrivals, refits, new divisions and demobilisation, after land combat.
 * `gate` (equipment study, models B and C) limits deployments from the depot to equipped replacements.
 */
function applyRecovery(k: Military, p: Params, wk: Week, week: number, intake: number, arrivals: number, gate?: { equipped: number }) {
  const policy = policyOf(p, wk.policy);
  k.depot += k.pipeline.shift()! + arrivals;
  k.pipeline.push(intake);
  // Divisions finishing formation join at full strength.
  k.forming = k.forming.map(x => x - 1);
  while (k.forming.length && k.forming[0] <= 0) {
    k.forming.shift();
    k.divs.push({ m: p.full, base: p.full, eligible: week + 1, refitFrom: week + 1, engaged: false, expansion: true, retreat: null });
  }
  // Refit: divisions out of combat since an earlier settlement, at most refitBp of baseline each, shared by shortfall.
  const cap = floorDiv(p.full * p.refitBp, 10000);
  const wants = k.divs.map(d => !d.engaged && d.refitFrom <= week && d.m < d.base ? Math.min(cap, d.base - d.m) : 0);
  const total = wants.reduce((n, x) => n + x, 0);
  const avail = gate ? Math.min(k.depot, gate.equipped) : k.depot;
  if (total > 0) {
    const give = total <= avail ? wants : wants.map(x => floorDiv(avail * x, total));
    k.divs.forEach((d, i) => { d.m += give[i]; k.depot -= give[i]; k.replenished += give[i]; if (gate) gate.equipped -= give[i]; });
  }
  // New divisions from trained surplus beyond every division's shortfall, up to the allowed expansion.
  const maxDivs = k.baseDivs + (k.demobilising ? 0 : expansionDivs(k, policy, wk));
  const shortfall = () => k.divs.reduce((n, d) => n + (d.base - d.m), 0);
  while (k.divs.length + k.forming.length < maxDivs && (gate ? Math.min(k.depot, gate.equipped) : k.depot) - shortfall() >= p.full) {
    k.depot -= p.full;
    if (gate) gate.equipped -= p.full;
    k.forming.push(p.formingWeeks);
  }
  // Demobilisation: new divisions disband into the depot (their veterans refill the base divisions first),
  // then at most demobPerWeek PE leave the depot for civilian life and the trained reserve.
  if (k.demobilising) {
    k.depot += k.forming.length * p.full;
    k.forming = [];
    for (let i = k.divs.length - 1; i >= 0; i--) {
      if (k.divs[i].expansion && !k.divs[i].engaged) { k.depot += k.divs[i].m; k.divs.splice(i, 1); }
    }
    const keep = depotTarget(k, p.policies.peacetime) + shortfall();
    const release = Math.min(k.demobPerWeek, Math.max(0, k.depot - keep));
    k.depot -= release; k.released += release; k.reserveLeft += release;
    const training = k.pipeline.reduce((n, x) => n + x, 0);
    if (!k.divs.some(d => d.expansion) && k.depot <= keep && training === 0) k.demobilising = false;
  }
  // Recovery duration: from a retreat to the first week the division would be accepted for a new attack.
  for (const d of k.divs) {
    if (d.retreat !== null && canAttack(d, p, week + 1)) {
      k.recoveries.push(week + 1 - d.retreat);
      d.retreat = null;
    }
  }
  // Identity: everyone the economy withdrew is held by the forces or was lost.
  if (held(k) + k.losses - k.funded0 !== mobilized(k)) throw new Error(`Manpower identity failed in week ${week}`);
}

// ---------------------------------------------------------------------------------------------------------
// One run: the manpower layer and the economy, week by week.
// ---------------------------------------------------------------------------------------------------------
const scenario = JSON.parse(readFileSync(resolve(PKG, 'scenario.json'), 'utf8'));
const opening = loadEconomySession(readFileSync(resolve(PKG, 'week1.session.json'), 'utf8'));
const first: EconomyState = opening.state;
const goodIndex = (id: string) => first.config.goods.findIndex(g => g.id === id);
const basePrice = first.config.goods.map(g => g.basePrice);
const sectorOf = first.config.goods.map(g => g.sectorId);
const MILITARY_MIX = (() => {
  const total = first.config.goods.reduce((n, g) => n + g.militaryShare, 0);
  return first.config.goods.map(g => g.militaryShare / total);
})();
const INDUSTRY = new Set(['heavy_industry', 'manufacturing', 'military_industry']);
/** Equipment study: the replacement mix split into equipment (military industry) and training (everything else). */
const EQUIP_SHARE = MILITARY_MIX.reduce((n, x, g) => n + (sectorOf[g] === 'military_industry' ? x : 0), 0);
const MIX_EQUIP = MILITARY_MIX.map((x, g) => sectorOf[g] === 'military_industry' ? x / EQUIP_SHARE : 0);
const MIX_TRAIN = MILITARY_MIX.map((x, g) => sectorOf[g] === 'military_industry' ? 0 : x / (1 - EQUIP_SHARE));
/** Model C: equipment sets kept in reserve beyond the depot target, bp of the establishment (assumption). */
const C_BUFFER_BP = 200;
/**
 * Equipment study: a maximum unit price for replacement equipment, as a multiple of the first observed price.
 * A good priced above it is not bought that week; the sets stay owed. Without it, fixed-quantity orders meeting a
 * collapsed supply drive the engine's moving price ceiling upwards without bound (see the study's notes).
 */
const PRICE_CAP_X = 4;
/** An equipment order in physical sets (one set equips one PE); `delivered` counts sets, possibly fractional. */
interface EquipEntry { pe: number; delivered: number; released: number }

function countryInputs(id: string) {
  const c = first.countries.findIndex(x => x.id === id);
  const zones = first.zones.map((z, i) => ({ id: z.id, i })).filter(z => first.zone.sovereign[z.i] === c);
  const population = zones.reduce((n, z) => n + first.zone.population[z.i], 0) * 1e6;
  let divisions: number;
  let source: string;
  const data = scenario.military.countries[id];
  if (data) { divisions = data.divisions; source = data.status === 'data' ? 'derived (Rule W, draft.3)' : 'assumption (draft.3)'; } else {
    // Median personnel equivalents per inhabitant of the five data countries (the draft.3 rule for Türkiye).
    const rates = ['fra', 'deu', 'gbr', 'ita', 'pol'].map(x => scenario.military.countries[x].personnel_equivalents / countryPopulation(x)).sort((a, b) => a - b);
    divisions = Math.floor(rates[2] * population / P0.full);
    source = 'assumption (median rule, illustration only)';
  }
  const militaryYear = 52 * first.country.spendMilitary[c] * first.country.spendingBase[c];
  return { c, zones, population, divisions, source, militaryShare: first.country.spendMilitary[c], militaryYear,
    gdpYear: 52 * first.country.gdp[c], labourForce: population * first.config.params.laborParticipation };
}
function countryPopulation(id: string) {
  const c = first.countries.findIndex(x => x.id === id);
  return first.zones.reduce((n, _z, i) => n + (first.zone.sovereign[i] === c ? first.zone.population[i] : 0), 0) * 1e6;
}

const round = (x: number, d = 3) => Number.isFinite(x) ? Number(x.toFixed(d)) : x;

/** Economic indicators of one country for one week (from the engine's own report). */
function economyOf(r: TurnReport['countries'][number]) {
  const value = (xs: number[], pick: (g: number) => boolean) => xs.reduce((n, x, g) => n + (pick(g) ? x * basePrice[g] : 0), 0);
  let equipmentFill = 0;
  for (let g = 0; g < MILITARY_MIX.length; g++) equipmentFill += MILITARY_MIX[g] * r.governmentFill[g];
  return {
    realGdp: r.gdpReal, nominalGdp: r.gdpNominal, unemployment: r.unemployment, deficitPctGdp: round(100 * -r.budget.balance / r.gdpNominal, 3),
    debtPctGdp: round(100 * r.debtToGdp, 2), marketRatePct: round(100 * r.marketRate, 3), inflationPct: round(100 * r.inflation, 3),
    stability: round(r.stability, 2), consumptionPerCapita: r.consumptionPerCapita, militaryPctGdp: round(100 * r.budget.military / r.gdpNominal, 3),
    civilianOutput: value(r.output, g => sectorOf[g] !== 'military_industry'),
    industrialCapacity: value(r.capacity, g => INDUSTRY.has(sectorOf[g])),
    militaryCapacity: value(r.capacity, g => sectorOf[g] === 'military_industry'),
    militaryOutput: value(r.output, g => sectorOf[g] === 'military_industry'),
    equipmentFill: round(equipmentFill, 4), fuelFill: round(r.governmentFill[goodIndex('fuels')], 4),
  };
}

/** National Hold must keep training cohorts, reserves, undelivered orders and recurring costs. Throws otherwise. */
function checkHold(h: { weeks: number; intake: number; graduates: number; pipelineAtStart: number; released: number; deliveredEquipment: number; backlogAtStart: number; recurringPaid: number; recurringWeeks: number; budgetKeptWeeks: number; budgetPaidWeeks: number; militaryPaid: number; payPaid: number; depotAtStart: number; depotAtEnd: number }) {
  const problems: string[] = [];
  if (h.weeks === 0) problems.push('no Hold weeks');
  if (h.intake !== 0) problems.push(`recruited ${h.intake} during Hold`);
  if (h.graduates !== h.pipelineAtStart) problems.push(`${h.pipelineAtStart} in training at the start but ${h.graduates} graduated`);
  if (h.released !== 0) problems.push(`${h.released} released from the reserves`);
  if (h.backlogAtStart > 0 && !(h.deliveredEquipment > 0)) problems.push('undelivered orders were not honoured');
  if (h.budgetKeptWeeks !== h.weeks) problems.push(`the standing military budget was cut in ${h.weeks - h.budgetKeptWeeks} Hold weeks`);
  if (h.budgetPaidWeeks !== h.weeks) problems.push(`military pay and upkeep went unpaid in ${h.weeks - h.budgetPaidWeeks} Hold weeks`);
  if (problems.length) throw new Error(`Hold check failed: ${problems.join('; ')}`);
  return { ...h, passed: true };
}

function runSpec(spec: Spec) {
  const def = ALL_SCENARIOS().find(s => s.id === spec.scenario)!;
  const p = spec.params;
  const k0 = countryInputs(spec.country);
  const { c, zones } = k0;
  const k = startMilitary(k0.divisions, k0.population, p);
  const perPe = k0.militaryYear / k.est;                 // week-1 annual military budget per PE
  const auto = first.countries.map(x => x.id).filter(x => !FIXED.includes(x));
  const others = first.countries.map(x => x.id).filter(x => x !== spec.country);
  const frontier = 'fra-ne';
  let state = cloneEconomy(first);
  let last: TurnReport['countries'][number] | null = null;
  // Price level of week 1 (nominal / real GDP of the opening week): costs are indexed to it.
  const view = opening.summary.countries.find(x => x.countryId === spec.country)!;
  const deflator0 = view.gdpNominal / view.gdpReal;
  let backlog = 0;
  let oneTime = 0;
  let recurring = 0;
  let undelivered = 0;
  let fundedMin = 1;
  let fillMin = 1;
  let embargoOn = false;
  let oilOn = false;
  let dualOn = false;
  let goodsOn = '';
  let occupied = false;
  let pay = 0;
  const defaults: number[] = [];
  let stabilitySent = 0;
  let cohortCuts = 0;
  let worstAudit = 0;
  // Equipment study state (unused unless p.equipment is set).
  const eq = {
    queue: [] as EquipEntry[], trainBacklog: 0, ordered: 0, delivered: 0, released: 0, peakBacklog: 0, fillMin: 1,
    gate: { equipped: k.depot + (p.equipment === 'separate' ? floorDiv(k.est * C_BUFFER_BP, 10000) : 0) },
    setQty: null as number[] | null, refPrice: null as number[] | null, setValueRef: 0, setValueNow: 0, peakSets: 0, deliveredUnitsWeek: 0, cappedWeeks: 0,
    limitedWeeks: 0, lastBacklogWeek: 0, unequippedPeak: 0, aheadPeak: 0, weekShare: 1, pricePeak: 0, series: [] as { week: number; backlogPctGdp: number; unequipped: number; avgStrengthPct: number; fill: number }[],
  };
  const equipped0 = eq.gate.equipped;
  let shockSent = false;
  let restoreSent = false;
  let yieldNow = 1;
  // AI study (E-17): every military-industry good of the replacement mix is ordered as a physical quantity under the
  // reservation price (E-18); only the required goods decide how many complete sets exist. The rest is a value order.
  const basket = p.physical?.basket;
  const isLand = (g: number) => sectorOf[g] === 'military_industry' && LAND_GOODS.includes(first.config.goods[g].id);
  const physGoods = MILITARY_MIX.map((_, g) => basket ? isLand(g) : sectorOf[g] === 'military_industry');
  const gatingGoods = MILITARY_MIX.map((_, g) => physGoods[g] && (p.physical?.gating === 'all' || LAND_GOODS.includes(first.config.goods[g].id)));
  const reqShare = MILITARY_MIX.reduce((n, x, g) => n + (gatingGoods[g] ? x : 0), 0);
  // Basket: the equipment share of the one-time cost and the weights within equipment and within support goods.
  const landShare = MILITARY_MIX.reduce((n, x, g) => n + (isLand(g) ? x : 0), 0);
  const airNavalShare = EQUIP_SHARE - landShare;
  const eqShare = !basket ? EQUIP_SHARE : basket === 'land57' ? EQUIP_SHARE : basket === 'land33' ? landShare : landShare / (1 - airNavalShare);
  const eqW = !basket ? MIX_EQUIP : MILITARY_MIX.map((x, g) => isLand(g) ? x / landShare : 0);
  const supW = MIX_TRAIN;
  const landRef = { fillSum: 0, fillWeeks: 0, fillMin: 1, pricePeak: 0 };
  const ph = {
    qty: null as number[] | null, ref: null as number[] | null, setValueRef: 0, pendingPe: 0, depot0: k.depot,
    owed: MILITARY_MIX.map(() => 0), stock: MILITARY_MIX.map(() => 0), supportBacklog: 0, gate: { equipped: 0 },
    deliveredRef: 0, paid: 0, issued: 0, rejectedWeeks: 0, waitingPeak: 0, owedRefPeak: 0, poolExhausted: 0, poolPrev: 0, lastGot: MILITARY_MIX.map(() => 0),
    series: [] as { week: number; hold: boolean; waiting: number; credits: number; depot: number; owedRefPctGdp: number; avgStrengthPct: number; poolUsed: number }[],
  };
  /** Complete sets available: the scarcest required good decides (no substitution between goods). */
  const credits = () => !ph.qty ? k.depot : Math.floor(Math.min(...ph.qty.map((q, g) => gatingGoods[g] ? ph.stock[g] / q : Number.POSITIVE_INFINITY)) + 1e-9);
  const traceRows: Record<string, unknown>[] = [];
  /** Calibration study: debt dynamics of the focal country from week 13 (when the war starts). */
  const debtStats = { lastRatio: -1, maxJump: 0, maxJumpWeek: 0, cbBorrowed: 0, interest: 0, treasuryPeakPctGdp: 0, spikeWeeks: 0 };
  const ai = { onHold: false, heldFor: 0, fundedRun: 0, switches: 0, lastSwitch: 0, minSpell: Number.POSITIVE_INFINITY, holdWeeks: 0,
    equipmentWeeks: 0, fundingWeeks: 0, spells: [] as [number, number][], waiting: 0, checkedWeeks: 0 };
  let borrowingOff = false;
  // Hold verification (equipment study).
  const hold = { weeks: 0, intake: 0, graduates: 0, pipelineAtStart: -1, releasedAtStart: 0, released: 0, deliveredEquipment: 0, backlogAtStart: 0, recurringPaid: 0, recurringWeeks: 0, budgetKeptWeeks: 0, budgetPaidWeeks: 0, militaryPaid: 0, payPaid: 0, depotAtStart: 0, depotAtEnd: 0 };
  // The baseline records every fixed-policy country, so each focal country is compared with its own baseline.
  const tracked = spec.key === 'baseline' ? FIXED : [spec.country];
  const weekly: Record<string, { week: number; realGdp: number }[]> = Object.fromEntries(tracked.map(id => [id, []]));
  const checkpoints: Record<string, unknown> = {};
  for (let week = 2; week <= LAST_WEEK; week++) {
    const raw = def.schedule(week);
    let wk: Week = spec.small !== undefined && raw.engaged > 0 ? { ...raw, engaged: spec.small } : raw;
    const cutNow = last ? correctCohort(k, last.budget.fundedShare) : 0;
    cohortCuts += cutNow;
    // AI study (R-37): the AI decides from last week's state whether to hold recruitment this week.
    const underlying = wk.policy;
    if (p.ai) {
      const target = depotTarget(k, policyOf(p, underlying));
      const resumeAt = floorDiv(target * p.ai.resumeBp, 10000);
      ai.fundedRun = !last || last.budget.fundedShare >= 1 ? ai.fundedRun + 1 : 0;
      const enter = ai.waiting > target || ai.fundedRun === 0;
      const leave = ai.heldFor >= p.ai.minWeeks && ai.waiting <= resumeAt && ai.fundedRun >= p.ai.minWeeks;
      if (underlying !== 'hold' && (ai.onHold ? leave : enter)) {
        ai.onHold = !ai.onHold;
        if (ai.switches > 0) ai.minSpell = Math.min(ai.minSpell, week - ai.lastSwitch);
        ai.switches++;
        ai.lastSwitch = week;
        if (ai.onHold) { ai.heldFor = 0; ai.spells.push([week, week]); }
      }
      if (ai.onHold) {
        wk = { ...wk, policy: 'hold' };
        ai.heldFor++;
        ai.holdWeeks++;
        ai.spells[ai.spells.length - 1][1] = week;
        if (ai.waiting > resumeAt) ai.equipmentWeeks++;
        if (ai.fundedRun < p.ai.minWeeks) ai.fundingWeeks++;
      }
    }
    // Snapshot for the AI Hold invariants.
    const before = p.ai && ai.onHold ? { pool: k.poolUsed, released: k.released, pipeline: [...k.pipeline], owed: [...ph.owed], stock: [...ph.stock], backlog: ph.supportBacklog } : null;
    // Economic review: a ceiling on one-time replacement spending limits the intake (in PE) this week.
    const indexNow = last ? last.gdpNominal / last.gdpReal / deflator0 : 1;
    const capPe = p.costCapPct ? Math.floor(p.costCapPct / 100 * k0.gdpYear / 52 * indexNow / (p.recruitCostYears * policyOf(p, wk.policy).costX * perPe * indexNow)) : Number.POSITIVE_INFINITY;
    const plan = planRecovery(k, p, wk, capPe);
    const effects: ExternalEffect[] = [];
    const commands: EconomyCommand[] = autopilotCommands(state, auto);
    // Labour: everyone recruited or called up, net of releases, leaves the civilian labour force,
    // spread over the country's own provinces it still controls, by population.
    if (p.labour) {
      const controlled = zones.filter(z => state.zone.owner[z.i] === c);
      const pop = controlled.reduce((n, z) => n + state.zone.population[z.i], 0);
      for (const z of zones) {
        const share = state.zone.owner[z.i] === c && pop > 0 ? state.zone.population[z.i] / pop : 0;
        effects.push({ type: 'set-mobilization', zoneId: z.id, personnel: mobilized(k) / 1e6 * share });
      }
    }
    // Money: one-time costs bought as the military goods mix (plus last week's undelivered backlog);
    // recurring pay and upkeep of personnel above funded strength through the military spending line.
    const priceIndex = last ? last.gdpNominal / last.gdpReal / deflator0 : 1;
    const fresh = (plan.intake * p.recruitCostYears * plan.policy.costX + plan.arrivals * p.callupCostYears) * perPe * priceIndex;
    const order = p.money && !p.equipment && !p.physical ? fresh + backlog : 0;
    if (order > 0 && last) {
      for (let g = 0; g < MILITARY_MIX.length; g++) {
        if (MILITARY_MIX[g] > 0) effects.push({ type: 'military-procurement', countryId: spec.country, goodId: first.config.goods[g].id, quantity: order * MILITARY_MIX[g] / last.buyPrices[g] });
      }
    }
    // Equipment study: the one-time cost splits into equipment and training. Equipment is ordered in physical sets,
    // one per entrant: a fixed quantity of each military good, sized at the first observed prices to the
    // military-industry share of one year's budget per PE. It is paid at current prices on delivery, so a shortage
    // shows both as higher cost and as undelivered sets. Training stays a value order. Everything undelivered
    // stays owed, except the unfunded part of this week's own order, cancelled with the recruits it would train.
    if (p.equipment && last && !eq.setQty) {
      eq.setQty = MILITARY_MIX.map((_, g) => EQUIP_SHARE * p.recruitCostYears * perPe * priceIndex * MIX_EQUIP[g] / last!.buyPrices[g]);
      eq.refPrice = [...last.buyPrices];
      eq.setValueRef = eq.setQty.reduce((n, q, g) => n + q * last!.buyPrices[g], 0);
    }
    // Maximum unit price: a good priced above PRICE_CAP_X times its reference price is not bought this week.
    const capX = p.priceCapX ?? PRICE_CAP_X;
    const capScale = MILITARY_MIX.map((_, g) => !p.equipment || !last || !eq.refPrice || capX <= 0 ? 1 : last.buyPrices[g] <= capX * eq.refPrice[g] ? 1 : 0);
    const unitEquip = EQUIP_SHARE * p.recruitCostYears * perPe * priceIndex;
    const entrants = plan.intake + plan.arrivals;
    const freshTrain = p.equipment ? Math.max(0, fresh - entrants * unitEquip) : 0;
    let freshEntry: EquipEntry | null = null;
    if (p.equipment && p.money) {
      if (p.equipment === 'separate') {
        const target = depotTarget(k, plan.policy) + floorDiv(k.est * C_BUFFER_BP, 10000);
        const outstanding = eq.queue.reduce((n, e) => n + e.pe - e.released, 0);
        const deficit = Math.max(0, target - eq.gate.equipped - outstanding);
        if (deficit > 0) eq.queue.push({ pe: deficit, delivered: 0, released: 0 });
      } else if (entrants > 0) {
        freshEntry = { pe: entrants, delivered: 0, released: 0 };
        eq.queue.push(freshEntry);
      }
    }
    const orderTrain = p.equipment && p.money ? freshTrain + eq.trainBacklog : 0;
    const orderSets = p.equipment && p.money ? eq.queue.reduce((n, e) => n + e.pe - e.delivered, 0) : 0;
    if (p.equipment && last) {
      for (let g = 0; g < MILITARY_MIX.length; g++) {
        const q = orderTrain * MIX_TRAIN[g] / last.buyPrices[g] + orderSets * eq.setQty![g] * capScale[g];
        if (q > 0) effects.push({ type: 'military-procurement', countryId: spec.country, goodId: first.config.goods[g].id, quantity: q });
      }
    }
    // AI study (E-17, E-18): the required goods are ordered as physical quantities (one set per entrant, fixed at the
    // first observed prices) and bought only up to the reservation price; the rest of the cost is a value order.
    if (p.physical && last && !ph.qty) {
      ph.qty = MILITARY_MIX.map((_, g) => physGoods[g] ? eqShare * p.recruitCostYears * perPe * priceIndex * eqW[g] / last!.buyPrices[g] : 0);
      ph.ref = [...last.buyPrices];
      ph.setValueRef = ph.qty.reduce((n, q, g) => n + q * ph.ref![g], 0);
      for (let g = 0; g < ph.qty.length; g++) { ph.stock[g] = gatingGoods[g] ? ph.depot0 * ph.qty[g] : 0; ph.owed[g] += ph.pendingPe * ph.qty[g]; }
      ph.pendingPe = 0;
    }
    const physEntrants = p.physical && p.money ? plan.intake + plan.arrivals : 0;
    const physSupport = p.physical && p.money ? Math.max(0, fresh - physEntrants * eqShare * p.recruitCostYears * perPe * priceIndex) : 0;
    if (physEntrants > 0) {
      if (ph.qty) for (let g = 0; g < ph.qty.length; g++) ph.owed[g] += physEntrants * ph.qty[g];
      else ph.pendingPe += physEntrants;
    }
    const physSupportOrder = p.physical && p.money ? physSupport + ph.supportBacklog : 0;
    const physAccept = MILITARY_MIX.map((_, g) => !ph.ref || !last ? 0 : capX <= 0 || last.buyPrices[g] <= capX * ph.ref[g] ? 1 : 0);
    let replPlanned = 0;
    const ordQ = MILITARY_MIX.map((_, g) => {
      if (!physGoods[g]) return 0;
      if (!p.pace || !ph.qty) return ph.owed[g] * physAccept[g];
      const paced = physEntrants * ph.qty[g] + Math.max(ph.owed[g] * p.pace.probeBp / 10000, p.pace.factor * ph.lastGot[g]);
      return Math.min(ph.owed[g], paced) * physAccept[g];
    });
    if (p.physical && last) {
      for (let g = 0; g < MILITARY_MIX.length; g++) {
        const q = physSupportOrder * supW[g] / last.buyPrices[g] + (physGoods[g] ? ordQ[g] : 0);
        if (q > 0) effects.push({ type: 'military-procurement', countryId: spec.country, goodId: first.config.goods[g].id, quantity: q });
        replPlanned += q * last.buyPrices[g];
      }
    }
    if (wk.militaryYield !== undefined && wk.militaryYield !== yieldNow) {
      for (const z of zones) for (const good of MILITARY_GOODS) effects.push({ type: 'production-shock', zoneId: z.id, goodId: good, factor: wk.militaryYield / yieldNow, recoveryWeeks: 0 });
      yieldNow = wk.militaryYield;
    }
    if (wk.militaryShock && !shockSent) {
      shockSent = true;
      for (const z of zones) for (const good of MILITARY_GOODS) effects.push({ type: 'production-shock', zoneId: z.id, goodId: good, factor: wk.militaryShock.factor, recoveryWeeks: wk.militaryShock.recoveryWeeks });
    }
    if (wk.militaryRestore && !restoreSent) {
      restoreSent = true;
      for (const z of zones) for (const good of MILITARY_GOODS) effects.push({ type: 'production-shock', zoneId: z.id, goodId: good, factor: wk.militaryRestore, recoveryWeeks: 0 });
    }
    if (Boolean(wk.noBorrowing) !== borrowingOff) {
      borrowingOff = Boolean(wk.noBorrowing);
      commands.push({ type: 'set-borrowing', countryId: spec.country, enabled: !borrowingOff });
    }
    const extra = Math.max(0, held(k) - fundedStrength(k, plan.policy, wk));
    const extraWeekly = p.money ? extra * perPe / 52 * p.extraCostFactor * priceIndex : 0;
    const share = k0.militaryShare * (wk.milShareX ?? 1) + extraWeekly / state.country.spendingBase[c];
    const payPlanned = first.config.params.militaryPayShare * share * state.country.spendingBase[c];
    commands.push({ type: 'set-spending', countryId: spec.country, category: 'military', share });
    const stabilityValue = p.stability ? plan.policy.stability : 0;
    if (stabilityValue !== stabilitySent) { effects.push({ type: 'stability-modifier', countryId: spec.country, value: stabilityValue }); stabilitySent = stabilityValue; }
    if (Boolean(wk.embargoMilitary) !== embargoOn) {
      embargoOn = Boolean(wk.embargoMilitary);
      for (const o of others) commands.push({ type: 'set-sanction', countryId: o, targetId: spec.country, goodIds: MILITARY_GOODS, imports: false, exports: embargoOn });
    }
    if (Boolean(wk.embargoDualUse) !== dualOn) {
      dualOn = Boolean(wk.embargoDualUse);
      for (const o of others) commands.push({ type: 'set-sanction', countryId: o, targetId: spec.country, goodIds: DUAL_USE, imports: false, exports: dualOn });
    }
    const goodsKey = wk.embargoGoods ? `${wk.embargoBy}:${wk.embargoGoods.join(',')}` : '';
    if (goodsKey !== goodsOn) {
      const by = (key: string) => others.filter(o => key.startsWith('all') || !o.startsWith('bloc-'));
      const goods = (key: string) => key.split(':')[1].split(',');
      if (goodsOn) for (const o of by(goodsOn)) commands.push({ type: 'set-sanction', countryId: o, targetId: spec.country, goodIds: goods(goodsOn), imports: false, exports: false });
      if (goodsKey) for (const o of by(goodsKey)) commands.push({ type: 'set-sanction', countryId: o, targetId: spec.country, goodIds: goods(goodsKey), imports: false, exports: true });
      goodsOn = goodsKey;
    }
    if (p.procurementPriority && week === 2) commands.push({ type: 'set-procurement-priority', countryId: spec.country, enabled: true });
    if (Boolean(wk.embargoOil) !== oilOn) {
      oilOn = Boolean(wk.embargoOil);
      for (const o of others) commands.push({ type: 'set-sanction', countryId: o, targetId: spec.country, goodIds: OIL, imports: false, exports: oilOn });
    }
    if (wk.occupy && !occupied) { occupied = true; effects.push({ type: 'occupy-zone', zoneId: frontier, occupierId: 'deu', policy: 'moderate' }); }
    if (wk.destroy) effects.push({ type: 'destroy-capacity', zoneId: frontier, goodId: 'all', fraction: wk.destroy });

    const result = advanceEconomy(state, { commands, effects }, { audit: true, report: 'full' });
    state = result.state;
    worstAudit = Math.max(worstAudit, Math.abs(result.report.audit.moneyError), Math.abs(result.report.audit.bondError));
    const r = result.report.countries[c];
    // Delivery: the government pays only for goods it obtains; the rest of the order stays as a backlog.
    if (order > 0 && last) {
      let fill = 0;
      for (let g = 0; g < MILITARY_MIX.length; g++) fill += MILITARY_MIX[g] * r.governmentFill[g];
      const paid = order * r.budget.fundedShare * fill;
      backlog = order * r.budget.fundedShare - paid;
      if (backlog < 1e-12 * order) backlog = 0;
      undelivered += order * (1 - r.budget.fundedShare);
      oneTime += paid;
      fillMin = Math.min(fillMin, fill);
    } else backlog = order;   // no prices observed yet (week 2): the order waits one week
    if (p.equipment && last && eq.setQty) {
      const f = r.budget.fundedShare;
      let fillTrain = 0, fillSets = 0, paidEquip = 0;
      for (let g = 0; g < MILITARY_MIX.length; g++) {
        fillTrain += MIX_TRAIN[g] * r.governmentFill[g];
        fillSets += MIX_EQUIP[g] * capScale[g] * r.governmentFill[g];
        paidEquip += orderSets * eq.setQty[g] * capScale[g] * f * r.governmentFill[g] * r.buyPrices[g];
      }
      if (capScale.some(x => x < 1)) eq.cappedWeeks++;
      eq.pricePeak = Math.max(eq.pricePeak, MILITARY_MIX.reduce((n, _, g) => n + (sectorOf[g] === 'military_industry' ? MIX_EQUIP[g] * r.buyPrices[g] : 0), 0));
      const deliveredTrain = orderTrain * f * fillTrain;
      eq.trainBacklog = Math.max(0, orderTrain - deliveredTrain - freshTrain * (1 - f));
      if (eq.trainBacklog < 1e-12 * Math.max(1e-300, orderTrain)) eq.trainBacklog = 0;
      let deliveredSets = orderSets * f * fillSets;
      eq.deliveredUnitsWeek = MILITARY_MIX.reduce((n, _, g) => n + (sectorOf[g] === 'military_industry' ? orderSets * eq.setQty![g] * capScale[g] * f * r.governmentFill[g] * basePrice[g] : 0), 0);
      if (freshEntry && f < 1) freshEntry.pe -= plan.intake - Math.floor(plan.intake * f);   // as correctCohort will cut
      eq.ordered += freshEntry ? freshEntry.pe : 0;
      oneTime += deliveredTrain + paidEquip;
      eq.delivered += deliveredSets;
      eq.setValueNow = eq.setQty.reduce((n, q, g) => n + q * r.buyPrices[g], 0);
      eq.weekShare = orderSets > 0 ? fillSets * f : 1;
      if (orderSets > 0) eq.fillMin = Math.min(eq.fillMin, fillSets * f);
      if (hold.pipelineAtStart >= 0 && wk.policy === 'hold') hold.deliveredEquipment += deliveredSets;
      for (const e of eq.queue) {
        if (!(deliveredSets > 0)) break;
        const take = Math.min(deliveredSets, e.pe - e.delivered);
        e.delivered += take;
        deliveredSets -= take;
      }
      for (const e of eq.queue) {
        const now = e.delivered >= e.pe - 1e-9 ? e.pe : Math.floor(e.delivered);
        if (now > e.released) { eq.gate.equipped += now - e.released; eq.released += now - e.released; e.released = now; }
      }
      eq.queue = eq.queue.filter(e => e.released < e.pe);
      const owedSets = eq.queue.reduce((n, e) => n + e.pe - e.delivered, 0);
      const owed = owedSets * eq.setValueRef + eq.trainBacklog;
      eq.peakBacklog = Math.max(eq.peakBacklog, owed);
      eq.peakSets = Math.max(eq.peakSets, owedSets);
      if (owed > 1e-6 * k0.gdpYear / 52) eq.lastBacklogWeek = week;
    } else if (p.equipment) {
      eq.trainBacklog = orderTrain;
    }
    const physGot = MILITARY_MIX.map(() => 0);
    let replPaid = 0;
    if (p.physical && last && ph.qty && ph.ref) {
      const f = r.budget.fundedShare;
      let fillSupport = 0;
      for (let g = 0; g < MILITARY_MIX.length; g++) fillSupport += supW[g] * r.governmentFill[g];
      const deliveredSupport = physSupportOrder * f * fillSupport;
      ph.supportBacklog = Math.max(0, physSupportOrder - deliveredSupport - physSupport * (1 - f));
      if (ph.supportBacklog < 1e-12 * Math.max(1e-300, physSupportOrder)) ph.supportBacklog = 0;
      oneTime += deliveredSupport;
      replPaid += deliveredSupport;
      let rejected = false;
      for (let g = 0; g < MILITARY_MIX.length; g++) {
        if (!physGoods[g]) continue;
        if (!physAccept[g] && ph.owed[g] > 0) rejected = true;
        physGot[g] = ordQ[g] * f * r.governmentFill[g];
        ph.owed[g] -= physGot[g];
        // Only required goods are held for sets; the others are delivered, paid and used with the replacement.
        if (gatingGoods[g]) ph.stock[g] += physGot[g];
        ph.paid += physGot[g] * r.buyPrices[g];
        ph.deliveredRef += physGot[g] * ph.ref[g];
        oneTime += physGot[g] * r.buyPrices[g];
        replPaid += physGot[g] * r.buyPrices[g];
      }
      if (rejected) ph.rejectedWeeks++;
      ph.lastGot = [...physGot];
      if (p.physical.detail && week >= 13) {
        const ordered = MILITARY_MIX.reduce((n, _, g) => n + (physGoods[g] ? ph.owed[g] + physGot[g] : 0) * (ph.ref ? ph.ref[g] : 0), 0);
        if (ordered > 0) {
          const got = MILITARY_MIX.reduce((n, _, g) => n + physGot[g] * (ph.ref ? ph.ref[g] : 0), 0) / ordered;
          landRef.fillSum += got; landRef.fillWeeks++; landRef.fillMin = Math.min(landRef.fillMin, got);
        }
        landRef.pricePeak = Math.max(landRef.pricePeak, MILITARY_MIX.reduce((n, x, g) => n + (isLand(g) ? x / landShare * r.buyPrices[g] / ph.ref![g] : 0), 0));
      }
      // The unfunded part of this week's cohort is cancelled with its obligations; deliveries already made stay.
      if (f < 1 && plan.intake > 0) {
        const cut = plan.intake - Math.floor(plan.intake * f);
        for (let g = 0; g < MILITARY_MIX.length; g++) ph.owed[g] = Math.max(0, ph.owed[g] - cut * ph.qty[g]);
      }
      ph.owedRefPeak = Math.max(ph.owedRefPeak, ph.owed.reduce((n, q, g) => n + q * ph.ref![g], 0));
    } else if (p.physical) ph.supportBacklog = physSupportOrder;
    recurring += extraWeekly * r.budget.fundedShare;
    fundedMin = Math.min(fundedMin, r.budget.fundedShare);
    if (p.calib && week >= 13) {
      const ratio = 100 * r.debtToGdp;
      if (debtStats.lastRatio >= 0 && ratio - debtStats.lastRatio > debtStats.maxJump) { debtStats.maxJump = ratio - debtStats.lastRatio; debtStats.maxJumpWeek = week; }
      debtStats.lastRatio = ratio;
      debtStats.cbBorrowed += r.budget.borrowedFromCentralBank;
      debtStats.interest += r.budget.interest;
      const gdpYear = r.debtToGdp > 0 ? r.debt / r.debtToGdp : 52 * r.gdpNominal;
      debtStats.treasuryPeakPctGdp = Math.max(debtStats.treasuryPeakPctGdp, 100 * r.treasury / gdpYear);
      if (replPlanned > 5 * Math.max(replPaid, 1e-9) && replPlanned > 0.05 * r.gdpNominal) debtStats.spikeWeeks++;
    }
    if (p.trace) {
      const b = r.budget;
      const cb = r.centralBank.loansToState;
      traceRows.push({
        // The report's debt already includes the central bank's loans to the state.
        week, debt: r.debt, marketDebt: r.debt - cb, cbLoans: cb, treasury: r.treasury, netDebt: r.debt - r.treasury, debtToGdp: r.debtToGdp,
        gdpSmoothYear: r.debtToGdp > 0 ? r.debt / r.debtToGdp : null, gdpNominal: r.gdpNominal, gdpReal: r.gdpReal, deflator: r.gdpNominal / r.gdpReal,
        revenue: b.revenue, spending: b.spending, balance: b.balance, interest: b.interest, unpaidInterest: b.unpaidInterest,
        borrowed: b.borrowed, borrowedFromCentralBank: b.borrowedFromCentralBank, repaid: b.repaid, military: b.military,
        firmSupport: b.firmSupport, ownershipPurchases: b.ownershipPurchases, centralBankCapital: b.centralBankCapital, moneyCreation: b.moneyCreation,
        surplusReturned: b.surplusReturned, fundedShare: b.fundedShare, marketRate: r.marketRate, averageRate: r.averageRate, marketAccess: r.marketAccess,
        replacementPlanned: replPlanned, replacementPaid: replPaid, recurringPaid: extraWeekly * b.fundedShare,
        owedRef: ph.ref ? ph.owed.reduce((n, q, g) => n + q * ph.ref![g], 0) : 0,
        landPriceIndex: ph.ref ? MILITARY_MIX.reduce((n, x, g) => n + (isLand(g) ? x / landShare * r.buyPrices[g] / ph.ref![g] : 0), 0) : null,
        events: result.report.events.filter(e => 'countryId' in e && e.countryId === spec.country && e.type !== 'zone-occupied').map(e => e.type),
      });
    }
    pay = payPlanned * r.budget.fundedShare;
    if (p.sna) for (const e of result.report.events) if (e.type === 'sovereign-default' && e.countryId === spec.country) defaults.push(week);
    last = r;
    for (const id of tracked) weekly[id].push({ week, realGdp: result.report.countries[first.countries.findIndex(x => x.id === id)].gdpReal });
    settleCombat(k, p, wk, week);
    if (p.verifyHold && wk.policy === 'hold') {
      if (hold.pipelineAtStart < 0) {
        hold.pipelineAtStart = k.pipeline.reduce((n, x) => n + x, 0);
        hold.releasedAtStart = k.released;
          hold.backlogAtStart = eq.queue.reduce((n, e) => n + e.pe - e.delivered, 0);
        hold.depotAtStart = k.depot;
      }
      hold.weeks++;
      hold.intake += plan.intake;
      hold.graduates += k.pipeline[0];
      if (extraWeekly > 0) { hold.recurringPaid += extraWeekly * r.budget.fundedShare; hold.recurringWeeks++; }
      // Recurring costs: the standing military line (pay and upkeep of the serving forces) is neither cut nor left unpaid.
      if (share >= k0.militaryShare * (wk.milShareX ?? 1)) hold.budgetKeptWeeks++;
      if (r.budget.military > 0 && payPlanned * r.budget.fundedShare > 0) hold.budgetPaidWeeks++;
      hold.militaryPaid += r.budget.military;
      hold.payPaid += payPlanned * r.budget.fundedShare;
    }
    if (p.physical) ph.gate.equipped = credits();
    applyRecovery(k, p, wk, week, plan.intake, plan.arrivals, p.physical ? ph.gate : p.equipment === 'proportional' || p.equipment === 'separate' ? eq.gate : undefined);
    if (p.physical) {
      const issued = ph.qty ? credits() - ph.gate.equipped : 0;
      if (ph.qty) for (let g = 0; g < ph.qty.length; g++) if (gatingGoods[g]) ph.stock[g] = Math.max(0, ph.stock[g] - issued * ph.qty[g]);
      ph.issued += issued;
      ai.waiting = Math.max(0, k.depot - credits());
      ph.waitingPeak = Math.max(ph.waitingPeak, ai.waiting);
      const cap = floorDiv(Math.floor(k.population) * (p.poolX === undefined ? policyOf(p, underlying).poolBp : Math.floor(policyOf(p, underlying).poolBp * p.poolX)), 10000);
      if (!ph.poolExhausted && underlying !== 'peacetime' && k.poolUsed >= cap) ph.poolExhausted = week;
      // The pool changes only by this week's intake and the funding cut of last week's cohort: no refill or reset.
      if (k.poolUsed !== ph.poolPrev - cutNow + plan.intake) throw new Error(`Pool changed other than by intake or funding cut in week ${week}`);
      ph.poolPrev = k.poolUsed;
      // AI Hold must keep cohorts, reserves, the pool, obligations, credits and the recurring budget (R-37).
      if (before) {
        const problems: string[] = [];
        if (plan.intake !== 0) problems.push(`recruited ${plan.intake}`);
        if (k.poolUsed !== before.pool) problems.push('pool changed');
        if (k.released !== before.released) problems.push('reserves released');
        if (k.pipeline.reduce((n, x) => n + x, 0) !== before.pipeline.reduce((n, x) => n + x, 0) - before.pipeline[0]) problems.push('a training cohort was lost');
        for (let g = 0; g < MILITARY_MIX.length; g++) {
          const tol = 1e-6 * Math.max(1, before.owed[g], before.stock[g]);
          if (Math.abs(ph.owed[g] - (before.owed[g] - physGot[g])) > tol) problems.push(`obligation of ${first.config.goods[g].id} changed other than by delivery`);
          if (ph.qty && gatingGoods[g] && Math.abs(ph.stock[g] - (before.stock[g] + physGot[g] - issued * ph.qty[g])) > tol) problems.push(`stock of ${first.config.goods[g].id} changed other than by delivery or issue`);
        }
        if (!(share >= k0.militaryShare * (wk.milShareX ?? 1)) || !(r.budget.military > 0)) problems.push('standing military budget cut or unpaid');
        if (problems.length) throw new Error(`AI Hold check failed in week ${week}: ${problems.join('; ')}`);
        ai.checkedWeeks++;
      }
      if (week % 4 === 0) ph.series.push({ week, hold: p.ai ? ai.onHold : false, waiting: ai.waiting, credits: credits(), depot: k.depot,
        owedRefPctGdp: round(100 * ph.owed.reduce((n, q, g) => n + q * (ph.ref ? ph.ref[g] : 0), 0) / k0.gdpYear, 4),
        avgStrengthPct: round(100 * k.divs.reduce((n, d) => n + d.m, 0) / Math.max(1, k.divs.length * NOMINAL), 1), poolUsed: k.poolUsed });
    }
    if (p.verifyHold && wk.policy === 'hold') { hold.released = k.released - hold.releasedAtStart; hold.depotAtEnd = k.depot; }
    if (p.equipment) {
      // Trained replacements waiting for equipment while divisions out of combat still need them.
      const gated = p.equipment !== 'backlog';
      const unequipped = gated ? Math.max(0, k.depot - eq.gate.equipped) : 0;
      const short = k.divs.some(d => !d.engaged && d.refitFrom <= week && d.m < d.base);
      if (gated && unequipped > 0 && short) eq.limitedWeeks++;
      eq.unequippedPeak = Math.max(eq.unequippedPeak, unequipped);
      // Model A: replacements deployed although their equipment has not been delivered yet.
      if (!gated) eq.aheadPeak = Math.max(eq.aheadPeak, Math.max(0, k.replenished - (equipped0 + eq.released)));
      if (week % 4 === 0) {
        const owed = eq.queue.reduce((n, e) => n + e.pe - e.delivered, 0) * eq.setValueRef + eq.trainBacklog;
        eq.series.push({ week, backlogPctGdp: round(100 * owed / k0.gdpYear, 4), unequipped, avgStrengthPct: round(100 * k.divs.reduce((n, d) => n + d.m, 0) / Math.max(1, k.divs.length * NOMINAL), 1), fill: round(eq.weekShare, 4) });
      }
    }

    if ((CHECKPOINTS as readonly number[]).includes(week)) {
      const ready = k.divs.filter(d => canAttack(d, p, week + 1)).length;
      const engaged = k.divs.filter(d => d.engaged).length;
      checkpoints[`w${week}`] = {
        military: {
          divisions: k.divs.length, forming: k.forming.length, engaged, ready, operational: engaged + ready,
          refitting: k.divs.filter(d => !d.engaged && d.m * 10000 < d.base * p.readinessBp).length,
          avgStrengthPct: round(100 * k.divs.reduce((n, d) => n + d.m, 0) / Math.max(1, k.divs.length * p.full), 1),
          depot: k.depot, inTraining: k.pipeline.reduce((n, x) => n + x, 0),
          poolLeft: Math.max(0, floorDiv(Math.floor(k.population) * policyOf(p, wk.policy).poolBp, 10000) - k.poolUsed),
          trainedReserveLeft: k.reserveLeft, losses: k.losses, recruits: k.recruits, calledUp: k.called, released: k.released,
          replenished: k.replenished, mobilized: mobilized(k),
          labourWithdrawnPct: round(100 * mobilized(k) / k0.labourForce, 3),
          lossesPctPopulation: round(100 * k.losses / k0.population, 3),
          commitmentMetPct: k.demand ? round(100 * k.met / k.demand, 1) : null,
          lossesReplacedPct: k.losses ? round(100 * k.replenished / k.losses, 1) : null,
          recoveries: k.recoveries.length,
          recoveryMeanWeeks: k.recoveries.length ? round(k.recoveries.reduce((n, x) => n + x, 0) / k.recoveries.length, 1) : null,
          recoveryMaxWeeks: k.recoveries.length ? Math.max(...k.recoveries) : null,
          ...(p.fixture === 'engine' ? {
            atLeast90: k.divs.filter(d => d.m * 100 >= NOMINAL * 90).length,
            captures: k.captures, inflicted: k.inflicted, engagedWeeks: k.engagedWeeks,
            ownPerInflicted: k.inflicted ? round(k.engagedLoss / k.inflicted, 3) : null,
            avgCommitPct: k.commits ? round(100 * k.commitSum / k.commits / NOMINAL, 1) : null,
            weak70Share: k.engagedWeeks ? round(100 * k.weak70 / k.engagedWeeks, 1) : null,
            weak50Share: k.engagedWeeks ? round(100 * k.weak50 / k.engagedWeeks, 1) : null,
            avgStrengthAllPct: round(100 * k.divs.reduce((n, d) => n + d.m, 0) / Math.max(1, k.divs.length * NOMINAL), 1),
          } : {}),
        },
        ...(p.sna ? { sna: { militaryPay: pay, gdpNominal: r.gdpNominal, gdpReal: r.gdpReal } } : {}),
        ...(p.equipment ? { equipment: {
          backlogPctGdpYear: round(100 * (eq.queue.reduce((n, e) => n + e.pe - e.delivered, 0) * eq.setValueRef + eq.trainBacklog) / k0.gdpYear, 4),
          owedSets: Math.round(eq.queue.reduce((n, e) => n + e.pe - e.delivered, 0)),
          militaryGoodsBought: r.governmentPurchases.reduce((n, x, g) => n + (sectorOf[g] === 'military_industry' ? x * basePrice[g] : 0), 0),
          replacementUnits: eq.deliveredUnitsWeek,
          militaryPriceIndex: round(MILITARY_MIX.reduce((n, x, g) => n + (sectorOf[g] === 'military_industry' ? MIX_EQUIP[g] * r.buyPrices[g] : 0), 0), 3),
          equippedWaiting: p.equipment === 'backlog' ? null : eq.gate.equipped, trainedDepot: k.depot,
          unequipped: p.equipment === 'backlog' ? 0 : Math.max(0, k.depot - eq.gate.equipped),
          deliveredSharePct: eq.ordered > 0 ? round(100 * eq.delivered / eq.ordered, 2) : null,
        } } : {}),
        ...(p.physical ? { physical: {
          waiting: ai.waiting, credits: credits(), depot: k.depot, poolUsed: k.poolUsed,
          owedRefPctGdpYear: round(100 * ph.owed.reduce((n, q, g) => n + q * (ph.ref ? ph.ref[g] : 0), 0) / k0.gdpYear, 4),
          supportBacklogPctGdpYear: round(100 * ph.supportBacklog / k0.gdpYear, 4),
          deliveredRefPctGdpYear: round(100 * ph.deliveredRef / k0.gdpYear, 4), paidPctGdpYear: round(100 * ph.paid / k0.gdpYear, 4),
          ...(p.physical.detail && ph.ref ? { landPriceIndex: round(MILITARY_MIX.reduce((n, x, g) => n + (isLand(g) ? x / landShare * r.buyPrices[g] / ph.ref![g] : 0), 0), 3) } : {}),
          ...(p.calib ? { spendingPctGdp: round(100 * r.budget.spending / r.gdpNominal, 3), nominalGdp: r.gdpNominal, issued: ph.issued } : {}),
        } } : {}),
        costs: {
          oneTimePctGdpYear: round(100 * oneTime / k0.gdpYear, 3), recurringPctGdpYear: round(100 * recurring / k0.gdpYear, 3),
          backlogPctGdpYear: round(100 * backlog / k0.gdpYear, 4), militaryPctGdp: round(100 * r.budget.military / r.gdpNominal, 3),
          militaryYearPctGdp: round(100 * k0.militaryYear / k0.gdpYear, 3),
        },
        economy: { ...economyOf(r), fundedShareMin: round(fundedMin, 4), equipmentFillMin: round(fillMin, 4) },
        byCountry: spec.key === 'baseline'
          ? Object.fromEntries(FIXED.map(id => [id, economyOf(result.report.countries[first.countries.findIndex(x => x.id === id)])])) : undefined,
      };
    }
  }
  return {
    key: spec.key, scenario: spec.scenario, country: spec.country, note: spec.note ?? null,
    inputs: { divisions: k0.divisions, source: k0.source, establishment: k.est, population: Math.round(k0.population), labourForce: Math.round(k0.labourForce),
      militarySharePct: round(100 * k0.militaryShare, 3), perPePctGdp: k0.militaryYear / k.est / k0.gdpYear * 100 },
    checkpoints, weekly, cohortCuts, undeliveredUnfunded: undelivered, audit: worstAudit, ...(p.sna ? { defaults } : {}),
    ...(p.equipment ? { equipment: { model: p.equipment, fillMin: round(eq.fillMin, 4), peakBacklogPctGdpYear: round(100 * eq.peakBacklog / k0.gdpYear, 4),
      lastBacklogWeek: eq.lastBacklogWeek, peakOwedSets: Math.round(eq.peakSets), cappedWeeks: eq.cappedWeeks, militaryPricePeak: round(eq.pricePeak, 3), limitedWeeks: eq.limitedWeeks, unequippedPeak: eq.unequippedPeak, deployedAheadPeak: eq.aheadPeak, fundedMin: round(fundedMin, 4), series: eq.series } } : {}),
    ...(p.verifyHold ? { holdCheck: checkHold(hold) } : {}),
    ...(p.physical ? { physical: { gating: p.physical.gating, requiredSharePct: round(100 * reqShare, 2), equipmentSharePct: round(100 * EQUIP_SHARE, 2),
      ...(p.physical.basket || p.physical.detail ? { basket: p.physical.basket ?? 'proposed', boughtSharePct: round(100 * eqShare, 2),
        fillMean: landRef.fillWeeks ? round(landRef.fillSum / landRef.fillWeeks, 4) : null, fillMin: round(landRef.fillMin, 4), landPricePeak: round(landRef.pricePeak, 3) } : {}), setValueRefPctGdp: ph.setValueRef ? 100 * ph.setValueRef / k0.gdpYear : null,
      owedRefPeakPctGdpYear: round(100 * ph.owedRefPeak / k0.gdpYear, 4), rejectedWeeks: ph.rejectedWeeks, issued: ph.issued, waitingPeak: ph.waitingPeak,
      paidOverRef: ph.deliveredRef > 0 ? round(ph.paid / ph.deliveredRef, 3) : null, poolExhaustedWeek: ph.poolExhausted || null, series: ph.series } } : {}),
    ...(p.trace ? { trace: traceRows } : {}),
    ...(p.calib ? { debtStats: { maxWeeklyJumpPp: round(debtStats.maxJump, 3), maxJumpWeek: debtStats.maxJumpWeek, cbBorrowedPctGdpYear: round(100 * debtStats.cbBorrowed / k0.gdpYear, 3),
      interestPctGdpYear: round(100 * debtStats.interest / k0.gdpYear, 3), treasuryPeakPctGdp: round(debtStats.treasuryPeakPctGdp, 2), spikeWeeks: debtStats.spikeWeeks } } : {}),
    ...(p.ai ? { ai: { switches: ai.switches, shortestSpell: Number.isFinite(ai.minSpell) ? ai.minSpell : null, holdWeeks: ai.holdWeeks, equipmentWeeks: ai.equipmentWeeks,
      fundingWeeks: ai.fundingWeeks, spells: ai.spells, checkedWeeks: ai.checkedWeeks } } : {}),
    hash: `${hashEconomy(state)}:${JSON.stringify([k.divs.map(d => d.m), k.depot, k.pipeline, k.recruits, k.losses])}`,
  };
}

// ---------------------------------------------------------------------------------------------------------
// Driver: job pool, comparison with the baseline, JSON and Markdown.
// ---------------------------------------------------------------------------------------------------------
type Run = ReturnType<typeof runSpec>;
function runChild(index: number, study: Study): Promise<Run> {
  return new Promise((ok, fail) => {
    const child = spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', SELF, '--study', study, '--run', String(index)], { stdio: ['ignore', 'pipe', 'inherit'] });
    let text = '';
    child.stdout.on('data', chunk => { text += chunk; });
    child.on('close', code => code === 0 ? ok(JSON.parse(text) as Run) : fail(new Error(`Run ${index} failed (${code})`)));
  });
}

function parameterTable() {
  return [...PLAYABLE, SMALL].map(id => {
    const x = countryInputs(id);
    const est = x.divisions * P0.full;
    const perDivisionPctGdp = 100 * P0.full * x.militaryYear / est / x.gdpYear;
    const policy = (name: PolicyId) => {
      const pol = P0.policies[name];
      const intake = floorDiv(est * pol.intakeBp, 10000);
      return {
        intakePerWeek: intake, sustainableEngaged: round(intake / (P0.lossBp * 0.9 * P0.full / 10000), 2),
        pool: floorDiv(Math.floor(x.population) * pol.poolBp, 10000), callUp: floorDiv(est * pol.callBp, 10000),
        newDivisions: floorDiv(x.divisions * pol.expansionBp, 10000), depotTarget: floorDiv(est * pol.depotBp, 10000),
        replaceDivisionPctGdp: round(perDivisionPctGdp * P0.recruitCostYears * pol.costX, 3),
      };
    };
    return {
      country: id, source: x.source, population: Math.round(x.population), labourForce: Math.round(x.labourForce), divisions: x.divisions,
      establishment: est, pePer1000: round(1000 * est / x.population, 2), militarySharePct: round(100 * x.militaryShare, 2),
      startDepot: floorDiv(est * P0.startDepotBp, 10000), trainedReserve: floorDiv(est * P0.trainedReserveBp, 10000),
      policies: { peacetime: policy('peacetime'), increased: policy('increased'), partial: policy('partial'), general: policy('general') },
    };
  });
}

function compare(run: Run, base: Run) {
  const out: Record<string, unknown> = {};
  for (const w of CHECKPOINTS) {
    const a = (run.checkpoints as any)[`w${w}`].economy;
    const b = (base.checkpoints as any)[`w${w}`].byCountry[run.country];
    const pct = (x: number, y: number) => round(100 * (x / y - 1), 3);
    out[`w${w}`] = {
      realGdpPct: pct(a.realGdp, b.realGdp), civilianOutputPct: pct(a.civilianOutput, b.civilianOutput),
      consumptionPct: pct(a.consumptionPerCapita, b.consumptionPerCapita), unemploymentPp: round(100 * (a.unemployment - b.unemployment), 3),
      deficitPp: round(a.deficitPctGdp - b.deficitPctGdp, 3), debtPp: round(a.debtPctGdp - b.debtPctGdp, 2),
      marketRatePp: round(a.marketRatePct - b.marketRatePct, 3), inflationPp: round(a.inflationPct - b.inflationPct, 3),
      stabilityDiff: round(a.stability - b.stability, 2), industrialCapacityPct: pct(a.industrialCapacity, b.industrialCapacity),
      militaryCapacityPct: pct(a.militaryCapacity, b.militaryCapacity), militaryOutputPct: pct(a.militaryOutput, b.militaryOutput),
    };
  }
  return out;
}

/** Weeks after a ceasefire until real GDP stays within `band` of the baseline (null if never). */
function recoveryAfter(run: Run, base: Run, from: number, band: number) {
  const b = new Map(base.weekly[run.country].map(x => [x.week, x]));
  let since: number | null = null;
  for (const x of run.weekly[run.country]) {
    if (x.week < from) continue;
    const ok = Math.abs(x.realGdp / b.get(x.week)!.realGdp - 1) <= band;
    if (ok && since === null) since = x.week;
    if (!ok) since = null;
  }
  return since === null ? null : since - from;
}

function markdown(result: any) {
  const L: string[] = [];
  const t = (xs: (string | number | null)[]) => `| ${xs.map(x => x === null ? '–' : String(x)).join(' | ')} |`;
  const trio = (r: any, f: (w: any) => any) => CHECKPOINTS.map(w => f(r[`w${w}`]) ?? '–').join(' / ');
  L.push('# MIL-00R / MIL-ECO scenario results (generated)', '');
  L.push('Generated by `docs/military/tools/mileco_scenarios.ts` on the unchanged economy engine and the immutable europe-2023 1.0.0-draft.3 week-1 save. Do not edit by hand. Every parameter is an illustrative P0 gameplay assumption for owner review. Values at weeks 52 / 104 / 156 unless stated. Economic changes compare each run with the shared peacetime baseline (the seven focal-capable countries on fixed fiscal policy, every other country on the autopilot).', '');
  L.push(`Audit: worst money or bond error over all runs and weeks ${result.audit.toExponential(2)}. Determinism: repeat of general:fra ${result.deterministic ? 'identical' : 'DIFFERENT'}.`, '');
  L.push('## Country inputs and P0 parameters', '');
  L.push(t(['Country', 'Divisions (source)', 'Establishment PE', 'PE per 1,000', 'Military % GDP', 'Start depot', 'Trained reserve', 'Intake/wk P / I / Pm / Gm', 'Sustainable engaged P / I / Pm / Gm', 'Replace 1 division, % GDP (P)', 'New divisions Pm / Gm']));
  L.push(t(Array(11).fill('---')));
  for (const x of result.parameters) {
    const p = x.policies;
    L.push(t([x.country, `${x.divisions} (${x.source})`, x.establishment, x.pePer1000, x.militarySharePct, x.startDepot, x.trainedReserve,
      `${p.peacetime.intakePerWeek} / ${p.increased.intakePerWeek} / ${p.partial.intakePerWeek} / ${p.general.intakePerWeek}`,
      `${p.peacetime.sustainableEngaged} / ${p.increased.sustainableEngaged} / ${p.partial.sustainableEngaged} / ${p.general.sustainableEngaged}`,
      p.peacetime.replaceDivisionPctGdp, `${p.partial.newDivisions} / ${p.general.newDivisions}`]));
  }
  L.push('', 'P = peacetime, I = increased, Pm = partial mobilisation, Gm = general mobilisation. Sustainable engaged divisions = weekly intake ÷ the weekly loss of one engaged division at 90% average strength.', '');
  L.push('## Scenario definitions', '');
  for (const s of [...SCENARIOS, ...EXTRAS]) L.push(`- **${s.title}** (\`${s.id}\`): ${s.text}`);
  L.push('');
  const sections: [string, (r: any) => boolean][] = [
    ['Main scenarios', r => !r.note && r.key !== 'baseline' && !EXTRAS.some(e => e.id === r.scenario)],
    ['Additional transmission cases (France)', r => !r.note && EXTRAS.some(e => e.id === r.scenario)],
    ['Sensitivity (France)', r => Boolean(r.note) && r.key !== 'determinism'],
  ];
  for (const [title, pick] of sections) {
    const runs = result.runs.filter(pick);
    L.push(`## ${title}: military`, '');
    L.push(t(['Run', 'Divisions', 'Operational', 'Commitment met %', 'Recovery mean / max wk', 'Depot + training', 'Trained reserve + pool left (156)', 'Losses', 'Recruits + called', 'Labour withdrawn %', 'Losses replaced %']));
    L.push(t(Array(11).fill('---')));
    for (const r of runs) {
      const m = (w: any) => w.military;
      const c = r.checkpoints;
      const last = c.w156.military;
      L.push(t([r.key, trio(c, w => m(w).divisions + (m(w).forming ? `+${m(w).forming}` : '')), trio(c, w => m(w).operational),
        trio(c, w => m(w).commitmentMetPct), `${last.recoveryMeanWeeks ?? '–'} / ${last.recoveryMaxWeeks ?? '–'}`,
        trio(c, w => m(w).depot + m(w).inTraining), `${last.trainedReserveLeft} + ${last.poolLeft}`, last.losses, last.recruits + last.calledUp, trio(c, w => m(w).labourWithdrawnPct),
        last.lossesReplacedPct]));
    }
    L.push('', `## ${title}: economy`, '');
    L.push(t(['Run', 'Real GDP %', 'Civilian output %', 'Consumption/cap %', 'Unemployment pp', 'Deficit pp', 'Debt pp', 'Military % GDP (wk 156)', 'One-time + recurring cost, % of a year\'s GDP', 'Industrial capacity %', 'Military industry capacity %', 'Equipment fill min', 'Stability']));
    L.push(t(Array(13).fill('---')));
    for (const r of runs) {
      const d = r.vsBaseline;
      const last = r.checkpoints.w156;
      L.push(t([r.key, trio(d, w => w.realGdpPct), trio(d, w => w.civilianOutputPct), trio(d, w => w.consumptionPct), trio(d, w => w.unemploymentPp),
        trio(d, w => w.deficitPp), trio(d, w => w.debtPp), last.costs.militaryPctGdp,
        `${round(last.costs.oneTimePctGdpYear + last.costs.recurringPctGdpYear, 2)} (${last.costs.oneTimePctGdpYear} + ${last.costs.recurringPctGdpYear})`,
        trio(d, w => w.industrialCapacityPct), trio(d, w => w.militaryCapacityPct), last.economy.equipmentFillMin, trio(d, w => w.stabilityDiff)]));
    }
    L.push('');
  }
  const demob = result.runs.filter((r: any) => r.scenario === 'demobilisation' && !r.note);
  L.push('## Recovery after demobilisation', '');
  L.push(t(['Country', 'Weeks after the ceasefire (week 65) until real GDP stays within 1% / 0.5% of baseline', 'Real GDP % at 104 / 156', 'Unemployment pp at 104 / 156', 'Debt pp at 156', 'Labour still withdrawn % at 156 (casualties)']));
  L.push(t(Array(6).fill('---')));
  for (const r of demob) L.push(t([r.country, `${r.recoveryWeeks.within1 ?? 'not by 156'} / ${r.recoveryWeeks.within05 ?? 'not by 156'}`, `${r.vsBaseline.w104.realGdpPct} / ${r.vsBaseline.w156.realGdpPct}`, `${r.vsBaseline.w104.unemploymentPp} / ${r.vsBaseline.w156.unemploymentPp}`, r.vsBaseline.w156.debtPp, r.checkpoints.w156.military.labourWithdrawnPct]));
  L.push('', '## Peacetime baseline (fixed fiscal policy, no war)', '');
  const b = result.runs.find((r: any) => r.key === 'baseline').checkpoints;
  L.push(t(['Country', 'Unemployment %', 'Deficit % GDP', 'Debt % GDP', 'Military % GDP', 'Stability']));
  L.push(t(Array(6).fill('---')));
  for (const id of FIXED) {
    const e = (w: number) => b[`w${w}`].byCountry[id];
    L.push(t([id, CHECKPOINTS.map(w => round(100 * e(w).unemployment, 2)).join(' / '), CHECKPOINTS.map(w => e(w).deficitPctGdp).join(' / '),
      CHECKPOINTS.map(w => e(w).debtPctGdp).join(' / '), CHECKPOINTS.map(w => e(w).militaryPctGdp).join(' / '), CHECKPOINTS.map(w => e(w).stability).join(' / ')]));
  }
  L.push('');
  return L.join('\n');
}

/** Revision 3 tables: readiness and retreat rule sets in the economy. */
function markdownReadiness(result: any) {
  const L: string[] = [];
  const t = (xs: unknown[]) => `| ${xs.map(x => x === null || x === undefined ? '–' : String(x)).join(' | ')} |`;
  const trio = (r: any, f: (w: any) => any) => CHECKPOINTS.map(w => f(r[`w${w}`]) ?? '–').join(' / ');
  L.push('# MIL-00R readiness and retreat: economic results (generated)', '');
  L.push('Generated by `docs/military/tools/mileco_scenarios.ts --study readiness` on the unchanged economy engine and the immutable europe-2023 1.0.0-draft.3 week-1 save. Do not edit by hand. Every engaged division fights its own 1 v 1 front against a fresh defender with the engine\'s arithmetic (the mirror in `mil00r_land_rules.ts`, checked against the resolver by `mil00r_readiness_study.ts`). Rule sets and P0 values are review candidates. Economic changes compare each run with the shared peacetime baseline.', '');
  L.push(`Runs: ${result.runs.length}. Worst money or bond audit error ${result.audit.toExponential(2)}. Repeat run identical: ${result.deterministic}.`, '');
  L.push('**Columns.** *Eligible* counts divisions allowed to start an attack (strength and recovery). *≥90%* counts divisions at 90% of nominal or more. *Filled* is the share of engaged slots filled over the war. *At commit* is the average strength of divisions when committed. *<70% / <50%* are shares of engaged division-weeks fought below those strengths. *Own/inflicted* is PE lost per PE inflicted. Costs are one-time plus recurring, in % of one year\'s GDP, over 156 weeks.', '');
  L.push('## Scenarios', '');
  for (const sc of READINESS) L.push(`- **${sc.title}** (\`${sc.id}\`): ${sc.text}`);
  L.push('');
  const row = (r: any) => {
    const m = r.checkpoints.w156.military;
    const d = r.vsBaseline;
    const c = r.checkpoints.w156.costs;
    return [trio(r.checkpoints, w => w.military.ready), m.atLeast90, m.commitmentMetPct, m.avgCommitPct, `${m.weak70Share} / ${m.weak50Share}`, `${m.losses} / ${m.inflicted} (${m.ownPerInflicted})`, m.captures,
      m.recruits, m.poolLeft, m.labourWithdrawnPct, d.w156.realGdpPct, d.w156.debtPp, round(c.oneTimePctGdpYear + c.recurringPctGdpYear, 2), c.militaryPctGdp];
  };
  const head = ['Eligible 52 / 104 / 156', '≥90% (156)', 'Filled %', 'At commit %', '<70% / <50% %', 'Own / inflicted', 'Captures', 'Recruits', 'Pool left', 'Labour %', 'Real GDP %', 'Debt pp', 'Cost', 'Military % GDP'];
  for (const sc of READINESS) {
    L.push(`## ${sc.title}`, '');
    L.push(t(['Country', 'Rules', ...head]));
    L.push(t(Array(head.length + 2).fill('---')));
    for (const r of result.runs.filter((x: any) => x.scenario === sc.id && !x.note)) L.push(t([r.country, r.key.split(':')[1], ...row(r)]));
    L.push('');
  }
  for (const scenario of ['prolonged', 'shortfall']) {
    L.push(`## Sensitivity: France, ${scenario}`, '');
    L.push(t(['Rules', ...head]));
    L.push(t(Array(head.length + 1).fill('---')));
    const main = result.runs.filter((x: any) => x.scenario === scenario && x.country === 'fra' && !x.note);
    for (const r of [...main, ...result.runs.filter((x: any) => x.key.startsWith(`sensitivity:${scenario}:`))]) L.push(t([r.note ?? r.key.split(':')[1], ...row(r)]));
    L.push('');
  }
  return L.join('\n');
}

/** Economic review tables: budget ceilings, delivery restrictions, GDP accounting, sanctions. */
function markdownReview(result: any) {
  const L: string[] = [];
  const t = (xs: unknown[]) => `| ${xs.map(x => x === null || x === undefined ? '–' : String(x)).join(' | ')} |`;
  const trio = (r: any, f: (w: any) => any) => CHECKPOINTS.map(w => f(r[`w${w}`]) ?? '–').join(' / ');
  const runs = result.runs;
  const get = (key: string) => runs.find((r: any) => r.key === key);
  L.push('# Economic review: recruitment ceilings, deliveries, GDP accounting, sanctions (generated)', '');
  L.push('Generated by `docs/military/tools/mileco_scenarios.ts --study review` on the unchanged economy engine and the immutable draft.3 save. Do not edit by hand. Rule set C (the revision 3 candidate) and the engine-arithmetic combat fixture throughout. Values at weeks 52 / 104 / 156 against the shared peacetime baseline.', '');
  L.push(`Runs: ${runs.length}. Worst audit error ${result.audit.toExponential(2)}. Repeat run identical: ${result.deterministic}.`, '');
  L.push('## Scenarios', '');
  for (const sc of [...REVIEW, ...SCENARIOS.filter(x => x.id === 'general' || x.id === 'expansion'), ...READINESS.filter(x => x.id === 'prolonged')]) L.push(`- **${sc.title}** (\`${sc.id}\`): ${sc.text}`);
  L.push('', '## Ceiling on one-time replacement spending (France)', '');
  L.push(t(['War', 'Ceiling, % of GDP a year', 'Recruits (156)', 'Filled %', 'Eligible 52 / 104 / 156', 'Cost, % of a year\'s GDP', 'Debt pp', 'Real GDP %']));
  L.push(t(Array(8).fill('---')));
  for (const key of ['cap:prolonged:0', 'cap:prolonged:0.25', 'cap:prolonged:0.5', 'cap:prolonged:1', 'cap:general:0', 'cap:general:1', 'cap:general:2']) {
    const r = get(key); const m = r.checkpoints.w156.military; const c = r.checkpoints.w156.costs;
    L.push(t([key.split(':')[1], key.split(':')[2] === '0' ? 'none' : key.split(':')[2], m.recruits + m.calledUp, m.commitmentMetPct, trio(r.checkpoints, w => w.military.ready), round(c.oneTimePctGdpYear + c.recurringPctGdpYear, 2), r.vsBaseline.w156.debtPp, r.vsBaseline.w156.realGdpPct]));
  }
  L.push('', '## Equipment delivery under embargoes (general mobilisation)', '');
  L.push(t(['Run', 'Equipment fill, lowest week', 'Backlog at 156, % of a year\'s GDP', 'Military industry capacity %', 'Military industry output %', 'Civilian output %', 'Real GDP %', 'Filled %']));
  L.push(t(Array(8).fill('---')));
  for (const key of ['delivery:pol:normal', 'delivery:pol:priority', `delivery:${SMALL}:normal`, `delivery:${SMALL}:priority`, 'delivery:fra:dual-europe', `delivery:${SMALL}:dual-europe`]) {
    const r = get(key); const e = r.checkpoints.w156.economy; const d = r.vsBaseline;
    L.push(t([key, e.equipmentFillMin, r.checkpoints.w156.costs.backlogPctGdpYear, trio(d, w => w.militaryCapacityPct), trio(d, w => w.militaryOutputPct), trio(d, w => w.civilianOutputPct), trio(d, w => w.realGdpPct), r.checkpoints.w156.military.commitmentMetPct]));
  }
  L.push('', '## GDP accounting: market GDP against a measure that counts military pay as output (France)', '');
  L.push('The engine measures GDP as firms\' value added; military pay is a transfer. The second measure adds military pay deflated by the GDP deflator, as national accounts would add the government\'s own output.', '');
  L.push(t(['Run', 'Market real GDP % (52 / 104 / 156)', 'With military pay as output % (52 / 104 / 156)', 'Military pay, % of GDP at 156 (run / baseline)']));
  L.push(t(Array(4).fill('---')));
  const base = get('baseline');
  const alt = (r: any, w: number) => { const x = r.checkpoints[`w${w}`].sna; return x.gdpReal + x.militaryPay * x.gdpReal / x.gdpNominal; };
  for (const key of ['cap:prolonged:0', 'cap:general:0', 'accounting:expansion']) {
    const r = get(key);
    const pctAlt = CHECKPOINTS.map(w => round(100 * (alt(r, w) / alt(base, w) - 1), 3)).join(' / ');
    const share = (x: any) => round(100 * x.checkpoints.w156.sna.militaryPay / x.checkpoints.w156.sna.gdpNominal, 2);
    L.push(t([key, trio(r.vsBaseline, w => w.realGdpPct), pctAlt, `${share(r)} / ${share(base)}`]));
  }
  L.push('', '## Sanctions without war', '');
  L.push(t(['Run', 'Real GDP %', 'Civilian output %', 'Unemployment pp', 'Debt pp', 'Industrial capacity %', 'Inflation pp', 'Sovereign default']));
  L.push(t(Array(8).fill('---')));
  for (const key of ['sanction-dual-world:fra', 'sanction-dual-europe:fra', 'sanction-semis-world:fra', 'sanction-minerals-world:fra', 'sanction-electronics-world:fra', 'sanction-dual-world-26:fra', 'sanction-dual-world:pol', 'sanction-dual-europe:pol']) {
    const r = get(key); const d = r.vsBaseline;
    L.push(t([key, trio(d, w => w.realGdpPct), trio(d, w => w.civilianOutputPct), trio(d, w => w.unemploymentPp), trio(d, w => w.debtPp), trio(d, w => w.industrialCapacityPct), trio(d, w => w.inflationPp), r.defaults.length ? `week ${r.defaults.join(', ')}` : 'none']));
  }
  L.push('');
  return L.join('\n');
}

/** Equipment-shortage study tables. */
function markdownEquipment(result: any) {
  const L: string[] = [];
  const t = (xs: unknown[]) => `| ${xs.map(x => x === null || x === undefined ? '–' : String(x)).join(' | ')} |`;
  const trio = (r: any, f: (w: any) => any) => CHECKPOINTS.map(w => f(r[`w${w}`]) ?? '–').join(' / ');
  const runs = result.runs;
  const name: Record<string, string> = { backlog: 'A · financial backlog only', proportional: 'B · deploy only when equipped', separate: 'C · separate equipment reserve' };
  L.push('# MIL-00R equipment shortages: replacement availability (generated)', '');
  L.push('Generated by `docs/military/tools/mileco_scenarios.ts --study equipment` on the unchanged economy engine and the immutable draft.3 save. Do not edit by hand. Approved combat rules (model C) with the engine-arithmetic fixture; Increased recruitment; three divisions engaged from week 13. Values at weeks 52 / 104 / 156 unless stated; economic changes against the shared peacetime baseline.', '');
  L.push(`Runs: ${runs.length}. Worst audit error ${result.audit.toExponential(2)}. Repeat run identical: ${result.deterministic}. Equipment share of the replacement cost: ${round(100 * EQUIP_SHARE, 1)}%. Model C keeps a reserve of ${C_BUFFER_BP / 100}% of the establishment beyond the depot target.`, '');
  L.push('**Columns.** *Delivered, worst week* is the share of the equipment order delivered in the worst week (funded share times fill). *Owed* is undelivered replacement procurement (equipment and training) in % of one year\'s GDP. *Waiting* is trained replacements without equipment (models B and C). *Limited weeks* counts weeks in which trained replacements waited for equipment while divisions out of combat needed them. *Ahead* (model A) is the largest number of replacements deployed before their equipment was delivered.', '');
  L.push('## Scenarios', '');
  for (const sc of EQUIPMENT) L.push(`- **${sc.title}** (\`${sc.id}\`): ${sc.text}`);
  L.push('');
  const head = ['Model', 'Delivered, worst week', 'Owed: peak / at 156', 'Owed clear after week', 'Waiting 52 / 104 / 156', 'Limited weeks', 'Ahead (A)', 'Filled %', 'Average strength 156', 'Own / inflicted', 'Cost, % of a year\'s GDP', 'Debt pp', 'Real GDP %', 'Lowest funded share'];
  for (const group of [...EQUIPMENT.filter(x => x.id !== 'equip-hold').map(x => ({ id: x.id, country: 'fra', title: `${x.title} (France)` })), { id: 'equip-prolonged', country: SMALL, title: 'Prolonged shortage (small country, one division engaged)' }, { id: 'equip-hold', country: 'fra', title: 'Hold during a shortage (France)' }]) {
    L.push(`## ${group.title}`, '');
    L.push(t(head));
    L.push(t(Array(head.length).fill('---')));
    for (const m of EQUIPMENT_MODELS) {
      const r = runs.find((x: any) => x.key === `${group.id}:${m}:${group.country}`);
      const e = r.equipment; const last = r.checkpoints.w156; const mil = last.military; const c = last.costs;
      L.push(t([name[m], `${round(100 * e.fillMin, 1)}%`, `${e.peakBacklogPctGdpYear} / ${last.equipment.backlogPctGdpYear}`, e.lastBacklogWeek || 'never owed', trio(r.checkpoints, w => w.equipment.unequipped),
        e.limitedWeeks, m === 'backlog' ? e.deployedAheadPeak : '–', mil.commitmentMetPct, `${mil.avgStrengthAllPct}%`, `${mil.losses} / ${mil.inflicted} (${mil.ownPerInflicted})`,
        round(c.oneTimePctGdpYear + c.recurringPctGdpYear, 2), r.vsBaseline.w156.debtPp, r.vsBaseline.w156.realGdpPct, e.fundedMin]));
    }
    L.push('');
  }
  L.push('## National Hold check (weeks 53-104)', '');
  L.push(t(['Model', 'Hold weeks', 'New recruits', 'In training at the start', 'Graduated during Hold', 'Released from reserves', 'Sets owed at the start', 'Sets delivered during Hold', 'Weeks with the military budget kept / paid', 'Military spending paid (of which pay)', 'Upkeep above funded strength (weeks)', 'Depot start → end', 'Check']));
  L.push(t(Array(13).fill('---')));
  for (const m of EQUIPMENT_MODELS) {
    const h = runs.find((x: any) => x.key === `equip-hold:${m}:fra`).holdCheck;
    L.push(t([name[m], h.weeks, h.intake, h.pipelineAtStart, h.graduates, h.released, Math.round(h.backlogAtStart), Math.round(h.deliveredEquipment), `${h.budgetKeptWeeks} / ${h.budgetPaidWeeks}`, `${round(h.militaryPaid, 1)} (${round(h.payPaid, 1)})`, `${round(h.recurringPaid, 4)} (${h.recurringWeeks})`, `${h.depotAtStart} → ${h.depotAtEnd}`, h.passed ? 'passed' : 'FAILED']));
  }
  L.push('', 'Spending in model money units, summed over the Hold weeks (France\'s weekly GDP is about 68). *Kept* counts weeks in which the planned military share stayed at its standing level; *paid* counts weeks in which military pay and upkeep were actually paid. *Upkeep above funded strength* is the extra recurring cost of personnel held beyond the funded establishment (none in these runs). The check fails the study if Hold recruits, loses a training cohort, releases reserves, stops honouring undelivered orders, or cuts or leaves unpaid the recurring military budget.', '');
  L.push('## Without a maximum unit price (France, prolonged shortage, model B)', '');
  L.push(t(['Run', 'Weeks with a good above its maximum price', 'Military price index: peak / week 52 / 104 / 156', 'Owed at 156, % of a year\'s GDP', 'Waiting at 156', 'Average strength 156', 'Cost, % of a year\'s GDP', 'Debt pp', 'Real GDP %']));
  L.push(t(Array(9).fill('---')));
  for (const key of ['equip-prolonged:proportional:fra', 'equip-prolonged:proportional:fra:nocap']) {
    const r = runs.find((x: any) => x.key === key); const e = r.equipment; const c = r.checkpoints.w156.costs;
    L.push(t([key.endsWith('nocap') ? 'No maximum price' : `Maximum ${PRICE_CAP_X} × the reference price`, e.cappedWeeks, `${e.militaryPricePeak} / ${trio(r.checkpoints, w => w.equipment.militaryPriceIndex)}`, r.checkpoints.w156.equipment.backlogPctGdpYear, r.checkpoints.w156.equipment.unequipped, `${r.checkpoints.w156.military.avgStrengthAllPct}%`, round(c.oneTimePctGdpYear + c.recurringPctGdpYear, 2), r.vsBaseline.w156.debtPp, r.vsBaseline.w156.realGdpPct]));
  }
  L.push('', 'The military price index is the equipment-weighted price of the military-industry goods (about 1 in peacetime). Sets are paid at the delivery week\'s price. Without a maximum, the fixed-quantity order meets an inelastic market and the engine\'s price rises far above any other good\'s; this is an economy-engine question recorded as ECO-REVIEW-01, and the maximum price is an adapter-side safeguard, not a fix.', '');
  L.push('## Recovery timeline (France, every 4 weeks)', '', '*Delivered share* is the share of the sets owed that week that were delivered (0 when every military good is above its maximum price). *Owed* is in % of one year\'s GDP at reference prices; *waiting* counts trained replacements without equipment; *average strength* is the mean strength of all divisions in % of nominal.', '');
  for (const sc of ['equip-recovery', 'equip-prolonged']) {
    L.push(`### ${EQUIPMENT.find(x => x.id === sc)!.title}`, '');
    L.push(t(['Week', ...EQUIPMENT_MODELS.flatMap(m => [`${m}: delivered share`, `${m}: owed % GDP`, `${m}: waiting`, `${m}: average strength`])]));
    L.push(t(Array(1 + 4 * EQUIPMENT_MODELS.length).fill('---')));
    const series = EQUIPMENT_MODELS.map(m => runs.find((x: any) => x.key === `${sc}:${m}:fra`).equipment.series as any[]);
    for (let i = 0; i < series[0].length; i += 2) {
      L.push(t([series[0][i].week, ...series.flatMap(sr => [sr[i].fill, sr[i].backlogPctGdp, sr[i].unequipped, sr[i].avgStrengthPct])]));
    }
    L.push('');
  }
  return L.join('\n');
}

/** AI study tables (R-37 with E-17 and E-18). */
function markdownAi(result: any) {
  const L: string[] = [];
  const t = (xs: unknown[]) => `| ${xs.map(x => x === null || x === undefined ? '–' : String(x)).join(' | ')} |`;
  const trio = (r: any, f: (w: any) => any) => CHECKPOINTS.map(w => f(r[`w${w}`]) ?? '–').join(' / ');
  const runs = result.runs;
  const get = (key: string) => runs.find((r: any) => r.key === key);
  const fra = get('ai-none:human');
  L.push('# MIL-00R AI recruitment under equipment shortages (generated)', '');
  L.push('Generated by `docs/military/tools/mileco_scenarios.ts --study ai` on the unchanged economy engine and the immutable draft.3 save. Do not edit by hand. Approved combat rules (model C) with the engine-arithmetic fixture; France; three divisions engaged from week 13; underlying recruitment level Increased. Values at weeks 52 / 104 / 156 unless stated; economic changes against the shared peacetime baseline.', '');
  L.push(`Runs: ${runs.length}. Worst audit error ${result.audit.toExponential(2)}. Repeat run identical: ${result.deterministic}.`, '');
  L.push('**Accounting (E-17, E-18).**',
    `- **Equipment:** the five military-industry goods of the engine's military goods mix, ${fra.physical.equipmentSharePct}% of the one-time cost, are ordered as physical quantities, one set per recruit, fixed at match-start prices.`,
    `- **Reservation price:** each equipment good is bought only while its price is at most ${PRICE_CAP_X} × its match-start price.`,
    '- **Obligations:** undelivered quantities stay owed (R-19) and are paid at the delivery week\'s price.',
    `- **Required goods:** small arms, munitions and military vehicles (${fra.physical.requiredSharePct}% of the cost) decide how many complete sets exist.`,
    '- **The ledger:** the country keeps, for each required good, the physical quantity delivered but not yet issued.',
    '- **Credits:** complete sets available, set by the scarcest required good.',
    '- **Other equipment:** aircraft and naval goods are bought, owed and paid the same way, but do not hold back land replacements.',
    '- **The rest of the cost** (fuel, food, services and other civilian goods) is a value order with a backlog (R-19).',
    '- **A trained replacement deploys only against a credit** (E-14 B).', '');
  L.push(`**AI rule (R-37).** Recruitment: Hold while trained replacements waiting for equipment exceed the depot target of the underlying level (Increased: 7% of the establishment), or while spending is not fully funded (R-17). Recruitment resumes when waiting is at most ${AI_RULE.resumeBp / 100}% of that target, after at least ${AI_RULE.minWeeks} weeks on Hold and ${AI_RULE.minWeeks} fully funded weeks. *Human* keeps Increased throughout. Every AI Hold week is checked; the study fails if Hold:`,
    '- recruits anyone or changes the recruitable pool;',
    '- loses a training cohort or releases reserves;',
    '- changes an obligation or the equipment stock other than by delivery or issue;',
    '- cuts or leaves unpaid the standing military budget.', '');
  L.push('## Scenarios', '');
  for (const sc of AI_SCENARIOS) L.push(`- **${sc.title}** (\`${sc.id}\`): ${sc.text}`);
  L.push('');
  L.push('## Results', '');
  const head = ['Scenario', 'Policy', 'Switches', 'Weeks on Hold (equipment / funding)', 'Shortest spell, weeks', 'Waiting peak', 'Waiting 52 / 104 / 156', 'Recruits (156)', 'Pool exhausted, week', 'Average strength 52 / 104 / 156', 'Own / inflicted', 'Owed at reference prices, % of a year\'s GDP (156)', 'Paid ÷ reference value', 'Cost, % of a year\'s GDP', 'Debt pp', 'Real GDP %'];
  L.push(t(head));
  L.push(t(Array(head.length).fill('---')));
  for (const sc of AI_SCENARIOS) for (const pol of AI_POLICIES) {
    const r = get(`${sc.id}:${pol}`); const a = r.ai; const ph = r.physical; const m = r.checkpoints.w156.military; const c = r.checkpoints.w156.costs;
    L.push(t([sc.title, pol === 'ai' ? 'AI' : 'Human', a ? a.switches : '–', a ? `${a.holdWeeks} (${a.equipmentWeeks} / ${a.fundingWeeks})` : '–', a ? a.shortestSpell : '–', ph.waitingPeak,
      trio(r.checkpoints, w => w.physical.waiting), m.recruits, ph.poolExhaustedWeek, trio(r.checkpoints, w => `${w.military.avgStrengthAllPct}%`),
      `${m.losses} / ${m.inflicted} (${m.ownPerInflicted})`, r.checkpoints.w156.physical.owedRefPctGdpYear, ph.paidOverRef,
      round(c.oneTimePctGdpYear + c.recurringPctGdpYear, 2), r.vsBaseline.w156.debtPp, r.vsBaseline.w156.realGdpPct]));
  }
  L.push('', '*Waiting* counts trained replacements in the depot without a complete equipment set. *Paid ÷ reference value* is what was actually paid for the required goods delivered, divided by their value at match-start prices. *Pool exhausted* is the first week the recruitable pool of the underlying level was used up.', '');
  L.push('## AI Hold spells', '');
  L.push(t(['Scenario', 'Spells (first–last week on Hold)', 'Hold weeks checked']));
  L.push(t(Array(3).fill('---')));
  for (const sc of AI_SCENARIOS) {
    const a = get(`${sc.id}:ai`).ai;
    L.push(t([sc.title, a.spells.length ? a.spells.map((x: number[]) => `${x[0]}–${x[1]}`).join(', ') : 'none', a.checkedWeeks]));
  }
  L.push('', '## Required goods: land only, or all five military-industry goods (prolonged shortage, human)', '');
  L.push(t(['Required goods', 'Share of the one-time cost', 'Waiting 52 / 104 / 156', 'Average strength 52 / 104 / 156', 'Owed at reference prices (156)', 'Cost, % of a year\'s GDP']));
  L.push(t(Array(6).fill('---')));
  for (const key of ['ai-prolonged:human', 'ai-prolonged:human:all']) {
    const r = get(key); const c = r.checkpoints.w156.costs;
    L.push(t([key.endsWith(':all') ? 'All five' : 'Land (small arms, munitions, military vehicles)', `${r.physical.requiredSharePct}%`, trio(r.checkpoints, w => w.physical.waiting),
      trio(r.checkpoints, w => `${w.military.avgStrengthAllPct}%`), r.checkpoints.w156.physical.owedRefPctGdpYear, round(c.oneTimePctGdpYear + c.recurringPctGdpYear, 2)]));
  }
  L.push('', 'Both runs order and pay for the same goods; only the goods that decide complete sets differ. Every military good is short together here, so the results are close. A shortage of aircraft or naval vessels alone would stop land replacements only if all five goods were required.', '');
  L.push('## Timeline: repeated shortages (every 4 weeks)', '');
  L.push(t(['Week', 'Short?', 'Human: waiting', 'Human: average strength', 'AI: recruitment', 'AI: waiting', 'AI: credits', 'AI: average strength', 'AI: pool used']));
  L.push(t(Array(9).fill('---')));
  const sh = get('ai-cycles:human').physical.series; const sa = get('ai-cycles:ai').physical.series;
  const def = AI_SCENARIOS.find(x => x.id === 'ai-cycles')!;
  for (let i = 0; i < sa.length; i++) {
    const wk = def.schedule(sa[i].week);
    L.push(t([sa[i].week, wk.embargoMilitary ? 'yes' : 'no', sh[i].waiting, `${sh[i].avgStrengthPct}%`, sa[i].hold ? 'Hold' : 'Increased', sa[i].waiting, sa[i].credits, `${sa[i].avgStrengthPct}%`, sa[i].poolUsed]));
  }
  L.push('');
  return L.join('\n');
}

/** Final review tables: replacement basket and AI hysteresis. */
function markdownBasket(result: any) {
  const L: string[] = [];
  const t = (xs: unknown[]) => `| ${xs.map(x => x === null || x === undefined ? '–' : String(x)).join(' | ')} |`;
  const trio = (r: any, f: (w: any) => any) => CHECKPOINTS.map(w => f(r[`w${w}`]) ?? '–').join(' / ');
  const runs = result.runs;
  const get = (key: string) => runs.find((r: any) => r.key === key);
  const title = (id: string) => ALL_SCENARIOS().find(x => x.id === id)!.title;
  L.push('# MIL-00R replacement basket and AI hysteresis (generated)', '');
  L.push('Generated by `docs/military/tools/mileco_scenarios.ts --study basket` on the unchanged economy engine and the immutable draft.3 save. Do not edit by hand. France; approved combat rules (model C) with the engine-arithmetic fixture; three divisions engaged from week 13; E-17 physical accounting and the E-18 reservation price (4 × match-start price). Values at weeks 52 / 104 / 156 unless stated; economic changes against the shared peacetime baseline.', '');
  L.push(`Runs: ${runs.length}. Worst audit error ${result.audit.toExponential(2)}. Repeat run identical: ${result.deterministic}.`, '');
  L.push('**Baskets.** Each keeps the approved one-time cost (R-7): one year of the week-1 military budget per PE, × 1.5 under Increased.',
    '- **Proposed** (PR #49 as first opened): all five military-industry goods are bought as physical quantities (57% of the cost); only small arms, munitions and military vehicles decide complete sets; civilian goods (43%) are a value order.',
    '- **Land 57%:** only the three land goods are bought as equipment, carrying the whole military-industry share (57%) in their own proportions (6 : 12 : 15). Every equipment good is required. Civilian goods are unchanged (43%).',
    '- **Land re-weighted:** aircraft and naval goods are removed and the whole mix is re-weighted. Land equipment is 43.4% of the cost and civilian goods 56.6%; every equipment good is required.',
    '- **Land 33%:** only the three land goods are bought as equipment, at their own share of the mix (33%), so each set needs exactly the land equipment of the proposal. The aircraft and naval share moves to the civilian support goods (67%, value order). Every equipment good is required.',
    '',
    '*Human* players keep Increased recruitment throughout.', '');
  L.push('## Scenarios', '');
  for (const id of BASKET_RUNS.concat(['basket-threshold', 'ai-cycles'])) {
    const sc = ALL_SCENARIOS().find(x => x.id === id)!;
    L.push(`- **${sc.title}** (\`${sc.id}\`): ${sc.text}`);
  }
  L.push('', '## Replacement basket (human)', '');
  const head = ['Scenario', 'Basket', 'Equipment share of the cost', 'Fill of equipment orders: mean / worst week', 'Land equipment price index, peak (1 = match start)', 'Waiting 52 / 104 / 156', 'Average strength 52 / 104 / 156', 'Owed at reference prices, % of a year\'s GDP (156)', 'Paid ÷ reference value', 'Cost, % of a year\'s GDP', 'Military-industry output % (156)', 'Debt pp', 'Real GDP %'];
  L.push(t(head));
  L.push(t(Array(head.length).fill('---')));
  const name: Record<string, string> = { proposed: 'Proposed (5 bought, 3 required)', land33: 'Land 33%', land57: 'Land 57%', landmix: 'Land re-weighted' };
  for (const sc of BASKET_RUNS) for (const b of BASKETS) {
    const r = get(`basket:${b}:${sc}`); const ph = r.physical; const c = r.checkpoints.w156.costs;
    L.push(t([title(sc), name[b], `${ph.boughtSharePct}%`, `${ph.fillMean} / ${ph.fillMin}`, ph.landPricePeak, trio(r.checkpoints, w => w.physical.waiting),
      trio(r.checkpoints, w => `${w.military.avgStrengthAllPct}%`), r.checkpoints.w156.physical.owedRefPctGdpYear, ph.paidOverRef,
      round(c.oneTimePctGdpYear + c.recurringPctGdpYear, 2), r.vsBaseline.w156.militaryOutputPct, r.vsBaseline.w156.debtPp, r.vsBaseline.w156.realGdpPct]));
  }
  L.push('', '*Fill* is the share of the equipment owed in a week that was delivered, valued at match-start prices, over the war weeks. *Land equipment price index* is the land goods\' price relative to the match start, weighted by the basket.', '');
  L.push('## AI hysteresis (proposed basket)', '');
  L.push(`*Rule:* Hold above the depot target; resume at or below ${AI_RULE.resumeBp / 100}% of it after at least ${AI_RULE.minWeeks} weeks on Hold (and ${AI_RULE.minWeeks} fully funded weeks). *None:* Hold above the target, resume as soon as waiting is at or below it and spending is funded.`, '');
  L.push(t(['Scenario', 'AI', 'Switches', 'Weeks on Hold', 'Shortest spell, weeks', 'Spells', 'Waiting peak', 'Recruits (156)', 'Average strength 52 / 104 / 156', 'Cost, % of a year\'s GDP', 'Debt pp']));
  L.push(t(Array(11).fill('---')));
  for (const sc of HYSTERESIS_RUNS) for (const h of ['rule', 'none']) {
    const r = get(`hysteresis:${h}:${sc}`); const a = r.ai; const c = r.checkpoints.w156.costs;
    L.push(t([title(sc), h === 'rule' ? 'With hysteresis' : 'Without', a.switches, a.holdWeeks, a.shortestSpell, a.spells.length ? a.spells.map((x: number[]) => `${x[0]}–${x[1]}`).join(', ') : 'none',
      r.physical.waitingPeak, r.checkpoints.w156.military.recruits, trio(r.checkpoints, w => `${w.military.avgStrengthAllPct}%`), round(c.oneTimePctGdpYear + c.recurringPctGdpYear, 2), r.vsBaseline.w156.debtPp]));
  }
  L.push('');
  return L.join('\n');
}

/** Final basket calibration tables (PR #49). */
function markdownCalibration(result: any) {
  const L: string[] = [];
  const t = (xs: unknown[]) => `| ${xs.map(x => x === null || x === undefined ? '–' : String(x)).join(' | ')} |`;
  const sep = (n: number) => t(Array(n).fill('---'));
  const trio = (r: any, f: (w: any) => any) => CHECKPOINTS.map(w => f(r[`w${w}`]) ?? '–').join(' / ');
  const runs = result.runs;
  const get = (key: string) => { const r = runs.find((x: any) => x.key === key); if (!r) throw new Error(`missing ${key}`); return r; };
  const base = get('baseline');
  const title = (id: string) => ALL_SCENARIOS().find(x => x.id === id)!.title;
  const name: Record<string, string> = { land33: '33% / 67%', landmix: '43% / 57%', land57: '57% / 43% (selected)' };
  const nominalPct = (r: any, w: number) => round(100 * (r.checkpoints[`w${w}`].economy.nominalGdp / base.checkpoints[`w${w}`].byCountry[r.country].nominalGdp - 1), 3);
  const spendPp = (r: any, w: number) => round(r.checkpoints[`w${w}`].physical.spendingPctGdp - base.checkpoints[`w${w}`].physical.spendingPctGdp, 3);
  const share = (id: string) => round(100 * EQUIP_SHARE * MILITARY_MIX[goodIndex(id)] / LAND_GOODS.reduce((n, g) => n + MILITARY_MIX[goodIndex(g)], 0), 2);
  L.push('# MIL-00R basket calibration, debt trace and AI verification (generated)', '');
  L.push('Generated by `docs/military/tools/mileco_scenarios.ts --study calibration` on the unchanged economy engine and the immutable draft.3 save. Do not edit by hand. Approved combat rules (model C) with the engine-arithmetic fixture; three divisions engaged from week 13 (one for the small country); E-17 physical accounting and the E-18 reservation price (4 × match-start price). Values at weeks 52 / 104 / 156 unless stated; changes against the shared peacetime baseline.', '');
  L.push(`Runs: ${runs.length}. Worst audit error ${result.audit.toExponential(2)}. Repeat run identical: ${result.deterministic}.`, '');
  L.push('**Selected basket (57% / 43%)**, derived from the engine\'s military goods mix and keeping the approved total cost:', '');
  L.push(t(['Small arms', 'Munitions', 'Military vehicles', 'Civilian support']));
  L.push(sep(4));
  L.push(t([`${share('small_arms')}%`, `${share('munitions')}%`, `${share('military_vehicles')}%`, `${round(100 * (1 - EQUIP_SHARE), 2)}%`]), '');
  L.push('The other baskets compared are 33% / 67% (land goods at their own share of the mix) and 43% / 57% (the mix without aircraft and naval goods). No basket buys aircraft or naval goods.', '');
  L.push('## Scenarios', '');
  for (const id of [...new Set([...CAL_SCENARIOS, ...AI57_SCENARIOS])]) L.push(`- **${title(id)}** (\`${id}\`): ${ALL_SCENARIOS().find(x => x.id === id)!.text}`);
  L.push('');

  // Debt trace.
  L.push('## Debt trace: France, moderate shortage', '');
  const traced = [['baseline', 'Peacetime baseline'], ['cal:land33:basket-moderate', '33% / 67%'], ['cal:landmix:basket-moderate', '43% / 57%'], ['cal:land57:basket-moderate', '57% / 43%'], ['paced:basket-moderate', '57% / 43%, paced orders']];
  const tr = (key: string, w: number) => get(key).trace.find((x: any) => x.week === w);
  const ratio = (x: any, v: number) => round(100 * v / x.gdpSmoothYear, 2);
  L.push(t(['Run', 'Gross debt, % of GDP: 52 / 104 / 152 / 156', 'Net of treasury cash: 152 / 156', 'Treasury cash: 152 / 156', 'Central-bank loans to the state, 156', 'Largest weekly rise of gross debt, pp (week)', 'Central-bank borrowing, % of a year\'s GDP', 'Interest paid, % of a year\'s GDP']));
  L.push(sep(8));
  for (const [key, label] of traced) {
    const r = get(key); const d = r.debtStats;
    L.push(t([label, [52, 104, 152, 156].map(w => round(100 * tr(key, w).debtToGdp, 2)).join(' / '), [152, 156].map(w => ratio(tr(key, w), tr(key, w).netDebt)).join(' / '),
      [152, 156].map(w => ratio(tr(key, w), tr(key, w).treasury)).join(' / '), ratio(tr(key, 156), tr(key, 156).cbLoans), `${d.maxWeeklyJumpPp} (${d.maxJumpWeek})`, d.cbBorrowedPctGdpYear, d.interestPctGdpYear]));
  }
  L.push('', 'Gross debt includes the central bank\'s loans to the state (as the engine reports it); *net* subtracts the treasury\'s cash. Ratios use the engine\'s smoothed annual GDP.', '');
  L.push('**Spike weeks of the 57% run** (replacement orders planned at more than five times what was delivered, and above 5% of weekly GDP):', '');
  L.push(t(['Week', 'Land equipment price (× match start)', 'Replacement orders planned', 'Paid on delivery', 'Borrowed (of which central bank)', 'Treasury cash: before → after', 'Gross debt, % of GDP']));
  L.push(sep(7));
  const T57 = get('cal:land57:basket-moderate').trace;
  for (let i = 1; i < T57.length; i++) {
    const x = T57[i]; const prev = T57[i - 1];
    if (x.week >= 13 && x.replacementPlanned > 5 * Math.max(x.replacementPaid, 1e-9) && x.replacementPlanned > 0.05 * x.gdpNominal) {
      L.push(t([x.week, round(x.landPriceIndex, 2), round(x.replacementPlanned, 2), round(x.replacementPaid, 2), `${round(x.borrowed, 1)} (${round(x.borrowedFromCentralBank, 1)})`, `${round(prev.treasury, 1)} → ${round(x.treasury, 1)}`, round(100 * x.debtToGdp, 2)]));
    }
  }
  const a = tr('cal:land57:basket-moderate', 156); const b = tr('cal:land33:basket-moderate', 156);
  L.push('', `**Week 156, 57% against 33%:** gross debt-to-GDP ${round(100 * (a.debtToGdp - b.debtToGdp), 2)} pp higher. Of this, treasury cash held is ${round(100 * (a.treasury / a.gdpSmoothYear - b.treasury / b.gdpSmoothYear), 2)} pp; debt net of cash is ${round(100 * (a.netDebt / a.gdpSmoothYear - b.netDebt / b.gdpSmoothYear), 2)} pp; smoothed GDP is ${round(100 * (a.gdpSmoothYear / b.gdpSmoothYear - 1), 2)}% different.`, '');

  // Basket comparison, France.
  L.push('## Basket comparison: France', '');
  for (const sc of CAL_SCENARIOS) {
    L.push(`### ${title(sc)}`, '');
    L.push(t(['Basket', 'Army strength', 'Recruited', 'Waiting for equipment', 'Credits available', 'Equipment delivered, % of a year\'s GDP at reference prices']));
    L.push(sep(6));
    for (const bk of CAL_BASKETS) {
      const r = get(`cal:${bk}:${sc}`);
      L.push(t([name[bk], trio(r.checkpoints, w => `${w.military.avgStrengthAllPct}%`), trio(r.checkpoints, w => w.military.recruits), trio(r.checkpoints, w => w.physical.waiting), trio(r.checkpoints, w => w.physical.credits), trio(r.checkpoints, w => w.physical.deliveredRefPctGdpYear)]));
    }
    L.push('');
    L.push(t(['Basket', 'Military-industry output %', 'Military-industry capacity %', 'Industrial capacity %', 'Land equipment price (× match start)', 'Government spending, pp of GDP', 'Public debt, pp', 'Nominal GDP %', 'Real GDP %']));
    L.push(sep(9));
    for (const bk of CAL_BASKETS) {
      const r = get(`cal:${bk}:${sc}`);
      L.push(t([name[bk], trio(r.vsBaseline, w => w.militaryOutputPct), trio(r.vsBaseline, w => w.militaryCapacityPct), trio(r.vsBaseline, w => w.industrialCapacityPct), trio(r.checkpoints, w => w.physical.landPriceIndex),
        CHECKPOINTS.map(w => spendPp(r, w)).join(' / '), trio(r.vsBaseline, w => w.debtPp), CHECKPOINTS.map(w => nominalPct(r, w)).join(' / '), trio(r.vsBaseline, w => w.realGdpPct)]));
    }
    L.push('');
  }

  // Paced orders.
  L.push('## Remedy test: paced replacement orders (57% / 43%, France)', '');
  L.push(`Each week a good is ordered up to this week's new obligations plus the larger of ${PACE_RULE.probeBp / 100}% of what is owed and ${PACE_RULE.factor} × last week's delivery. Unpaced runs order everything owed whenever its price is within the reservation price.`, '');
  L.push(t(['Scenario', 'Orders', 'Army strength', 'Waiting at 156', 'Delivered at 156, % of a year\'s GDP', 'Public debt, pp', 'Largest weekly rise of gross debt, pp', 'Central-bank borrowing, % of a year\'s GDP', 'Interest, % of a year\'s GDP', 'Peak treasury cash, % of GDP']));
  L.push(sep(10));
  for (const sc of PACED_SCENARIOS) for (const [key, label] of [[`cal:land57:${sc}`, 'All owed'], [`paced:${sc}`, 'Paced']]) {
    const r = get(key); const d = r.debtStats;
    L.push(t([title(sc), label, trio(r.checkpoints, w => `${w.military.avgStrengthAllPct}%`), r.checkpoints.w156.physical.waiting, r.checkpoints.w156.physical.deliveredRefPctGdpYear, trio(r.vsBaseline, w => w.debtPp), d.maxWeeklyJumpPp, d.cbBorrowedPctGdpYear, d.interestPctGdpYear, d.treasuryPeakPctGdp]));
  }
  L.push('');

  // Cross-check.
  L.push('## Cross-check of the 57% basket: other countries', '');
  L.push(t(['Country', 'Scenario', 'Army strength', 'Recruited (156)', 'Waiting for equipment', 'Owed at reference prices, % of a year\'s GDP (156)', 'Public debt, pp', 'Real GDP %', 'Largest weekly rise of gross debt, pp', 'Central-bank borrowing, % of a year\'s GDP']));
  L.push(sep(10));
  const fraRows = CROSS_SCENARIOS.map(sc => [`fra`, sc, `cal:land57:${sc}`]);
  const crossRows = CROSS_COUNTRIES.flatMap(c => CROSS_SCENARIOS.map(sc => [c, sc, `cross:${c}:${sc}`]));
  for (const [c, sc, key] of [...fraRows, ...crossRows]) {
    const r = get(key); const d = r.debtStats;
    L.push(t([c === SMALL ? `${c} (small, one division)` : c, title(sc), trio(r.checkpoints, w => `${w.military.avgStrengthAllPct}%`), r.checkpoints.w156.military.recruits, trio(r.checkpoints, w => w.physical.waiting),
      r.checkpoints.w156.physical.owedRefPctGdpYear, trio(r.vsBaseline, w => w.debtPp), trio(r.vsBaseline, w => w.realGdpPct), d.maxWeeklyJumpPp, d.cbBorrowedPctGdpYear]));
  }
  L.push('');

  // AI under 57%.
  L.push('## R-37 AI recruitment under the 57% basket (France)', '');
  L.push(`Approved thresholds: Hold above the depot target; resume at or below ${AI_RULE.resumeBp / 100}% after at least ${AI_RULE.minWeeks} weeks on Hold and ${AI_RULE.minWeeks} fully funded weeks. *Continuous* keeps Increased recruitment throughout (a human who keeps recruiting).`, '');
  L.push(t(['Scenario', 'Policy', 'Switches', 'Weeks on Hold (equipment / funding)', 'Shortest spell', 'Spells', 'Waiting peak', 'Waiting 52 / 104 / 156', 'Recruited (156)', 'Army strength', 'Public debt, pp', 'Cost, % of a year\'s GDP', 'Largest weekly rise of gross debt, pp']));
  L.push(sep(13));
  for (const sc of AI57_SCENARIOS) for (const pol of AI_POLICIES) {
    const r = get(`ai57:${sc}:${pol}`); const ai = r.ai; const c = r.checkpoints.w156.costs;
    L.push(t([title(sc), pol === 'ai' ? 'Adaptive AI' : 'Continuous', ai ? ai.switches : '–', ai ? `${ai.holdWeeks} (${ai.equipmentWeeks} / ${ai.fundingWeeks})` : '–', ai ? ai.shortestSpell : '–',
      ai ? (ai.spells.length ? ai.spells.map((x: number[]) => `${x[0]}–${x[1]}`).join(', ') : 'none') : '–', r.physical.waitingPeak, trio(r.checkpoints, w => w.physical.waiting),
      r.checkpoints.w156.military.recruits, trio(r.checkpoints, w => `${w.military.avgStrengthAllPct}%`), trio(r.vsBaseline, w => w.debtPp), round(c.oneTimePctGdpYear + c.recurringPctGdpYear, 2), r.debtStats.maxWeeklyJumpPp]));
  }
  L.push('', 'Every AI Hold week is checked; the study fails if Hold recruits, changes the pool, loses a cohort, releases reserves, changes an obligation or the stock other than by delivery or issue, or cuts or leaves unpaid the standing military budget.', '');
  L.push('### Recommended configuration: 57% basket, paced orders and the AI rule together', '');
  L.push(t(['Scenario', 'Switches', 'Spells', 'Shortest spell', 'Waiting peak', 'Recruited (156)', 'Army strength', 'Public debt, pp', 'Largest weekly rise of gross debt, pp', 'Central-bank borrowing, % of a year\'s GDP', 'Same with all owed ordered: army / debt pp']));
  L.push(sep(11));
  for (const sc of AI_PACED_SCENARIOS) {
    const r = get(`ai57p:${sc}`); const ai = r.ai; const u = get(`ai57:${sc}:ai`);
    L.push(t([title(sc), ai.switches, ai.spells.length ? ai.spells.map((x: number[]) => `${x[0]}–${x[1]}`).join(', ') : 'none', ai.shortestSpell, r.physical.waitingPeak, r.checkpoints.w156.military.recruits,
      trio(r.checkpoints, w => `${w.military.avgStrengthAllPct}%`), trio(r.vsBaseline, w => w.debtPp), r.debtStats.maxWeeklyJumpPp, r.debtStats.cbBorrowedPctGdpYear,
      `${trio(u.checkpoints, w => `${w.military.avgStrengthAllPct}%`)}; ${trio(u.vsBaseline, w => w.debtPp)}`]));
  }
  L.push('');
  return L.join('\n');
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (name: string, fallback: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
  const study = opt('--study', 'revision2') as Study;
  if (!['revision2', 'readiness', 'review', 'equipment', 'ai', 'basket', 'calibration'].includes(study)) throw new Error(`Unknown study ${study}`);
  const all = specsFor(study);
  const runAt = args.indexOf('--run');
  if (runAt >= 0) {
    process.stdout.write(JSON.stringify(runSpec(all[Number(args[runAt + 1])])));
    return;
  }
  const jobs = Math.max(1, Number(opt('--jobs', String(Math.min(4, cpus().length)))));
  const started = Date.now();
  const runs: Run[] = new Array(all.length);
  let next = 0;
  await Promise.all(Array.from({ length: jobs }, async () => {
    while (next < all.length) {
      const i = next++;
      runs[i] = await runChild(i, study);
      process.stderr.write(`  ${all[i].key} done (${((Date.now() - started) / 1000).toFixed(0)} s)\n`);
    }
  }));
  const base = runs[0];
  const audit = Math.max(...runs.map(r => r.audit));
  if (audit > 1e-6) throw new Error(`Audit error ${audit}`);
  const original = runs.find(r => r.key === (study === 'readiness' ? 'prolonged:C:fra' : study === 'review' ? 'cap:general:0' : study === 'equipment' ? 'equip-recovery:proportional:fra' : study === 'ai' ? 'ai-cycles:ai' : study === 'basket' ? 'basket:land57:ai-recovery' : study === 'calibration' ? 'cal:land57:basket-moderate' : 'general:fra'))!;
  const repeat = runs.find(r => r.key === 'determinism')!;
  const deterministic = original.hash === repeat.hash;
  if (!deterministic) throw new Error('Non-deterministic run.');
  const result = study === 'revision2' ? {
    package: '1.0.0-draft.3', params: P0, fixedCountries: FIXED, audit, deterministic, parameters: parameterTable(),
    runs: runs.map(r => ({ ...r, weekly: undefined, vsBaseline: compare(r, base),
      recoveryWeeks: r.scenario === 'demobilisation' ? { within05: recoveryAfter(r, base, 65, 0.005), within1: recoveryAfter(r, base, 65, 0.01) } : undefined })),
  } : {
    package: '1.0.0-draft.3', study, params: P0, fixedCountries: FIXED, audit, deterministic,
    runs: runs.map(r => ({ ...r, weekly: undefined, params: all[runs.indexOf(r)].params, vsBaseline: compare(r, base) })),
  };
  const out = opt('--out', '');
  const md = opt('--md', '');
  const render = study === 'readiness' ? markdownReadiness : study === 'review' ? markdownReview : study === 'equipment' ? markdownEquipment : study === 'ai' ? markdownAi : study === 'basket' ? markdownBasket : study === 'calibration' ? markdownCalibration : markdown;
  if (out) writeFileSync(out, JSON.stringify(result, null, 1) + '\n');
  if (md) writeFileSync(md, render(result));
  if (!out && !md) console.log(render(result));
  process.stderr.write(`Scenario study (${study}) passed: ${runs.length} runs, audits clean, deterministic (${((Date.now() - started) / 1000).toFixed(0)} s).\n`);
}

await main();
