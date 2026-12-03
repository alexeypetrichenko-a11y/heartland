# MIL-00R-ENGINE-A — recruitment and replenishment adapter

Review baseline `07c1f86eee264e72cd1068226ba1a6f4985c32dc`. An explicit week-one strategic-land-v2 fixture can opt into `mil00r-v1` with `startRecoveryFixture`. This branch exercises the game side of the approved economic contract. [Decisions](MIL-00R-FINAL.md) · [Economic contract, section 8](MIL-00R-ECONOMY-DESIGN.md#8-implementation-contract)

## One week

| Step | Inputs and result |
|---|---|
| `planRecovery` | Read settled week W−1, the opening game, authorized current-week resources and optional human settings. Return each country's intake, priorities and ordered effects. Request IDs are country ID plus a colon and the settled week number. |
| `applyRecovery` | Take the result of the existing v2 land turn and the same plan. Graduate the oldest training slot, append intake and refit eligible formations from opening equipment stock. Return a provisional game with the plan. |
| `settleRecoveryWeek` | Match the entire end-of-W summary to the plan, apply actual delivered quantities and cut the newest cohort for funding. Return the game eligible for checkpointing. Any missing, duplicate, inconsistent or out-of-sequence receipt refuses the transaction. |
| Week W+1 | Read the settled stock and opening backlog. Every country's settlement cursor is W, including countries with no order. The stored economic summary serves as history. |

A caller commits the final game and economy snapshot together after all three steps succeed. The provisional game fails checkpoint validation. Replaying a receipt against committed state fails. Replaying the same opening inputs produces the same result. [Adapter](../../src/game/recovery/adapter.ts) · [Contract types](../../src/game/recovery/types.ts)

## Personnel and land rules

- Nominal establishment is the opening formation count times 25,000 PE. The opening depot holds 2% with matching equipment. Increased adds 5% to the reserve target. At each intake, the outstanding personnel deficit, weekly capacity and remaining national pool jointly limit recruitment.
- Peacetime and Increased admit up to 0.25% and 0.50% of establishment per week. The pool ceilings are 1% and 2% of opening population. Both use the same cumulative funded recruits. A recruit entering in W1 graduates at W13. National Hold skips intake while cohorts mature, eligible refits continue and existing obligations and recurring costs remain due.
- Absolute labour effects distribute net recruits, including this planned intake, over controlled original national provinces by population. Whole-worker shares sum to the mobilized total. Equal fractional remainders use stable zone order. Occupied home zones receive zero. Losing control of every home province prevents new intake. Funding cuts are reflected in W+1 labour effects. The economy owns the 90% labour cap.
- First and Normal tiers share replacements in proportion to shortfall, with a 2,500 PE weekly limit per formation. Saturated claims release capacity for others. A fractional PE stays in the depot. Refit Hold, active or suspended engagements, withdrawal in this settlement, absent regional presence, encirclement and surrender prevent refit. A controlled foreign province also needs a controlled land path home. The next recovery week permits refit while the land engine enforces its original offensive eligibility clock. Only division manpower changes.
- The AI uses its underlying peacetime or wartime setting for its depot target. It enters Hold strictly above 100% waiting and can resume at or below 50% after four settled Hold weeks. A funding shortfall requires four consecutive fully funded weeks. Loss of market access also triggers Hold. Human choices persist independently. AI frontier priorities depend on friendly geography and public control. [Refit allocation](../../src/game/recovery/refit.ts) · [Versioned rules](../../src/game/recovery/rules.ts)

### Island refit before MIL-02

The owner approved keeping refit land-only in ENGINE-A. Even a controlled home province needs a friendly military land exit. In Europe draft.3, French-controlled Corsica (`fra-cor`) has a civilian maritime link to southeastern France and zero military land exits. A depleted division on Corsica therefore receives zero replacements, even with First priority, trained personnel and complete equipment sets in the national depot. Those resources remain available to eligible formations.

The current check uses province adjacency. On a multi-province island, a friendly internal land edge can satisfy the land-exit check. ENGINE-A has no local island inventory to distinguish stocks already there from supplies on the mainland. MIL-02 must account for the sea crossing whenever an island draws on off-island supplies. [Island supply requirements](MIL-01-DESIGN.md#mil-02-island-supply)

## Equipment and funding

The match-start military mix fixes the physical set and reference prices. With the approved mix, 57% buys land equipment in small-arms, munitions and vehicle proportions of 6:12:15. The remaining 43% buys civilian support. Increased applies its premium to support. Aircraft and naval goods never appear in replacement orders. Recurring expenditure on personnel above funded strength uses the indexed opening annual budget per nominal PE, the 0.6 coefficient and 52 weeks per year.

Each good has its own micro-unit stock, backlog and previous delivery. The request equals the new obligation plus the larger of 2% of **opening** backlog and twice the previous delivery, capped at total owed. The outgoing quantity rounds to the nearest micro-unit. Prices above four times the opening reference defer that good. Incoming deliveries round down. The sum of actual support payments, recorded in micro-money, discharges the nominal support backlog. Support and recurring spending grant zero equipment credits.

One credit requires every component. Refit consumes stock and trained PE together. After a funding cut, physically delivered fractions can exceed the obligation of the remaining whole recruits. The ledger preserves this surplus so checkpoint validation can reconcile every good exactly. This creates a deployable replacement only if the depot has a trained PE and every good covers a full set. [Equipment ledger](../../src/game/recovery/equipment.ts)

## Checkpoints

The isolated checkpoint reader validates the existing game against its trusted opening fixture, then validates the optional recovery block inside strategic land. It checks rules pairing, country and division identities, immutable basis, cohort shape, pool limits, settlement cursor, AI counters, and personnel and equipment conservation. Opening depot plus net recruitment must equal depot plus training plus cumulative issuance. For each good, opening stock plus funded obligations plus delivered rounding surplus equals remaining stock plus outstanding obligations plus cumulative issues.

The ordinary SAVE-01 reader explicitly rejects a recovery fixture. Legacy, v1 and standalone v2 saves continue on their original path. This checkpoint covers the game state only. The jointly versioned game/economy save and production storage activation belong to ENGINE-B. [Checkpoint implementation](../../src/game/recovery/checkpoint.ts)

## Verification

Run the adapter fixtures independently with:

```sh
node --experimental-strip-types --test src/game/recovery.test.ts
```

| Case | Observed result |
|---|---|
| 187 proposed recruits, 50% funding | 93 remain in training, 94 return to the pool. W+1 labour reflects 93 when recruitment is on Hold. |
| Section 4.4 equipment example | 100 complete sets cost 2,600 at reference prices or 3,600 with doubled vehicle prices. A delivery of only 40 vehicles grants 40 sets, leaves 60 vehicles owed, and fills 61.53% of the next set at reference value. |
| Combat and refit | Serving members of an actual v2 engagement retain their committed strengths. A division receives zero in the settlement it withdraws and can receive 500 in the following recovery week. A separate 6,249 PE fixture reached 6,749 and then passed the engine's offensive eligibility check. |
| Deterministic replay | A 156-week synthetic run with variable funding and partial supply matched byte for byte after restoring week 52. Permuting receipts, line order or division identities preserved allocations. |
| AI shortages | A brief shortage caused no switch. Two sustained shortages produced two Hold periods and two resumptions. Separate checks cover the exact thresholds, delayed funding recovery and an exhausted pool. |
| Rejection | Invalid receipts, including a bad second country's request, left the original and provisional states untouched. Corrupt checkpoints and repeated settlement were rejected. |

The complete game/UI/geography run passed 262/262, including 19 adapter cases. Economy regression passed 218/218 and the separate long test passed its 100-, 1,000- and 10,000-week checks. Both TypeScript checks and both the ordinary and local WORLD-04 builds passed. The artifact audit found zero European package assets in the ordinary build and all eight allowlisted draft.3 assets in the review build. SAVE-01 passed in desktop Chromium with portrait and landscape mobile viewports. GAME-UX-01 passed all four layouts and restored defeat. These browser runs exercise the existing game.

All economic receipts in these adapter cases are simulated. The economy regression suite exercises the existing economy independently. [Executable fixtures](../../src/game/recovery.test.ts)

## ENGINE-B handoff

1. Bind frozen opening inputs to the approved scenario and session. The section 8.2 country view covers funding, prices, price index, population and military mix. The adapter additionally needs the week-one annual military budget and original national province-to-zone mapping with population in PE. Translate economy population in millions once. Confirm week-one buying prices and the session cursor convention against the final API.
2. Supply authoritative market access and wartime context to AI planning. Region controller and military land adjacency come from the game. The existing regional-presence predicate is the integration point for future maritime journeys.
3. In the existing atomic bridge, build effects before land settlement, use the provisional game in the land callback, then pass the final weekly summary to the post-settlement step before publishing either state. Map the country funded shares and optional `replacementReceipts` to the settled week. A country with procurement lines needs one receipt even when every line receives zero. Personnel-cost-only weeks need the country's funded share and no procurement receipt under section 4.5.
4. Verify the clearing engine echoes request quantities and caps, attributes physical deliveries and support payments, and records the personnel-cost split. Confirm support backlog valuation against actual transaction prices. The adapter never estimates deliveries from government fill. The merged baseline has no production implementation of the new API against which to compare these fields.
5. Exercise real shortages, reservation-price recovery, military spending, labour caps, money and bond audits, debt spikes, paired restore/rollback and the 61-zone/90-division physical benchmarks. Player-facing activation requires both rules IDs in a new match and integrated acceptance.
