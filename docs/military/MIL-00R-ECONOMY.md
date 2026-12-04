# MIL-00R-ECONOMY · Implementation report: physical replacement purchases, receipts and personnel cost

**Status: review only (draft pull request).** This adds the economy-engine side of the contract in [MIL-00R-ECONOMY-DESIGN.md](MIL-00R-ECONOMY-DESIGN.md) section 8.
- **Synchronised** with `main` `0355a3c`, which includes Codex's recovery adapter ([MIL-00R-ENGINE-A.md](MIL-00R-ENGINE-A.md), PR #51). The adapter is unchanged here.
- **Compatibility, with real receipts** (section 10):
  - the adapter accepts the economy's effects, receipts and views in every scenario without personnel costs;
  - **one adapter check refuses ordinary weeks with a personnel cost (D1)**. The resolution is accepted: Codex corrects the adapter in its next assignment, and the economy keeps actual clearing-price accounting. `--patch-d1` in the compatibility harness previews the fix (10.2).
- **Accepted resolutions** D1–D7 and contract version `1.0.0`: section 11.
- **Final verification:** treasury and funding invariants when the personnel cost is paid above plan (3.4); `armsStock` and the recovery ledger, with no double counting (4.1); approved revised treasury-cash acceptance bounds (6.1).
- Nothing is switched on for ordinary matches.
- `strategic-land-v2` and `mil00r-v1` stay inactive.
- No game-side system is included: no pipeline, reserves, ledger, pacing, credits, AI policy, replenishment, save validation or interface. Those belong to Codex's recovery adapter.

## 1. Plain-language summary

The economy can now take a country's equipment replacement order as **physical quantities**: so many units of small arms, munitions, military vehicles and civilian support goods. Every week it hands back a **receipt** saying exactly what happened to each line:
- how much was ordered;
- how much the treasury could pay for;
- how much was refused because the market price was above the reservation price;
- how much actually arrived;
- how much money was actually paid.

It also accepts the **recurring personnel cost** (the 0.6 supplementary cost above funded strength). That cost is added to the week's military budget and spent like it, without changing the player's military budget setting.

Equipment is never swapped for a different good. Nothing is paid for goods that did not arrive. Money is created or destroyed nowhere.

A new read-only function, `getMilitaryResources`, gives the adapter the figures it plans with: last week's funded share, prices, the military goods mix, population, labour force and the annual military budget.

**Games that do not send the new effects play exactly as before.** Weekly fingerprints, saves and reports are byte-identical to `main`.

## 2. What was changed

| File | Change |
|---|---|
| `economy-engine/src/types.ts` | Two new `ExternalEffect` members; the `ReplacementLine`, `ReplacementReceiptLine`, `PersonnelCostReceipt` and `ReplacementReceipt` types; the optional `TurnReport.replacementReceipts`. |
| `economy-engine/src/core/commands.ts` | Validation of both effects; at most one of each per country and week. |
| `economy-engine/src/core/model.ts` | Weekly working arrays for the new orders and results. They are not part of the saved economy state. |
| `economy-engine/src/core/finance.ts` | Planning and funding of replacement lines and of the personnel cost. |
| `economy-engine/src/core/market.ts` | The replacement share of each government purchase, the reservation-price check, and payment at the clearing price. |
| `economy-engine/src/core/stats.ts` | Builds the receipts and attaches them to every report. |
| `economy-engine/src/integration/session.ts` and `index.ts` | `EconomyWeekSummary.replacementReceipts`, `getMilitaryResources`, `MilitaryResourcesView` (including `annualMilitaryBudget`, added for the adapter's opening inputs), exported types; the session loader also rejects a malformed receipts field. |
| `economy-engine/ECONOMY_INTEGRATION.md`, `economy-engine/INTEGRATION_API.md` | The two effects and the new function. |
| `economy-engine/tests/mil00r-economy.test.ts` | 20 economy acceptance tests (new), including the personnel cost paid above plan (3.4) and `armsStock` (4.1). |
| `economy-engine/tests/mil00r-pacing.test.ts` | 3 tests: the pacing rule, prolonged shortage and recovery, and the diagnostic debt-spike fixture, which also checks the proposed treasury-cash bounds (new). |
| `economy-engine/tests/mil00r-emulator.ts` | Test support, not a test file: the minimal adapter emulator with paced orders, the moderate-shortage fixture for any draft.3 country, and the approved treasury-cash bounds (6.1) (new). |
| `economy-engine/tests/long/mil00r-long.test.ts` | `npm run test:long`: 10,000-week conservation, receipt and save test; the treasury-cash bounds for the five other draft.3 countries with divisions (new). |
| `docs/military/tools/mil00r_adapter_compat.ts` | Reproducible compatibility harness for Codex: the adapter driven through the economy with real receipts, weekly treasury and ledger checks, and `--patch-d1` to preview the D1 fix in a temporary copy (section 10). It is not wired into the game. |
| `docs/military/MIL-00R-ECONOMY.md`, `STATUS.md`, `TASKS.md` | This report and status entries. |

**Not changed:**
- the saved economy state format (`serializeEconomy`);
- scenario packages and existing saves;
- game code under `src/`, including Codex's recovery adapter;
- the player's military budget, and the treasury cash-planning rule (ECO-REVIEW-01);
- `INTEGRATION_CONTRACT_VERSION` (still `1.0.0`, as accepted; backward compatibility is verified in section 9).

## 3. API for Codex (exact schemas)

Everything is additive. Import from `economy-engine/src/integration/index.ts` (session API) or `economy-engine/src/index.ts` (engine types).

### 3.1 Effects (economy input)

```ts
// Members of ExternalEffect (economy-engine/src/types.ts)
| { type: 'replacement-procurement'; countryId: CountryId; requestId: string; lines: readonly ReplacementLine[] }
| { type: 'military-personnel-cost'; countryId: CountryId; value: number }

export interface ReplacementLine {
  goodId: GoodId;
  quantity: number;               // goods units wanted this week, before the funded share
  maxUnitPrice: number | null;    // E-18 reservation price; null = no limit (support goods)
}
```

**Validation.** Any failure throws an `Error` before anything is applied, so the whole week is refused and no state changes:

| Rule | Error message |
|---|---|
| `countryId` must exist | `Unknown country: <id>.` (existing message) |
| `requestId` is a string of 1–200 characters | `A replacement request needs a requestId of 1 to 200 characters.` |
| `lines` is an array (it may be empty) | `Replacement lines must be a list.` |
| each line is an object | `Invalid replacement line.` |
| `goodId` must exist | `Unknown good: <id>.` (existing message) |
| each good at most once per request | `Replacement good <id> is listed twice.` |
| `quantity` is a finite number ≥ 0 | `Replacement quantity must be a number from 0 to 1.7976931348623157e+308.` |
| `maxUnitPrice` is present: a finite number ≥ 0, or `null` | `A replacement line needs a maxUnitPrice (a number or null).` / `Maximum unit price must be a number from 0 to 1.7976931348623157e+308.` |
| personnel `value` is a finite number ≥ 0 | `Personnel cost must be a number from 0 to 1.7976931348623157e+308.` |
| at most one of each effect per country and week | `Only one replacement-procurement effect per country and week (<id>).` (likewise for `military-personnel-cost`) |

**`replacement-procurement` rules:**
- **Funding.** Its value at last week's buying prices is planned on top of the military budget and goes through the week's funded share, like the existing `military-procurement` effect. A large order therefore lowers the funded share of all spending in a week when the treasury cannot pay everything.
- **Markets.** It is spread over the country's markets in the same proportions as its military budget (by population, with the existing weighting of occupied regions).
- **Serving.** In each market it joins the government's other purchases of that good and is served with them: pro rata when goods are short, or first under the existing procurement-priority command.
- **Reservation price.** In a market whose clearing price is above the line's `maxUnitPrice`, the line's share is not taken. Those goods stay with the sellers, nothing is paid for them, and the quantity is reported as `rejected`. A price exactly equal to the maximum is accepted.
- **Payment.** What arrives is paid at that market's clearing price and counted once, in military spending.
- **No substitution.** A good is never replaced by another.
- **Empty request.** An empty `lines` array is valid. It changes nothing in the economy but still produces a receipt, with the personnel cost breakdown if one was sent.

**`military-personnel-cost` rules:**
- `value` is money for this week. It is added to the military budget and split like it: `militaryPayShare` (0.35) is paid to households as military pay; the rest buys the military goods mix.
- It goes through the funded share.
- The player's `spendMilitary` share is not changed.
- `value: 0` changes nothing in the economy.

### 3.2 Receipts (economy output)

```ts
export interface ReplacementReceipt {
  countryId: CountryId;
  week: number;            // the week in which the order was placed and settled: session.week when the effect was sent
  requestId: string;       // echoed
  fundedShare: number;     // 0..1, the share of planned spending the treasury paid this week
  lines: ReplacementReceiptLine[];             // one per line of the effect, sorted by goodId
  personnelCost: PersonnelCostReceipt | null;  // the same country's military-personnel-cost this week, or null
}

export interface ReplacementReceiptLine {
  goodId: GoodId;
  ordered: number;         // quantity requested
  funded: number;          // ordered × fundedShare
  rejected: number;        // not taken because the clearing price exceeded maxUnitPrice (0 when maxUnitPrice is null)
  delivered: number;       // received by the government
  paid: number;            // Σ over markets of quantity received × that market's clearing price
  maxUnitPrice: number | null;  // echoed
}

export interface PersonnelCostReceipt {
  planned: number;         // value requested
  paid: number;            // pay + goods
  pay: number;             // paid to households as military pay
  goods: number;           // paid for the military goods mix
}
```

**Where to find them:**
- **Session API:** `session.summary.replacementReceipts` after `advanceEconomyWeek` or `advanceWeekTogether`. The field is absent when no country sent a `replacement-procurement` that week, so legacy summaries and saved sessions are unchanged.
- **Engine API:** `TurnReport.replacementReceipts`, with every report option, including `report: 'none'`.
- **Order:** receipts are sorted by `countryId`, lines by `goodId`, both in plain code-unit order (not locale order).

**Identities, exact in floating point** (tested every week for 10,000 weeks):
- `funded = ordered × fundedShare`;
- `delivered ≤ funded − rejected`;
- `rejected = 0` when `maxUnitPrice` is `null`;
- `paid = 0` when `delivered = 0`;
- `personnelCost.paid = pay + goods`;
- every number is finite and non-negative.

`rejected` and `delivered` can fall short of their ideal values by a few units in the last floating-point place. For example, a fully refused line of 0.01 reports `rejected = 0.009999999999999992`. The economy trims them so that the inequality above always holds exactly.

**Only countries that sent a `replacement-procurement` effect get a receipt.** A country that sends only a personnel cost gets none. To see the personnel cost breakdown, also send a request, with empty lines if necessary.

### 3.3 `getMilitaryResources(session, countryId)` (read-only)

```ts
export interface MilitaryResourcesView {
  week: number;                       // session.week (the last settled week)
  fundedShareLastWeek: number;        // 0..1
  gdpDeflator: number;                // nominal GDP / GDP at base prices, last settled week (0 if no output)
  buyPrices: Record<GoodId, number>;  // country buying prices (freight, tariffs included), weighted by the
                                      // population of the regions it controls: the prices the economy plans with
  militaryMix: Array<{ goodId: GoodId; share: number; sector: string }>;  // goods with a positive share, catalogue order
  population: number;                 // regions the country controls
  labourForce: number;                // population × participation rate, before mobilisation
  annualMilitaryBudget: number;       // 52 × military spending share × the budget base the next week plans with
                                      // (before funding, personnel costs and replacement orders)
}
```

**Use:**
- **Reference prices.** At match creation, store `buyPrices` as the E-17 reference prices, and `gdpDeflator` as the week-1 deflator. The reservation price is `4 × reference price` from `mil00r-v1`.
- **Annual budget.** `annualMilitaryBudget` at week 1 is the adapter's `OpeningResources.annualMilitaryBudget`. It is the same definition the studies used (`docs/military/tools/mil00r_economy_check.ts`).
- **Price index.** The design's `priceIndex` is `gdpDeflator / week-1 gdpDeflator`. Section 10 explains why the view returns the deflator itself.
- **Read-only.** The function changes nothing: the session, state and summary are identical after the call (tested).

**Values on draft.3 France, week 1:**

| Figure | Value |
|---|---|
| `gdpDeflator` | 0.853929 |
| `buyPrices` | small arms 0.932154; munitions 0.932753; military vehicles 0.932914; fuels 0.911184 |
| `population`, `labourForce` | 66.2728, 31.8110 |
| `annualMilitaryBudget` | 53.819 |
| `militaryMix` | fuels 0.13, electronic components 0.04, vehicles 0.06, processed food 0.06, small arms 0.06, munitions 0.12, military vehicles 0.15, military aircraft 0.14, naval vessels 0.10, general services 0.10, tech services 0.04 (sum 1) |

### 3.4 Personnel cost paid above its funded plan: treasury and funding invariants

**Why it happens.** The personnel cost's goods part (65%) is bought like the rest of the military budget:
- **planned** as a quantity at last week's buying prices;
- **paid** at this week's clearing prices.

When prices rise during the week, `personnelCost.paid` exceeds `planned × fundedShare`. This happens even in ordinary weeks: in the compatibility runs, 41 of 103 personnel-cost weeks were above plan, by at most 2.2%. The accepted D1 resolution keeps this actual-price accounting.

**What stays fixed, and why.** The weekly order is:
1. **Planning** decides spending, borrowing and the funded share from planned spending.
2. **The markets** clear.
3. **The end-of-week cash rule** applies.

Paying more at clearing therefore changes only the cash left at the end of the week.

| # | Invariant | Where it is enforced | Evidence |
|---|---|---|---|
| T1 | The funded share is decided once, from planned spending, before the markets. Paying above plan does not change it. The receipt, the country view and next week's `fundedShareLastWeek` hold the same value. | `finance.ts` (`planBudgets`, step 3) | test (below); the adapter checks the receipt against the country's share every week |
| T2 | The personnel cost's cash pay is exactly `planned × 0.35 × fundedShare`. Only the goods part moves with prices. | `finance.ts` (step 4) | test, to 1e-12; harness: largest error 2.8e-15 |
| T3 | No borrowing or central-bank lending after planning. The same plan cleared at higher or lower prices borrows exactly the same amount. Debt changes by exactly `borrowed − repaid`. | `finance.ts`: borrowing only in `planBudgets`; after the markets, only the existing rule that repays debt from cash well above the planned target | test; harness: 0 mismatches in all 41 weeks paid above plan |
| T4 | The treasury is never overdrawn. Each state purchase is capped at the cash the treasury holds at that moment (`market.ts`, existing guard). Paying above plan can only use the opening cash after debt service, plus revenue already received that week. | `market.ts` | test with borrowing off, funded share 0.48 and 0.07: no borrowing, no central-bank money, treasury ≥ 0, spending ≤ opening cash + revenue; harness: lowest treasury 8.48 |
| T5 | Every payment is counted once. The treasury change equals `borrowed − repaid + budget balance`, and the overspend appears in military spending. The engine's conservation audit passes every week. | `stats.ts` | test; harness: largest gap 2.2e-14 over 1,620 country-weeks |
| T6 | The overspend is absorbed by the treasury's existing cash buffer: four weeks of planned spending, held under the engine's cash rule. Next week's ordinary planning refills it through ordinary borrowing. There is no special rule and no carry-over obligation. | existing cash rule | — |

**The tests:**
- `tests/mil00r-economy.test.ts`, "personnel cost paid above its funded plan".
- The weekly checks of `docs/military/tools/mil00r_adapter_compat.ts` (10.5).

**If the guard in T4 binds** (an almost empty treasury), the state's purchases in that market are cut in proportion. A replacement line's `delivered` then falls with them, and the receipt reports it. Nothing is paid for goods that do not arrive.

## 4. Integration instructions (recovery adapter)

These follow the approved one-week contract (design 8.3) and the names in Codex's adapter (`src/game/recovery/types.ts`). The economy side imposes nothing beyond them. The mapping below is the one `docs/military/tools/mil00r_adapter_compat.ts` uses, with real receipts (section 10).

**Adapter inputs from the economy:**

| Adapter field | Economy source |
|---|---|
| `OpeningResources.militaryMix`, `.buyPrices` | `getMilitaryResources(S_1, c).militaryMix`, `.buyPrices` at week 1 |
| `OpeningResources.annualMilitaryBudget` | `getMilitaryResources(S_1, c).annualMilitaryBudget` at week 1 |
| `OpeningResources.provinces[].populationPE` | `getRegionEconomy(S_1, regionId).population × 1,000,000` (economy population is in millions), once |
| `WeeklyResources.week` | `getMilitaryResources(S_W, c).week` (= the game week W) |
| `WeeklyResources.fundedShareLastWeek` | `getMilitaryResources(S_W, c).fundedShareLastWeek` |
| `WeeklyResources.priceIndex` | `getMilitaryResources(S_W, c).gdpDeflator ÷ the week-1 gdpDeflator`, which ENGINE-B keeps with its frozen opening inputs (D3) |
| `WeeklyResources.buyPrices` | `getMilitaryResources(S_W, c).buyPrices` |
| `WeeklyResources.marketAccess` | `getCountryEconomy(S_W, c).marketAccess`: the state's access to the bond market, as in [MIL-00R-DESIGN.md](MIL-00R-DESIGN.md) 4.4 (D5) |
| `WeeklyResources.atWar` | game state (not economic) |
| `RecoverySummary.week` | `S_{W+1}.summary.week − 1`: the economy summary carries the new session week (D2) |
| `RecoverySummary.fundedShare[c]` | `getCountryEconomy(S_{W+1}, c).budget.fundedShare`; equal to the receipt's `fundedShare` exactly |
| `RecoverySummary.replacementReceipts` | `S_{W+1}.summary.replacementReceipts` as is (absent when no country ordered) |

**Weekly order:**
1. **Planning (turn of week W).** `planRecovery` uses only the ledger and the week-W view, which describes week W−1. Its effects are already in the form the economy accepts:
   - one `replacement-procurement` with `requestId = "<countryId>:<W>"`, only when there are lines;
   - one `military-personnel-cost` when it is non-zero;
   - `set-mobilization` per zone.
2. **Combined week.** Pass them to `advanceWeekTogether` together with the game step: `applyRecovery(advanceTurn(…), plan)` inside `advanceGame`.
3. **Post-settlement step,** once, inside the same turn. Call `settleRecoveryWeek(applied, recoverySummary)` with the mapping above. It checks every receipt on the floating-point numbers before converting to micro-units. Any failure throws, so the whole week is refused and both old states are kept.
4. **Never apply a receipt twice.** The saved session summary still contains the last week's receipts after a save and reload. That copy is information only: the ledger's `lastReceiptWeek` already includes it.
5. **Do not use `armsStock` or `governmentBought`.** These existing engine figures include replacement deliveries (4.1). The receipt is the only source for the ledger.
6. **Tests only:** the integration fixture injects an embargo by editing a cloned economy state (other countries' export sanctions). Game code should use the ordinary `set-sanction` commands of the countries concerned.

### 4.1 `armsStock` and the recovery ledger: no double counting

**Each delivered unit is held in exactly one inventory: the recovery ledger.**

| Where a replacement delivery appears | What it is | Can it be counted as equipment again? |
|---|---|---|
| `ReplacementReceiptLine.delivered` | The attributable record of this line, for this country and week | It is the **only** input to the ledger |
| Recovery ledger (`stock`, game side) | The physical inventory: `stock += delivered`, rounded down to micro-units, once per settled week | — |
| Economy goods ledger | The goods are used by the state when they arrive (government use), like the rest of the military budget's purchases. They never enter the economy's strategic reserves (`countryGood.reserves`), so the economy cannot sell, release or re-deliver them. | No |
| `TurnReport.countries[].governmentPurchases` and `armsDelivered` | Weekly statistics of everything the government bought: the ordinary military budget, administration and infrastructure, the personnel cost's goods, and replacement deliveries | No: not attributable |
| `armsStock` (`EconomyState.country.armsStock`, `TurnReport.countries[].armsStock`, engine `getCountry`) | An existing statistic: a slowly decaying sum (0.2% a week) of the government's purchases of the single "arms good". That is the good with the largest military share: `military_vehicles` on draft.3, `military` in the test world. It includes replacement deliveries of that good, once. | No: not attributable, one good only, and nothing reads it |

**What reads `armsStock`.** Nothing that affects the game:
- No engine mechanism reads it: not production, prices, stability, politics or occupation. It is saved with the economy state, included in the fingerprint, and shown in reports and the engine's `getCountry` snapshot.
- The session API's country view (`getCountryEconomy`) does not expose it.
- No game code reads it. Neither does Codex's adapter, which reads only receipts, funded shares and `getMilitaryResources`.

**What is never credited as equipment.** The adapter credits only the `delivered` quantities of the three land goods. Each of the following is spent but not credited:
- support goods;
- the personnel cost's goods;
- the ordinary military budget's purchases.

**Verified:**
- **Economy test.** "armsStock counts replacement deliveries once…": a delivery of 0.01 of the arms good raises `armsDelivered`, `armsStock` and `governmentPurchases` by exactly 0.01 against the same week without it. `armsDelivered` also holds the ordinary budget's purchases (more than twice the delivery), which is why it cannot be used for the ledger. The economy's strategic reserves are identical with and without the delivery.
- **Compatibility harness.** Every week, for every country, the ledger's `stock + issued × set quantity` grows by exactly the receipted land deliveries, rounded down to micro-units. There were no mismatches in 1,620 country-weeks (10.5). Rounding down keeps 0.99996–0.99999 of the delivered quantities.
- **Adapter.** It refuses a repeated or out-of-sequence receipt (`lastReceiptWeek`), so a receipt cannot be applied twice. This includes the copy kept in a saved session summary.

## 5. Worked accounting examples (real engine values)

**Setup:**
- France, immutable `scenarios/europe-2023/1.0.0-draft.3/week1.session.json`, advanced 11 weeks with no new effects; the order is placed in week 12.
- Reservation prices are `4 ×` the week-1 buying prices: small arms 3.72862, munitions 3.73101, military vehicles 3.73165.
- Without new effects, France's military spending in week 12 is 1.035101.
- Values are rounded to six significant figures. The script is listed in section 11.

**Order lines** (examples A, B and D; C orders the same quantities one week later):

| Good | Quantity | `maxUnitPrice` |
|---|---:|---:|
| fuels (support) | 0.1 | `null` |
| military vehicles | 0.01 | 3.73165 |
| munitions | 0.05 | 3.73101 |
| small arms | 0.02 | 3.72862 |

### A. Normal week: full funding, full delivery

`fundedShare 1`. Personnel cost 0.05.

| Line | ordered | funded | rejected | delivered | paid | paid ÷ delivered |
|---|---:|---:|---:|---:|---:|---:|
| fuels | 0.1 | 0.1 | 0 | 0.1 | 0.0909190 | 0.909190 |
| military vehicles | 0.01 | 0.01 | 0 | 0.01 | 0.00935472 | 0.935472 |
| munitions | 0.05 | 0.05 | 0 | 0.05 | 0.0467479 | 0.934959 |
| small arms | 0.02 | 0.02 | 0 | 0.02 | 0.0186927 | 0.934635 |

**Personnel cost:** planned 0.05; pay 0.0175 (0.05 × 0.35); goods 0.0324935; paid 0.0499935.
- The goods part is bought at the clearing price, which was slightly below the planning price. The money not used stays in the treasury.

**Counted once:**
- Military spending is 1.250809, which is 0.215708 above the no-effects week.
- The four `paid` values plus the personnel cost's `paid` add up to 0.215708, equal to 16 digits.

`paid ÷ delivered` is each good's clearing price: the price France pays as a buyer, freight and tariffs included. It is also the next week's buying price in `getMilitaryResources`.

### B. Reservation price refuses one line

As A, without the personnel cost. Military vehicles carry `maxUnitPrice 0.466457`, half the reference price, which is below the clearing price.

| Line | ordered | funded | rejected | delivered | paid |
|---|---:|---:|---:|---:|---:|
| military vehicles | 0.01 | 0.01 | 0.01 (`0.009999999999999992`) | 0 | 0 |
| others | as A | as A | 0 | as A | as A |

**Results:**
- The other lines are unchanged.
- The refused vehicles stay with the sellers and nothing is paid for them.
- Military spending is 1.191461: exactly the no-effects week plus the three paid lines (0.156360).
- No refused vehicle is paid for, and no other good replaces it.

### C. Partial funding

**Setup:**
- France's borrowing is switched off (`set-borrowing`), and its treasury is lowered, in a cloned state, to less than a week's planned spending.
- The order is placed in week 13 (`requestId "fra:13"`), with personnel cost 0.05.
- The treasury can pay `fundedShare 0.358700` of planned spending.

| Line | ordered | funded | delivered | paid |
|---|---:|---:|---:|---:|
| fuels | 0.1 | 0.0358700 | 0.0358700 | 0.0325884 |
| military vehicles | 0.01 | 0.00358700 | 0.00358700 | 0.00335269 |
| munitions | 0.05 | 0.0179350 | 0.0179350 | 0.0167536 |
| small arms | 0.02 | 0.00717400 | 0.00717400 | 0.00669954 |

**Personnel cost:** planned 0.05; pay 0.00627725 (= 0.05 × 0.35 × 0.358700); goods 0.0116400; paid 0.0179172.
- The funded share is applied once: to the order, to the personnel cost and to the rest of the budget.
- France's whole military spending that week is 0.448012.

**For the adapter:**
- The unfunded 64% of the order is not an obligation the economy keeps. The adapter's funding cut decides what happens to it (design 8.3 step 4).
- `funded` is exactly `ordered × fundedShare`.

### D. Shortage: partial delivery

As B's order, but with every reservation price at 4× and no personnel cost. In the same week, 97% of the stock of small arms, munitions and military vehicles is destroyed **in every region of the world**: France would otherwise simply import.

| Line | ordered | funded | rejected | delivered | paid | paid ÷ delivered |
|---|---:|---:|---:|---:|---:|---:|
| fuels | 0.1 | 0.1 | 0 | 0.1 | 0.0909190 | 0.909190 |
| military vehicles | 0.01 | 0.01 | 0 | 0.00209435 (20.9%) | 0.00195961 | 0.935665 |
| munitions | 0.05 | 0.05 | 0 | 0.0102527 (20.5%) | 0.00959663 | 0.936008 |
| small arms | 0.02 | 0.02 | 0 | 0.00412311 (20.6%) | 0.00385700 | 0.935455 |

**Results:**
- Only what arrived is paid for.
- `rejected` is 0, because the price stayed below the reservation price.
- The rest (about 79%) did not arrive. It stays owed in the adapter's ledger and is ordered again under pacing.
- Military spending is 0.965440, **below** the no-effects week: the shortage also cuts the ordinary military budget's purchases of the same goods, served pro rata with the replacement lines.

## 6. Paced procurement and the debt spikes (diagnostic fixture)

**What the fixture uses.** Pacing is game-side (Codex). `tests/mil00r-pacing.test.ts` holds a minimal adapter emulator so the economy side could be verified end to end through `advanceWeekTogether`, with the exact approved formula:

```
order[g] = min(opening owed[g] + new[g], new[g] + max(200 bp × opening owed[g], 2 × last week's delivered[g]))
```

The emulator is test code, not Codex's adapter. It checks, every week:
- that the economy settles exactly the quantity the formula gave;
- the `requestId` and `week`;
- the receipt identities.

**Pacing rule on worked examples** (opening backlog 100, 10 new; `test 1`):

| Opening owed | New | Last delivered | Order |
|---:|---:|---:|---:|
| 100 | 10 | 0 | 12 (10 + 2% × 100) |
| 100 | 10 | 5 | 20 (10 + 2 × 5) |
| 100 | 10 | 80 | 110 (capped at total owed) |
| 0 | 10 | 0 | 10 |
| 50 | 0 | 0 | 1 (a Hold week still probes) |

The study's historical variant, `2% × (opening + new)`, gives 12.2 for the first row, not 12. The test asserts the difference.

**Prolonged shortage and recovery** (fictional scenario, Alden; `test 2`):
- **Setup:**
  - Land equipment yields fall to 10% everywhere from week 4 and recover in week 44.
  - 25 new sets a week in weeks 2–70.
- **Results:**
  - 665 sets were owed when supply returned (peak 1,090).
  - 111 lines were skipped by the adapter's pre-filter and 3 refused by the economy at the reservation price.
  - The backlog was cleared in week 65.
  - Every set owed was delivered: nothing was lost or created.

**Debt-spike fixture** (`test 3`, about 25 s). This is BASKET-CALIBRATION.md's moderate shortage:
- **Scenario:**
  - draft.3 France from week 1, through `advanceWeekTogether`.
  - From week 13, the war start, every other country refuses to export military goods to France, and France's military industry keeps 30% of its yield.
  - 100 new sets a week at 0.4 per 100 sets in week-1 prices, plus a personnel cost of 0.05.
- **Modes compared:**
  - `none`: the same personnel cost and an empty request;
  - `backlog`: the whole owed balance ordered every week;
  - `paced`: the approved formula.

| Measure (weeks 13–156) | Whole backlog | Paced (approved) | Required |
|---|---:|---:|---|
| Largest weekly rise in gross debt, % of GDP | 8.97 | **0.419** | ≤ about 1 |
| Central-bank lending to the state (sum) | 391.3 | **0** | 0 |
| Extra treasury cash compared with `none`, max | — | 0.694 pp of GDP | see below |
| Extra treasury cash at week 156 | — | 0.068 pp of GDP | — |
| Sets delivered of 14,400 owed | 6,269 | 5,797 | — |

**Reading:**
- Whole-backlog orders reproduce the defect found on 2026-12-02. Paced orders remove both the debt spikes and the central-bank lending.
- Paced orders deliver 7.5% fewer sets in this shortage, because a smaller order wins less of the scarce output. This is the same direction as the study's −2.2 army points.
- An engine-level run of the same scenario found the spikes in weeks 47, 65, 88, 109, 132 and 155; the study found them in weeks 48, 68, 87, 108, 130 and 153.

**Design 8.5 "within rounding" wording: not met literally.** Under pacing, gross debt and debt net of cash differ by up to 0.69 points of GDP in short bursts, and by 0.07 points at the end.
- **Cause:** the engine's general cash rules, applied to orders that vary from week to week.
  - The treasury borrows to hold four extra weeks of planned spending in cash.
  - Money planned for goods that do not arrive is not spent, because payment is only for deliveries.
- **Not changed here:** that is the general treasury cash-planning mechanism, which the assignment excludes (ECO-REVIEW-01).
- Section 6.1 records the approved explicit bounds in place of "within rounding". The fixtures assert them.

### 6.1 Approved revised treasury-cash acceptance bounds

**Status: approved 2026-12-04 as provisional diagnostic acceptance criteria, not gameplay financing caps.** Design 8.5 is updated accordingly.

**Approved replacement wording for design 8.5,** in place of the former "within rounding" requirement:

> In the BASKET-CALIBRATION.md moderate shortage with paced orders, the extra treasury cash caused by replacement orders (gross debt minus debt net of cash, against the same run without orders, in points of annual GDP) must:
> - stay at or below **1.0 point** in every week;
> - average at most **0.30 points** from the war start (week 13);
> - exceed **0.25 points** for at most **10 consecutive weeks**;
> - be at most **0.25 points** at week 156.
>
> The other two requirements are unchanged: gross debt must not rise by more than **1 point** of GDP in any week, and central-bank lending to the state because of the orders must be **zero**.

**Measured** on every draft.3 country with divisions. The scenario is the same in each case: other countries stop exporting military goods to it from week 13, and its military industry keeps 30% of its yield. Orders (100 sets a week for France) and the personnel cost (0.05 for France) are scaled by the country's annual military budget against France's.

| Country | Largest weekly gross-debt rise | Extra cash, peak | Average, weeks 13–156 | Longest run above 0.25 | At week 156 | Central-bank lending |
|---|---:|---:|---:|---:|---:|---:|
| France | 0.419 | 0.694 | 0.173 | 5 weeks | 0.068 | 0 |
| Germany | 0.347 | 0.648 | 0.178 | 7 weeks | 0.044 | 0 |
| United Kingdom | 0.544 | **0.845** | **0.233** | 6 weeks | **0.074** | 0 |
| Italy | 0.345 | 0.456 | 0.101 | 3 weeks | 0.040 | 0 |
| Poland | 0.469 | 0.723 | 0.149 | 6 weeks | 0.047 | 0 |
| Türkiye | 0.338 | 0.502 | 0.133 | 5 weeks | 0.069 | 0 |
| **Approved bound** | **≤ 1.0** | **≤ 1.0** | **≤ 0.30** | **≤ 10 weeks** | **≤ 0.25** | **0** |

Points of annual GDP. Bold marks the worst measured value.

**Reading:**
- The worst case, the United Kingdom, keeps 15% headroom on the peak and 22% on the average. The bounds leave room for ordinary variation without accepting a return of the 2026-12-02 defect: whole-backlog orders reach 8.97 points in one week.
- The extra cash comes in bursts of 3–7 weeks and is almost gone by week 156. It never brings central-bank lending.
- If ECO-REVIEW-01 changes the cash rule, these measurements should be repeated. The bounds would then be expected to tighten.

**Where they are tested:**
- The bounds are `TREASURY_CASH_BOUNDS` in `economy-engine/tests/mil00r-emulator.ts`.
- France is checked in the fast suite (`npm test`, `tests/mil00r-pacing.test.ts`).
- The five other countries are checked in `npm run test:long`, in about 80 seconds.

## 7. Verification

All runs are on the final tested commit of this branch (after the merge of `main` `0355a3c`), on Node 22. The final verification changed tests, tools and documents only: engine, game and scenario code are identical to the previous commit `f23651c`.

| Check | Result |
|---|---|
| Economy suite, `npm test` in `economy-engine` | **241/241 pass**, including the 23 new tests |
| Game suite, `npm test` | **262/262 pass**, including Codex's 19 adapter tests (`src/game/recovery.test.ts`, also 19/19 on their own) |
| `npm run typecheck` in `economy-engine` | pass |
| `npm run build` (root) | pass |
| `npm run build -- --mode world04-local` | pass |
| `npm run test:long` in `economy-engine` | **3/3 pass**: the existing long test, the new 10,000-week test, and the treasury-cash bounds for five countries (6.1) |
| New 10,000-week test | worst audit error 4.66e-14; military lines delivered in 29,375 and refused in 627 country-weeks; 30,000 receipts; a save after 5,000 weeks replays the next 500 exactly |
| Adapter compatibility (`docs/military/tools/mil00r_adapter_compat.ts`) | as merged: 6 of 10 scenarios, the rest stop at D1 (exit status 1); `--patch-d1`: 10 of 10, every weekly check holding (exit status 0). Section 10 |
| Saved sessions across versions (contract `1.0.0`) | a `main` save continues identically on this branch; saves without the new effects are byte-identical; `main` loads a save with receipts (section 9) |

**Legacy behaviour is unchanged:**
- **Golden fingerprint.** The economy's golden fingerprint test passes.
- **draft.3 replay.** A 60-week replay on draft.3 produced the same weekly fingerprints on this branch and on `main` `0355a3c` (and, before the merge, `07c1f86`). It covered France as the player, `military-procurement`, mobilisation, a production shock and `set-spending`.
  - Last fingerprint: `4e97d8e435760fce`.
  - Save hash: `7623c38673a7f709` (2,006,926 bytes).
- **Unchanged without the new effects:**
  - no `replacementReceipts` key appears in reports, summaries or saved sessions (tested);
  - an empty request and a zero personnel cost leave the state byte-identical (tested).

**Economy acceptance tests** (`tests/mil00r-economy.test.ts`):

| Area | What is checked |
|---|---|
| Funding | full, partial (pay = value × 0.35 × share exactly) and zero |
| Delivery | full, partial and zero; nothing paid for what did not arrive |
| Competing purchases | pro rata with the government's own purchases (equal fill to 1e-12), and with procurement priority |
| Competing governments | each receipt reflects its own share; independent of effect order |
| Reservation price | equal to the clearing price: accepted, identical state; just below it, or 0: refused, with household purchases unchanged, the goods kept by the sellers and other lines unaffected; no maximum: never refused |
| Physical quantities and payments | `paid` = Σ delivered × clearing price; spending counted once in military spending and the audits |
| Recurring personnel cost | three weeks; pay and goods; the budget share unchanged |
| Personnel cost paid above plan (3.4) | the funded share, borrowing and central-bank lending unchanged by clearing costs; cash pay exact; debt change = borrowed − repaid; treasury never negative; partial funding with borrowing off: no new money, spending within the opening cash and the week's revenue |
| `armsStock` (4.1) | a replacement delivery raises `armsDelivered`, `armsStock` and government purchases by exactly the delivery; the statistic also holds ordinary purchases; the economy's strategic reserves unchanged |
| No duplicates | a second request or a repeated good is refused; a receipt appears only in its own week |
| Atomic rollback | invalid inputs leave both states untouched; a failing game step in `advanceWeekTogether` too |
| Deterministic receipts | permutations of countries and lines give the same state and the same receipts |
| Save and restore | receipts survive in the saved summary; a restored session continues identically |
| Read-only view | `getMilitaryResources` values, including `annualMilitaryBudget`; the session unchanged by the call |
| Report options | receipts with `report: 'none'` as well |

## 8. Performance

**What was measured:**
- `scripts/economy/bench_mil00_node.ts` runs 156 weeks with 61 zones and 90 divisions, with and without `--land-v2`.
- `npm run bench` is the economy benchmark.

**How:**
- Branch and `main` ran on the same machine, alternately, with nothing else running.
- The new code is idle unless the effects are sent, which these benchmarks do not do.
- `main` was `0355a3c` after the synchronisation, and `07c1f86` before it. Both have identical economy code.

**Final round, on the final tested commit `f35b816`.** Engine, game and scenario code are identical to `f23651c`. Branch and `main` `0355a3c` ran alternately: two rounds of land runs and one economy run each; ms.
- **Land: all 16 runs passed every limit.**
  - Median week: branch 46.3–52.6, `main` 47.6–51.5.
  - Highest values: 95th percentile 90.3, slowest week 237, save and restore 153.
  - Start: 397 once, on `main` (a cold start); otherwise at most 75.
- **Economy benchmark,** branch against `main`. The audit errors are identical.

| World | Branch | `main` |
|---|---:|---:|
| Meridian, legacy 7 goods | 1.13 | 1.29 |
| Meridian, catalogue 31 goods | 3.38 | 4.12 |
| Generated 30 zones, 31 goods | 14.68 | 14.25 |
| Generated 60 zones, 31 goods | 45.69 | 43.12 |
| Generated 120 zones, 31 goods | 160.04 | 164.00 |

The earlier rounds below show the same picture.

**Land benchmark** (after the synchronisation; two rounds each; ms):
- **Limits:** start 1,000, median week 250, 95th percentile 500, slowest week 1,000, save and restore 1,000.
- **All 16 runs passed every limit.** Highest observed values: 95th percentile 97.9, slowest week 262, start 68, save and restore 182.

| Rules, mode | Branch: median week | `main`: median week | Branch: slowest week | `main`: slowest week |
|---|---:|---:|---:|---:|
| v1, calm | 47.4 / 49.1 | 48.7 / 47.8 | 262 / 224 | 197 / 224 |
| v1, heavy orders | 53.1 / 50.3 | 49.6 / 49.3 | 186 / 145 | 129 / 164 |
| v2, calm | 47.7 / 47.2 | 47.4 / 46.9 | 209 / 237 | 206 / 260 |
| v2, heavy orders | 48.8 / 49.8 | 49.2 / 53.1 | 140 / 128 | 177 / 208 |

Before the synchronisation, 12 further runs against `07c1f86` also passed every limit.

**Economy benchmark** (`npm run bench`, ms per week; range of four runs each: three before the synchronisation and one after):

| World | Branch | `main` |
|---|---:|---:|
| Meridian, legacy 7 goods | 1.05–1.28 | 1.05–1.21 |
| Meridian, catalogue 31 goods | 3.32–3.64 | 3.49–4.06 |
| Generated 30 zones, 31 goods | 14.1–16.3 | 13.3–16.1 |
| Generated 60 zones, 31 goods | 43.4–48.5 | 44.5–50.1 |
| Generated 120 zones, 31 goods | 162.8–180.1 | 156.9–184.3 |

**Weekly timing on draft.3** (80 weeks after warm-up; eight alternating pairs; the median week of each run):

| | Branch | `main` |
|---|---:|---:|
| Median of the eight runs | 46.7 | 49.1 |
| Range | 44.7–59.4 | 42.7–83.2 |
| Faster in | 3 pairs | 5 pairs |

**Reading:**
- **Noise dominates.** Run-to-run noise on this shared machine (often ±10–20%, more in single runs) is larger than any difference between the branch and `main`, in both directions.
- **No overhead is measurable, as expected.** When the effects are not used, the new code adds a few thousand array resets and comparisons per week: microseconds against a 45 ms week.
- **Audit errors** are identical on the branch and `main` in every world and run (at most 6.0e-14).
- **Housekeeping:** `npm run bench` rewrites `economy-engine/reports/BENCHMARK.md`. That file was restored and is not part of this change.

**Cost of the new effects themselves:** about 58–65 ms per week on draft.3 (the whole economy: 21 countries, 61 regions) with whole-backlog orders, paced orders or none for France. The three runs were concurrent, so this is only an indication; no difference between them was visible.

**Not measured:** nothing was measured on an iPhone.

## 9. Deviations from the design and remaining limitations

- **`gdpDeflator`, not `priceIndex` (D3, accepted).** Design 8.2 names a `priceIndex` "relative to week 1". The economy does not store week-1 values. The view returns the deflator itself, and the bridge divides by the frozen week-1 value. The ratio is identical.
- **Receipts only for countries with a request.** This matches the adapter, which expects no receipt in a personnel-cost-only week (D7).
- **`armsStock` and `governmentBought` include replacement deliveries.** They are existing statistics. Nothing in the engine or the game reads them, and the ledger credits receipts only, so nothing is counted twice (4.1).
- **Personnel goods at clearing prices (D1, accepted).** The goods part of the personnel cost is bought at the week's clearing prices, like the rest of the military budget, and can fall short in a shortage.
  - `personnelCost.paid` is therefore 0.806–1.022 times `planned × fundedShare` in the compatibility runs. Example A: 0.0499935 for 0.05.
  - The treasury and funding invariants hold when it is above plan (3.4).
  - Until Codex corrects the adapter, as accepted, the merged adapter refuses weeks where the ratio is above 1.
- **Refused goods under procurement priority.** With priority on, goods refused at the reservation price go back to the sellers, not to other buyers in that market. The same holds without priority. Clearing prices are not recomputed.
- **Several markets per country.** A country with several markets can have a line accepted in some and refused in others. The receipt then shows both `rejected` and `delivered`.
- **Redenomination.** Money values in effects are not converted if a currency redenomination happens in the same week. This is existing engine behaviour for all money effects.
- **Extra treasury cash under pacing.** Up to 0.85 points of GDP across the six countries, in bursts of at most 7 weeks (6.1). The design's "within rounding" wording is not met literally. The replacement bounds are approved in 6.1. Changing the cash rule itself belongs to ECO-REVIEW-01.
- **Contract version `1.0.0`, kept as accepted: backward compatibility verified.**
  - The change is additive: two new effects, an optional summary field, a new read-only function, and a new view field.
  - Scenario packages record 1.0.0 and load unchanged.
  - A session saved on `main` `0355a3c` loads on this branch and continues byte-identically.
  - A session saved on this branch without the new effects is byte-identical to `main`'s.
  - `main` also loads a branch session whose summary holds receipts. It keeps the extra field and ignores it.
- **Receipt timing: resolved.** PR #51 changed MIL-00R-LAND's handoff to the approved post-settlement step, which Codex's adapter implements (`settleRecoveryWeek`).
- **Not the integration.** The compatibility check (section 10) uses Codex's real adapter, but not ENGINE-B. Still to be built and run:
  - the game bridge;
  - joint game and economy saves;
  - the interface;
  - the integration oracle on draft.3.
- **Not activated.** `strategic-land-v2` and `mil00r-v1` remain inactive for ordinary matches. Physical iPhone acceptance is still required before activation.

## 10. Compatibility with Codex's recovery adapter (MIL-00R-ENGINE-A)

**Method.** `docs/military/tools/mil00r_adapter_compat.ts` is a reproducible harness kept for Codex. It drives Codex's adapter **unchanged** through the economy's `advanceWeekTogether`, with real receipts. It uses `planRecovery`, `applyRecovery` with the game's `advanceTurn`, and `settleRecoveryWeek`.
- **World:** the fictional world of the adapter's own fixtures. Alden is human, on Increased; Belora and Cyrin follow the adapter's AI rule.
- **Inputs:** the mapping in section 4 (accepted D2, D3 and D5).
- **Weekly checks** for every country (10.5):
  - the treasury and funding invariants of 3.4;
  - the ledger against the receipts (4.1).
- **`--patch-d1`** previews the accepted D1 correction in a temporary copy of the game code. The checkout is never modified, and the copy is deleted on exit.
- **Exit status:**
  - 0 when every scenario settles every week and every check holds;
  - 1 otherwise, as merged, because of D1;
  - 0 is expected once Codex's correction is merged, without `--patch-d1`.
- **Deterministic:** the output has no paths or timings, so a rerun can be compared line by line with 10.1–10.5.
- **Not ENGINE-B:** it is a diagnostic, not wired into the game bridge or saves.

**Two kinds of fixture:**
- The fictional game's own divisions (one per country, at 1,000 PE). Recruitment never exceeds funded strength, so the adapter sends no personnel cost.
- Every division at 25,000 PE, as in the adapter's own fixtures. Increased recruitment exceeds funded strength from week 1, so the adapter sends the 0.6 personnel cost.

### 10.1 Results with the adapter as merged

| Scenario | Weeks settled | Receipts | Lines | Partial | Refused (E-18) | Partly funded | Personnel cost: with receipt / alone | AI Hold weeks | Refused week |
|---|---:|---:|---:|---:|---:|---:|---|---:|---|
| normal supply | 60 of 60 | 180 | 1,620 | 14 | 0 | 0 | 0 / 0 | 0 | none |
| partial funding, weeks 5–12 | 40 of 40 | 120 | 1,080 | 30 | 0 | 36 | 0 / 0 | 0 | none |
| shortage, weeks 5–25, then recovery | 60 of 60 | 138 | 956 | 185 | 32 | 0 | 0 / 0 | 66 | none |
| shortage with procurement priority | 60 of 60 | 138 | 956 | 183 | 32 | 0 | 0 / 0 | 66 | none |
| reservation price just above the market | 40 of 40 | 108 | 757 | 142 | 19 | 0 | 0 / 0 | 26 | none |
| AI at war, shortage | 60 of 60 | 146 | 1,002 | 186 | 30 | 0 | 0 / 0 | 58 | none |
| full strength: normal supply | **0 of 60** | 1 | 9 | 1 | 0 | 0 | 1 / 0 | 0 | week 1: `Recovery: inconsistent personnel cost` |
| full strength: partial funding | **0 of 40** | 1 | 9 | 1 | 0 | 0 | 1 / 0 | 0 | week 1: same |
| full strength: shortage | **0 of 60** | 1 | 9 | 1 | 0 | 0 | 1 / 0 | 0 | week 1: same |
| full strength: shortage with priority | **0 of 60** | 1 | 9 | 1 | 0 | 0 | 1 / 0 | 0 | week 1: same |

**Without a personnel cost, everything is compatible.** The adapter accepted all 830 receipts and 6,371 lines, including:
- 740 partial deliveries;
- 113 refusals at the reservation price;
- 36 partly funded receipts;
- procurement priority;
- AI Hold periods under shortage.

### 10.2 Results with the one-line change proposed for D1

`--patch-d1` runs a temporary copy of the game code in which only this line of `src/game/recovery/equipment.ts` differs. It checks the cash pay instead of the total. This is the proposal; the exact form of the check is Codex's choice in its next assignment.

```diff
-        && near(cost.pay + cost.goods, cost.paid) && (cost.paid <= cost.planned * share || near(cost.paid, cost.planned * share)),
+        && near(cost.pay + cost.goods, cost.paid) && (cost.pay <= cost.planned * share || near(cost.pay, cost.planned * share)),
```

| Scenario | Weeks settled | Receipts | Lines | Partial | Refused | Partly funded | Personnel cost: with receipt / alone | Personnel paid ÷ (planned × funded share) |
|---|---:|---:|---:|---:|---:|---:|---|---|
| full strength: normal supply | 60 of 60 | 11 | 91 | 4 | 0 | 0 | 11 / 49 | 1.0012–1.0099 |
| full strength: partial funding | 40 of 40 | 40 | 360 | 16 | 0 | 36 | 40 / 0 | 0.9756–1.0217 |
| full strength: shortage | 60 of 60 | 26 | 137 | 46 | 3 | 0 | 26 / 34 | 0.8062–1.0080 |
| full strength: shortage with priority | 60 of 60 | 26 | 136 | 43 | 3 | 0 | 26 / 34 | 0.8062–1.0084 |

The six scenarios without a personnel cost are identical to 10.1. With the change, every scenario settles every week:
- 103 weeks with a personnel cost and a receipt, plus 117 personnel-cost-only weeks with no receipt;
- `paid` was above `planned × fundedShare` in 41 of the 103 (11, 20, 5 and 5 in the four scenarios).

### 10.3 Start conditions on draft.3 (immutable package)

- **Funded share.** The week-1 funded share is exactly 1 in all 21 countries, as `planRecovery` requires for week 1.
- **Opening basis.** `openingBasis` accepts the week-1 views of all six countries with divisions.
- **Ledger precision.** One PE's equipment set is stored in whole micro-units:

| Country | Divisions | Annual military budget | One PE's set, micro-units: small arms / munitions / vehicles | Largest rounding against 6:12:15 |
|---|---:|---:|---|---:|
| France | 15 | 53.819 | 16 / 32 / 40 | 0.36% |
| Germany | 13 | 52.477 | 18 / 36 / 45 | 0.26% |
| United Kingdom | 14 | 66.530 | 21 / 42 / 53 | 0.68% |
| Italy | 15 | 31.031 | 9 / 18 / 23 | 1.89% |
| Poland | 13 | 27.416 | 9 / 19 / 23 | 3.10% |
| Türkiye | 20 | 46.508 | 10 / 20 / 25 | 2.05% |

### 10.4 Discrepancies

Resolutions D1–D7 were accepted on 2026-12-03 (section 11).

| # | Discrepancy | Effect | Resolution |
|---|---|---|---|
| **D1** | The adapter's `receive` requires `personnelCost.paid ≤ planned × fundedShare`. The economy buys the cost's goods part (65%) at the week's clearing prices, as design 8.2 specifies ("spent like the military budget"), so `paid` moves with prices. | **Blocking.** The week is refused whenever military goods prices rise between planning and clearing. At full strength under normal supply, that happens in week 1 (+0.12%). | **Accepted:** Codex corrects the adapter in its next assignment, for example by checking the cash part (diff in 10.2, verified: every scenario settles). The economy keeps actual clearing-price accounting: the receipt reports `paid`, `pay` and `goods` exactly, and the treasury invariants hold (3.4). |
| D2 | `EconomyWeekSummary.week` is the new session week (W+1). `RecoverySummary.week` is the settled week W. | None, if mapped. | **Accepted:** ENGINE-B maps the session cursor to the settled week, `summary.week − 1`. The receipts already carry `week = W`, which the adapter checks. |
| D3 | Design 8.2 names `priceIndex`; the view gives `gdpDeflator`. The adapter's opening inputs have no field for the week-1 deflator. | ENGINE-B must keep the week-1 deflator. | **Accepted:** `priceIndex = gdpDeflator ÷ the frozen week-1 gdpDeflator`, kept with ENGINE-B's frozen opening inputs. |
| D4 | The adapter needs the week-1 annual military budget, which no public view exposed. | It would have required reading internal engine state. | **Accepted and done here:** `MilitaryResourcesView.annualMilitaryBudget` stays in the read-only view (additive). |
| D5 | `WeeklyResources.marketAccess` is not defined in the economy contract. | The AI's Hold rule depends on it. | **Accepted:** the AI funding rule uses sovereign bond-market access, `getCountryEconomy(…).marketAccess`. That is the condition [MIL-00R-DESIGN.md](MIL-00R-DESIGN.md) 4.4 names next to the funded share. |
| D6 | The adapter stores one PE's set in whole micro-units: 9–53 on draft.3 (10.3). | Ordered and credited quantities deviate from 6:12:15 by up to 3.1% (Poland). The economy settles exactly what it is sent. | **Accepted:** Codex improves the adapter's ledger precision before activation, for example with a finer unit or quantities per complete set. Not changed here. |
| D7 | A personnel-cost-only week: is a receipt expected? | None. | **Accepted:** no replacement receipt in personnel-cost-only weeks. The adapter expects none and the economy sends none. Verified in 117 weeks. |

**Compatible as merged:**
- **Effects:**
  - the adapter's effects pass the economy's validation unchanged, including `set-mobilization` in millions of workers;
  - `requestId` is `"<countryId>:<W>"` on both sides.
- **Receipts:**
  - the receipt types are field-for-field identical;
  - `ordered` and `maxUnitPrice` are echoed exactly, as the adapter's `===` checks require;
  - `funded`, `delivered + rejected ≤ funded`, `paid ≤ delivered × maxUnitPrice` and `delivered ≤ ordered` hold within the adapter's tolerances.
- **Funded share:** it is identical, to the last bit, in the receipt, the country view and `getMilitaryResources`. One engine assignment produces all three.
- **Support goods:** support payments are reported at actual transaction prices, which the adapter uses to discharge its support backlog.

### 10.5 Weekly checks (every country, every settled week)

These are the checks listed in the harness header. They were run with `--patch-d1`, so every scenario settled every week.

| Scenario | Country-weeks | Lowest treasury | Largest stock-flow gap | Largest pay error | Debt ≠ borrowed − repaid (weeks paid above plan) | Ledger ≠ receipts | Credited ÷ delivered |
|---|---:|---:|---:|---:|---:|---:|---:|
| normal supply | 180 | 33.952 | 1.9e-14 | 0 | 0 | 0 | 0.999987938 |
| partial funding, weeks 5–12 | 120 | 8.554 | 2.0e-14 | 0 | 0 | 0 | 0.999980559 |
| shortage, weeks 5–25, then recovery | 180 | 33.750 | 2.1e-14 | 0 | 0 | 0 | 0.999979307 |
| shortage with procurement priority | 180 | 33.734 | 1.5e-14 | 0 | 0 | 0 | 0.999980781 |
| reservation price just above the market | 120 | 34.395 | 1.5e-14 | 0 | 0 | 0 | 0.999964358 |
| AI at war, shortage | 180 | 34.685 | 2.2e-14 | 0 | 0 | 0 | 0.999982253 |
| full strength: normal supply | 180 | 32.852 | 1.3e-14 | 2.8e-15 | 0 | 0 | 0.999992832 |
| full strength: partial funding | 120 | 8.483 | 1.5e-14 | 2.7e-15 | 0 | 0 | 0.999959023 |
| full strength: shortage | 180 | 32.831 | 1.9e-14 | 2.0e-15 | 0 | 0 | 0.999980875 |
| full strength: shortage with priority | 180 | 32.833 | 1.2e-14 | 2.3e-15 | 0 | 0 | 0.999976841 |

**Columns:**
- **Stock-flow gap:** the treasury change against `borrowed − repaid + balance`, relative.
- **Pay error:** the cash pay against `planned × 0.35 × funded share`, relative.
- **Credited ÷ delivered:** micro-units credited by the ledger against the receipted deliveries × 10⁶. The shortfall is rounding down, below 0.005%.

**As merged** (without `--patch-d1`), the six scenarios without a personnel cost give identical rows. The four full-strength scenarios stop in week 1 (D1) after 3 country-weeks, with every check holding.

## 11. Accepted resolutions and remaining questions

**Accepted on 2026-12-03:**

| # | Resolution | Who acts |
|---|---|---|
| D1 | Correct the recovery adapter's personnel-cost check in the next Codex assignment. Keep actual clearing-price accounting in the economy. | Codex (next assignment); `--patch-d1` previews it |
| D2 | Map the session cursor to the settled week (`summary.week − 1`). | ENGINE-B |
| D3 | `priceIndex` = GDP deflator ÷ its frozen opening (week-1) value. | ENGINE-B |
| D4 | Keep `annualMilitaryBudget` in the read-only view. | Done here |
| D5 | The AI funding rule uses sovereign bond-market access (`marketAccess`). | ENGINE-B |
| D6 | Improve the adapter's ledger precision before activation. | Codex, before activation |
| D7 | No replacement receipt for personnel-cost-only weeks. | Already so on both sides |
| Contract | Keep `INTEGRATION_CONTRACT_VERSION` at `1.0.0`. Backward compatibility is verified (section 9). | — |

**Final approval (2026-12-04):** the six treasury-cash bounds in 6.1 are approved, together with the economy implementation and conditional squash merge. ENGINE-B is authorized, including D1 and D6; ECO-REVIEW-01 remains separate. Integrated settlement and activation are not yet accepted.

## 12. Reproduce

```bash
cd economy-engine && npm test
```

```bash
cd economy-engine && node --experimental-strip-types --test tests/mil00r-economy.test.ts tests/mil00r-pacing.test.ts
```

```bash
cd economy-engine && npm run test:long
```

```bash
cd economy-engine && npm run typecheck
```

```bash
npm test && npm run build && npm run build -- --mode world04-local
```

```bash
node --experimental-strip-types scripts/economy/bench_mil00_node.ts && node --experimental-strip-types scripts/economy/bench_mil00_node.ts --land-v2
```

**Compatibility harness, for Codex.** These commands take about two minutes each.

The adapter as merged gives 10.1 and 10.5 and exits with status 1, because of D1:

```bash
node --experimental-strip-types docs/military/tools/mil00r_adapter_compat.ts
```

The accepted D1 correction, previewed in a temporary copy, gives 10.2 and 10.5 and exits with status 0:

```bash
node --experimental-strip-types docs/military/tools/mil00r_adapter_compat.ts --patch-d1
```

**After Codex's correction is merged,** the first command should exit with status 0. `--patch-d1` will then refuse to run, saying the check has changed.
- To run part of the set, add `--only <scenario name prefix>`.
- To test another checkout, add `--root <dir>`.

**The worked examples in section 5** come from a short script (not committed). It:
- loads the draft.3 session;
- advances 11 weeks with `advanceEconomyWeek`;
- sends the effects shown.

Example C turns borrowing off with `set-borrowing` and lowers the treasury in a cloned state. Example D adds `destroy-stock` (fraction 0.97) for the three land-equipment goods in every region.
