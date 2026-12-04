# MIL-00R-ECONOMY-DESIGN · Physical delivery receipts and procurement safeguards

**Review only; synchronised with main `26b0142` (MIL-00R-LAND) on 2026-12-02. No production code.**

**Owner decisions, 2026-12-02:**
- **Approved:**
  - the AI hysteresis thresholds (section 6);
  - the atomic post-settlement receipt contract, with equipment available from the following week (section 8.3);
  - architecture C, and one standard combined-arms establishment for every land division, with no specialised types and no detailed equipment model in MIL-00R ([MIL-00R-EQUIPMENT-TAXONOMY.md](MIL-00R-EQUIPMENT-TAXONOMY.md)).
- **Approved initial calibration after review of section 13 (recorded 2026-12-03):** the **57% land equipment / 43% civilian support** basket: small arms 10.36%, munitions 20.73%, military vehicles 25.91%, civilian support 43% (section 3.5).
- **Not approved:** the "Land 33%" basket (section 3.4).
- **Approved provisional safeguard:** paced replacement orders (section 13). They remedy the debt spikes, which come from ordering the whole equipment backlog at once.

Final design approval and conditional squash merge authorization received; production changes and activation remain separate assignments.

**The owner has approved four refinements of the MIL-00R economy.** This document:
- specifies them;
- records the evidence;
- sets the implementation contract between the economy engine and the game-side recovery adapter.

**Final review** (section 12) answers five questions:
- the 57% figure;
- the three land goods;
- aircraft and naval goods;
- the AI hysteresis;
- the one-week receipt contract.

Section 13 records the verification of the now-approved procurement basket and pacing.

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
- [AI-RECRUITMENT.md](MIL-00R-data/AI-RECRUITMENT.md): R-37 with the E-17 and E-18 accounting;
- [BASKET-REVIEW.md](MIL-00R-data/BASKET-REVIEW.md): procurement baskets, and the AI rule with and without hysteresis.

## 1. Plain-language summary

- **A replacement soldier needs real equipment.** The game counts the pieces of equipment that actually arrived (rifles, munitions, vehicles), not the money spent on them. If prices double, the country pays twice as much, but it does not get more replacements for the same equipment.
- **A complete set needs every kind of land equipment.** A land replacement needs small arms, munitions and military vehicles, and a surplus of munitions cannot make up for missing vehicles.
- **Recommended, not yet decided:** land replacements stop buying aircraft and naval goods, which no formation in the game uses. Their part of the replacement cost goes to support goods such as fuel, food and services (section 3).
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

**Status.** The basket composition is **not an approved gameplay parameter**. This section gives the derivation and a recommendation for the owner's decision. The original proposal of this PR is kept below as an alternative, with the evidence for each option.

### 3.1 Where 57% comes from

**The 57% is not data, and not a MIL-00R choice.** The approved one-time cost (R-7: one year of the week-1 military budget per PE, × 1.5 under Increased) is bought as the economy engine's existing **military goods mix**. That mix is a default of the engine's goods configuration: each good's `militaryShare` in `economy-engine/src/config/defaults.ts`. The engine also has a general rule: military spending is 35% pay to households and 65% goods (`militaryPayShare`; decision B11 in `economy-engine/DECISIONS_REQUIRING_APPROVAL.md`). The engine documents no external data source for the per-good shares; they are calibration defaults.

In the draft.3 configuration the goods are:

| Part | Goods (share of the mix) | Share of the goods | Share of the whole military budget |
|---|---|---:|---:|
| Land equipment | Military vehicles 15, munitions 12, small arms 6 | 33% | 21% |
| Air and naval equipment | Military aircraft 14, naval vessels 10 | 24% | 16% |
| Civilian goods | Fuels 13, general services 10, processed food 6, civilian vehicles 6, electronic components 4, tech services 4 | 43% | 28% |
| Pay to households | — | — | 35% |

- **57%** is the first two rows: every good whose sector is `military_industry`, which the engine calls its five "predefined equipment classes" (R65). It describes the whole defence goods budget of an average country, army, air force and navy together.
- **Treatment for implementation:** derive the shares from the match's economy configuration once, at match creation, and store the resulting set quantities and reference prices in the save. No percentage is stored or tuned, and a later configuration change never alters a running match.

### 3.2 Why only the three land categories decide complete sets

- **The game's only formations are land divisions.** A division that loses personnel loses rifles, munitions and vehicles. It does not lose aircraft or ships.
- **E-17 forbids substitution,** so a complete set needs every required good. If aircraft and naval goods were required, a shortage of naval vessels alone would stop land replacements, which has no military meaning.
- **When every military good is short at once,** the choice hardly matters: in the prolonged shortage the army ended at 28.9% with three required goods and 29.1% with five ([AI-RECRUITMENT.md](MIL-00R-data/AI-RECRUITMENT.md)). The structural reason above decides it.

### 3.3 Should aircraft and naval goods be bought for land replacements?

**Economically, no.** Before aircraft and naval formations exist, nothing in the game uses them.
- **What buying them does:** it becomes spending that props up the aircraft and naval industries for no military effect. It creates obligations that never matter for replacements. Under a shortage it is exactly where the price spiral appears; an earlier variant that bought them without the reservation price raised debt by 5.4 points instead of 1.8.
- **Their only justification is as part of the approved cost** (R-7), which used the whole defence mix as a proxy. Civilian support goods can carry that cost without buying equipment no formation uses.

**What to do with their 24% share** decides how fragile replacements become. The approved total cost is kept in every option ([BASKET-REVIEW.md](MIL-00R-data/BASKET-REVIEW.md), France, a human recruiting at Increased, three divisions engaged):

| Basket | Land equipment per replacement (share of the cost) | Army at week 156: no shortage / moderate / prolonged / recovery | Moderate shortage: debt; real GDP | Notes |
|---|---:|---|---|---|
| **Land 33% (recommended)**: land goods at their own share; the 24% moves to civilian support goods | 33% | 75.1% / 72% / 28.9% / 75% | +2.68 points; −0.57% | No aircraft or naval purchases. Every bought equipment good is required |
| Proposed (this PR as first opened): all five bought, three required | 33% | 75.1% / 73.2% / 28.9% / 75% | +2.06; −0.37% | Buys aircraft and naval goods that no formation uses |
| Land re-weighted: aircraft and naval removed, whole mix re-weighted | 43% | 75.1% / 50.7% / 27.9% / 75% | +2.26; −0.70% | 31% more land equipment per replacement |
| Land 57%: the 24% added to land goods | 57% | 75.1% / 46.2% / 26.8% / 75% | +7.36; −0.60% | 73% more land equipment per replacement; an unexplained debt rise |

**Reading:**
- **Without a shortage, the basket changes nothing military.**
- **The land equipment needed per replacement is what matters under a shortage,** not whether aircraft and naval goods are bought. Raising it makes replacements fragile: under a moderate shortage, 46–51% instead of 72–73%.
- **Land 33% keeps the requirement of the evidence base** (EQUIPMENT.md and AI-RECRUITMENT.md use it), so their credit and AI results carry over: the army is within 1.2 points of the proposal in all four cases.

### 3.4 Recommendation of 2026-12-01: "Land 33%" (not approved on 2026-12-02)

**Superseded.** The owner did not approve this basket. The 67% civilian share was a balancing figure (the remainder of R-7's cost), not an economic derivation. The approved basket decision is in [MIL-00R-EQUIPMENT-TAXONOMY.md](MIL-00R-EQUIPMENT-TAXONOMY.md) section 8, which recommends the engine-consistent land basket (57% land equipment, 43% civilian support). The evidence above remains valid. The text below is kept as the record.

**Adopt "Land 33%":**
1. **Required equipment:** small arms, munitions and military vehicles, the land goods of the engine's military goods mix (33% of the approved one-time cost in draft.3).
   - They are bought as physical quantities, one set per recruit, fixed at match-start prices.
   - E-18 applies, and they are owed in quantities (R-19). Every one of them is required for a complete set.
2. **Support goods:** all civilian goods of the mix.
   - They carry the rest of the approved cost (67% in draft.3), including the 24% previously spent on aircraft and naval goods.
   - They are a value order with the approved backlog (R-19); no reservation price; no effect on credits.
3. **Not bought for land replacements:** aircraft and naval goods. When air or naval formations are designed, their own replacements would buy them.
4. **The Increased premium** (× 1.5) falls on the support goods: each recruit needs one land equipment set at any recruitment level.
5. **Unchanged:** the total one-time cost (R-7), E-14 B, E-17, E-18, R-19 and R-37.

**Trade-offs:**
- **More cash reaches the military industry under the original proposal:** its output rose 0.74% without a shortage, against 0.36% under Land 33%.
- **Under the moderate shortage, Land 33% was slightly weaker:** it paid less for replacements (3.02% against 3.56% of a year's GDP), but debt was higher (+2.68 against +2.06 points) and real GDP lower (−0.57% against −0.37%).
- **The cause of the macroeconomic differences was not traced.** They are recorded for ECO-REVIEW-01.

**Alternative.** If the owner prefers to keep the engine's whole defence mix, the original proposal stands: buy all five military-industry goods physically under E-18, with only the three land goods required. The ledger then also tracks obligations for aircraft and naval goods, but they never enter the stock or the credits.

### 3.5 Selected basket (approved initial calibration)

**The engine-consistent land basket** keeps the approved total one-time cost (R-7) and buys no aircraft or naval goods:

| Part | Goods | Share of the one-time cost (draft.3) | How it is derived |
|---|---|---:|---|
| Land equipment (E-17, E-18, R-19 in quantities; every good required) | Small arms | 10.36% | 57% × 6 / 33 |
| | Munitions | 20.73% | 57% × 12 / 33 |
| | Military vehicles (all seven land categories in phase 0) | 25.91% | 57% × 15 / 33 |
| Civilian support (value order, R-19 backlog; carries the Increased premium) | Fuels, general services, processed food, civilian vehicles, electronic components, tech services, in their mix proportions | 43% | The engine's civilian share |

**Versioned rules data, not code** (`mil00r-v1`):

```ts
replacementBasket: {
  equipment: { goods: ['small_arms', 'munitions', 'military_vehicles'], share: 'engine-military-industry', weights: 'engine-mix' },  // 57%, 6:12:15
  support: { goods: 'engine-civilian', weights: 'engine-mix' },                                                                  // 43%
  orderPacing: { factor: 2, probeBp: 200 },                                                                                      // approved provisional values, section 13
}
```

- **How the shares are fixed.** They are derived once at match creation from the match's economy configuration: 57% is its military-industry share; 6 : 12 : 15 are its small arms, munitions and military vehicles weights; 43% is its civilian share.
- **What is saved.** The resulting set quantities and reference prices are stored in the save.
- **The percentages above** are draft.3's values, shown for review. They are not constants in code.

## 4. E-17 accounting rules

### 4.1 National ledger (no division-level inventory)

Each country with recovery rules keeps one ledger in the adapter's versioned recovery state. Under the recommended basket every equipment good is a required land good:
- **for every equipment good:**
  - `setQty`: goods units per PE, fixed at match creation;
  - `referencePrice`: the match-start country buying price;
  - `owed`: funded obligation not yet delivered;
  - `stock`: delivered but not yet issued;
- **one support value backlog;**
- **the reservation coefficient** from the rules.

Under the alternative basket (section 3.4), aircraft and naval goods also have `setQty`, `referencePrice` and `owed`, but no `stock`: they are delivered, paid and used, and never counted for credits.

Credits are never stored separately. They are always recomputed from `stock`, so they cannot drift.

### 4.2 Weekly rules

1. **New funded cohort of n PE:** `owed[g] += n × setQty[g]` for every equipment good.
2. **Order** every `owed[g]` whose price is acceptable (E-18), plus the support value and its backlog.
3. **Receipt of delivered quantities `q[g]`:**
   - `owed[g] -= q[g]` for every equipment good;
   - `stock[g] += q[g]` for required goods (every equipment good under the recommended basket).
4. **Credits:** `A = min over required g of floor(stock[g] / setQty[g])`. The scarcest required good decides. One good never substitutes for another, and money never converts into credits.
5. **Issue:** replacements sent to divisions this week number at most the smallest of:
   - the trained depot;
   - `A`;
   - each division's shortfall;
   - 2,500 PE per division, respecting First / Normal / Hold.

   Issuing k replacements does `stock[g] -= k × setQty[g]` for every required good, and the depot falls by k.
6. **Funding correction.** This is the approved correction, applied in the post-settlement step of section 8.3, which the approved FINAL wording allows as an equivalent atomic contract.
   - When the week's spending was only partly funded, that week's cohort keeps `floor(n × funded share)` recruits.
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

Recommended basket: every equipment good is required.

| Set for 1 PE | Small arms | Munitions | Military vehicles |
|---|---:|---:|---:|
| `setQty` (units) | 2 | 5 | 1 |
| `referencePrice` | 3 | 2 | 10 |

One set is worth 26 at reference prices.

1. **Normal delivery.**
   - A funded cohort of 100 PE adds `owed` = 200 / 500 / 100.
   - Everything arrives at reference prices: credits = min(200/2, 500/5, 100/1) = **100**.
   - Paid **2,600**; reference value 2,600.
2. **Higher prices.** As example 1, but military vehicles cost 20.
   - Paid **3,600**; reference value still 2,600.
   - Credits still **100**. The higher price created no extra replacements.
3. **Partial delivery across categories.**
   - Small arms and munitions arrive in full, but only 40 vehicles. Credits = min(100, 100, 40) = **40**; paid 2,000; 60 vehicles stay owed.
   - After issuing 40 replacements, stock is 120 / 300 / 0. The depot still holds 60 trained men, now shown as waiting for equipment.
   - Credits are 0, and the next set is 62% ready (6 + 10 + 0 of 26), limited by military vehicles.
4. **Reservation price.** The maximum vehicle price is 4 × 10 = 40.
   - **Week A:** the vehicle price is 44. The line is not bought: no payment, no credit, and the 60 vehicles stay owed.
   - **Week B:** the price is 38. The vehicles are bought automatically. Paid 2,280, reference value 600, credits **60**.
5. **Funding shortfall.**
   - A new cohort of 100 PE meets a funded share of 0.8. The post-settlement step keeps 80 recruits and cuts 20.
   - Its obligation becomes 80 sets: 160 / 400 / 80.
   - Obligations of earlier cohorts that went unbought because of the shortfall stay owed.
6. **National Hold.** No cohort is added, so no obligation is added. Owed goods are still bought when their price is acceptable, stock and credits still rise with deliveries, refits continue, and nothing is cancelled.

Under the alternative basket, add aircraft and naval columns, for example 0.5 and 0.2 units at prices 20 and 30. They raise what is owed and paid (example 1 would pay 4,200), but never the credits.

All six examples were checked in fixed-point arithmetic.

### 4.5 Receipt schema (economy → adapter)

One receipt per country with replacement lines, in the economy's weekly summary (`EconomyWeekSummary`). It is final when the week settles.
- **When it is applied:** in the same atomic turn, after the economy settles (section 8.3).
- **When its deliveries can be used:** from the next week's refits.
- It never uses speculative deliveries, as [MIL-00R-DELIVERY.md](MIL-00R-DELIVERY.md) requires.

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

A receipt for example 3 would contain, for military vehicles: `ordered 100, funded 100, rejected 0, delivered 40, paid 400, maxUnitPrice 40`. It belongs to the week that settled the order, and is applied in that week's post-settlement step (section 8.3).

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
  - the gap between the two thresholds (half the target, 13,125 PE for France; seven weeks of Increased intake);
  - the minimum spell;
  - `waiting` only falls when equipment arrives.
- **Evidence that it is needed** ([BASKET-REVIEW.md](MIL-00R-data/BASKET-REVIEW.md)). With the military industry at 25% of its yield, waiting settles close to the target.
  - **Without hysteresis** (Hold above the target, resume at or below it), the AI switched 9 times. The shortest spell was 1 week (Hold weeks 79–85, 87–103, 137–141, 147–148 and 155–156).
  - **With it,** the AI switched 3 times and the shortest spell was 29 weeks (Hold weeks 79–107 and 149–156). The army ended slightly stronger (53.4% against 51.5% at week 156).
  - **In the other cases** (moderate shortage, recovery, two long shortages), the two rules gave identical results, so the safeguard costs nothing there.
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
| **Economy engine** (MIL-00R-ECONOMY) | Claude | <ul><li>Accepts the two additive effects below; buys replacement lines pro rata with other government purchases in each market.</li><li>Applies the funded share and the reservation price at clearing.</li><li>Pays at the transaction price.</li><li>Records replacement and personnel spending as military spending.</li><li>Produces the receipt and the read-only view.</li><li>Keeps the money and bond audits.</li></ul> | <ul><li>Store recruits, cohorts, credits or obligations.</li><li>Change the player's military budget share.</li><li>Change the economy state format; the weekly summary only gains the receipts.</li></ul> |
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

### 8.3 One-week receipt settlement contract

**Where it runs.** On main (`8a53f76`), one week is `advanceGameWeek` in `src/game/economyBridge.ts`. It calls the economy's `advanceWeekTogether` in `economy-engine/src/integration/session.ts`:
1. economic commands are checked;
2. the game resolves its own week (`advanceGame`: diplomacy, AI, land);
3. the economy settles the same week, with the regions' new owners and the given `effects`.

**Both results are returned together. If anything throws, the caller keeps both old states.** The recovery step fits around this without changing it.

**Turn of week W** (game state `G_W`, economy session `S_W`; `S_W.summary` holds the settled results of week W−1):
1. **Preconditions.** `G_W.week = S_W.week = W`. The ledger's `lastReceiptWeek` is W−1, or 0 at match start.
2. **Plan** (pure): `plan_W = planRecovery(G_W, S_W.summary, rules)`. It uses only:
   - the ledger, which already contains every receipt up to week W−1;
   - week W−1's funded share and buying prices from `S_W.summary`.

   It decides the AI level (R-37 and R-17) and the intake `n_W`. It builds the effects `E_W`:
   - `replacement-procurement` for every owed line whose last price is within its reservation price, with `requestId = "<countryId>:<W>"`. Apply the approved pacing: each physical equipment line is capped at total owed and at this week's new obligation plus max(2% of the opening backlog, twice last week's delivered quantity of that good);
   - support goods as a value order at last week's prices;
   - `military-personnel-cost`;
   - `set-mobilization`.
3. **Combined week:** `advanceWeekTogether({ game: G_W, session: S_W, effects: E_W, advanceGame: g => applyRecovery(advanceTurn(g, …), plan_W) })`.
   - **Before the economy settles,** inside `advanceGame`:
     - land resolution;
     - `applyRecovery`: graduates join the depot; cohort `n_W` enters training and its obligations are added; refits are limited by the credits of the ledger as it stood at the start of week W; the issued sets leave the stock.
   - **Then the economy settles week W with `E_W`.** The new session's summary carries the receipt `R_W` (section 4.5) and the funded share `f_W`.
4. **Post-settlement step** (pure, still inside the turn): `G' = settleRecoveryWeek(next.game, next.session.summary)`.
   - **Checks:** `R_W.requestId` and `R_W.week = W` match the plan, and every receipt identity holds. Otherwise it throws.
   - **Ledger:**
     - `owed −= delivered`;
     - `stock += delivered`;
     - the support backlog is updated (money is not stored: the economy owns it).
   - **Funding correction:**
     - cohort `n_W` keeps `floor(n_W × f_W)`;
     - the cut recruits leave the newest training slot and return to the pool;
     - the recruited total falls;
     - `owed −= cut × setQty`, never below zero.
   - **Then** `lastReceiptWeek = W`.
5. **Commit.** `advanceGameWeek` returns `{ game: G', economy: snapshot(S_{W+1}) }`. If steps 2–4 throw, nothing is returned and the week is refused as a whole.

**What this guarantees:**
- **The one-week rule.** Equipment the economy delivers in week W can equip replacements from week W+1's refits, never in week W itself and never speculatively.
- **Funding cuts.** The labour effect of a cut appears in week W+1's mobilisation, as approved.
- **No pending receipt.** A save made after week W already contains `R_W` in the ledger, with `lastReceiptWeek = W`. Reloading can neither apply a receipt twice nor lose one. The receipt kept in the saved session summary is information only.
- **Exact replay,** because steps 2–4 are pure functions of the saved states and the economy's result.
- **Missing or inconsistent receipts.** A country that ordered but received no receipt, or a receipt for the wrong week, refuses the week.
- **Consistent with the approved FINAL wording:** "an equivalent atomic post-settlement result contract", "already-finalized receipts on the next settlement".

**Difference from the study.** The studies credit deliveries before the same week's refits. Production makes them usable one week later, which adds one week to every delivery-to-deployment delay. Integration tests should expect it.

**Alignment with MIL-00R-LAND** (on main, `docs/military/MIL-00R-LAND.md`, "Economic integration handoff"). That table describes the same timing in a different form:
- it consumes week W−1's settled receipt at the start of week W;
- it persists the new receipt with the saved states between turns.

Both make deliveries usable from the following week. **Production needs exactly one application point.** The owner approved the post-settlement step above, so the adapter should apply each receipt there and never again at the start of the next week. This document does not edit Codex's handoff; the two should be reconciled when the recovery adapter is implemented.

**Economy side.** `EconomyWeekSummary` gains an optional `replacementReceipts: ReplacementReceipt[]`, sorted by country. The economy's state format is unchanged. The saved session already stores the summary, so the new field is additive: older saves have none, and nothing needs it after a reload.

### 8.4 Determinism, saves and versioning

- **Effects** are sorted by country and good identifier before they reach the economy.
- **Receipts** are consumed exactly once, in the post-settlement step of their own week. The ledger stores `lastReceiptWeek` per country, and a duplicate or out-of-order receipt is rejected.
- **The recovery state** (Codex) adds:
  - `equipment: { setQty, referencePrice, owed, stock, supportBacklog, lastReceiptWeek }` per country, in fixed-point integers;
  - the AI state per country: on Hold, the weeks on Hold, and the consecutive fully funded weeks.

  Validation rejects an unsupported version without overwriting the existing save.
- **Versioned rules data** (`mil00r-v1`):
  - the list of required goods;
  - the equipment sector;
  - the reservation coefficient;
  - the AI thresholds and minimum weeks;
  - the training, refit and cost parameters already approved.
- **Unchanged:** the economy state format, legacy saves and `strategic-land-v1` saves. The saved session summary gains only the optional receipts field.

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
- **No spurious borrowing (revised criteria approved 2026-12-04).** For each of the six playable draft.3 countries, in the specified moderate-shortage paced-order diagnostic, relative to the same run without replacement orders (same personnel cost), extra treasury cash in points of annual GDP must be at most 1.0 in any week, average at most 0.30 from week 13, exceed 0.25 for at most 10 consecutive weeks, and be at most 0.25 at week 156. The largest weekly gross-debt rise must be at most 1.0 point of GDP, and central-bank lending caused by the orders must be zero. These are provisional diagnostic acceptance criteria, not gameplay debt or financing caps. See [implementation report, section 6.1](MIL-00R-ECONOMY.md#61-approved-revised-treasury-cash-acceptance-bounds). The existing engine-wide cash rule is deferred to ECO-REVIEW-01.

**Adapter side (Codex):**
- Every worked example in 4.4, in fixed point.
- **Approved order pacing:** quantities follow the section 13 rule exactly, from the previous week's applied receipt.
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
- **Treasury cash planning against undeliverable purchases** (found 2026-12-02, section 13). The engine borrows to hold `(1 + 4)` weeks of every planned purchase, including orders the market cannot fill, and draws on the central bank when the bond market cannot supply. Any large order in a shortage can do this, not only MIL-00R's.

**Kept separate.** The E-18 reservation price stays an adapter safeguard; any permanent change to price formation is a decision for that review.

## 10. Remaining technical assumptions and limitations

- **Study, not game.** The evidence uses the study adapter and the engine-arithmetic combat fixture (one front per division), not the game or full-map combat.
- **Same-week credits.** The study credits deliveries in the week they arrive; production adds one week (8.3).
- **Pro-rata attribution.** The study takes the government's aggregate fill as the replacement delivery. Production needs the attributable receipt in 4.5; only then is pro-rata delivery against competing government purchases exact.
- **Reservation check.** The study checks it against last week's price only. Production also checks the clearing price (section 5).
- **Basket evidence.** EQUIPMENT.md and AI-RECRUITMENT.md use the original proposal (all five military goods bought, three required). The recommended Land 33% basket needs the same land equipment per replacement, and BASKET-REVIEW.md shows its army results within 1.2 points in all four cases. The AI rule was not re-run under Land 33%.
- **Provisional values:**
  - the basket, the required-goods list, the coefficient 4 and the AI thresholds;
  - the 57% and 33% shares, which are derived from the engine's configuration, not tuned.
- **Single economy, single scenario.** All evidence uses France and the draft.3 economy, except a small country in EQUIPMENT.md.
- **Untraced results:**
  - the model C GDP result (section 9);
  - the 5.4-point debt rise of the discarded variant (section 3). The 7.4-point rise under the 57% basket is now traced (section 13);
  - the macroeconomic differences between baskets under a moderate shortage (section 3.4);
  - the cost of R-17's funding Hold (section 6).
- **Paced orders.** The pacing factor (2) and probe (2%) are first values, not tuned.
- **Nothing measured on an iPhone.**

## 11. Reproduce

```bash
node --experimental-strip-types docs/military/tools/mileco_scenarios.ts --study ai --jobs 4 --out docs/military/MIL-00R-data/ai-recruitment.json --md docs/military/MIL-00R-data/AI-RECRUITMENT.md
```

```bash
node --experimental-strip-types docs/military/tools/mileco_scenarios.ts --study equipment --jobs 4 --out docs/military/MIL-00R-data/equipment.json --md docs/military/MIL-00R-data/EQUIPMENT.md
```

```bash
node --experimental-strip-types docs/military/tools/mileco_scenarios.ts --study basket --jobs 4 --out docs/military/MIL-00R-data/basket-review.json --md docs/military/MIL-00R-data/BASKET-REVIEW.md
```

```bash
node --experimental-strip-types docs/military/tools/mileco_scenarios.ts --study calibration --jobs 4 --out docs/military/MIL-00R-data/basket-calibration.json --md docs/military/MIL-00R-data/BASKET-CALIBRATION.md
```

The calibration study has 62 runs and takes about three minutes.

Each takes about a minute with four jobs. Each fails on an audit error, a non-repeatable run, or a failed Hold or pool check. The earlier studies (`revision2`, `readiness`, `review` and `mil00r_readiness_study.ts`) reproduce their committed outputs byte for byte.

## 12. Final review (2026-12-01)

Answers to the owner's five review questions. Approved decisions (E-17, E-18, R-37 and the ECO-REVIEW-01 scope) are not reopened.

1. **Why the mix gives 57% to military-industry goods.**
   - The economy engine spends 35% of any military budget as pay and 65% on a fixed goods mix. That mix is a calibration default of the engine's goods configuration, with no documented data source (decision B11 of the engine).
   - In it the five "predefined equipment classes" carry 57% of the goods: land equipment 33%, aircraft and naval 24%. That is about 37% of the whole military budget.
   - It describes an average country's whole defence purchases, army, air force and navy. The approved replacement cost (R-7) reused it as a proxy. It is not a MIL-00R parameter, and implementation should derive it from the configuration at match creation (section 3.1).
2. **Why only the three land categories decide complete sets.**
   - Land divisions are the game's only formations; they lose rifles, munitions and vehicles, not aircraft or ships.
   - E-17 forbids substitution, so every required good must be present. Requiring aircraft or naval goods would let a shortage of ships alone stop land replacements.
   - With every military good short at once, the results barely differ: 28.9% against 29.1% (section 3.2).
3. **Are aircraft and naval goods justified in replacement procurement before air and naval formations exist? No.**
   - Buying them pays for equipment no formation uses. It creates obligations that never matter, and it is where the price spiral appears.
   - Their 24% share must still go somewhere, because the approved cost is kept, and where it goes decides how fragile replacements become:
     - moved onto land goods, replacements need 31–73% more land equipment, and the army under a moderate shortage ends at 46–51% instead of 72–73%;
     - moved to civilian support goods ("Land 33%"), the army ends within 1.2 points of the proposal in every case (section 3.3).
4. **The AI hysteresis.**
   - **The rule.** The AI holds recruitment above the depot target and resumes at or below half of it, after at least four weeks on Hold. Under R-17 it also needs four fully funded weeks.
   - **Why it is cheap.** Waiting only falls when equipment arrives, so the half-target gap (seven weeks of intake for France) and the four-week minimum only matter when waiting hovers near the target.
   - **Evidence that it is needed.** In that case the simple threshold switched 9 times, with one-week spells, and the rule switched 3 times with spells of at least 29 weeks. It changed nothing in the other cases (section 6).
   - **Status.** The three values are provisional rules data.
5. **The one-week receipt contract.**
   - Deliveries settled in week W are applied in an atomic post-settlement step of the same turn, together with the funding correction.
   - They can equip replacements from week W+1.
   - Saves never hold a pending receipt.
   - A missing or inconsistent receipt refuses the whole week (section 8.3).

**Recommendation on the procurement basket (2026-12-01): "Land 33%". Not approved on 2026-12-02.** The basket is reconsidered with the land equipment taxonomy in [MIL-00R-EQUIPMENT-TAXONOMY.md](MIL-00R-EQUIPMENT-TAXONOMY.md).

**Decisions after the review (2026-12-02):**
1. **The R-37 thresholds: approved** as initial playtest values. Entry above 100% of the depot target; resume at or below 50% after at least 4 weeks on Hold; 4 fully funded weeks for R-17's funding Hold.
2. **The one-week receipt contract of section 8.3: approved.** An atomic post-settlement step in `advanceGameWeek`, with equipment available from the following week.
3. **Land equipment direction: decided.** Architecture C and one standard combined-arms establishment for all land divisions (MIL-00R-EQUIPMENT-TAXONOMY.md).
4. **Subsequently approved:** the initial 57/43 MIL-00R basket and pacing in section 13.

**Recorded for playtesting, not for decision now:**
- R-17's funding Hold weakened the army more than it saved money (section 6).
- The reservation price is nominal. Indexing it to the GDP deflator would be a later rules version, needed only for long or high-inflation matches (section 5).

## 13. Final basket calibration and the debt divergence (2026-12-02)

**Evidence:** [BASKET-CALIBRATION.md](MIL-00R-data/BASKET-CALIBRATION.md). It has 62 runs on the unchanged economy engine, money and bond audits clean every week, and a repeat run that is identical. It includes a weekly debt trace for France.

### 13.1 What caused the 7.36-point debt rise

**Reproduced.** France, moderate shortage, 57% basket: gross debt was 124.92% of GDP at week 156, against 117.56% in the peacetime baseline (+7.36 points).

**Mechanism, from the weekly trace:**
1. Under the shortage, owed land equipment grows week after week.
2. Military prices hover around the 4 × reservation price (E-18). In each week they dip below it (weeks 48, 68, 87, 108, 130 and 153), the **whole owed backlog is ordered at once**.
3. The engine's treasury plans to pay for every order and keeps cash for the week's bills plus a four-week buffer: `cash target = planned spending × (1 + 4)`. It therefore borrows about five times the order's value.
4. The market delivers only a small part. In week 153, 47.0 of orders were planned and 5.7 delivered and paid.
5. The bond market cannot lend so much at once, so **the central bank lends the rest**. In week 153 the state borrowed 239.9, 122.2 of it from the central bank: about 7% of a year's GDP in one week.
6. The unspent cash sits in the treasury and is repaid over the following weeks.
7. **Each spike is larger than the last,** because the backlog keeps growing. Week 156 is three weeks after the week-153 spike, so the checkpoint caught it.

**Decomposition at week 156:**
- **57% against 33%:** gross debt +4.68 points of GDP. Of this, treasury cash held is +4.75 points and debt net of cash −0.06 points; smoothed GDP is 0.28% lower.
- **57% against the peacetime baseline:** +7.36 points. Of this, +5.04 points is cash held and +2.32 points real net borrowing for the war (33% basket: +2.38).

| Candidate cause | Finding |
|---|---|
| Actual new borrowing | Yes, gross. It is held as cash, not spent, and repaid later |
| GDP denominator | Negligible: smoothed GDP 0.28% lower |
| Interest | Small. Interest paid was 10.35% of a year's GDP over the war, against 10.24% with the 33% basket. No unpaid interest |
| Stock-flow adjustment | Yes: borrowing matched by treasury cash. In week 153, cash change = borrowed − repaid + budget balance = 228.2 |
| Accounting defect | **None found.** Money and bond audits are clean, and the weekly stock-flow identity holds. The reported debt includes central-bank loans by design. (A first version of the trace counted them twice; corrected.) |
| Existing engine mechanism | **The treasury's precautionary cash target, plus central-bank lending to the state** when the bond market is short |
| Sovereign default or restructuring | None: no default, missed-payment or bankruptcy event for France |

### 13.2 Not specific to the 57% basket

**It grows with the backlog:** the largest weekly rise of gross debt in the moderate shortage was 1.1 points with the 33% basket, 3.2 with the 43% and 7.2 with the 57%.

**It appears everywhere:**
- **Other countries, 57% basket, moderate shortage:** weekly rises of 4.1 to 10.8 points, and central-bank borrowing up to 18.2% of a year's GDP (United Kingdom).
- **France's prolonged shortage:** a 9.0-point weekly rise, and central-bank borrowing of 7.9% of a year's GDP.

It is a defect of **ordering the whole backlog at once**, against the engine's cash rule, not of the basket itself.

### 13.3 Remedy: paced replacement orders (tested)

**Rule tested in the historical calibration:** each week a good is ordered up to this week's new obligations, plus the larger of 2% of what is owed and twice last week's delivery of that good. The study's probe includes new obligations in the owed balance. The approved production wording uses the opening backlog (before new obligations), capped at total owed; verify this precise variant in integration rather than claiming the historical results are exact production evidence.
- It uses only the previous week's applied receipt (section 8.3).
- It never changes what is owed, what is paid, or the E-18 reservation price.

| France, 57% basket | Orders | Army at 156 | Debt, pp at 156 | Largest weekly debt rise, pp | Central-bank borrowing, % of a year's GDP |
|---|---|---:|---:|---:|---:|
| No shortage | All owed / paced | 75.1% / 75.1% | 2.09 / 2.09 | 0.11 / 0.11 | 0 / 0 |
| Moderate shortage | All owed / paced | 46.2% / 44% | 7.36 / 1.96 | 7.18 / 0.36 | 9.69 / 0 |
| Prolonged shortage | All owed / paced | 26.8% / 27.6% | 1.73 / 1.55 | 8.98 / 0.34 | 7.86 / 0 |
| Shortage, then recovery | All owed / paced | 75% / 75% | 2.15 / 2.15 | 1.24 / 0.50 | 0 / 0 |

**What pacing changes:**
- It removes the spikes and the central-bank lending, and leaves debt no higher.
- Its military cost is small: −2.2 points in the moderate shortage, because a smaller order wins less of the scarce output; nothing without a shortage or after recovery.
- **With the AI rule,** pacing makes the AI resume a little later after supply returns, because deliveries build up again over a few weeks. Army at week 156: 62.9% against 66.2% after recovery, and 53.1% against 59.1% after two long shortages.

**Recommendation.**
- **Approved for implementation:** pacing as provisional versioned rules data (`orderPacing: { factor: 2, probeBp: 200 }`), built by the adapter from its ledger.
- **Untested alternative:** make the economy plan treasury cash for replacement lines at the value expected to be delivered, without the four-week buffer. It keeps purchasing behaviour unchanged, but needs a treasury-planning rule inside the economy (including how the funded share treats the backlog). It is the option to revisit if playtests find pacing's ramp-up too slow.

### 13.4 Comparative results: France, week 156

| Scenario | Army: 33% / 43% / 57% | Waiting for equipment: 33% / 43% / 57% | Debt, pp: 33% / 43% / 57% | Real GDP %: 33% / 43% / 57% |
|---|---|---|---|---|
| Normal supply | 75.1% for all | 0 for all | 2.06 / 2.07 / 2.09 | −0.22 for all |
| Moderate shortage | 72% / 50.7% / 46.2% | 11,494 / 88,443 / 110,348 | 2.68 / 2.26 / 7.36 (cash spike; 2.32 net) | −0.57 / −0.70 / −0.60 |
| Prolonged shortage | 28.9% / 27.9% / 26.8% | 201,464 / 208,559 / 215,522 | 2.00 / 1.87 / 1.73 | −0.65 for all |
| Shortage, then recovery | 75% for all | 0 for all | 2.11 / 2.12 / 2.15 | +0.10 / +0.11 / +0.12 |
| Funding shortfall | 73% for all | 0 for all | −1.63 / −1.62 / −1.61 | −0.31 for all |

[BASKET-CALIBRATION.md](MIL-00R-data/BASKET-CALIBRATION.md) has the values at weeks 52 and 104, recruits, credits, deliveries, industrial output and capacity, prices, spending and nominal GDP.

**Reading:**
- **The basket changes army strength only in a partial shortage of land equipment.** There the 57% basket, which needs the most equipment per replacement, is weakest.
- **Without a shortage it doubles the war's demand on the military industry:** +0.82% output against +0.36%, at the same total cost.

**Other countries.** Germany, the United Kingdom, Italy, Poland, Türkiye and the small country show the same pattern. Recovery restores every army.

### 13.5 R-37 AI recruitment under the 57% basket

Approved thresholds, unchanged. Results for France at week 156, the adaptive AI against continuous recruitment (a player who keeps recruiting):

| Case | AI behaviour | Waiting peak | Army | Cost, % of a year's GDP |
|---|---|---|---|---|
| No shortage; 24-week shortage | Never holds | Same | Same | Same |
| Prolonged shortage | One switch (week 51), Hold to the end | 49,682 against 215,522 | 28% against 26.8% | 0.59 against 1.47 |
| Shortage, then recovery | Hold weeks 51–66 | 49,682 against 55,307 | 66.2% against 75% | 1.85 against 2.08 |
| Two long shortages | Four switches; shortest spell 12 weeks | 49,519 against 58,904 | 59.1% against 74.8% | 1.70 against 2.13 |
| Moderate shortage | Three switches; shortest spell 32 weeks | 37,680 against 123,549 | 43.3% against 46.2% | 1.85 against 2.47 |
| Near the threshold | Two switches; one 66-week spell | 38,152 against 151,402 | 38.5% against 37.3% | 1.56 against 2.08 |
| Funding shortfall (R-17) | Hold weeks 56–82 | 0 | 60.6% against 73% | 1.64 against 1.96 |
| Exhausted pool | Pool used up first; no effect | Same | Same | Same |

**Measured against the owner's criteria:**
- **Avoids excessive unequipped personnel:** yes in lasting shortages, with three to four times fewer men waiting at the peak. In shortages that end, the peak comes before Hold takes effect and is only 10–16% lower.
- **Reasonable effectiveness:** equal or better under lasting shortages; 9 to 16 points weaker by week 156 when supply returns, because intake skipped during Hold is never made up.
- **Avoids unnecessary debt:** lower cost in every shortage.
- **Resumes when appropriate:** about two weeks after supply returns.
- **Avoids frequent switching:** at most four switches in three years, never shorter than 12 weeks.
- **Every one of the AI's Hold weeks passed the preservation checks.** Human players keep full control.
- **Thresholds:** no change is recommended. The post-recovery cost is the known trade-off of a rule that cannot see the future, and should be watched in playtests.

### 13.6 Final recommendation

**The 57% / 43% basket is suitable for the initial MIL-00R implementation.**
- It keeps the approved total cost.
- It buys only land equipment.
- It is not a residual split.
- Its results are reasonable in every country.

**Blocking (must be in MIL-00R-ECONOMY before activation):** a remedy for the procurement-cash spikes. Ordering the whole backlog at once, against the engine's cash rule, makes gross debt and central-bank lending swing by several points of GDP in a week, for every basket and country. Paced orders (13.3) fix it; tested.

**Acceptable provisional limitations:**
- The shares come from the engine's default goods mix, not data.
- Replacements are more exposed to land-industry shortages than under the 33% basket. This is economically consistent.
- The AI is weaker after recovery.
- R-17's funding Hold costs some army strength.
- The pacing parameters are not tuned.
- There is a small interest cost from carrying cash.

**Recorded in ECO-REVIEW-01:** the engine's cash planning against undeliverable purchases, engine-wide (section 9).
