# MIL-00R-ECONOMY · Implementation report: physical replacement purchases, receipts and personnel cost

**Status: review only (draft pull request).** This adds the economy-engine side of the contract in [MIL-00R-ECONOMY-DESIGN.md](MIL-00R-ECONOMY-DESIGN.md) section 8.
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

A new read-only function, `getMilitaryResources`, gives the adapter the figures it plans with: last week's funded share, prices, the military goods mix, population and labour force.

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
| `economy-engine/src/integration/session.ts` and `index.ts` | `EconomyWeekSummary.replacementReceipts`, `getMilitaryResources`, `MilitaryResourcesView`, exported types; the session loader also rejects a malformed receipts field. |
| `economy-engine/ECONOMY_INTEGRATION.md`, `economy-engine/INTEGRATION_API.md` | The two effects and the new function. |
| `economy-engine/tests/mil00r-economy.test.ts` | 18 economy acceptance tests (new). |
| `economy-engine/tests/mil00r-pacing.test.ts` | 3 tests: the pacing rule, prolonged shortage and recovery, and the diagnostic debt-spike fixture (new). |
| `economy-engine/tests/long/mil00r-long.test.ts` | 10,000-week conservation, receipt and save test (new, `npm run test:long`). |
| `docs/military/MIL-00R-ECONOMY.md`, `STATUS.md`, `TASKS.md` | This report and status entries. |

**Not changed:**
- the saved economy state format (`serializeEconomy`);
- scenario packages and existing saves;
- game code under `src/`;
- the player's military budget, and the treasury cash-planning rule (ECO-REVIEW-01);
- `INTEGRATION_CONTRACT_VERSION` (still `1.0.0`; see section 9).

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
}
```

**Use:**
- **Reference prices.** At match creation, store `buyPrices` as the E-17 reference prices, and `gdpDeflator` as the week-1 deflator. The reservation price is `4 × reference price` from `mil00r-v1`.
- **Price index.** The design's `priceIndex` is `gdpDeflator / week-1 gdpDeflator`. Section 9 explains why the view returns the deflator itself.
- **Read-only.** The function changes nothing: the session, state and summary are identical after the call (tested).

**Values on draft.3 France, week 1:**

| Figure | Value |
|---|---|
| `gdpDeflator` | 0.853929 |
| `buyPrices` | small arms 0.932154; munitions 0.932753; military vehicles 0.932914; fuels 0.911184 |
| `population`, `labourForce` | 66.2728, 31.8110 |
| `militaryMix` | fuels 0.13, electronic components 0.04, vehicles 0.06, processed food 0.06, small arms 0.06, munitions 0.12, military vehicles 0.15, military aircraft 0.14, naval vessels 0.10, general services 0.10, tech services 0.04 (sum 1) |

## 4. Integration instructions (recovery adapter)

These follow the approved one-week contract (design 8.3). The economy side imposes nothing beyond it.

1. **Match creation.** Call `getMilitaryResources` for every participating country and store `buyPrices` as reference prices and `gdpDeflator` as the week-1 deflator, in the versioned recovery state. Use fixed point there, as the design requires.
2. **Planning (turn of week W).**
   - Use only the ledger and `getMilitaryResources(S_W, c)`, which describes week W−1.
   - Apply the approved pacing per equipment good: `min(total owed, new obligations + max(2% × opening owed, 2 × last week's delivered))`, where `opening owed` is the backlog before this week's new obligations.
   - Do not order lines whose last buying price is above their reservation price.
   - Build at most one `replacement-procurement` per country, with `requestId = "<countryId>:<W>"`.
     - Equipment lines carry `maxUnitPrice = 4 × reference price`.
     - Support goods carry `maxUnitPrice: null`. Their quantities are the support value divided by last week's buying prices.
   - Build at most one `military-personnel-cost` per country.
   - Sort effects by country and lines by good. The receipts are sorted anyway, and the result does not depend on the order (tested).
3. **Combined week.** Pass the effects to `advanceWeekTogether` with the game step, as today.
4. **Post-settlement step,** once, inside the same turn:
   - **Receipt checks.** Read `next.session.summary.replacementReceipts`. For each country that ordered, find its receipt and check:
     - `requestId` and `week = W`;
     - `ordered` equals what was planned;
     - the identities in 3.2.

     Check them on the floating-point numbers **before** converting to fixed point.
   - **Ledger.** Apply `delivered` to the ledger (`owed −= delivered`; `stock += delivered`), and the funded share `fundedShare` to the cohort.
   - **Rounding.** Convert to fixed point with one rounding rule (for example floor for `delivered` and ceil for `owed`) so the ledger can never credit more than arrived.
   - **Failure.** If any check fails, throw: the whole week is refused and both old states are kept.
5. **Never apply a receipt twice.** The saved session summary still contains the last week's receipts after a save and reload. That copy is information only: the ledger's `lastReceiptWeek` already includes it.
6. **Do not use `armsStock` or `governmentBought`.** These existing engine figures include replacement deliveries (section 9). The receipt is the only source for the ledger.
7. **Tests only:** the integration fixture injects an embargo by editing a cloned economy state (other countries' export sanctions). Game code should use the ordinary `set-sanction` commands of the countries concerned.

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
- **Cause:** the engine's general rule of holding four extra weeks of planned spending in cash, applied to the paced orders.
- **Not changed here:** that is the general treasury cash-planning mechanism, which the assignment excludes (ECO-REVIEW-01).
- The fixture asserts the actual bounds instead: at most 1 point, and at most 0.25 points at the end.

## 7. Verification

All runs are on this branch on Node 22.

| Check | Result |
|---|---|
| Economy suite, `npm test` in `economy-engine` | **239/239 pass**, including the 21 new tests |
| Game suite, `npm test` | **243/243 pass** |
| `npm run typecheck` in `economy-engine` | pass |
| `npm run build` (root) | pass |
| `npm run build -- --mode world04-local` | pass |
| `npm run test:long` in `economy-engine` | pass: the existing 10,000-week test and the new one |
| New 10,000-week test | worst audit error 4.66e-14; military lines delivered in 29,375 and refused in 627 country-weeks; 30,000 receipts; a save after 5,000 weeks replays the next 500 exactly |

**Legacy behaviour is unchanged:**
- **Golden fingerprint.** The economy's golden fingerprint test passes.
- **draft.3 replay.** A 60-week replay on draft.3 produced the same weekly fingerprints on this branch and on `main` `07c1f86`. It covered France as the player, `military-procurement`, mobilisation, a production shock and `set-spending`.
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
| No duplicates | a second request or a repeated good is refused; a receipt appears only in its own week |
| Atomic rollback | invalid inputs leave both states untouched; a failing game step in `advanceWeekTogether` too |
| Deterministic receipts | permutations of countries and lines give the same state and the same receipts |
| Save and restore | receipts survive in the saved summary; a restored session continues identically |
| Read-only view | `getMilitaryResources` values; the session unchanged by the call |
| Report options | receipts with `report: 'none'` as well |

## 8. Performance

`scripts/economy/bench_mil00_node.ts` runs 156 weeks with 61 zones and 90 divisions, with and without `--land-v2`. `npm run bench` is the economy benchmark.

Both branches ran on the same machine, one after the other. The new code is idle unless the effects are sent, which these benchmarks do not do.

**Land benchmark** (`bench_mil00_node.ts`, 156 weeks, 61 zones, 90 divisions; median week in ms):
- **Limits:** start 1,000, median week 250, 95th percentile 500, slowest week 1,000, save and restore 1,000.
- **All runs passed every limit:** 6 on the branch and 6 on `main`.

| Rules, mode | Branch: median week | `main`: median week | Branch: slowest week | `main`: slowest week |
|---|---:|---:|---:|---:|
| v1, calm | 50.3 | 60.2 | 251 | 227 |
| v1, heavy orders | 52.6 | 49.6 | 160 | 139 |
| v2, calm (two runs) | 48.3 / 58.0 | 48.8 / 47.6 | 245 / 284 | 245 / 289 |
| v2, heavy orders (two runs) | 57.2 / 62.2 | 49.8 / 54.9 | 195 / 152 | 202 / 139 |

**Economy benchmark** (`npm run bench`, ms per week; range of three runs each, alternating branch and `main`):

| World | Branch | `main` |
|---|---:|---:|
| Meridian, legacy 7 goods | 1.05–1.17 | 1.06–1.21 |
| Meridian, catalogue 31 goods | 3.51–3.64 | 3.49–4.06 |
| Generated 30 zones, 31 goods | 14.1–16.2 | 13.3–15.5 |
| Generated 60 zones, 31 goods | 43.4–48.5 | 47.3–50.1 |
| Generated 120 zones, 31 goods | 162.8–180.1 | 156.9–174.2 |

**Weekly timing on draft.3** (80 weeks after warm-up, five runs each, alternating): median week 46.4 ms on the branch (runs 44.7–57.7) and 50.1 ms on `main` (runs 44.5–83.2).

**Reading:**
- Run-to-run noise on this shared machine (up to ±20%, and more in single runs) is larger than any difference between the branch and `main`.
- No overhead is measurable. That is expected: when the effects are not used, the new code adds only a few comparisons per market.
- Audit errors are identical on the branch and `main` in every world and run (at most 6.0e-14).
- `npm run bench` rewrites `economy-engine/reports/BENCHMARK.md`; that file was restored and is not part of this change.

**Cost of the new effects themselves:** about 58–65 ms per week on draft.3 (the whole economy: 21 countries, 61 regions) with whole-backlog orders, paced orders or none for France. The three runs were concurrent, so this is only an indication; no difference between them was visible.

**Not measured:** nothing was measured on an iPhone.

## 9. Deviations from the design and remaining limitations

- **`gdpDeflator`, not `priceIndex`.** Design 8.2 names a `priceIndex` "relative to week 1". The economy does not store week-1 values, so the view returns the deflator itself, and the adapter stores the week-1 value (section 4, step 1). The ratio is identical.
- **Receipts only for countries with a request.** See 3.2.
- **`armsStock` and `governmentBought` include replacement deliveries.** They are existing engine figures (the arms stock reported per country), and the game does not use them for MIL-00R. The adapter must not add them to its ledger.
- **Personnel goods at clearing prices.** They are bought at clearing prices and can fall short in a shortage, so `personnelCost.paid` can differ slightly from the funded value. Example A: 0.0499935 for 0.05.
- **Refused goods under procurement priority.** With priority on, goods refused at the reservation price go back to the sellers, not to other buyers in that market. The same holds without priority. Clearing prices are not recomputed.
- **Several markets per country.** A country with several markets can have a line accepted in some and refused in others. The receipt then shows both `rejected` and `delivered`.
- **Redenomination.** Money values in effects are not converted if a currency redenomination happens in the same week. This is existing engine behaviour for all money effects.
- **Extra treasury cash under pacing.** Up to 0.69 points of GDP, briefly (section 6). The design's "within rounding" wording is not met literally. Changing it belongs to ECO-REVIEW-01.
- **Contract version.** `INTEGRATION_CONTRACT_VERSION` is still `1.0.0`. The change is additive, and scenario packages record 1.0.0. Raising it would need a package-compatibility decision.
- **Receipt timing in MIL-00R-LAND.** Codex's MIL-00R-LAND handoff still describes consuming receipts at the start of the next week. Design 8.3 approved the post-settlement step. The two should be reconciled when the adapter is built (design 8.3, "Alignment with MIL-00R-LAND").
- **Test adapter only.** The pacing fixture's adapter emulator is test code. Codex's adapter must pass its own tests (design 8.5, adapter side), and the integration oracle is still to be run.
- **Not activated.** `strategic-land-v2` and `mil00r-v1` remain inactive for ordinary matches. Physical iPhone acceptance is still required before activation.

## 10. Questions for review

- Is `gdpDeflator` in place of `priceIndex` acceptable (section 9)?
- Should a country that sends only a personnel cost also get a receipt?
- Should `INTEGRATION_CONTRACT_VERSION` be raised when the adapter is integrated?

## 11. Reproduce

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

The worked examples in section 5 come from a short script (not committed) that loads the draft.3 session, advances 11 weeks with `advanceEconomyWeek`, and sends the effects shown. Example C turns borrowing off with `set-borrowing` and lowers the treasury in a cloned state. Example D adds `destroy-stock` (fraction 0.97) for the three land-equipment goods in every region.
