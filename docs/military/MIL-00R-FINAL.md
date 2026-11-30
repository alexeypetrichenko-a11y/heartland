# MIL-00R · Final decision reconciliation and implementation handoff

Owner review, 2026-11-30. This document is authoritative for **decision status**; earlier reports and generated data describe the rules tested at the time. No production implementation is authorised by this document. The owner explicitly approved the combat and initial recruitment package in the prior conversation; the present request identifies two additional recommendations as still proposed, and requests a delivery study. Do not interpret that as approval of those recommendations.

## Consolidated decision matrix

| ID | Current rule or proposal | Status |
|---|---|---|
| R-1 | B1 recovery architecture | Approved |
| R-2 | 10% of nominal per division per week (2,500 PE) | Approved initial parameter |
| R-3 | 90% offensive readiness | Withdrawn; replaced by R-27 |
| R-4 | 12-week training | Approved initial parameter |
| R-5 | Initial depot 2%, no additional small-country floor in P0 | 2% approved; no-floor design default |
| R-6 | Hold 0, Peacetime 0.25%, Increased 0.50% of establishment per week | Approved |
| R-7 | One year of week-1 military spending per PE, indexed; Increased ×1.5 | Approved initial package as previously specified |
| R-8 | Finite pool 1% / 2% of population; no refill or reset by switching | Approved initial pool; no-reset invariant |
| R-9 | Increased extra ready reserve 5%; recurring cost coefficient 0.6 of per-PE annual budget | Reserve approved; 0.6 and its split are proposed economic defaults, not separately approved |
| R-10 / E-13 | Additional funded spending; no separate numerical ceiling until MIL-ECO; Hold available | Ceiling deferral and Hold approved; funding channel design default subject to final review |
| R-11 | Labour withdrawal | B1 design default; disclose before implementation |
| R-12 | Refit outside combat; no baseline reset/rebuilding surrendered divisions; other restrictions in design §3.9 | Proposed B1 implementation defaults; preserve previously approved combat and mobility rules |
| R-13 | National Hold / Peacetime / Increased; division First / Normal / Hold | Approved |
| R-14 | Additive replacement/personnel effects and attributable read-only receipt view | Recommended technical contract, not implemented; finalise with E-14 |
| R-15 | Establishment independent of budget initially; new divisions later | Proposed B1 default; expansion deferred |
| R-16 | No separate political cost in B1 | Proposed default; no new political model authorised |
| R-17 | AI policy in design §4.4 | Proposed implementation default; test in integrated play |
| R-18 | New-match recovery version, legacy replay, interface after MIL-00-UX, physical benchmark | Versioning and sequence approved; joint activation decision below remains open |
| R-19 | Carry undelivered procurement obligations forward | Approved |
| R-20 | Recruit from own controlled provinces | Proposed B1 default |
| R-21 | Partial/general mobilisation in MIL-ECO-03 | Deferred by owner |
| R-22 | Labour withdrawal only; population/wounded model later | Proposed B1 default; not a demographic fact |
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
| R-34 | New pinned strategic-land-v2; no automatic conversion | Approved identity; **joint activation with mil00r-v1 recommended, pending** |
| R-35 | Five strength bands as labels only | Approved explicitly |
| R-36 | Recruitment: Hold versus Refit: Hold | Recommended wording, pending |
| E-14 | Backlog plus proportional cumulative delivered PE credits | **Recommended B; economic decision open** |
| E-15 | Retain market-value-added GDP convention, clearly label/document | Approved |
| E-16 | ECO-REVIEW-01 before unrestricted worldwide dual-use sanctions | Approved future investigation, no implementation |
| E-1–E-12 | Procurement, inventories, lead times, equipment categories, mobilisation, political effects and research | Future MIL-ECO design proposals; not approved for implementation; E-2 GDP convention superseded by approved E-15 |

The owner's broad approval of B1 is not an excuse to silently adopt every previously proposed detail. Review the explicitly flagged defaults as a package; do not reopen R-24–R-35. Sources: [readiness study](MIL-00R-READINESS.md), [B1 design](MIL-00R-DESIGN.md), [war economy](MIL-ECO-ARCHITECTURE.md), [delivery comparison](MIL-00R-DELIVERY.md).

## Hold acceptance contract

National Hold changes only new recruitment intake: zero new intake and new intake obligations. Funded trainees finish; existing reserves and credits remain; refit continues subject to eligibility and priority; unpaid orders carry forward and are paid on delivery; recurring costs continue. Hold neither demobilises nor resets the pool, accumulated labour withdrawal, training, reserve or backlog. Refit: Hold affects only that division's allocations. Resume recruitment on the next eligible settlement without backdating. The normalized delivery study tests intake, graduation and outstanding obligations through a Hold interval; actual recurring costs and labour conservation must be tested in the integrated engine.

## Handoff for Codex (after final decision and merge authorization)

- Finish and physically accept MIL-00-UX on strategic-land-v1 independently. Readiness, eligibility and reason strings come from engine APIs; use tolerant labels and unknown-event fallback; no hardcoded percentages/retreat previews or persisted placeholder values.
- Separate versioned land v2 changes from recovery adapter and economic receipts. If joint activation is approved, pin strategic-land-v2 + mil00r-v1 together for new matches only; implement and validate separately before enabling the pair. Keep legacy/v1 replay exact, including active and suspended engagements. No conversion. Use existing atomic game/economy transaction.
- Preserve nominal 25,000; calculate side reference from committed strengths at joining; apply individual withdrawal in the same settlement, not the delayed emulation. Retain progress, handle simultaneous withdrawals, reinforcement, blocked routes, encirclement, surrender, prisoners, reciprocal clashes and suspension. The absolute floor is a trigger, not a casualty cap; do not truncate losses at 25%. Disorganised defenders without an exit must follow the agreed blocked/encirclement policy. Exercise full-map routing and adversarial repeated withdrawal/recommitment with deterministic tests; prior synthetic evidence is not proof of no exploits. Six full-strength calibration cases must remain identical.
- Implement funded recruitment, training, reserves, refit and priority controls as a separate pure adapter. Resolve funding/receipts exactly once, preserve money/bond and manpower invariants, avoid duplicate costs and labour, and do not overwrite the player's military-budget share. Apply the delivery model only after E-14 approval; see its precise receipt and test contract. Verify Hold under shortages and recurring costs.
- New matches only; no public activation until integration, legacy save, rollback, 52/104/156-week stress, 61-zone/90-division benchmarks, physical iPhone SE 2022 and UI acceptance. Preserve five thresholds, immutable packages, licensing and geography. Keep PR #39 separate. HOME-01 remains separate. ECO-REVIEW-01 is an independent economic study, not a prerequisite for the basic replenishment prototype unless sanctions are being enabled.

## Remaining owner review

R-36 wording, joint activation under R-34/R-18, and E-14 choice B. Confirm the few explicitly flagged B1 accounting/design defaults (especially R-9 and the R-14 receipt contract) rather than assuming them. Earlier combat decisions remain closed. No code change, merge, or deployment authorized here.

