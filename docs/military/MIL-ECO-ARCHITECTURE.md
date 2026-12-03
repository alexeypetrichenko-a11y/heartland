# MIL-ECO · War economy architecture (design study)

**Review only. Nothing here is approved or scheduled.** This document prepares future milestones. Revision 3 adds the continued economic review (section 11) and decisions E-13 to E-16. It changes no production code, no economy engine file and no scenario package. Baseline main is `3b75461fbedd6d48adbe4b980d5431eb84d303ff` (MIL-00-ENGINE merged in PR #41).

- **Immediate work** (MIL-00R: manpower recovery and replenishment) is specified separately in [MIL-00R-DESIGN.md](MIL-00R-DESIGN.md). Only that milestone is proposed for implementation next.
- **This document** covers the later war economy: military industry and procurement, inventories, mobilisation and wartime policy, research, the accounting rules that keep the economy honest, and the boundaries between the economy engine, a military-economic adapter and the combat engine.
- **Milestone names** (MIL-ECO-01 to MIL-ECO-04) are provisional. Every number is an illustrative proposal.
- **Simulation evidence:** [MIL-00R-data/SCENARIOS.md](MIL-00R-data/SCENARIOS.md), produced by `tools/mileco_scenarios.ts` on the unchanged engine.

## Summary

- **The economy engine already enforces most physical limits.** Military goods come from real factories with capacity, inputs, workers and construction delays. Extra military money cannot conjure equipment: orders the industry cannot fill go unfilled and prices rise. What is missing is the bookkeeping that a war economy needs: contracts, order backlogs, delivery lead times, export licences and an inventory of equipment in service.
- **One ledger.** The economy engine stays the only place where money, prices, production, jobs and debt live. The military side holds only physical military facts: personnel, divisions and, later, equipment in service. Nothing is recorded twice.
- **Payment on delivery, production counted once.** GDP counts military goods when they are produced. Buying them, storing them, using them in combat or losing them does not count again. Borrowing is purely financial.
- **Recommended equipment model:** five aggregated categories that already exist as goods (small arms, munitions, military vehicles, military aircraft, naval vessels), later with one technology generation per category. No individual weapon types.
- **Recommended sequence:** MIL-00R (manpower) first, then MIL-ECO-01 (contracts and deliveries), MIL-ECO-02 (inventories and capacity), MIL-ECO-03 (mobilisation and wartime policy) and MIL-ECO-04 (research). Only MIL-00R is needed for a playable Alpha.

## 1. What the economy engine already does

These facts come from the engine source on main and decide what the war economy can reuse.

| Area | Current behaviour | Source |
|---|---|---|
| Military budget | A share of the country's budget base (follows GDP up quickly, down slowly). 35% is paid as cash to households (pay), 65% buys a fixed mix of goods | `finance.ts` `planBudgets`, `militaryPayShare` |
| Military goods mix | Military industry 57% (munitions 12, military vehicles 15, aircraft 14, naval vessels 10, small arms 6), civilian goods 43% (fuels 13, vehicles 6, processed food 6, electronic components 4, general services 10, technology services 4) | `config/defaults.ts` catalogue `militaryShare` |
| Military industry | Ordinary firms (private, public, mixed) in the `military_industry` sector, with capacity, Leontief inputs (steel, chemicals, electronics, aluminium, semiconductors), workers and 39 to 52-week construction of new capacity | `production.ts`, `planning.ts` |
| Extra purchases | `military-procurement` effect: the government orders a quantity of a good this week. It is scaled by the funded share and paid only for what is delivered. Undelivered quantity is dropped | `commands.ts`, `market.ts` |
| Procurement priority | `set-procurement-priority`: government orders are served before private buyers | `market.ts` |
| Labour | `set-mobilization`: removes people from a zone's labour force (at most 90% of it) | `planning.ts` |
| Equipment memo | `armsStock`: deliveries of the single most military good (military vehicles), minus 0.2% a week. It starts at zero, so it is a running memo, not an inventory | `stats.ts` |
| Trade | Physical: buyers order from producers' own stock, with freight, tariffs, per-good sanctions and no re-export laundering. One shared currency (no exchange rates yet) | `market.ts`, ECONOMY_DESIGN §6 |
| Occupation | The occupier collects taxes and the zone's output counts in its GDP; no trade across the front line | MILESTONE_4 |
| War damage | `destroy-capacity`, `destroy-stock`, `production-shock`, `set-lane`, transport requisition | ECONOMY_INTEGRATION |
| Finance | Treasury, bonds held by households (home bias), central bank lending within capacity, risk premium, loss of market access above 20%, default | `finance.ts`, `credit.ts` |
| Politics | Stability from living conditions and policy, plus a `stability-modifier` the game can set | `politics.ts` |
| Audits | Every week: goods, money and bonds must balance to 1e-9, or the week fails | `stats.ts` |

**How the engine measures GDP.** GDP is the value added of firms: output at producer prices minus intermediate inputs. The government has no value added of its own, so pay to soldiers or civil servants is a cash transfer to households, not production. Government purchases are final demand met by firms. This matters for every accounting rule below: **paying soldiers never raises GDP directly**; it raises household income, which households then spend.

## 2. Principles

1. **One economic ledger.** Money, prices, production, employment, trade, debt and contracts live in the economy engine only. The game shows economic numbers from the economy session, never from a copy.
2. **One military ledger.** Personnel, divisions, readiness and, later, equipment in service live on the military side only. The economy never stores divisions or equipment in service.
3. **A single writer for each shared input.** The military-economic adapter is the only writer of `zone.mobilized` and of military effects for its country.
4. **Payment on delivery.** The government pays when goods are delivered. An undelivered order stays in a backlog. It is neither paid nor lost.
5. **Production counted once.** GDP counts goods when they are produced. Delivery, storage, use, combat loss and scrapping are not production.
6. **Financial transactions are not resources.** Borrowing, repaying, interest and advance payments move claims. They create no goods and no GDP.
7. **Physical limits first.** More money can only buy what factories, inputs, workers and time allow. Capacity grows only through investment and construction delays.
8. **Country-agnostic parameters.** Every rule is a share of something every country has (population, labour force, military budget, establishment, capacity). No rule needs country-specific military data, so new countries can be added.

## 3. How the civilian and military economies affect each other

| Mechanism | Already in the engine | MIL-00R (next) | Later |
|---|---|---|---|
| Recruitment reduces civilian labour | `set-mobilization` lowers labour supply; staffing and output follow | The adapter withdraws every recruit and reservist called up; casualties do not return | MIL-ECO-03: returning wounded, exemptions for essential sectors |
| Mobilisation affects civilian production | Fewer workers: output falls where labour binds, unemployment falls where it is slack, wages rise | Measured (section 8) | MIL-ECO-03: priority sectors, women and older workers entering the labour force (labour participation response) |
| Procurement raises demand in relevant sectors | The 65% goods share and `military-procurement` raise government demand, prices and, after construction delays, private capacity | One-time replacement costs bought as the military mix | MIL-ECO-01: contracts per category with backlogs |
| Government borrowing finances military spending | Automatic: treasury, then bonds, then central bank within capacity; rates rise with debt and deficits | Uses the existing channel | Optional war bonds or a war budget ceiling (owner decision) |
| Imports, foreign trade and foreign currency | Imports reduce the trade balance and send money to foreign producers. No exchange rates or foreign-currency reserves are used yet | Not used | MIL-ECO-01: export licences. Foreign-currency limits only after the engine's planned multiple currencies (R36) |
| Sanctions and embargoes | `set-sanction` per good and direction, enforced on the physical flow | Not used | MIL-ECO-01: military exports need the supplier's licence by default |
| Fuel and energy shortages | Fuels are 13% of the military mix; a shortage shows as a government fill below 1 | Measured only | MIL-02 / MIL-ECO-02: fuel fill becomes a bounded readiness or supply modifier |
| Occupation | The occupier collects taxes and output; the legal owner loses revenue | Recruitment only from provinces the country still controls | — |
| Infrastructure destruction | Capacity and stock destruction; rebuilt only by investment over time | Not used | Air and naval strikes (future) supply these effects |
| Demobilisation | Lower `set-mobilization` returns workers; contracts end; idle capacity is scrapped slowly | Demobilisation of mobilised personnel (illustrated) | MIL-ECO-03: demobilisation pay, conversion of military plant (not modelled today) |

**What the simulations show** (France unless stated, details in section 8):
- **Labour, not money, drives the output loss.** In France's prolonged war, switching off the labour withdrawal shrinks the real GDP loss from 0.22% to 0.02%; switching off the money shrinks the debt increase from 2.1 to 0.1 points. PR #42 found the same.
- **Higher attrition costs capability, not money,** once recruitment runs at its weekly limit. High attrition and prolonged war have identical economic results for France; the difference is that no division is ready for new attacks.
- **The military goods embargo did not bind in a prolonged war for any country,** including the small one: domestic military industry replaced imports, and its capacity rose by 7–28% through private investment. Under general mobilisation it does bind for a while (section 11.2). **A worldwide embargo on dual-use inputs** (electronic components, semiconductors, strategic minerals) is the opposite extreme: it collapses the economy (France −43% real GDP by week 156), because the engine's fixed recipes allow no substitution (section 11.4).

## 4. Economic accounting

### 4.1 Classification

| Kind | Meaning in the engine | Effect on GDP | Effect on the budget and debt |
|---|---|---|---|
| **Financial transaction** | Borrowing, repayment, interest, transfers, advance payments, default | None | Changes treasury cash and debt; interest is spending |
| **Transfer** | Soldiers' pay, social payments, demobilisation pay | None directly; households spend it later | Spending |
| **Real resource use: labour** | People withdrawn from the civilian labour force | Lower potential output where labour binds | None by itself |
| **Intermediate production** | Inputs firms use to make military goods (steel, chemicals, electronics) | Already netted out of value added | None |
| **Final government use** | Military goods and services the government obtains | Counted when the domestic supplier produces them; imports count abroad | Spending, paid on delivery |
| **Private investment** | Firms building military-industry capacity | Production of investment goods counts; the new plant is not GDP again | None (firms pay) |
| **Inventories** | Producer stock (economy); government strategic reserves (economy); equipment in service (military side, later) | Production into stock counts once; drawing from stock does not | Storage costs are spending |

**Note on international practice.** National accounts treat weapons systems as government investment and ammunition as government inventories, and they add the government's own value added (mainly pay) to GDP. The engine does neither: it measures market value added and treats all government purchases as final use. This study keeps the engine's convention, because changing it would move every GDP figure in the approved scenario. The consequence is consistent: game GDP excludes government pay in peace and war alike, so mobilisation never inflates GDP through pay.

### 4.2 Worked examples

The examples use France's week-1 calibration. **B** is France's week-1 annual military budget per personnel equivalent (PE): 1.815% of GDP divided by a 375,000 PE establishment, about 0.0000048% of a year's GDP. So 1,000 PE cost about 0.0048% of a year's GDP, and a full 25,000 PE division about 0.12%. Every amount is indexed to the price level.

**1. Recruitment of 1,000 PE** (to replace losses, within funded strength).

| Account | Entry |
|---|---|
| Labour | Civilian labour force −1,000 workers (`zone.mobilized` +1,000, spread over controlled provinces by population) |
| Pay | None added: the existing military budget already pays the funded strength. Vacancies saved nothing |
| One-time cost | Counted in example 2 |
| GDP | No direct effect. Indirectly lower where labour binds; slightly higher demand where it is slack |
| Unemployment | Falls where the economy has slack (France by week 156: −0.02 points in the limited war, −0.5 in the prolonged war, −2.1 under general mobilisation) |
| Taxes | Pay is a transfer, and the engine levies income tax only on wages, dividends and interest, so pay is untaxed; consumption tax applies when households spend it |

If the recruits are **above funded strength** (a mobilised reserve or new divisions), their recurring cost is added: 0.6 × B per PE per year (P0), through the military spending line. 35% reaches households as pay and 65% buys the military goods mix, as for any military spending.

**2. Training replacements** (one-time cost of 1,000 recruits: recruiting, training, issuing equipment).

| Account | Entry |
|---|---|
| Government | Orders military goods mix worth 1,000 × B × policy multiplier (1.0 peacetime) ≈ 0.0048% of a year's GDP |
| Delivery | Paid for what is delivered this week; the rest stays in a backlog and is ordered again next week |
| Firms | Domestic producers sell from stock and produce more; wages, profits and taxes follow |
| GDP | Value added of the domestic production; the imported part counts in the supplier's GDP |
| Trade | Imported share raises imports |
| Budget | Military spending rises; financed by the treasury, then by borrowing |

**3. Domestic government procurement contract** (MIL-ECO-01: 100 units of military vehicles, delivered at up to 10 a week from week 20).

| Week | Economy | Military side |
|---|---|---|
| Contract signed (week 10) | Contract recorded in the economy: quantity, rate, start week, supplier rule. No money moves | Expected deliveries shown |
| Weeks 10–19 | Producers see the order book; they may invest if they expect sustained demand (capacity takes 39 weeks to build) | — |
| Each delivery week | Order up to 10 units with procurement priority. Pay the market price for units delivered; the rest stays in the backlog | Delivered units enter the equipment inventory |
| GDP | Counted when the vehicles are produced, not when signed, paid or delivered | — |

**4. Military equipment import** (the same order filled partly by a foreign producer).

| Account | Entry |
|---|---|
| Licence | Allowed only if the supplier country authorises military exports to the buyer (MIL-ECO-01) |
| Home economy | Imports up, trade balance down, treasury pays the foreign firm on delivery |
| Supplier economy | Output, wages, profits and taxes up; its GDP rises |
| Foreign currency | Not modelled: one shared currency. Shown as the trade balance until the engine has multiple currencies |

**5. Delivery of previously ordered equipment.**

| Account | Entry |
|---|---|
| Production | Counted in GDP in the week the units were made, possibly long before delivery (they sat in the producer's stock) |
| Delivery | Producer stock falls, government use rises. Not production; no new GDP |
| Payment | At delivery. An advance payment, if ever allowed, would be a financial claim (no GDP) |
| Military side | Inventory in service rises by the delivered units, from the economy's delivery report |

**6. Consumption of military inventories** (munitions fired, vehicles lost in combat).

| Account | Entry |
|---|---|
| Military side | Inventory in service falls |
| Economy | Nothing. The goods were counted when produced and paid when delivered. A loss is not spending again |
| Follow-up | Replacing them requires a new order: that is when the economy is affected again |

**7. Wartime borrowing** (a deficit of D in a week).

| Account | Entry |
|---|---|
| Treasury | Cash +D now; debt +D |
| Households | Cash −D; bonds +D (home bias); interest income later |
| Central bank | Lends what the bond market does not, within its capacity |
| GDP | None |
| Later | Interest raises spending; the risk premium rises with debt and deficits; above 20% the country loses market access |

**8. Demobilisation** (releasing 100,000 PE over 20 weeks).

| Account | Entry |
|---|---|
| Labour | `zone.mobilized` −5,000 a week; labour supply returns |
| Pay | Recurring cost of personnel above funded strength ends |
| Optional | Demobilisation pay: a one-time transfer (owner decision, not modelled) |
| Industry | Orders fall; idle military capacity is scrapped slowly (0.3% a week) and depreciates. Conversion to civilian goods is not modelled |
| Casualties | Do not return in B1. In the simulations they keep about 1% of France's labour force out after a year of general mobilisation |

### 4.3 What needs an economy engine change

| Item | Engine change? | Where |
|---|---|---|
| Labour withdrawal and return | No (`set-mobilization` exists) | Adapter |
| One-time replacement cost | No with `military-procurement`; optional additive effect `military-replenishment {countryId, value}` (PR #42 R-14) | Adapter, optional small effect |
| Recurring cost above funded strength | No (military spending share); cleaner with an additive `military-personnel-cost` amount that does not overwrite the player's military budget | Adapter; small additive effect recommended |
| Backlog of undelivered replacement goods | No: the adapter re-orders the undelivered value next week | Adapter |
| Contracts, delivery schedules, lead times | **Yes** (new economy state, save version bump) | Economy, MIL-ECO-01 |
| Military export licences | **Yes** (a per-pair authorisation table for military goods with a default rule, decision E-5) | Economy, MIL-ECO-01 |
| Delivery report per country and good | **Yes**, additive read-only view | Economy integration API |
| Equipment in service, maintenance, readiness | No | Military side, MIL-ECO-02 |
| Fuel and munitions consumption in combat | No for the economy (it already sells the goods); military side records use | MIL-02 / MIL-ECO-02 |
| Reserved occupations, labour participation response | **Yes** (sector-specific labour priority) | Economy, MIL-ECO-03, optional |
| Research programmes | Small: government purchase of technology services exists as spending; the research progress lives on the military side | MIL-ECO-04 |
| Multiple currencies, foreign-currency limits | **Yes**, large (R36) | Economy, unscheduled |

## 5. Military industry and procurement (MIL-ECO-01 and MIL-ECO-02)

### 5.1 Requirements

- More money must not give unlimited equipment. Production is limited by capacity, labour, inputs, technology and time.
- Domestic production, private and public suppliers, imports, capacity, order backlogs, delivery delays, inventories, maintenance and replacement, and research all need a place.
- No equipment-level micromanagement.

### 5.2 Equipment model: aggregated versus detailed

| Criterion | E1 · Five aggregated categories | E2 · Detailed equipment types | E3 · Categories with a generation index |
|---|---|---|---|
| What it is | Small arms, munitions, military vehicles, military aircraft, naval vessels: the goods that already exist | 15–30 types (tanks, infantry vehicles, artillery, fighters, air defence…) with generations | E1 plus one technology generation per category (GAME_DESIGN §7 "categories and technology generations") |
| Data | Already in the economy (capacity, recipes, trade) | Inventories by type come from restricted sources (IISS, SIPRI) or would be invented | E1 data plus an assumed starting generation |
| Player actions | Produce more or less of a category | Produce and upgrade each type | **Produce** and **Upgrade** per category, as GAME_DESIGN §7 names them |
| Mobile interface | One list of five rows | Several screens | Five rows with a generation badge |
| Balancing | Few parameters | Many interactions | Few parameters plus one quality multiplier |
| Save and performance | Five numbers per country | Dozens per country, per division | Ten numbers per country |
| Risk | Little distinction between kinds of land equipment | Micromanagement, data gaps, long calibration | Generation effects need bounding |

**Update (2026-12-02, review only).** [MIL-00R-EQUIPMENT-TAXONOMY.md](MIL-00R-EQUIPMENT-TAXONOMY.md) proposes a land taxonomy of nine categories:
- small arms, munitions, main battle tanks, armoured personnel carriers and infantry fighting vehicles, artillery, military transport, ground-based air defence;
- military aircraft and naval vessels.

It compares three architectures (aggregated goods; categories in the economy; aggregated production with a detailed military-side item catalogue). The owner maintained the third (architecture C) and set one standard combined-arms establishment for all land divisions, with no specialised types for now. E1 and E3 below fit inside it.

**Recommendation: E1 in MIL-ECO-01 and MIL-ECO-02, the generation index (E3) in MIL-ECO-04.** Divisions do not hold individual equipment: a division needs an equipment complement per PE (small arms and military vehicles), and the country's inventory covers its divisions as a share. This avoids division-level micromanagement and keeps the combat engine's single strength input until the owner decides otherwise.

### 5.3 Contracts, suppliers, backlogs and delivery delays

- **Contract record (economy state):** country, category, quantity, weekly rate, earliest delivery week, supplier rule (domestic only, domestic first, any authorised supplier), priority, delivered, paid, backlog.
- **Weekly settlement:** each active contract places an order for its rate with procurement priority. Producers deliver from stock as today. The government pays the market price for what is delivered. The rest stays in the backlog.
- **Lead time:** the earliest delivery week is the signing week plus a category lead time (P0 proposal: small arms and munitions 4 weeks, military vehicles 13, aircraft 26, naval vessels 52). Producers see the order book and may invest earlier.
- **Suppliers:** the existing firm aggregates per province and ownership (private, public, mixed) are the suppliers. No new company entity is needed. Public firms can already be told to pursue strategic supply.
- **Imports:** a contract that allows foreign suppliers orders from authorised foreign producers through the normal market.
- **Export licences:** military goods sold to another country need the supplier government's authorisation (GAME_DESIGN §7). Proposed default: allowed between countries at peace with good relations, denied otherwise. AI suppliers decide by rule. The licence state is a small per-pair table in the economy.
- **No fixed-price contracts in the first version:** prices follow the market, so wartime inflation raises the cost. MIL-00R's replacement reservation price (E-18) is compatible with this: it fixes no price, it only stops replacement buying above 4 × the match-start price.
- **Cancellation:** stops future orders; no penalty in the first version.

### 5.4 Production capacity

- **Today's limits apply unchanged:** capacity per province and good, inputs, workers, cash, technology and infrastructure.
- **Capacity growth:** private firms invest when returns beat their hurdle and utilisation is high. New capacity takes 39 weeks (most military goods) to 52 weeks (aircraft, ships), plus input goods for construction.
- **Measured response:** under general mobilisation France's military-industry capacity rose by about 7% by week 156 through private investment alone; under the embargo it rose by about 9% (section 8). Capacity responds, but slowly.
- **Future option (owner decision):** state-funded capacity contracts, where the government pays for new plant in exchange for priority. This is an investment by the state and would need the engine's public-firm machinery.

### 5.5 Military inventories, maintenance and replacement

- **Where the inventory lives:** equipment in service lives on the military side only, in units of each category. The economy's strategic reserves are not used for military goods, so the same shells are never counted in two places.
- **Starting inventory:** steady state, computed at match start from each country's week-1 military goods purchases: weekly purchases of a category divided by the wear rate (0.2% a week, the engine's `armsAttrition`). This needs no country-specific military data. `armsStock` is not suitable: it starts at zero and covers one good only.
- **Wear and maintenance:** inventory wears at 0.2% a week. Maintenance is part of the existing military budget's goods share. If the military budget is cut below the level needed to maintain the inventory, readiness falls (MIL-ECO-02, bounded).
- **Use in combat:** munitions and fuel used by engaged divisions, and equipment lost with casualties, leave the inventory. Replacement then needs new deliveries.
- **Equipment gating (owner decision):** a division can only be refitted to the share of its complement the inventory can supply. PR #42's C-lite test showed this can tip a war into a sudden collapse, so the first version should apply a bounded penalty rather than a hard stop.

### 5.6 Military research and development (MIL-ECO-04)

- **Spending:** a research budget buys technology and general services (domestic producers count in GDP).
- **Progress:** research points accumulate per category on the military side; a generation is reached at a threshold.
- **Effect:** a bounded effectiveness modifier for divisions using that generation, and a higher unit cost for new-generation production.
- **Upgrade:** modernising existing inventory costs a share of the new unit cost and takes time, using the category's production capacity.
- **Civilian technology** (`zone.technology`) stays separate.

### 5.7 Military budget and allocation

- **Today:** the player sets the military share of GDP; the engine splits it 35% pay and 65% goods.
- **MIL-00R:** replacement costs and personnel above funded strength are spent on top of that share (PR #42 R-10).
- **MIL-ECO-01 onwards (proposal):** the military share becomes an envelope with an automatic allocation order: personnel pay, maintenance and operations, replenishment, contracts, research. A shortfall slows the later items first and is shown to the player. An optional war budget lets the country exceed the envelope by borrowing.
- **No free equipment:** a larger envelope only places more orders; deliveries still depend on industry.

## 6. Mobilisation and wartime policy (MIL-ECO-03)

MIL-00R plans three national recruitment levels (owner direction, 2026-11-30: Hold, Peacetime, Increased). MIL-ECO-03 would add two mobilisation levels. The candidate ladder is:

| | Hold | Peacetime | Increased | Partial mobilisation | General mobilisation |
|---|---|---|---|---|---|
| Milestone | MIL-00R | MIL-00R | MIL-00R | MIL-ECO-03 | MIL-ECO-03 |
| Training intake per week | 0 | 0.25% of establishment | 0.5% | 1% | 2% |
| Recruitable pool | Not drawn | 1% of population | 2% | 3% | 6% |
| Depot of trained replacements | Not topped up | 2% | 7% | 10% | 15% |
| Reservists called up | — | — | — | 20% of establishment over 4 weeks | 50% |
| New divisions allowed | — | — | — | +20% | +60% |
| One-time cost per recruit | None | 1 year of budget per PE | × 1.5 | × 1.5 | × 2 |
| Stability modifier | 0 | 0 | 0 | −2 | −6 |

All values are illustrative gameplay assumptions (P0). The trained reserve (50% of the establishment) is a uniform assumption: the draft.3 package has no reserve data and the licensed sources do not cover it.

**Consequences, France over 156 weeks** (generated in section 8; each run against the peacetime baseline):

| | Financial | Demographic | Industrial | Political |
|---|---|---|---|---|
| Peacetime | Costs only when losses occur | Recruits replace losses one for one | None | None |
| Increased (3 divisions engaged) | 2.0% of a year's GDP over three years; debt +2.1 points | 270,000 recruits; 0.85% of the labour force | Capacity +0.5%; real GDP −0.22% | None by rule; stability +0.7 from lower unemployment |
| Partial (5 divisions engaged) | 4.7% of a year's GDP over three years; debt +4.9 points; military 3.3% of GDP | 615,000 recruits and reservists; 1.9% of the labour force; 2 new divisions | Military-industry capacity +1.5%; real GDP −0.56%; civilian output −0.59% | Stability −0.6 by week 156 (−2 modifier, offset by lower unemployment) |
| General (8 divisions engaged) | 12.0% of a year's GDP; debt +12.5 points; military 5.6% of GDP | 1.16 million recruits and reservists; 3.7% of the labour force (Poland 6.2%); 8 new divisions | Capacity +7.1% through private investment; real GDP −1.1%; civilian output −1.2% | Stability −3.3 (−6 modifier, partly offset); without the modifier +2.7 |

**Other wartime policies to decide later:** reserved occupations (exempting workers in chosen sectors), a war budget ceiling, war bonds, price controls (not recommended: the engine's prices carry the shortage signals), demobilisation pay, and prisoner exchange returning manpower (GAME_DESIGN §7).

**New divisions need placement.** A division raised by mobilisation must appear somewhere on the map. That needs GEO-01's map and MIL-00-UX's division sheet, which is a reason to schedule mobilisation after them.

## 7. Integration with Codex

### 7.1 Three components and their boundaries

```
             frozen week W inputs (game state, standing orders, economy summary of W−1)
                                   │
                        ┌──────────▼──────────┐
                        │ military-economic   │  pure; game side; holds manpower pipeline,
                        │ adapter: plan       │  depot, recruitment policy (no money)
                        └───┬─────────────┬───┘
            economy effects │             │ recovery plan (intake, arrivals, releases)
                            │             │
   ┌────────────────────────▼──┐     ┌────▼──────────────────────────────────┐
   │ economy engine (unchanged │     │ game: diplomacy → strategic land      │
   │ ledger): labour, spending,│     │ resolution (MIL-00) → adapter: apply  │
   │ deliveries, debt, audits  │     │ (graduates, refits within the land    │
   └────────────────────────┬──┘     │ engine's eligibility, new divisions)  │
                            │        └────┬──────────────────────────────────┘
                            └──────┬──────┘
                       advanceWeekTogether: both commit, or neither
```

| Component | Decides | Never does |
|---|---|---|
| **Economy engine** | What was paid and delivered (funded share, fill), labour supply, prices, GDP, debt | Store divisions, depots or equipment in service |
| **Military-economic adapter** (new, pure, game side) | Recruitment intake from policy, pool and intake capacity; one-time and recurring cost; labour withdrawal per province; correction for unfunded recruits; later, contracts to place and equipment to accept | Hold money; change division eligibility |
| **Strategic land engine** (`strategicLand.ts`) | Which divisions may be refitted, how much a division may receive, readiness for new attacks, retreat, surrender | Charge money or touch labour |

The economy determines what was affordable and available: the adapter acts only on what the economy reports as funded and delivered, with a one-week correction. The military engine determines eligibility and applies the authorised personnel changes.

### 7.2 Interfaces (proposed signatures, for review)

```ts
// Economy integration API, additive (contract 1.1.0). Read-only, from the last resolved week.
interface MilitaryResourceView {
  countryId: string; week: number;
  fundedShare: number;            // share of planned spending paid
  priceIndex: number;             // nominal / real GDP relative to week 1
  militaryBudget: number;         // this week's military spending
  labourForce: number; unemployment: number;
  controlledPopulation: number;   // own provinces still controlled
  deliveries: { goodId: string; ordered: number; delivered: number }[];   // military mix goods
  marketAccess: boolean;
}
function getMilitaryResources(session: EconomySession, countryId: string): MilitaryResourceView;

// Optional additive effects (R-14): spend a value with the military goods mix, honouring the funded share.
type MilitaryEffects =
  | { type: 'military-replenishment'; countryId: string; value: number }
  | { type: 'military-personnel-cost'; countryId: string; value: number };   // 35% pay, 65% goods, on top of the budget share

// Game side (pure).
function planRecovery(game: GameState, resources: Record<string, MilitaryResourceView>): RecoveryPlan;
function applyRecovery(afterLand: GameState, plan: RecoveryPlan): GameState;
function refitAllowance(land: StrategicLand, game: GameState, divisionId: string): number;   // owned by the land engine
```

`RecoveryPlan` holds, per country: this week's intake and call-up arrivals, releases, one-time cost, recurring cost, the funded-share correction for last week's cohort, and the absolute `set-mobilization` value per own province. The same plan object is passed to the economy (as effects) and to the game (as the recovery step), so both sides use identical numbers.

### 7.3 Invariants to preserve

| Invariant | How |
|---|---|
| Atomic weekly settlement | The plan is computed once from the frozen state; `advanceWeekTogether` commits game and economy together or neither; an injected failure must leave both unchanged |
| Deterministic replay | Integer PE; floors with remainders kept in the depot; proportional shares within a priority tier; no division ID or submission order decides an amount; events sorted by MIL-00's keys |
| Versioned saves | Strategic version-2 saves without the recovery block replay exactly with no recovery. The block is version-pinned (`mil00r-v1`) and validated (known countries and divisions, bounded integers, pipeline length, recruited total consistent with `zone.mobilized`). MIL-00R needs no economy save change. MIL-ECO-01 contracts would bump the economy save version additively |
| Economic accounting identities | All money moves through existing engine lines; the weekly audits stay on; the manpower identity (held + losses − starting funded strength = withdrawn from labour) is checked every week in the simulator and should be a unit test |
| Scenario fingerprints | No package changes. Parameters belong to the rules version. Country inputs are computed at match start from the package (divisions, population) and the economy (military budget) |
| Performance | The adapter is linear in divisions and provinces (90 and 61 in draft.3) and adds at most one effect per own province a week. Re-measure the 156-week calm and heavy benchmarks against the five thresholds and on the reference iPhone |

### 7.4 Future boundaries

| Future system | Boundary |
|---|---|
| MIL-01 maritime and international mobility | A division at sea has no regional presence: it cannot be refitted. Allied staging (MIL-01C) refits only with the host's permission. Replacements reach divisions only overland from home territory until MIL-02 |
| MIL-02 logistics | Replaces the "connected to home territory" test with supply connectivity. Throughput can cap the refit rate. Replacement and equipment flows can use the existing transport requisition (capacity on lanes). Fuel and munitions supply feeds a bounded readiness modifier |
| MIL-03 naval warfare | Naval vessels are one equipment category with long lead times. Ship losses create replacement contracts. Naval crews use the same personnel pipeline with their own training time (owner decision) |
| MIL-04 amphibious operations | A beachhead is refitted only by maritime supply. Amphibious shipping is part of the naval category |
| Aviation | Military aircraft are one category; aircrew use the pipeline with a longer training time. Air-defence munitions come from the munitions category. Strikes supply the economy's destruction effects |
| Military research | MIL-ECO-04 generation index per category on the military side; research spending through the economy |
| Multiplayer | Each seat's recruitment policy and priorities are standing orders in the weekly bundle. The authoritative settler computes the plan once from the frozen bundle. Depots, pipelines and inventories are private to their owner; others see only authorised intelligence |

## 8. Simulation evidence

Generated by `tools/mileco_scenarios.ts`; full tables in [MIL-00R-data/SCENARIOS.md](MIL-00R-data/SCENARIOS.md) and all values in [MIL-00R-data/scenarios.json](MIL-00R-data/scenarios.json).

**What was run.** 75 isolated runs of 155 weeks on the unchanged engine: nine scenarios for each of the six playable countries, four for an illustrative small country (Czechia's economy with an army of two divisions from the median rule), four extra transmission cases for France and 17 sensitivity variants. One focal country changes per run; it is compared with its own result in a shared peacetime baseline. The worst audit error was 2.5e-10 and a repeated run was identical. MIL-00R-DESIGN section 6.7 has the method and the per-country tables.

**France, week 156, against the peacetime baseline:**

| Scenario | Real GDP | Civilian output | Unemployment | Deficit | Debt | Military, % of GDP | Military-industry capacity | Labour withdrawn |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Limited conflict | −0.03% | −0.03% | −0.02 pp | +0.00 pp | +0.1 pp | 1.80 | +0.02% | 0.06% |
| Prolonged conflict | −0.22% | −0.23% | −0.51 pp | +0.76 pp | +2.1 pp | 2.46 | +0.5% | 0.85% |
| High attrition | −0.22% | −0.23% | −0.51 pp | +0.76 pp | +2.1 pp | 2.46 | +0.5% | 0.85% |
| Partial mobilisation | −0.56% | −0.59% | −1.11 pp | +1.69 pp | +4.9 pp | 3.28 | +1.5% | 1.93% |
| General mobilisation | −1.09% | −1.22% | −2.10 pp | +4.49 pp | +12.5 pp | 5.61 | +7.1% | 3.66% |
| Military import restrictions | −0.12% | −0.25% | −0.57 pp | +0.75 pp | +1.8 pp | 2.46 | +9.5% | 0.85% |
| Debt-financed expansion (budget doubled, no war) | −0.15% | −0.21% | −0.12 pp | +2.12 pp | +5.2 pp | 3.65 | +1.3% | 0.30% |
| Demobilisation after general mobilisation | −0.79% | −0.80% | −0.09 pp | +0.36 pp | +5.7 pp | 1.80 | +3.9% | 1.02% |
| Prolonged, frontier province occupied | −14.3% | −14.6% | −0.18 pp | +2.77 pp | +26.8 pp | 2.60 | −9.7% | 0.85% |
| High attrition, frontier infrastructure destroyed | −2.3% | −2.4% | +1.38 pp | +1.23 pp | +5.3 pp | 2.47 | −1.3% | 0.85% |
| Prolonged, energy embargo (weeks 26–78) | +0.17% | +0.13% | −0.71 pp | +0.90 pp | +2.9 pp | 2.46 | +0.2% | 0.85% |
| Prolonged, worldwide dual-use embargo (extreme) | −43.0% | −42.9% | +34.3 pp | +1.67 pp | −29.5 pp¹ | 3.00 | −10.7% | 0.64% |

¹ Debt falls relative to GDP because prices and nominal GDP jump while output collapses; it is not an improvement.

**What the evidence says about the architecture:**
- **No free equipment and no artificial growth.** Military spending raises measured GDP only through real production. Doubling the budget by borrowing raised real GDP by at most 0.09% (France, week 52) and lowered it by week 156.
- **Physical limits work today.** Industry capacity rose only through investment, slowly (up to 7% for France in three years of general mobilisation). An order book (MIL-ECO-01) would make the delay visible to the player instead of silent.
- **Labour is the main real cost of war,** money the main financial cost; casualties keep part of the loss after peace.
- **Occupation and destruction dominate everything else** when they happen: losing one large province costs France about 14% of GDP, against 1.1% for three years of general mobilisation.
- **Sanction severity deserves an economy review** (outside MIL-00R): the engine has no substitution between inputs, so worldwide dual-use embargoes are catastrophic and military-goods embargoes are harmless.

## 9. Roadmap and dependencies

| Step | Contents | Depends on | Who, and in parallel with what |
|---|---|---|---|
| **MIL-00R-ENGINE** | Adapter (plan and apply), recovery block in strategic saves, v2 retreat and eligibility rules, Hold / Peacetime / Increased levels, refit priorities, optional additive economy effects | Owner decisions in MIL-00R-DESIGN; MIL-00-ENGINE (merged) | Can be built in isolation after design merge and separate implementation assignment; GEO-01 is merged and MIL-00-UX remains Codex's separate assignment. It touches `strategicLand.ts` eligibility, a new adapter module and save validation, not the map |
| **MIL-00R-UX** | Recruitment setting with preview, division refit status and priority, weekly report lines | GEO-01 and MIL-00-UX (shared Military panel and selection) | Codex |
| **MIL-ECO-01** procurement and production | Contracts, backlogs, lead times, delivery report, export licences | MIL-00R adapter boundary | Economy engine work, in parallel with Codex's MIL-00-UX and MIL-01A |
| **MIL-ECO-02** inventories and industrial capacity | Equipment in service by category, starting steady state, wear and maintenance, use in combat, bounded equipment readiness | MIL-ECO-01; MIL-02 logistics design for supply | After MIL-02-DESIGN |
| **MIL-ECO-03** mobilisation and wartime policy | Partial and general mobilisation, reservists, new divisions and their placement, demobilisation, political cost, optional reserved occupations and war budget | MIL-00R; MIL-00-UX (placing new divisions) | Design in parallel; UI by Codex |
| **MIL-ECO-04** research | Generation index, Produce and Upgrade per category | MIL-ECO-01 and 02 | Later |

**Owner direction (2026-12-02) for MIL-ECO-01 to MIL-ECO-04.** Details: [MIL-00R-EQUIPMENT-TAXONOMY.md](MIL-00R-EQUIPMENT-TAXONOMY.md) section 7.
- **Architecture C:** aggregated economic production with a detailed military equipment catalogue, as versioned rules data.
- **One establishment.** Every land division follows one standard combined-arms establishment: 25,000 PE; small arms; main battle tanks; armoured personnel carriers and infantry fighting vehicles; artillery; military transport; ground-based air defence; munitions. Quantities await separate calibration and approval.
- **No specialised division types for now.**
- **The MIL-ECO milestones must:**
  - separate personnel and equipment losses;
  - track availability by category;
  - support production, procurement, replacement and upgrades;
  - distribute equipment automatically by refit priority;
  - avoid player micromanagement.
- **Not in MIL-00R:** none of this enters the current milestone.

**Alpha priority.** Only MIL-00R (engine plus a minimal interface) is needed to fix the permanent loss of offensive capacity in long matches. The war economy milestones add depth after the Alpha plays well on iPhone.

## 10. Decisions for the owner (war economy)

E-1 to E-12 are later design proposals. E-13 to E-16 concern the current review; see [final decision matrix](MIL-00R-FINAL.md).

| ID | Decision | Options | Proposal |
|---|---|---|---|
| E-1 | Equipment model | E1, E2, E3 | E1 now, E3 in MIL-ECO-04 |
| E-2 | Accounting convention | Keep the engine's market GDP (no government value added), or add government value added | Keep: no GDP change for the approved scenario |
| E-3 | Contracts in the economy | Yes (new economy state) or adapter-only orders | Yes, in MIL-ECO-01 |
| E-4 | Lead times per category | Values in section 5.3 or others | As proposed, for playtest |
| E-5 | Export licences | Default allow at peace with good relations; default deny; always allow | Default allow at peace with good relations |
| E-6 | Where military stockpiles live | Military side only, or economy strategic reserves | Military side only |
| E-7 | Equipment gating of refits | None, bounded penalty, hard limit | Bounded penalty first |
| E-8 | Military budget | On top of the share (MIL-00R) then an envelope with allocation order and optional war budget | As proposed |
| E-9 | Mobilisation ladder | Section 6 values, fewer levels, or none | Four levels; Partial and General in MIL-ECO-03 |
| E-10 | Political cost of mobilisation | None, fixed modifiers, or war-weariness from losses | Fixed modifiers first (−2 / −6), war-weariness later |
| E-11 | Casualties and population | Losses stay out of the labour force only (as now), or also reduce population | Labour only until returning wounded (B2) exist |
| E-12 | State-funded military capacity | Not allowed, or capacity contracts | Not in MIL-ECO-01; revisit after playtests |
| E-13 | Ceiling on replacement spending | None; a player-set ceiling in MIL-00R; the MIL-ECO-01 envelope | **None in MIL-00R**; the recruitment level already sets the cost. Revisit with the envelope (section 11.1) |
| E-14 | Equipment deliveries | Backlog only; proportional restriction; separate reserves | **Approved B**; proportional pooled paid-delivery credit and backlog, see [focused study](MIL-00R-DELIVERY.md) |
| E-15 | GDP measure | Market GDP (engine); add military pay as output | **Market GDP**; show the defence wage bill separately if wanted (section 11.3) |
| E-16 | Sanction severity | Accept; review input substitution in a separate economy milestone | **Separate economy review** before worldwide embargoes become a player or AI tool (section 11.4). Scope extended 2026-12-01 to military price formation and procurement (ECO-REVIEW-01 in [TASKS.md](../../TASKS.md)) |
| E-17 | Measuring replacement equipment | Paid value; physical quantities | **Approved 2026-12-01:** delivered physical quantities valued at match-start reference prices; credits limited by the scarcest required good ([MIL-00R-ECONOMY-DESIGN.md](MIL-00R-ECONOMY-DESIGN.md)) |
| E-18 | Price safeguard for replacement equipment | None; reservation price | **Approved 2026-12-01:** replacement equipment not bought above 4 × its match-start reference price (provisional); not a market price cap |

## 11. Economic review (revision 3)

The owner asked to continue the review of four points: recruitment budget limits, equipment delivery restrictions, GDP accounting and sanctions. The evidence comes from `tools/mileco_scenarios.ts --study review`: 24 isolated runs on the unchanged engine and the immutable draft.3 save, with rule set C and the engine-arithmetic combat fixture of [MIL-00R-READINESS.md](MIL-00R-READINESS.md). The worst audit error was 2.5e-10 and a repeat run was identical. All tables are in [MIL-00R-data/ECONOMIC-REVIEW.md](MIL-00R-data/ECONOMIC-REVIEW.md).

### 11.1 Ceiling on replacement spending (France)

A ceiling caps the one-time cost of recruits each week; reservist call-ups are not capped.

| War | Ceiling, % of GDP a year | Recruits (wk 156) | Combat slots filled | Cost, % of one year's GDP | Debt | Real GDP |
|---|---|---:|---:|---:|---:|---:|
| Prolonged, Increased | none | 270,000 | 100% | 2.02 | +2.1 pp | −0.22% |
| | 0.25 | 95,328 | 100% | 0.71 | +0.7 pp | −0.08% |
| | 0.5 | 190,656 | 100% | 1.42 | +1.5 pp | −0.16% |
| | 1 (not binding) | 270,000 | 100% | 2.02 | +2.1 pp | −0.22% |
| General mobilisation | none | 1,186,486 | 99.9% | 12.2 | +12.7 pp | −1.14% |
| | 1 | 473,484 | 99.9% | 3.3 | +3.6 pp | −0.52% |
| | 2 | 759,468 | 99.9% | 6.3 | +6.7 pp | −0.76% |

**Reading.**
- A ceiling trades debt for army strength almost one for one.
- Under revision 3's rules the combat slots stay filled, so the price appears as weaker divisions and a larger army to rebuild, not as idle fronts.
- The recruitment level already works as a budget choice: a war under Peacetime recruitment costs France 0.7% of one year's GDP against 2.0% under Increased.

**Approved (E-13):** no separate ceiling in MIL-00R; national Hold permits suspension of new intake. A spending limit belongs with the military budget envelope of MIL-ECO-01 (section 5.7).

### 11.2 Equipment delivery under embargoes (general mobilisation)

| Run | Worst week's delivered share | Backlog at week 156 | Military-industry capacity, wk 52 / 104 / 156 | Real GDP, wk 52 / 104 / 156 |
|---|---:|---:|---|---|
| Poland, military-goods embargo | 50% | 0 | +2.5% / +18% / +42% | +0.6% / −0.1% / −1.2% |
| Poland, same, procurement priority on | 50% | 0 | identical | identical |
| Small country, military-goods embargo | 59% | 0 | +2.2% / +13% / +29% | +0.2% / −0.1% / −0.7% |
| Small country, same, priority on | 59% | 0 | identical | identical |
| France, European dual-use embargo | 100% | 0 | +0.5% / +3.6% / +7.1% | 0.0% / −0.5% / −1.2% |
| Small country, European dual-use embargo | 100% | 0 | +0.1% / +0.9% / +2.0% | −0.1% / −0.4% / −1.1% |

**Reading.**
- **The embargo can bind.** A military-goods embargo, which never bound in a prolonged war (section 8), does bind under general mobilisation: half the replacement equipment ordered in the worst week was not delivered.
- **The backlog works as intended.** Undelivered value was ordered again and paid only on delivery. Domestic military industry expanded through private investment (+42% for Poland) and the backlog was cleared by week 156.
- **Procurement priority changed nothing.** The command was applied (the saved states differ), but military goods have no private buyers to push aside, and the civilian goods in the military mix were already delivered in full.

**Historical revision-3 proposal (E-14):** backlog only, with equipment gating deferred. The owner approved backlog carry-forward (R-19) but asked for a comparison of deployment restrictions. See [MIL-00R-DELIVERY.md](MIL-00R-DELIVERY.md) for the focused comparison and approved choice (B). Industrial capacity and detailed inventory remain later milestones.

### 11.3 GDP accounting (France)

A second measure adds military pay, deflated by the GDP deflator, to the engine's market GDP. This is roughly what national accounts would do by counting the government's own output.

| Run | Market real GDP, wk 52 / 104 / 156 | With military pay as output | Military pay, % of GDP at wk 156 (run / peace) |
|---|---|---|---|
| Prolonged war, Increased recruitment | +0.01% / −0.06% / −0.22% | identical (no extra pay) | 0.63 / 0.63 |
| General mobilisation | +0.02% / −0.40% / −1.14% | +0.25% / −0.14% / −0.88% | 0.89 / 0.63 |
| Military budget doubled by borrowing, no war | +0.09% / −0.04% / −0.15% | **+0.73% / +0.61% / +0.50%** | 1.28 / 0.63 |

**Reading.** With pay counted as output, a debt-financed military expansion would show as half a percent of growth for three years while the economy's real production falls. The engine's market measure does not.

**Approved (E-15, evidence for E-2):** keep the market measure and document the distinction from conventional GDP. If players should see the defence wage bill, show it as its own line, not inside GDP.

### 11.4 Sanctions without war

| Embargo on France (from week 13) | Real GDP, wk 52 / 104 / 156 | Unemployment | Sovereign default |
|---|---|---|---|
| Dual-use goods (electronic components, semiconductors, strategic minerals) by every other country | −56% / −41% / −42% | +44 / +34 / +33 pp | week 44 |
| The same, lifted after week 38 | −50% / −12% / −8.5% | +39 / +10 / +4 pp | week 44 |
| The same, by other European countries only | −0.05% / −0.05% / −0.06% | +0.05 pp | none |
| Semiconductors only, by every country | +0.01% / +0.02% / +0.02% | 0 | none |
| Strategic minerals only, by every country | −1.6% / −1.0% / −0.6% | +1.1 / +0.6 / +0.2 pp | none |
| Electronic components only, by every country | −6.5% / −1.4% / −0.8% | +6.1 / +1.8 / +0.8 pp | none |
| Poland: dual-use goods by every other country | −0.7% / −0.9% / −0.3% | +0.6 / +0.9 / +0.5 pp | none |

**Reading.**
- **The collapse needs all three goods cut worldwide.** One good alone is absorbed: domestic production and other inputs take over within a year. A European coalition alone does almost nothing, because the four rest-of-world blocs keep selling.
- **Cutting all three at once collapses France.** It removes every domestic route to electronic components. The engine's fixed recipes then stop machinery, vehicles and much of manufacturing, and the treasury defaults in week 44.
- **The damage lasts.** Lifting the embargo after 26 weeks leaves France 8.5% below the baseline at week 156.
- **Poland is barely affected by the same embargo.** Why it differs from France was not traced in this study.

**Approved future milestone (E-16): ECO-REVIEW-01 — economic resilience, input substitution and sanctions.**
- Before worldwide embargoes become a player or AI tool, review input substitution in a separate economy milestone (outside MIL-00R and MIL-ECO), for example limited substitution or gradual adaptation for manufactured inputs.
- Trace the difference between France and Poland in that review.
- Until then, AI countries should not impose worldwide embargoes on dual-use goods.

### 11.5 Reproduce

```bash
node --experimental-strip-types docs/military/tools/mileco_scenarios.ts --study review --jobs 4 --out docs/military/MIL-00R-data/review.json --md docs/military/MIL-00R-data/ECONOMIC-REVIEW.md
```

It takes about one minute with four jobs and fails on any audit error or a non-repeatable run.
