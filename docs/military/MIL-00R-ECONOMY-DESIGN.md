# MIL-00R-ECONOMY-DESIGN · Physical delivery receipts and procurement safeguards

**Review only, 2026-12-01. No production code.** The owner has approved four refinements of the MIL-00R economy. This document specifies them, records the evidence and sets the implementation contract between the economy engine and the game-side recovery adapter.

| Decision | What is approved | Section |
|---|---|---|
| **E-17** | Replacement equipment is counted in **delivered physical quantities valued at match-start reference prices**, never in money | 2–4 |
| **E-18** | A provisional **maximum replacement-equipment purchase price of 4 × the match-start reference price**. It is a reservation price, not a market price cap | 5 |
| **R-37** | **AI recruitment adapts to equipment availability:** Recruitment: Hold while trained replacements waiting for equipment exceed the trained-reserve target | 6 |
| **ECO-REVIEW-01 scope** | Extended to military price formation and procurement (not implemented now) | 9 |

**Precedence.** [MIL-00R-FINAL.md](MIL-00R-FINAL.md) remains the authoritative decision matrix and now lists these decisions.

**Not reopened:**
- hybrid model C and its thresholds (25% minimum offensive strength, 20% collective retreat, 30% individual withdrawal, one recovery week);
- B1 recruitment and replenishment;
- E-14 model B and R-19;
- national Hold and division refit priorities;
- the provisional 0.6 recurring cost;
- joint activation of `strategic-land-v2` and `mil00r-v1` for new matches only.

Legacy and `strategic-land-v1` saves stay unchanged.

**Evidence** (all on the unchanged economy engine and the immutable draft.3 save):
- [MIL-00R-DELIVERY-ECONOMY.md](MIL-00R-DELIVERY-ECONOMY.md) and [EQUIPMENT.md](MIL-00R-data/EQUIPMENT.md): the three delivery models;
- [AI-RECRUITMENT.md](MIL-00R-data/AI-RECRUITMENT.md): R-37 with the E-17 and E-18 accounting.

## 1. Plain-language summary

- **A replacement soldier needs real equipment.** The game counts the pieces of equipment that actually arrived (rifles, munitions, vehicles), not the money spent on them. If prices double, the country pays twice as much, but it does not get more replacements for the same equipment.
- **Some equipment is required for a complete set.** A land replacement needs small arms, munitions and military vehicles. A surplus of munitions cannot make up for missing vehicles. Aircraft and naval goods are still bought and paid for as part of the replacement cost, but a shortage of them does not stop land replacements.
- **The state will not pay any price.** Replacement equipment is not bought in a week when its price is more than four times its price at the start of the match. The order stays open and is bought automatically once the price falls back. Producers may still sell to anyone else at any price.
- **The AI stops recruiting soldiers it cannot equip.** It resumes when equipment arrives again. Human players decide for themselves.

## 2. Seven measures that must stay separate (E-17)

| Measure | What it is | Unit | Kept by | Used for |
|---|---|---|---|---|
| **Ordered physical quantity** | Equipment goods requested this week: every owed quantity whose price is acceptable | Goods units per good | Adapter computes; economy receives | The purchase attempt |
| **Funded obligation** | Equipment owed for recruits whose training was funded. It grows with each funded cohort, falls with deliveries, and its unfunded part is cancelled | Goods units per good | Adapter (save) | What remains to be bought (R-19) |
| **Delivered physical quantity** | Goods actually received for replacements this week | Goods units per good | Economy reports; adapter records | Credits |
| **Reference-price value of deliveries** | Delivered quantity × match-start reference price | Money at match-start prices | Adapter | Reports and progress displays only. **Never cash, never credits** |
| **Actual monetary expenditure** | What the treasury paid: delivered quantity × the transaction price of the market where it was bought | Money | Economy (ledger and audits) | Budget, deficit, debt, GDP |
| **Undelivered quantity** | Funded obligation not yet delivered | Goods units per good | Adapter (save) | Re-ordered every week; displayed as "on order" |
| **Available replacement credits** | Complete equipment sets delivered and not yet issued, limited by the scarcest required good | Whole sets, one per PE | Adapter (save) | The limit on replacements sent to divisions |

**Funding, payment and delivery are three different things:**
- **Accepted funding:** the treasury can pay the share of planned spending it reports as funded. That share applies to everything ordered that week, including the replacement lines. Nothing is spent yet.
- **Actual payment:** happens only on delivery, at the transaction price. Undelivered or rejected goods cost nothing, and the unspent money stays in the treasury.
- **Physical delivery:** the only thing that creates credits.

A funded order that is not delivered, or a payment at a higher price, never changes the number of credits.

## 3. The replacement basket and the 57% figure

**Derivation.** The approved one-time cost (R-7: one year of the week-1 military budget per PE, × 1.5 under Increased) is bought as the engine's existing military goods mix. In the draft.3 economy configuration (`militaryShare` per good) that mix is:

| Part | Goods (share of the mix) | Share |
|---|---|---:|
| Required land equipment | Military vehicles 15, munitions 12, small arms 6 | 33% |
| Other military equipment | Military aircraft 14, naval vessels 10 | 24% |
| Civilian support goods | Fuels 13, general services 10, processed food 6, civilian vehicles 6, electronic components 4, tech services 4 | 43% |

**The equipment study's 57% is the sum of the first two rows:** every good whose sector is `military_industry`. It is a property of the economy configuration, not a gameplay parameter.

**Recommended treatment for implementation:**
1. **No stored percentage.**
   - The shares come from the economy configuration of the match, read once at match creation.
   - The resulting set quantities and reference prices are stored in the save. A later configuration change therefore never alters a running match.
2. **Equipment (all `military_industry` goods, 57% in draft.3):**
   - ordered as physical quantities, one set per recruit, sized at match-start prices;
   - bought only at or below the reservation price (E-18);
   - owed in quantities (R-19) and paid at the transaction price.
3. **Required goods (versioned rules data: `small_arms`, `munitions`, `military_vehicles`; 33%).**
   - Only these decide how many complete sets exist.
   - Aircraft and naval goods are delivered, paid and consumed with the replacement, but they do not hold back land replacements.
   - **Why:** land divisions do not use ships. If all five goods were required, a shortage of naval vessels alone would stop land replacements.
4. **Support goods (the remaining 43%):** a value order at last week's prices, as approved (R-7 indexing, R-19 value backlog), with no reservation price and no effect on credits.
5. **The Increased premium** (× 1.5) falls on the support part. Each recruit needs exactly one equipment set at any recruitment level.

**Evidence for this treatment:**
- **Required goods.** In the prolonged shortage, requiring the land goods instead of all five gave almost the same result (army at 28.9% against 29.1% of nominal at week 156). Every military good was short together in that run. AI-RECRUITMENT.md has the table.
- **Aircraft and naval goods.** An earlier variant of this study bought them through the uncapped value order instead of under the reservation price. In the prolonged shortage it raised France's public debt by 5.4 points of GDP by week 156, instead of 1.8. That variant was discarded during development, and the committed study uses the recommended treatment. The 5.4-point figure is a development observation, not part of the committed outputs.

## 4. E-17 accounting rules

### 4.1 National ledger (no division-level inventory)

Each country with recovery rules keeps one ledger in the adapter's versioned recovery state:
- **for every equipment good:**
  - `setQty`: goods units per PE, fixed at match creation;
  - `referencePrice`: the match-start country buying price;
  - `owed`: funded obligation not yet delivered;
- **for every required good only:** `stock`, delivered but not yet issued;
- **one support value backlog;**
- **the reservation coefficient** from the rules.

Credits are never stored separately. They are always recomputed from `stock`, so they cannot drift.

### 4.2 Weekly rules

1. **New funded cohort of n PE:** `owed[g] += n × setQty[g]` for every equipment good.
2. **Order** every `owed[g]` whose price is acceptable (E-18), plus the support value and its backlog.
3. **Receipt of delivered quantities `q[g]`:**
   - `owed[g] -= q[g]` for every equipment good;
   - `stock[g] += q[g]` for required goods only.
4. **Credits:** `A = min over required g of floor(stock[g] / setQty[g])`. The scarcest required good decides. One good never substitutes for another, and money never converts into credits.
5. **Issue:** replacements sent to divisions this week number at most the smallest of:
   - the trained depot;
   - `A`;
   - each division's shortfall;
   - 2,500 PE per division, respecting First / Normal / Hold.

   Issuing k replacements does `stock[g] -= k × setQty[g]` for every required good, and the depot falls by k.
6. **Funding correction** (approved one-week correction):
   - When last week's spending was only partly funded, last week's cohort keeps `floor(n × funded share)` recruits.
   - For each cut recruit, `owed[g] -= setQty[g]`, never below zero.
   - Deliveries already received stay in stock. Older obligations are never cancelled.
7. **Opening depot:** at match creation, `stock[g] = openingDepot × setQty[g]` for required goods. This is an opening credit, with no order and no payment.

**Partial delivery across categories** is simply a stock that is complete in some goods and not in others. Example 3 below shows it.
- **Waiting:** the interface shows `waiting = max(0, depot − A)`.
- **Progress of the next set:** `Σ referencePrice[g] × min(stock[g] − A × setQty[g], setQty[g]) ÷ Σ referencePrice[g] × setQty[g]`, over required goods. Each good counts only up to what one set needs, so a surplus never inflates it.
- **The limiting good** is the one that sets A.

### 4.3 Fixed-point arithmetic and rounding

- **Quantities:** integer micro-units, 1/1,000,000 of an engine goods unit.
- **Rounding:** the adapter converts every quantity it receives from the economy by rounding down, and every quantity it sends by rounding to the nearest micro-unit.
- **Credits** are whole PE (rounded down). Reference values are integer micro-money.
- **Order of operations:** fixed and independent of country or division identifiers, so replays are exact.
- **Inside the economy:** quantities and prices stay as today (deterministic double-precision arithmetic). The fixed-point boundary is the receipt.

### 4.4 Worked examples (illustrative numbers, not engine values)

| Set for 1 PE | Small arms | Munitions | Military vehicles | Aircraft | Naval |
|---|---:|---:|---:|---:|---:|
| `setQty` (units) | 2 | 5 | 1 | 0.5 | 0.2 |
| `referencePrice` | 3 | 2 | 10 | 20 | 30 |
| Required? | yes | yes | yes | no | no |

The required goods of one set are worth 26 at reference prices; the whole equipment set is worth 42.

1. **Normal delivery.**
   - A funded cohort of 100 PE adds `owed` = 200 / 500 / 100 / 50 / 20.
   - Everything arrives at reference prices: credits = min(200/2, 500/5, 100/1) = **100**.
   - Paid **4,200**; reference value 4,200.
2. **Higher prices.** As example 1, but military vehicles cost 20.
   - Paid **5,200**; reference value still 4,200.
   - Credits still **100**. The higher price created no extra replacements.
3. **Partial delivery across categories.**
   - Small arms and munitions arrive in full, but only 40 vehicles. Credits = min(100, 100, 40) = **40**; paid 3,600; 60 vehicles stay owed.
   - After issuing 40 replacements, stock is 120 / 300 / 0. The depot still holds 60 trained men, now shown as waiting for equipment.
   - Credits are 0, and the next set is 62% ready (6 + 10 + 0 of 26), limited by military vehicles.
4. **Reservation price.** The maximum vehicle price is 4 × 10 = 40.
   - **Week A:** the vehicle price is 44. The line is not bought: no payment, no credit, and the 60 vehicles stay owed.
   - **Week B:** the price is 38. The vehicles are bought automatically. Paid 2,280, reference value 600, credits **60**.
5. **Funding shortfall.**
   - A new cohort of 100 PE meets a funded share of 0.8. The next settlement keeps 80 recruits and cuts 20.
   - Its obligation becomes 80 sets: 160 / 400 / 80 / 40 / 16.
   - Obligations of earlier cohorts that went unbought because of the shortfall stay owed.
6. **National Hold.** No cohort is added, so no obligation is added. Owed goods are still bought when their price is acceptable, stock and credits still rise with deliveries, refits continue, and nothing is cancelled.

### 4.5 Receipt schema (economy → adapter)

One receipt per country with replacement lines, in the economy's weekly report. It is final when the week settles. The adapter applies it at the next settlement, as [MIL-00R-DELIVERY.md](MIL-00R-DELIVERY.md) requires; it never uses speculative deliveries.

```ts
interface ReplacementReceipt {
  countryId: CountryId;
  week: number;                    // economy week in which the order was placed and settled
  requestId: string;               // echoed from the effect; one per country and week
  fundedShare: number;             // share of planned spending paid this week (0..1)
  lines: Array<{
    goodId: GoodId;
    ordered: number;               // quantity requested (before funding)
    funded: number;                // ordered x fundedShare: quantity the treasury could pay for
    rejected: number;              // not bought because the market price exceeded maxUnitPrice (E-18)
    delivered: number;             // received; <= funded - rejected
    paid: number;                  // money actually paid: sum over markets of delivered x clearing price
    maxUnitPrice: number | null;   // echoed; null for support goods
  }>;
  personnelCost: { planned: number; paid: number; pay: number; goods: number } | null;  // see 8.1
}
```

**Identities the economy guarantees:**
- `delivered ≤ funded − rejected`;
- `paid` is included in the country's military spending, total spending and audits once;
- `paid = 0` when `delivered = 0`;
- `rejected > 0` only for lines with a `maxUnitPrice`;
- every number is finite and non-negative.

The adapter rejects an inconsistent receipt and the whole week rolls back.

A receipt for example 3 would contain, for military vehicles: `ordered 100, funded 100, rejected 0, delivered 40, paid 400, maxUnitPrice 40`.

## 5. E-18 reservation price

- **Definition:** `maxUnitPrice[g] = reservationCoefficient × referencePrice[g]` for every equipment good.
  - The coefficient is **4** (provisional), stored in the versioned `mil00r-v1` rules as basis points (40,000).
  - Reference prices are the match-start country buying prices, stored in the save.
- **Scope:** only replacement-equipment lines. Not:
  - the regular military budget's goods;
  - administration or infrastructure purchases;
  - support goods;
  - any private transaction.
- **Where it acts (economy):**
  1. **Pre-filter (adapter):** a line is not ordered when last week's country buying price exceeds its maximum. Hopeless orders then do not distort demand.
  2. **Clearing (economy):** in each market where the week's clearing price exceeds the line's maximum, the replacement share of the government's purchase is not taken. Those goods remain with the sellers, nothing is paid, and the quantity is reported as `rejected`.
- **Producers stay free.** They may sell at any price to other buyers. The rule only means that the replacement buyer walks away.
- **Obligations are never cancelled by price.** A rejected line stays owed and is offered again every week. Purchases resume automatically when the price is acceptable, oldest obligations first (they are one fungible quantity per good).
- **No payment and no credit** for anything rejected. A rejection is not a funding shortfall and does not cut a cohort.

**Interactions:**
- **General inflation.** The maximum is fixed in nominal terms, as approved, so general inflation slowly narrows the margin.
  - In the peacetime baseline the GDP deflator rose about 3.9% between weeks 52 and 156 (inflation 0.7–1% a year).
  - The highest annual inflation in any study run was 6.1% (France after a lifted worldwide dual-use embargo). At that rate prices would need about 23 years to quadruple.
  - A three-year match therefore stays far from the limit. If much longer matches or hyperinflation become possible, a later rules version could index the maximum to the GDP deflator. That would be a new rules version, with no save conversion.
- **Prolonged shortages.** The safeguard turns a price spiral into an open order.
  - **Without it:** military prices reached 136 times their peacetime level, replacements cost 22.7% of a year's GDP and public debt rose 52 points (EQUIPMENT.md).
  - **With it:** 7 times, 1.6% and 1.8 points.
  - **Weekly on-off buying is expected.** When the state steps back, demand and prices fall, so it buys again. In the prolonged shortage, at least one good was above its maximum in 123 of 144 war weeks.
- **Recovery.** When supply returns, prices fall below the maximum and owed quantities are bought at market prices. In the "shortage, then recovery" case everything owed was delivered in the week supply returned (week 65).
- **Hold.** No new obligations. Existing ones keep being bought under the same rule.
- **Not a market redesign.** Why prices spiral at all is a question for ECO-REVIEW-01 (section 9). The safeguard stays separate from any permanent engine change.

## 6. R-37 AI recruitment policy

**Rule** (AI only; human players may keep recruiting):
- **Measures:**
  - `waiting` = trained replacements in the depot without a complete set = `max(0, depot − credits)`;
  - `target` = the depot target of the level the AI would otherwise choose under MIL-00R-DESIGN section 4.4 (Peacetime 2%, Increased 7% of the establishment; France under Increased: 26,250 PE).
- **Enter Recruitment: Hold** when `waiting > target`.
- **Resume** the underlying level when both hold:
  - `waiting ≤ 50% of target`;
  - the AI has been on Hold for at least 4 weeks.
- **Funding.** The approved R-17 rule (Hold while spending is not fully funded) uses the same safeguard: it resumes only after 4 consecutive fully funded weeks.
- **Why it cannot flip weekly:**
  - the gap between the two thresholds (half the target, 13,125 PE for France);
  - the minimum spell;
  - `waiting` only falls when equipment arrives.
- **What the AI's Hold preserves:** exactly what national Hold preserves:
  - training cohorts;
  - trained reserves;
  - credits and owed equipment;
  - recurring personnel costs and the standing military budget;
  - the remaining recruitable pool (no refill, no reset).
- **Parameters:** 100% and 50% of the target, and 4 weeks. All are provisional and belong in the versioned `mil00r-v1` AI rules.

**Tests** (AI-RECRUITMENT.md; France, three divisions engaged from week 13, underlying Increased, E-17 and E-18 accounting). Every AI Hold week was checked against the preservation list, and the study fails otherwise. All 176 Hold weeks passed. Audits are clean, and a repeat run is identical.

| Case | AI behaviour | AI against a human who keeps recruiting (week 156) |
|---|---|---|
| No shortage | Never holds | Identical |
| Temporary shortage (24 weeks) | Never holds: waiting stays below the depot target | Identical |
| Prolonged shortage | One switch (week 55), Hold to the end | 78,750 recruits instead of 270,000; cost 0.75% instead of 1.59% of a year's GDP; debt +0.83 instead of +1.79 points; army **31%** against 28.9% |
| Shortage, then recovery (week 65) | Hold weeks 55–66, then resumes | Army **68.5%** against 75%; cost 1.92% against 2.09% |
| Funding shortfall (R-17) | Hold weeks 56–82 for funding | Army **60.6%** against 73%; debt about equal (−1.70 against −1.61 points) |
| Exhausted pool (5% of the P0 pool) | Pool used up in week 48, before any Hold; Hold weeks 55–66 change nothing | Identical; the pool never refilled |
| Two 48-week shortages | Hold weeks 55–62 and 120–134; four switches, shortest spell 8 weeks | Army **63%** against 74.8%; cost 1.83% against 2.17% |

**Reading:**
- **Under a lasting shortage the rule does what was asked.** It stops training men who cannot be equipped, saves money and workers, and leaves the army no weaker.
- **When supply returns, the AI pays a price.** Training takes 12 weeks, so every week of intake skipped during Hold is missing when the equipment arrives. A country already recruiting at its weekly limit never makes it up (France ends 6–12 points weaker).
- **This is the trade-off of any rule that cannot see the future.** The thresholds should be tuned in integrated playtests.
- **Funding.** R-17's existing Hold-on-underfunding cost more army strength than it saved money, because the approved cohort cut already handles underfunding. This is recorded as an observation for integrated playtesting; R-17 is not reopened.

## 7. Undelivered obligations when prices change

- **Obligations are quantities.** A price change never changes what is owed, its reference value, or the credits it will create.
- **Payment happens at the delivery week's transaction price,** never above the reservation price. Inflation raises the cash cost of the remaining obligation; it does not change the obligation.
- **Support goods keep the approved value backlog (R-19).** Their nominal value is fixed when ordered, so a later price rise buys fewer support goods for the same money; this does not affect credits.
- **What the interface should show,** per country:
  - **on order:** owed quantities at reference prices;
  - **waiting for equipment** and **the limiting good**;
  - **paid this week** at actual prices.

## 8. Implementation contract

### 8.1 Responsibilities

| Component | Owner | Does | Never does |
|---|---|---|---|
| **Economy engine** (MIL-00R-ECONOMY) | Claude | <ul><li>Accepts the two additive effects below; buys replacement lines pro rata with other government purchases in each market.</li><li>Applies the funded share and the reservation price at clearing.</li><li>Pays at the transaction price.</li><li>Records replacement and personnel spending as military spending.</li><li>Produces the receipt and the read-only view.</li><li>Keeps the money and bond audits.</li></ul> | <ul><li>Store recruits, cohorts, credits or obligations.</li><li>Change the player's military budget share.</li><li>Change the economy save format.</li></ul> |
| **Recovery adapter** (`mil00r-v1`) | Codex | <ul><li>Training pipeline, depot and pool; the funding cut.</li><li>The E-17 ledger (owed, stock, support backlog, set quantities, reference prices) in the versioned recovery state.</li><li>Building the effects; consuming receipts once; credits and their consumption.</li><li>Refit allocation; the R-37 and R-17 AI policy; save validation and replay.</li></ul> | <ul><li>Compute prices or payments.</li><li>Infer deliveries from aggregate government fill.</li></ul> |
| **`strategic-land-v2`** | Codex | Combat; eligibility; how refits apply to divisions | Charge money or touch labour |
| **Military interface** | Codex | Recruitment setting; waiting, on order and the limiting good; refit priority | Store game state outside the engine |

### 8.2 Economy API (additive, `economy-engine/src/types.ts`)

```ts
// New ExternalEffect members
| { type: 'replacement-procurement'; countryId: CountryId; requestId: string;
    lines: Array<{ goodId: GoodId; quantity: number; maxUnitPrice: number | null }> }
| { type: 'military-personnel-cost'; countryId: CountryId; value: number }   // recurring cost above funded strength

// Read-only view (no state change)
getMilitaryResources(session, countryId): {
  week: number;
  fundedShareLastWeek: number;
  priceIndex: number;                                  // GDP deflator relative to week 1
  buyPrices: Record<GoodId, number>;                   // country buying prices of the last settled week
  militaryMix: Array<{ goodId: GoodId; share: number; sector: string }>;
  population: number; labourForce: number;
}
```

**`replacement-procurement`:**
- **Spending:** planned spending on top of the player's military budget (R-10), subject to the week's funded share.
- **Allocation:** spread over the country's markets as today's military procurement.
- **Priority:** served with other government purchases. The existing procurement-priority command applies to the whole government, as today.
- **Accounting:** what is paid counts as military spending.
- **Not applied** to any other government or private purchase.

**`military-personnel-cost`:**
- **Purpose:** the recurring cost of personnel above funded strength (R-9, coefficient 0.6).
- **Split:** spent like the military budget: 35% pay to households and 65% the military goods mix.
- **Funding:** subject to the funded share.
- **The player's budget setting is left untouched;** the cost is added on top of it.

### 8.3 Weekly sequence

1. **Freeze:** the adapter reads the frozen game state and the previous week's settled economy report, including its receipts.
2. **`planRecovery`:**
   - applies last week's receipt once (ledger update, rejects inconsistencies);
   - applies the funding cut;
   - decides the AI level (R-37 and R-17);
   - plans intake;
   - builds the `replacement-procurement` and `military-personnel-cost` effects and province mobilisation.
3. **Pass the effects:** `advanceWeekTogether({ effects })` passes them through the existing atomic game-and-economy transaction.
4. **Inside the game week:**
   - land resolution;
   - `applyRecovery` issues replacements limited by credits **from receipts already applied**;
   - report events.
5. **Economy settlement** produces this week's receipt.
6. **Commit:** both commit, or neither does.

**Timing difference.** Production applies a week's deliveries one settlement later than the study, which credits them in the same week. This adds one week to every delivery-to-deployment delay. Tests should expect it.

### 8.4 Determinism, saves and versioning

- **Effects** are sorted by country and good identifier before they reach the economy.
- **Receipts** are consumed exactly once. The ledger stores the last applied `requestId` per country, and a duplicate or out-of-order receipt is rejected.
- **The recovery state** (Codex) adds:
  - `equipment: { setQty, referencePrice, owed, stock, supportBacklog, lastRequestId }` per country, in fixed-point integers;
  - the AI state per country: on Hold, the weeks on Hold, and the consecutive fully funded weeks.

  Validation rejects an unsupported version without overwriting the existing save.
- **Versioned rules data** (`mil00r-v1`):
  - the list of required goods;
  - the equipment sector;
  - the reservation coefficient;
  - the AI thresholds and minimum weeks;
  - the training, refit and cost parameters already approved.
- **Unchanged:** the economy save format, legacy saves and `strategic-land-v1` saves.

### 8.5 Tests

**Economy side (MIL-00R-ECONOMY, Claude):**
- An effect with no lines changes nothing (byte-identical state).
- Pro-rata delivery with competing government purchases, and with procurement priority.
- **Funded share:**
  - applied once;
  - `paid` equals delivered × clearing price per market;
  - spending appears once in military spending and the audits.
- **Reservation price:**
  - a line above its maximum is not taken;
  - the sellers keep the goods and nothing is paid;
  - lines without a maximum and ordinary purchases are unaffected.
- **Personnel cost:** split into pay and goods, funded share applied, the player's share unchanged.
- Receipt identities; determinism under permutations of countries and lines; a save and restore round trip.
- The 156-week benchmarks with 61 zones and 90 divisions still within the five thresholds.

**Adapter side (Codex):**
- Every worked example in 4.4, in fixed point.
- No substitution between goods; the opening credit.
- **Funding cut:** cancels only the cut recruits' obligation, and never deliveries.
- **Receipts:** a duplicate or late receipt is rejected; a receipt arriving after a Hold switch is still applied.
- Credits consumed together with the depot.
- **The national Hold and R-37 preservation list,** including:
  - temporary, prolonged and repeated shortages;
  - recovery;
  - funding shortfalls;
  - an exhausted pool;
  - no weekly switching.
- Human players are never switched to Hold.
- Saves and rollback; legacy and v1 replay unchanged.

**Integration:**
- **The study as oracle:** France with three divisions engaged and the AI-RECRUITMENT.md cases within rounding and the one-week receipt lag.
- Money and bond audits every week.
- Physical iPhone acceptance before activation.

### 8.6 Sequence

- **MIL-00R-ECONOMY** (economy effects, receipts, view and tests) can be built and reviewed alongside Codex's `strategic-land-v2` and adapter work, because the contract above is the only shared surface.
- **Integration and activation** follow approval of both.
- **MIL-00-UX** (PR #47) is independent.

## 9. ECO-REVIEW-01: approved scope extension (not implemented now)

The independent economic review already covers input substitution, sanction severity and the France–Poland divergence. It now also covers:
- **Military goods price formation, supply and demand elasticity,** and how inelastic government procurement demand meets them. This includes the mechanism behind the observed 136-fold military price rise.
- **Industrial capacity adjustment and persistent equipment shortages.** This includes the unexplained model C result: France's military-industry output fell to zero by week 104–156 while capacity grew, against about −55% under A and B. Real GDP followed, at −0.88% against −0.41% (EQUIPMENT.md, moderate shortage).
- **Extreme military price inflation, and the interaction between sanctions and procurement.**
- **Supply-chain adaptation and input substitution.**

**Kept separate.** The E-18 reservation price stays an adapter safeguard; any permanent change to price formation is a decision for that review.

## 10. Remaining technical assumptions and limitations

- **Study, not game.** The evidence uses the study adapter and the engine-arithmetic combat fixture (one front per division), not the game or full-map combat.
- **Same-week credits.** The study credits deliveries in the week they arrive; production adds one week (8.3).
- **Pro-rata attribution.** The study takes the government's aggregate fill as the replacement delivery. Production needs the attributable receipt in 4.5; only then is pro-rata delivery against competing government purchases exact.
- **Reservation check.** The study checks it against last week's price only. Production also checks the clearing price (section 5).
- **Provisional values:**
  - the required-goods list, the coefficient 4 and the AI thresholds;
  - the 57% and 33% shares, which are derived values, not tuned ones.
- **Single economy, single scenario.** All evidence uses France and the draft.3 economy, except a small country in EQUIPMENT.md.
- **Untraced results:**
  - the model C GDP result (section 9);
  - the 5.4-point debt rise of the discarded variant (section 3);
  - the cost of R-17's funding Hold (section 6).
- **Nothing measured on an iPhone.**

## 11. Reproduce

```bash
node --experimental-strip-types docs/military/tools/mileco_scenarios.ts --study ai --jobs 4 --out docs/military/MIL-00R-data/ai-recruitment.json --md docs/military/MIL-00R-data/AI-RECRUITMENT.md
```

```bash
node --experimental-strip-types docs/military/tools/mileco_scenarios.ts --study equipment --jobs 4 --out docs/military/MIL-00R-data/equipment.json --md docs/military/MIL-00R-data/EQUIPMENT.md
```

Each takes about a minute with four jobs. Each fails on an audit error, a non-repeatable run, or a failed Hold or pool check. The earlier studies (`revision2`, `readiness`, `review` and `mil00r_readiness_study.ts`) reproduce their committed outputs byte for byte.
