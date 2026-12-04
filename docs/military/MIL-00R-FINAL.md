# MIL-00R · Final decision reconciliation and implementation handoff

Final owner approval, 2026-11-30. This document is authoritative for **decision status**; earlier reports and generated data describe the rules tested at the time. The owner explicitly approved R-36, joint activation, E-14 model B, the complementary B1 defaults including provisional 0.6 recurring cost, and squash merge of PR #44 after verification. This is design acceptance, not evidence of production implementation or permission to activate/deploy unfinished rules.

## Consolidated decision matrix

| ID | Current rule or proposal | Status |
|---|---|---|
| R-1 | B1 recovery architecture | Approved |
| R-2 | 10% of nominal per division per week (2,500 PE) | Approved initial parameter |
| R-3 | 90% offensive readiness | Withdrawn; replaced by R-27 |
| R-4 | 12-week training | Approved initial parameter |
| R-5 | Initial depot 2%, no additional small-country floor in P0 | Approved initial package; no additional floor |
| R-6 | Hold 0, Peacetime 0.25%, Increased 0.50% of establishment per week | Approved |
| R-7 | One year of week-1 military spending per PE, indexed; Increased ×1.5 | Approved initial package as previously specified |
| R-8 | Finite pool 1% / 2% of population; no refill or reset by switching | Approved initial pool; no-reset invariant |
| R-9 | Increased extra ready reserve 5%; recurring cost coefficient 0.6 of per-PE annual budget | Approved initial package; 0.6 provisional, existing military spending split |
| R-10 / E-13 | Additional funded spending; no separate numerical ceiling until MIL-ECO; Hold available | Approved initial funding policy |
| R-11 | Labour withdrawal | Approved B1 default |
| R-12 | Refit outside combat; no baseline reset/rebuilding surrendered divisions; other restrictions in design §3.9 | Approved B1 defaults; preserve previously approved combat and mobility rules |
| R-13 | National Hold / Peacetime / Increased; division First / Normal / Hold | Approved |
| R-14 | Additive replacement/personnel effects and attributable read-only receipt view | Approved design direction with E-14; exact receipt contract requires integrated validation |
| R-15 | Establishment independent of budget initially; new divisions later | Approved B1 default; expansion deferred |
| R-16 | No separate political cost in B1 | Approved B1 default; no new political model authorised |
| R-17 | AI policy in design §4.4 | Approved B1 default; test in integrated play |
| R-18 | New-match recovery version, legacy replay, interface after MIL-00-UX, physical benchmark | Approved; joint activation for new matches only |
| R-19 | Carry undelivered procurement obligations forward | Approved |
| R-20 | Recruit from own controlled provinces | Approved B1 default |
| R-21 | Partial/general mobilisation in MIL-ECO-03 | Deferred by owner |
| R-22 | Labour withdrawal only; population/wounded model later | Approved B1 default; not a demographic fact |
| R-23 | Initial intake limits and tune with actual games | Initial rates approved; sustainability remains a playtest question |
| R-24 | Hybrid C | Approved |
| R-25 | Side retreat after 20% committed-strength losses, or existing progress defeat | Approved |
| R-26 | Individual withdrawal after 30% of its own committed-strength losses | Approved |
| R-27 | Attack/reinforce from 25% nominal, inclusive | Approved |
| R-28 | Disorganised strictly below 25%; attempt withdrawal, subject to legal exit | Approved |
| R-29 | No additional strength penalties | Approved |
| R-30 | One full recovery week | Approved |
| R-31 | No independent fatigue or morale | Approved explicitly |
| R-32 | Additional automatic overrun deferred | Approved explicitly |
| R-33 | Symmetric rules for attackers and defenders | Approved explicitly |
| R-34 | New pinned strategic-land-v2; no automatic conversion | Approved identity and joint activation with mil00r-v1 for new matches only |
| R-35 | Five strength bands as labels only | Approved explicitly |
| R-36 | Recruitment: Hold versus Refit: Hold | Approved |
| E-14 | Backlog plus proportional cumulative delivered PE credits | **Approved B**; aggregate fulfilled-delivery credits |
| E-15 | Retain market-value-added GDP convention, clearly label/document | Approved |
| E-16 | ECO-REVIEW-01 before unrestricted worldwide dual-use sanctions | Approved future investigation, no implementation |
| E-1–E-12 | Procurement, inventories, lead times, equipment categories, mobilisation, political effects and research | Future MIL-ECO design proposals; not approved for implementation; E-2 GDP convention superseded by approved E-15 |

The owner has now approved the previously flagged B1 defaults as a package; do not reopen R-24–R-35. The 0.6 recurring-cost coefficient and other initial calibration values remain subject to playtesting. Sources: [readiness study](MIL-00R-READINESS.md), [B1 design](MIL-00R-DESIGN.md), [war economy](MIL-ECO-ARCHITECTURE.md), [delivery comparison](MIL-00R-DELIVERY.md).

## Hold acceptance contract

National Hold changes only new recruitment intake: zero new intake and new intake obligations. Funded trainees finish; existing reserves and credits remain; refit continues subject to eligibility and priority; unpaid orders carry forward and are paid on delivery; recurring costs continue. Hold neither demobilises nor resets the pool, accumulated labour withdrawal, training, reserve or backlog. Refit: Hold affects only that division's allocations. Resume recruitment on the next eligible settlement without backdating. The normalized delivery study tests intake, graduation and outstanding obligations through a Hold interval; actual recurring costs and labour conservation must be tested in the integrated engine.

## Handoff for implementation (separate assignments after design merge)

- Finish and physically accept MIL-00-UX on strategic-land-v1 independently. Readiness, eligibility and reason strings come from engine APIs; use tolerant labels and unknown-event fallback; no hardcoded percentages/retreat previews or persisted placeholder values.
- Separate versioned land v2 changes from recovery adapter and economic receipts. Pin strategic-land-v2 + mil00r-v1 together for new matches only; implement and validate separately before enabling the pair. Keep legacy/v1 replay exact, including active and suspended engagements. No conversion. Use existing atomic game/economy transaction.
- Preserve nominal 25,000; calculate side reference from committed strengths at joining; apply individual withdrawal in the same settlement, not the delayed emulation. Retain progress, handle simultaneous withdrawals, reinforcement, blocked routes, encirclement, surrender, prisoners, reciprocal clashes and suspension. The absolute floor is a trigger, not a casualty cap; do not truncate losses at 25%. Disorganised defenders without an exit must follow the agreed blocked/encirclement policy. Exercise full-map routing and adversarial repeated withdrawal/recommitment with deterministic tests; prior synthetic evidence is not proof of no exploits. Six full-strength calibration cases must remain identical.
- Implement funded recruitment, training, reserves, refit and priority controls as a separate pure adapter. Resolve funding/receipts exactly once, preserve money/bond and manpower invariants, avoid duplicate costs and labour, and do not overwrite the player's military-budget share. Apply approved E-14 model B; see its precise receipt and test contract. Verify Hold under shortages and recurring costs.
- New matches only; no public activation until integration, legacy save, rollback, 52/104/156-week stress, 61-zone/90-division benchmarks, physical iPhone SE 2022 and UI acceptance. Preserve five thresholds, immutable packages, licensing and geography. Keep PR #39 separate. HOME-01 remains separate. ECO-REVIEW-01 is an independent economic study, not a prerequisite for the basic replenishment prototype unless sanctions are being enabled.

## Final owner review

All immediate design choices above are approved. Preserve the provisional calibration and all deferred features. The owner authorised squash merge of PR #44 after verification; production implementation and rollout are separate assignments. Integrated funding/delivery accounting, full-map combat, deterministic saves, regressions and physical iPhone acceptance remain required.

## Additions approved 2026-12-01 (economic refinements)

The owner approved the following after reviewing the real-economy equipment study. They are added here and change no row above.
- **Specification and implementation contract:** [MIL-00R-ECONOMY-DESIGN.md](MIL-00R-ECONOMY-DESIGN.md).
- **Evidence:** [MIL-00R-DELIVERY-ECONOMY.md](MIL-00R-DELIVERY-ECONOMY.md), [EQUIPMENT.md](MIL-00R-data/EQUIPMENT.md) and [AI-RECRUITMENT.md](MIL-00R-data/AI-RECRUITMENT.md).

| ID | Current rule or proposal | Status |
|---|---|---|
| E-17 | Replacement-equipment availability is measured in delivered physical quantities, valued at match-start reference prices. Higher prices never create credits for the same quantity. Actual payments are at the market transaction price, and reference valuation is used only for availability. Fixed-point arithmetic with deterministic rounding. No substitution between goods: complete sets are limited by the scarcest required good, in an aggregate national ledger without division-level inventories | **Approved** |
| E-18 | Replacement-equipment reservation price: a good is not bought for replacements above 4 × its match-start reference price. Obligations stay owed and purchases resume automatically; rejected purchases create no payment or credit. Not a market price cap; it does not apply to ordinary government or private purchases. The coefficient lives in the versioned rules | **Approved, provisional coefficient 4** |
| R-37 | AI recruitment adapts to equipment availability: Recruitment: Hold while trained replacements waiting for equipment exceed the trained-reserve (depot) target. Hold keeps cohorts, reserves, credits, obligations, recurring costs and the remaining pool. AI only; human players may keep recruiting | **Approved** |
| E-16 / ECO-REVIEW-01 | Scope extended to: military price formation; elasticity; inelastic procurement demand; capacity adjustment; persistent shortages; extreme military inflation, including the observed 136-fold rise; sanctions and procurement; supply-chain adaptation and input substitution; the France–Poland divergence | **Approved future study; not implemented now** |

**Approved 2026-12-02** (in addition to the table above):

| ID | Rule | Status |
|---|---|---|
| R-37 thresholds | Hold above 100% of the depot target; resume at or below 50% after at least 4 weeks on Hold; R-17's funding Hold resumes after 4 fully funded weeks | **Approved** (provisional rules data for playtests) |
| Receipt timing | An atomic post-settlement step in the weekly turn applies each receipt and its funding correction. Deliveries settled in week W equip replacements from week W+1, and saves never hold a pending receipt (MIL-00R-ECONOMY-DESIGN.md section 8.3) | **Approved** |
| "Land 33%" basket | Land equipment 33%, civilian support 67% of the replacement cost | **Not approved.** The 67% was a balancing figure |

**Owner direction 2026-12-02: standardised land divisions** ([MIL-00R-EQUIPMENT-TAXONOMY.md](MIL-00R-EQUIPMENT-TAXONOMY.md)):

| ID | Rule | Status |
|---|---|---|
| Land establishment | Every land division follows one standard combined-arms establishment: 25,000 PE; small arms; main battle tanks; armoured personnel carriers and infantry fighting vehicles; artillery; military transport vehicles; ground-based air defence; munitions | **Approved** (composition). Equipment quantities subject to separate calibration and owner approval |
| Equipment architecture | C: aggregated economic production, with a future detailed military equipment catalogue. The catalogue and the establishment are versioned rules data, so specialised division types can be added later without redesigning the economy | **Approved** |
| Specialised division types | Infantry, mechanised, armoured and others | **Deferred**; not introduced now |
| Detailed equipment model | Not in the current MIL-00R milestone. Future MIL-ECO work must: separate personnel and equipment losses; track availability by category; support production, procurement, replacement and upgrades; distribute equipment automatically by refit priority; avoid player micromanagement | **Deferred to MIL-ECO** |

These change no approved combat mechanics, scenario packages or existing saves.

**Final approval of initial procurement basket and pacing (recorded 2026-12-03)**. The player approved the 57/43 basket and provisional pacing after the verification in [MIL-00R-ECONOMY-DESIGN.md](MIL-00R-ECONOMY-DESIGN.md) section 13, and authorized squash merge after final checks:

| ID | Rule | Status |
|---|---|---|
| Replacement basket | **57% land military equipment, 43% civilian support**, within the approved total cost (R-7). Small arms 10.36%, munitions 20.73%, military vehicles 25.91% (the engine's 6 : 12 : 15 weights), civilian support 43%. No aircraft or naval goods for land replacements. Versioned rules data derived from the economy configuration at match creation, never hard-coded | **Approved initial calibration** |
| Debt divergence (+7.36 points, moderate shortage) | **Traced.** It is treasury cash borrowed against undeliverable replacement orders: the whole equipment backlog is ordered when prices dip under the reservation price, and the engine borrows five weeks of it, partly from the central bank. Net of cash, debt is unchanged. It is not an accounting defect, and it appears with every basket | **Blocking for MIL-00R-ECONOMY** until remedied |
| Paced replacement orders | Per equipment good, order at most the new obligations plus max(2% of the opening outstanding backlog, 2 × previous week's delivered quantity), capped by total owed. E-18 remains in force. | **Approved provisional parameters** (`factor: 2`, `probeBp: 200`); required production safeguard |
| ECO-REVIEW-01 | Adds the engine's treasury cash planning against undeliverable purchases (engine-wide) | Recorded; not implemented |

The 57% basket's AI verification (R-37, thresholds unchanged), the comparison of the three baskets and the cross-check in six other countries are in [BASKET-CALIBRATION.md](MIL-00R-data/BASKET-CALIBRATION.md). Final approval and conditional merge authorization have been received. The author reported all eight studies reproducible and 243 game and 218 economy tests passing at `e978e5a`; these reports were reviewed, not independently rerun. Production validation is still required. The calibration script's probe uses the owed balance after adding new obligations, unlike the approved opening-backlog wording; test the precise approved formula in the integration fixture and retain the historical study unchanged.

## MIL-00R-ECONOMY final acceptance (2026-12-04)

The project owner approved MIL-00R-ECONOMY, authorized squash merge of PR #52 after final verification, approved the six revised treasury-cash criteria in report section 6.1, and authorized MIL-00R-ENGINE-B including D1 and D6. For each of the six playable draft.3 countries, in the specified moderate-shortage paced-order diagnostic, relative to the same run without replacement orders (same personnel cost), extra treasury cash in points of annual GDP must be at most 1.0 in any week, average at most 0.30 from week 13, exceed 0.25 for at most 10 consecutive weeks, and be at most 0.25 at week 156. The largest weekly gross-debt rise must be at most 1.0 point of GDP, and central-bank lending caused by the orders must be zero. These are provisional diagnostic acceptance criteria, not gameplay debt or financing caps. The general cash-planning mechanism remains a separate ECO-REVIEW-01 study. The author's verification (241 economy tests, 262 game tests, three long tests, both builds, typecheck, 16 land benchmark runs and six-country cash diagnostics) was reviewed, not independently rerun. D1 remains a blocking adapter issue for joint activation; the temporary preview passes all ten compatibility cases. D6, paired saves, real integrated settlement and physical iPhone acceptance remain required. No activation or deployment authorized.

**Relation to E-14 B.**
- E-17 keeps model B (cumulative proportional delivery credits) and changes only how deliveries are measured.
- For equipment, item 2 of the production handoff in [MIL-00R-DELIVERY.md](MIL-00R-DELIVERY.md) no longer converts paid value into credits at a cohort's cost. Deliveries are counted in physical quantities instead. Obligations become one fungible quantity per good, applied oldest-first.
- Every other item of that handoff stands.

**Implementation ownership after this design is merged:**
- **MIL-00R-ECONOMY (Claude):**
  - the additive economy effects;
  - replacement procurement and recurring personnel expenditure;
  - physical delivery receipts;
  - funding and payment accounting;
  - the reservation-price safeguard;
  - economy-side tests and the integration API.
- **Codex:**
  - `strategic-land-v2`;
  - the recovery and recruitment adapter and training pipelines;
  - replacement credit consumption;
  - AI recruitment policy integration;
  - division replenishment;
  - save compatibility;
  - the military interface.

The contract between them is MIL-00R-ECONOMY-DESIGN.md section 8. Production implementation, activation and physical iPhone acceptance remain separate assignments.
