# MIL-00R · Focused delivery-gating comparison

Review-only, 2026-11-30. This is a deliberately small deterministic accounting fixture, not a run of the production economy or combat resolver. The prior economy evidence (Poland's 50% worst weekly fill, subsequent backlog clearance) is retained in [MIL-ECO-ARCHITECTURE.md](MIL-ECO-ARCHITECTURE.md#112-equipment-delivery-under-embargoes-general-mobilisation). The existing cost is a mixed goods basket, not a measured quantity of physical equipment.

## Alternatives

- A: financial backlog only. Funded trainees graduate and can deploy irrespective of delivery. The economy eventually pays the backlog, but capability can exist before delivery and may never be paid for during a persistent shortage.
- B: national pooled **fulfilled procurement credits**, in normalized personnel-equivalent (PE) units, plus the existing trained depot. A graduate becomes deployable only when one credit is available; consume exactly one per allocated PE. This is a deliberately conservative aggregate proxy, not a separate equipment inventory or a universal fill-rate penalty.
- C: separate cohort-specific trained and equipped reserves; earmark delivered equivalents to funded cohorts in oldest-first order. More records, allocation/rounding and lifecycle constraints. With one fungible basket and FIFO deliveries it gives the same output as B. Detailed inventories by equipment category belong to MIL-ECO-02.

## Controlled comparison

40 weeks, zero initial recruits/depot/credits (marginal replacements only), desired intake 100 PE/week, accepted intake 100 or 50 under a funding shortfall, no intake on Hold, 12-week training (week W recruits graduate W+12), unlimited refit demand and capacity, fixed normalized price 1 per PE. Delivery capacity is independent of demand and may clear backlog. Each row uses identical accepted intake and deliveries for all models. Same-week use of *settled* deliveries is an abstraction in this fixture; production should use already-finalized receipts on the next settlement, not speculative future deliveries. No GDP/debt inference from this fixture.

| Scenario | Accepted / paid by W40 | Peak backlog | Deployed A / B / C at W20 | Deployed A / B / C at W40 | Peak deployed without matched paid delivery A / B / C |
|---|---:|---:|---:|---:|---:|
| Normal | 4,000 / 4,000 | 0 | 800 / 800 / 800 | 2,800 / 2,800 / 2,800 | 0 / 0 / 0 |
| 50% capacity W1–20 then recovery | 4,000 / 4,000 | 1,000 | 800 / 800 / 800 | 2,800 / 2,800 / 2,800 | 0 / 0 / 0 |
| Zero capacity W1–20 then recovery | 4,000 / 4,000 | 2,000 | 800 / 0 / 0 | 2,800 / 2,800 / 2,800 | 800 / 0 / 0 |
| 50% funding W1–8 | 3,600 / 3,600 | 0 | 400 / 400 / 400 | 2,400 / 2,400 / 2,400 | 0 / 0 / 0 |
| Hold W9–24; zero deliveries W1–20 | 2,400 / 2,400 | 800 | 800 / 0 / 0 | 1,200 / 1,200 / 1,200 | 800 / 0 / 0 |
| Persistent 50% capacity | 4,000 / 2,000 | 2,000 | 800 / 800 / 800 | 2,800 / 2,000 / 2,000 | 800 / 0 / 0 |
| 50% funding W1–8; capacity 20 W1–20 | 3,600 / 3,600 | 1,200 | 400 / 400 / 400 | 2,400 / 2,400 / 2,400 | 0 / 0 / 0 |

All 21 runs repeated identically in an isolated JS evaluation; each weekly check enforced paid + backlog = accepted, deployed <= graduated, and for B/C deployed <= paid. B and C tied throughout these particular homogeneous cases. A temporary 50% supply shortage can be absorbed during the 12-week training lead time. Under complete interruption B/C withhold 800 trained PE at W20 and catch up by W24. Persistent partial supply leaves 800 trained PE waiting at W40. During Hold, previously accepted cohorts graduate and the 800-unit obligation clears after deliveries resume, even though there is no new intake. Funding shortfall reduces accepted recruits, not just cash. Recurring costs, mixed prices, actual refit limits, initial depot, labour, bonds, actual game save and economic integration are outside this isolated fixture. It is not evidence that these work in production.

Reproduce with Node using [the standalone fixture](tools/mil00r_delivery_compare.mjs). No production imports.

## Approved decision E-14 — model B

The owner approved B, a proportional cumulative delivery restriction rather than applying the current week's fill percentage to the depot. A credit can be carried forward before training completes. Existing opening depot is already funded and equipped: initialize an equal opening credit once, without a new order. An undelivered obligation is not a credit. The system should display trained, deployable and waiting totals. No change to combat strength of already deployed formations; no extra morale or effectiveness penalty. A is rejected for the initial implementation. C is deferred under the aggregate assumption.

Production handoff for a separate implementation assignment:
1. Separate accepted recruitment from actual procurement receipts. Retain the approved next-settlement funded-share correction or implement an equivalent atomic post-settlement result contract. Do not issue credits for ordered value or multiply a receipt that already includes funding by the funded share a second time.
2. Keep obligations by funded intake cohort and its frozen indexed unit cost (fixed-point accounting). Apply actual incremental replacement-specific, paid delivery amounts FIFO against valid outstanding obligations, convert proportionally to PE credits using that cohort cost, carry fractional remainder, and never count ordinary military purchases or recurring pay as replacement credits. The existing aggregate government fill is not a sufficient exact receipt for multiple competing demands; require an attributable receipt from the economic adapter. Cancel only the *unfunded* part of a proposed cohort and its uncommitted obligation; do not erase already paid deliveries, and reject/reconcile inconsistent receipts before atomic commit. Price and unit accounting must be specified and tested, not inferred from the normalized fixture.
3. For each eligible refit allocate at most the minimum of trained depot, available delivery credits, division shortfall and 2,500 PE weekly limit, respecting First / Normal / Hold. Allocate deterministically within each tier. Decrement depot and credits together. No second charge when refitting. Report blocked-by-delivery status, not an offensive penalty. Hold does not cancel the backlog, accepted trainees, credit balance or recurring costs. Do not refill the recruitable pool on policy changes.
4. Save the receipts/obligation identifiers, residual credits and unpaid balances in the new versioned recovery state; consume each receipt once, with bounded pruning after reconciliation. Freeze inputs, atomically settle money and military state, and replay deterministically. Legacy and strategic-land-v1 saves remain unchanged. Reject unsupported rules without overwriting saves.
5. Tests: initial depot, 0/partial/late and duplicate deliveries, mixed prices, funding corrections, Hold/resume, backlog clearance, no double pay or allocation, priority and refit cap, save/restore before and after a receipt, rejected settlement rollback, ID/order permutations and existing economic audits. Add integration fixtures with realistic market receipts and benchmark iPhone before adoption. The normalized fixture is not a replacement for these.

Real-economy follow-up (review only): [MIL-00R-DELIVERY-ECONOMY.md](MIL-00R-DELIVERY-ECONOMY.md) runs A, B and C on the unchanged economy engine. It also verifies Hold and lists points for the receipt contract.

**Approved 2026-12-01 (E-17).** For replacement equipment, item 2 above no longer converts paid value into credits at a cohort's cost. Deliveries are counted in physical quantities valued at match-start reference prices, and complete sets are limited by the scarcest required good. The other items stand. Specification and contract: [MIL-00R-ECONOMY-DESIGN.md](MIL-00R-ECONOMY-DESIGN.md).
