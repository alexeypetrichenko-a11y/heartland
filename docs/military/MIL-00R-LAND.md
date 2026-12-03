# MIL-00R-LAND · Strategic land v2 review

This branch starts at accepted main `8a53f7638ed06920ad996ff0e885774ce5cb0792`. An explicit fixture can start a new match with `startStrategicLand(opening, STRATEGIC_LAND_V2)`. The ordinary picker starts legacy combat. The MIL-00-UX review picker requests its existing v1 default. Joint player-facing activation requires an accepted `mil00r-v1` recovery integration. [Approved decisions](MIL-00R-FINAL.md) · [Physical MIL-00-UX acceptance](MIL-00-UX.md#physical-acceptance-and-individual-disengagement)

## How a week settles

- A division of 6,250 PE or more may attack or reinforce if the usual recovery, location, ownership and engagement checks pass. Nominal strength is 25,000 PE even when a fixture starts with a weakened division. The read model supplies the five informational bands at 90%, 70%, 50% and 25%. A blocked participant can be both engaged and disorganised. The Military picker displays the engine's status and band.
- Each assault and reciprocal clash records a joining PE value for each member. Reinforcements contribute their actual PE before the round. Voluntary withdrawals leave before losses. A disorganised garrison with an uncontested friendly exit steps back before fighting. If its exit is blocked, it defends. The next active settlement checks a reopened exit before charging that garrison further losses.
- Both sides take bounded losses from the same pre-round snapshot. At or below 80% of a side's summed joining PE, or on an adverse progress breakthrough, the side attempts a collective retreat. Otherwise, each member at or below 70% of its own joining PE, or strictly below 6,250 PE, attempts withdrawal **in that settlement**. Collective retreat takes precedence when both thresholds apply. The actual surviving personnel leave. Losses can take a formation below the floor.
- A blocked individual stays committed. A failed individual exit alone does not start the side's suspension or surrender counters. The existing two consecutive structurally encircled qualifying weeks and three qualifying weeks of blocked collective retreat govern surrender and suspension. Prisoners and combat casualties have separate events. A suspended front charges zero ordinary losses. If a partial exit removes the collective reason for suspension, the operation closes at held positions and a further assault requires a new order.
- Fallbacks use friendly control and the scenario's military adjacency. The attacker prefers its eligible origin. Contested assault destinations are excluded. Both sides of a reciprocal field clash can return to their origins unless independently threatened. A participant whose individual withdrawal is blocked cannot occupy a vacated target, including alongside eligible occupiers. The geographic renderer has no role in these decisions.

### Departure and re-entry

A departure removes that division's reference and survivors from subsequent side totals. Every continuing member keeps its own reference. Removing, cancelling or replacing a draft never changes the ledger. An already committed member cannot join twice. A withdrawal in week W forbids offensive recommitment throughout W+1. A genuine later entry records the survivors actually returning. This permits rotation at the cost of a missed week and previously lost personnel. Only closing an engagement ends its progress and round history. Owner-authorized read models expose friendly membership, losses and withdrawal causes. Raw commitment ledgers and numeric progress stay inside the simulation and its save.

## Final owner verification · suspended engagements

On 2 December 2026 the owner approved ending a suspended engagement at held positions once neither remaining side meets a collective retreat condition. The owner accepted isolated v2 subject to this verification and deferred physical Safari testing to the combined MIL-00R milestone. The final PR head awaits ChatGPT review before the authorized squash merge.

At reviewed head `0905108`, removing the front produced a generic end-of-engagement line and discarded its rematch conditions. An automatic partial withdrawal could also leave the front suspended until the following week because the closure check used membership from before withdrawals. V2 now checks the surviving membership in the same settlement and records an explicit outcome for each participating country. A separate withdrawal still appears on the withdrawing player's report. An observer receives neither country's closure notice.

> **Suspended engagement ended at Amber Plain**
>
> Remaining formations hold their positions. No territory changed hands in this engagement. Combat will not resume automatically. Another attack requires a new order.

A second regression reaches suspension through play from week 1. In week 9 the Amber Plain front suspended. In week 10 the defender's withdrawal was still blocked while the separate fight at Silver Hills ended. In week 11 one defender withdrew to Silver Hills with 17,130 PE. The other held Amber Plain with 8,115 PE. Every formation's personnel and every province's controller matched the opening of week 11. The withdrawing defender became eligible again in week 13.

The closure notice carries no opposing units, strength, loss figures, numerical progress or link to a live engagement. A separate action elsewhere on the map can still change control or cause casualties and receives its own report.

| Verification | Observed result |
|---|---|
| Suspension in week 6, partial exit in week 7 | The remaining formations keep their locations and personnel. Both territories keep their controllers. The suspended settlement charges zero ordinary losses. Week 7 reserve orders against the suspended front are rejected. |
| Recovery and quiet weeks | The formation that withdrew in week 7 first becomes eligible in week 9. Closure preserves every other formation's existing eligibility week. Advancing without a fresh order leaves the front closed. |
| Rematch at the same front | A formation that held can attack in week 8 if an exit is open. A simultaneous threat to the only exit rejects the entire affected order. A later quiet week or a reopened route alone creates no engagement. A fresh valid order starts round one at actual surviving strength. |
| Repeated orders | Replacing or cancelling an attack preserves the positions, personnel and rematch conditions. Two consecutive partial rotations preserve the continuing member's commitment and round count. Both rotating divisions pay the full recovery interval. |
| Save and replay | European SAVE-01 checkpoints immediately before and after closure reproduce the same encoded settlement, visible report and renewed engagement. Invalid recipients, dates, origins, duplicate or missing rematch state and v1 use of v2 records are rejected. |

The v2 checkpoint stores the former sides, geographic front, suspension week and origins of the previously blocked sides. For an assault the restriction follows the attacking country and target. For a reciprocal clash it follows the border in either direction. A usable exit is an uncontested military fallback from a previously blocked origin for each blocked side. Ownership and threats are checked again for a fresh order. As with voluntary withdrawal, simultaneous declared threats count at settlement, including threats which subsequently fail to capture their target. A matching attack must actually join a new operation to consume the restriction. A change of controller that ends that matchup also retires it. These checks apply to that front only. [Approved interval and route rules](MIL-00-DESIGN.md#concurrent-fronts-and-determinism) · [Resolver regressions](../../src/game/strategicLandV2.test.ts) · [SAVE-01 replay](../../src/ui/strategicReplay.test.ts)

## Calibration

Both versions produced these exact outcomes with the same full-strength starting positions, including reversed formation identities and order submission. Losses are personnel equivalents.

| Attacking / defending divisions | Weeks | Attacker losses | Defender losses | Control |
|---|---:|---:|---:|---|
| 1 / 1 | 7 | 5,583 | 4,102 | Defender held |
| 1 / 2 | 4 | 5,480 | 2,372 | Defender held |
| 1 / 3 | 4 | 5,480 | 2,367 | Defender held |
| 2 / 2 | 7 | 11,166 | 8,204 | Defender held |
| 3 / 1 | 4 | 3,132 | 5,480 | Attacker captured |
| 3 / 2 | 6 | 9,351 | 11,078 | Attacker captured |

Three formations starting at 15,000 PE each captured a full defender's province in five weeks. At 10,000 PE each, they took seven weeks. In a separate fixture with staggered reserves on both sides, the first two participants on each side withdrew in their own 30% loss round while the engagement continued. The staggered fixture accounts for the defensive modifier to exercise individual withdrawals on both sides.

With repeated voluntary withdrawals and restarts, two attackers made eight assaults, withdrew voluntarily six times and retained 11,964 PE combined at weeks 52, 104 and 156. The defender held throughout. This illustrates the cost of rotation without replenishment. The separate synthetic stress fixture exercised 475 units and 16 concurrent fronts.

## Save and transaction evidence

The strategic envelope stays at SAVE-01 version 2. Its `strategicLand.rules` pins the resolver. A v2 front must have exactly the living participants' commitment keys. Each joining value must be an integer between the participant's current PE and 25,000. V2 validates the nominal baseline and permits the two new automatic withdrawal causes only on an owned division's retreat event. V1 rejects v2-only records. Validation runs during encoding and decoding, before persistent replacement. An existing match cannot be repinned through new-match initialization.

Three golden digests generated by running accepted main cover legacy, active-v1 and suspended-v1 checkpoints. Each digest includes the original serialized envelope, the next envelope after restoration and the player-visible weekly report. The v1 fixtures include pending collective orders. All three are byte-identical on this branch. Existing European SAVE-01 replay and report history tests also run.

V2 tests restore committed PE, pending order identity, history of the latest settlement and active and suspended fronts. In the full Europe fixture, a Polish attack on two German provinces makes one fallback unsafe. Both disorganised defenders use the other legal outlet with their survivors intact. An injected economy failure after land resolution leaves the prior combined session, draft and encoded save unchanged. [Replay coverage](../../src/ui/strategicReplay.test.ts) · [Historical save digests](../../src/game/saveFormat.test.ts)

## Economic integration handoff

The next integration should add the versioned recovery block alongside land state and use the existing `advanceGameWeek` / `advanceWeekTogether` atomic boundary. The separate economy contract specifies the following ownership and timing. [PR #49 economic specifications](https://github.com/alexeypetrichenko-a11y/heartland/pull/49) · [Approved B1 design](MIL-00R-DESIGN.md)

| Integration point | Future responsibility |
|---|---|
| National policy and cohorts | Persist Hold, Peacetime or Increased, finite recruitment pool, own controlled source provinces, intake weeks and 12-week cohorts in the recovery adapter. National Hold stops new intake. Funded cohorts still mature. R-37 applies the equipment-wait condition only to AI. |
| Trained reserve and refit | Track graduates separately from delivered equipment credits. Apply First, Normal or Hold per owned division. After land resolution, check current location, membership, recovery, surrender and mobility before allocating. Consume trained reserves and complete equipment credits together. Preserve nominal strength and active front references. |
| Receipts and funded share | At the end of week W, validate and apply W’s country/week/request receipt and funding correction in the atomic post-settlement step. Persist the settled ledger with lastReceiptWeek W. The receipt's deliveries become usable in W+1. Opening a week reads that ledger. [Section 8 contract](MIL-00R-ECONOMY-DESIGN.md#83-one-week-receipt-settlement-contract) |
| Physical delivery | Under E-17, track fixed-point delivered physical quantities and opening reference prices. The scarcest required good limits complete sets. The economy applies E-18's provisional four-times-reference reservation price to replacement equipment and reports actual payments. Support goods do not create PE credits. |
| Atomic settlement | Plan recruitment, labour effects, replacement procurement and personnel costs from the frozen snapshot and its settled ledger. Settle land, then eligible refits using already credited deliveries. Settle the economy, apply the new receipt, then commit land, recovery and economic state together. Reject and roll back invalid receipts or failed settlement in full. Preserve the player's budget setting. |

The economic adapter, funding cuts, recruitment, refit allocation and UI need joint integration tests, including delivery lag, Hold, idempotency, conservation and physical Safari performance before activation.

## Long-match measurements

Each run started France from the licensed Europe draft.3 fixture, settled 156 weeks with 61 zones and 90 divisions, then saved and restored the resulting game and economy. The desktop Node and unthrottled Linux Chromium runs executed sequentially. Chromium used a 375 × 667 viewport. Times below are milliseconds.

| Runtime and workload | Start | Median week | P95 week | Slowest week | Save and restore |
|---|---:|---:|---:|---:|---:|
| Acceptance limit | 1,000 | 250 | 500 | 1,000 | 1,000 |
| Node, calm | 76.0 | 47.5 | 70.8 | 181.0 | 189.2 |
| Node, heavy orders | 47.6 | 48.7 | 59.1 | 137.3 | 165.6 |
| Chromium, calm | 351.6 | 22.5 | 59.5 | 209.5 | 161.8 |
| Chromium, heavy orders | 228.8 | 22.5 | 75.4 | 259.0 | 105.2 |

Heavy orders produced 33 engagement weeks and at most two simultaneous fronts. Seven formations were disorganised and zero had surrendered at each of weeks 52, 104 and 156. Calm runs had zero at all three checkpoints. The calm and heavy saves were 2,545,258 and 2,545,333 bytes respectively. The earlier v1 heavy fixture produced seven engagement weeks, two peak fronts, and nine depleted formations under v1's different eligibility rule. The repeated-order fixture covers one country's deterministic choices. Human balance, funded replacement sustainability and v2 timing on physical iPhone remain open.

## Verification and reproduction

- 243 game, geography and UI tests and 218 economy tests passed. The separate 10,000-week economy conservation/replay test passed. App and economy typechecks, production and isolated review builds passed.
- The independent MIL-00 calibration script passed 72 identifier/order permutations and its safeguard checks. Draft.3 validation passed all 25 checks. The distribution audit found zero European package assets in the standard build and exactly eight approved draft.3 files in the local review build.
- SAVE-01 passed in Chromium portrait and landscape, including persistent storage, stale-tab protection and failed storage. During the earlier review of `0905108`, one run timed out waiting for the country picker in the blocked-storage case. The unchanged suite passed again against the frozen production build. GAME-UX-01 passed four viewports and its restored defeat report. Its previously documented intermittent Week 2 timeout did not occur.
- The v1 command browser test exercises individual and collective disengagement, map selection, overlay toggling, reinforcements, checkpoints and reports. Two runs during the earlier review counted different visible formations across an Orders toggle after a checkpoint restore (10 to 8 and 5 to 12). A frame trace reproduced the failure on the accepted v1 artifact (13 to 15). The camera began panning while Orders was still off. The pending-withdrawal test now fits France and waits for all 15 formations and a settled camera before comparing marker visibility. It keeps every existing assertion and timeout.
- The final command flow passed in portrait, landscape and desktop Chromium. All four GEO-01 browser suites passed on the isolated geography build, including touch gestures, viewport hit testing, six-country framing, the 90-marker fixture, and recovery after graphics-context or geometry-loading failures. These are development-browser results. The 13 physical iPhone passes recorded in MIL-00-UX apply to v1.

To run the tests and isolated v2 benchmark from the repository root with its supported Node version and installed dependencies:

```sh
npm test
npm --prefix economy-engine test
npm --prefix economy-engine run test:long
npm --prefix economy-engine run typecheck
npm run build
npm run build -- --mode mil00-ux-local
python3 scripts/economy/audit_world04_artifact.py
python3 docs/military/tools/mil00_calibrate.py
node scripts/economy/bench_mil00_node.ts --land-v2
npm run preview -- --mode mil00-ux-local --host 127.0.0.1 --port 4198
```

With the local preview running and a local Playwright Chromium installation, run the browser checks in a second terminal. The benchmark injects the explicit v2 fixture into a clean test page on loopback. The campaign picker still creates v1 review matches.

```sh
node scripts/economy/check_mil00_ux.cjs
node scripts/economy/check_mil00_ux.cjs --bench --land-v2
```
