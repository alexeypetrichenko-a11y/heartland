# MIL-00R · Land equipment taxonomy and procurement basket (review)

**Review only, 2026-12-02. No production code, no economy engine change, no scenario package change.**

**What is decided:**
- The owner approved, from PR #49: the AI hysteresis thresholds, the atomic post-settlement receipt contract (equipment available from the following week), and synchronisation with main.
- The "Land 33%" procurement basket was **not approved**.

**What this document does:**
- investigates a future-compatible equipment taxonomy;
- compares three architectures;
- explains the 67% civilian figure;
- separates the kinds of military cost;
- recommends a phased plan and an initial MIL-00R basket.

The basket and the taxonomy remain **open owner decisions**, and PR #49 is not to be merged until the owner has reviewed them.

**Unchanged and not reopened:**
- hybrid model C;
- B1;
- E-14 B and E-17;
- E-18;
- R-19, R-37 and its thresholds;
- national Hold and refit priorities;
- the 0.6 recurring cost;
- joint activation;
- the one-week receipt contract;
- the approved total replacement cost (R-7).

Related documents:
- [MIL-00R-ECONOMY-DESIGN.md](MIL-00R-ECONOMY-DESIGN.md): approved mechanics and implementation contract;
- [MIL-ECO-ARCHITECTURE.md](MIL-ECO-ARCHITECTURE.md) section 5.2: equipment models E1–E3;
- [GAME_DESIGN.md](../../GAME_DESIGN.md) sections 7–9: categories and technology generations, Produce and Upgrade, air defence, navy.

## Summary

- **Today every land vehicle is one economic good.** Tanks, infantry vehicles, artillery, trucks and air-defence launchers are all "military vehicles": one recipe, one price, one industry.
  - This is enough for MIL-00R's replacement accounting.
  - It is not enough for infantry, mechanised and armoured divisions, category-specific embargoes, or technology generations.
- **The 67% civilian support share was a balancing figure.** It is what remained of the approved total cost after fixing land equipment at 33%. It is not economically derived.
- **Recommended architecture: C, in phases.** Keep the economy's aggregated industrial goods for now, and build the detailed equipment model on the military side through an item catalogue. Each item is made from economy goods by a "bill of goods".
  - This needs no change to the economy engine, its saves or the immutable scenario package.
  - It supports division types, generations and item-level export licences.
  - It leaves architecture B as a later, optional step that would not change the military side.
- **Recommended initial MIL-00R basket: the "engine-consistent land basket".**
  - It keeps the engine's own split of defence goods: 57% equipment, 43% civilian support.
  - The 57% is bought only as land equipment (small arms, munitions, military vehicles), in the engine's proportions.
  - Neither share is a residual. The cost: replacements depend more on the land arms industry when it is short.

## 1. Proposed taxonomy

| Category | What it covers | Future users | Economy good today | Possible bill of goods in phase 1 (illustrative, no values proposed) |
|---|---|---|---|---|
| Small arms | Rifles, machine guns, personal weapons | All land divisions | `small_arms` | `small_arms` |
| Munitions | Ammunition, shells, missiles (other than air defence) | All forces | `munitions` | `munitions` |
| Main battle tanks | Heavy armour | Armoured divisions | `military_vehicles` | `military_vehicles`, `electronic_components` |
| Armoured personnel carriers and infantry fighting vehicles | Protected infantry transport and support | Mechanised and armoured divisions | `military_vehicles` | `military_vehicles`, `electronic_components` |
| Artillery | Towed and self-propelled guns, rocket launchers | All land divisions, in different amounts | `military_vehicles` | `military_vehicles`, `munitions` (initial load) |
| Military transport vehicles | Trucks, utility and logistics vehicles | All land divisions | `military_vehicles` | `vehicles` (civilian industry), `military_vehicles` (protection) |
| Ground-based air defence | Short- and medium-range launchers and radars | Divisional air defence; GAME_DESIGN §8 sites | `military_vehicles` | `military_vehicles`, `electronic_components`, `semiconductors` |
| Military aircraft | Combat and transport aircraft | Air formations (GAME_DESIGN §8, Stage 3) | `military_aircraft` | `military_aircraft` |
| Naval vessels | Surface combatants, submarines, amphibious ships | Task forces (GAME_DESIGN §9, Stage 3) | `naval_vessels` | `naval_vessels` |

The bill-of-goods column shows the structure only. Every coefficient would be a new gameplay assumption for the owner, and there are no cleared data for national fleets by type ([MIL-ECO-ARCHITECTURE.md](MIL-ECO-ARCHITECTURE.md) section 5.2).

## 2. Three architectures

**A · Keep the aggregated economic goods.** The five military goods stay as they are, and every land category is "military vehicles", "small arms" or "munitions". Replacement sets are expressed directly in these goods, as in E-17 today.

**B · Separate military equipment categories in the economy engine.**
- New goods would replace `military_vehicles`: tanks, infantry vehicles, artillery, military trucks and air defence (31 goods become 35).
- Each would get its own recipe, labour, capital, prices, capacity per province, trade and sanctions.

**C · Aggregated production now, detailed equipment through a future adapter.**
- The economy keeps producing the aggregated goods.
- The military side gains an **item catalogue**: the nine categories, later with generations. Each item has a bill of economy goods.
- Procurement orders the bill's goods; deliveries complete items, limited by their scarcest good as in E-17; inventories, losses and division equipment tables are kept per item.
- MIL-ECO-ARCHITECTURE's E1 (aggregated categories) and E3 (generation index) fit inside this.

## 3. Comparison

| Criterion | A · Aggregated goods | B · Categories in the economy | C · Aggregated production, detailed adapter |
|---|---|---|---|
| **Economic consistency** | Consistent but coarse: tanks and trucks share one recipe, one price and one industry | The most detailed, but each new good needs recipes, prices, labour and capacity that have no cleared data; risk of false precision | Consistent with the aggregated economy. An item's cost follows the goods it is made of. There is no separate market or scarcity price per category |
| **Industrial production and supply chains** | One vehicle industry; no air-defence dependence on semiconductors beyond the average vehicle recipe | Separate tank, vehicle, artillery and air-defence industries, each with capacity, investment (39–52 weeks to build) and inputs | All vehicle items compete for the one vehicle industry. Category-specific dependencies appear through the bills (air defence on semiconductors, trucks on the civilian vehicle industry) |
| **Future infantry, mechanised and armoured divisions** | Types differ only in how much "military vehicles" they need, never in which kind | Supported | Supported: an equipment table per division type, in items |
| **Procurement and replacement** | E-17 works today: required goods, the scarcest decides | E-17 works directly; each category is a good | E-17 generalises from goods to items. An item is complete when its bill is delivered, and a set is complete when its items are. This needs a deterministic rule for sharing a delivered good between items (oldest obligation first) |
| **Trade and sanctions** | An embargo can only target "military vehicles" as a whole | Per-category embargoes and trade, for example air defence only | Industrial embargoes stay on the aggregated goods and their inputs. Arms sales and export licences (GAME_DESIGN §7) can be per item, as government contracts on the military side |
| **Technology generations** (GAME_DESIGN §7: Produce and Upgrade) | Not representable except as a national quality index (E3) | Would need one good per generation (an explosion of goods) or a military-side layer anyway | Natural: items carry a generation; newer generations change the bill; Upgrade consumes goods |
| **Save and scenario compatibility** | No change | The goods list is inside the immutable draft.3 economy save; its arrays are sized by it. This needs a new scenario package version, a re-calibrated week-1 world and new provenance. Existing matches stay on draft.3 with no conversion | No economy or package change. A new rules version on the military side for new matches; existing MIL-00R saves keep their goods-level ledger |
| **Performance** | Baseline. Accepted Node median about 48 ms a week against a 250 ms limit, on main's MIL-00R-LAND measurements | Estimated about 13% more work in every per-goods loop and per-goods save array (31 → 35 goods); not measured | Negligible: nine items, a few generations and a few division types per country on the military side |
| **Implementation complexity** | None now | Large: engine data, world builder and calibration, scenario package, provenance, AI autopilot, sanctions lists, tests; owner approval for a new package | Medium and incremental: catalogue, bills, item ledger, division tables; no engine change |
| **Main risk** | A dead end for division types and generations if it stayed for good | Effort and invented data before the gameplay needs them | No category-specific prices or capacity limits unless B is added later |

**Reading.**
- A is right for MIL-00R now but cannot carry the future land design on its own.
- B gives the richest economy at the highest cost, against the immutable-package rule. It would still need a military-side layer for generations.
- C gives division types, generations and item-level arms trade without touching the economy. B stays possible later, because the catalogue would just point its bills at new goods.

## 4. Is the 67% civilian support share justified?

**No; it was a balancing assumption.**
- "Land 33%" fixed the land equipment in each replacement at the land goods' share of the engine's military goods mix (33%). That kept the requirement the earlier studies used. The approved total replacement cost (R-7: one year of the week-1 military budget per PE, × 1.5 under Increased) then left 67% for everything else.
- Nothing in the economy or in data says that 67% of a replacement's cost is fuel, food, services and civilian goods.

**The engine's own mix is also a calibration default, not data** ([MIL-00R-ECONOMY-DESIGN.md](MIL-00R-ECONOMY-DESIGN.md) section 3.1).
- Of all defence goods, 57% are military-industry goods and 43% civilian goods. It describes a whole defence budget (army, air force and navy).
- Using its 43% civilian share for replacements is a stated assumption: that replacement support consumption looks like defence-wide consumption.
- It is at least not a residual. Every option for the MIL-00R basket rests on that assumption or on a new owner value.

## 5. What a soldier costs: recruitment and training, equipment, maintenance

| Cost | When it arises | What drives it | Who pays today | In MIL-00R (approved) | In a later bottom-up model (phase 1) |
|---|---|---|---|---|---|
| **Recruitment and training** | Once per recruit, over the 12-week course | Trainee upkeep (food, accommodation, services), instructors, training fuel and training ammunition | Inside the one-time cost (R-7) | The **support part** of the replacement cost: civilian goods, value order, R-19 backlog. The Increased × 1.5 premium falls here. Trainees' pay is covered by the standing budget for vacancies (no double count) | A per-recruit training cost by division type or speciality |
| **Equipment acquisition** | Once per item lost or newly issued | Equipment destroyed or lost in combat. It is not proportional to personnel lost: one tank lost is worth many rifles | Inside the one-time cost (R-7), as one equipment set per recruit | The **equipment part**: physical goods, E-17 credits, E-18, R-19 quantities | Items replaced as they are lost, by type and generation, from the inventory and combat losses |
| **Recurring maintenance and operations** | Every week the force exists | Fleet size and age, activity, fuel, spare parts | The standing military budget's goods (65% of the military budget), set by the player | Not part of the replacement cost. Personnel above funded strength add 0.6 of the per-PE budget a year (R-9) | Per item in service; higher in combat (munitions and fuel consumed: MIL-ECO-02) |

**Two consequences.**
- MIL-00R's one-time cost bundles training and equipment per recruit. That is a deliberate first-version simplification (approved R-7), and the basket only decides how that bundle splits.
- A faithful split needs equipment losses that are counted separately from personnel losses, which belongs to phase 1. Until then, any split is a provisional gameplay value.

## 6. Recommendation: architecture C, in phases

| Phase | Milestone | What changes | What stays |
|---|---|---|---|
| **0** | MIL-00R-ECONOMY (Claude) with Codex's recovery adapter | One generic land division. Its replacement set is **rules data in economy goods**: the required land goods with per-PE quantities fixed at match creation, plus the support goods. The E-17 ledger is keyed by good id | Everything approved: E-17, E-18, R-19, R-37, Hold, the one-week receipt contract, R-7's total cost. No economy or package change |
| **1** | MIL-ECO-01/02 (after MIL-00R plays well) | The **item catalogue** (the nine categories) with bills of goods and a generation attribute. **Division types** (infantry, mechanised, armoured) with equipment tables per PE. Inventories and equipment losses per item. Replacement and Upgrade per item. Export licences per item. A bottom-up replacement cost (section 5) to replace R-7's proxy, by owner decision | The E-17 mechanics at item level; the receipt contract; the economy's goods. A new rules version for new matches; MIL-00R saves keep their goods-level ledger |
| **2** (optional) | A later economy milestone, only if phase 1 shows the single vehicle industry is a real limitation | Split `military_vehicles` into category goods (B) in a new scenario package version | The military side: only the bills change, pointing at the new goods |
| **Stage 3** | Air and naval forces (GAME_DESIGN §8–9) | Aircraft and naval items gain users, and their replacements buy `military_aircraft` and `naval_vessels` | Land replacements never buy aircraft or naval goods |

**Why this avoids a dead end:**
1. **Nothing is hard-coded.** The set composition, the required goods and every quantity are versioned rules data keyed by good or item id.
2. **The E-17 rules do not depend on what a component is.** Funded obligations in quantities, receipts, the scarcest component limiting completion, E-18 on purchases, and credits consumed with trained men all apply to a good (phase 0) or an item (phase 1).
3. **A new phase is a new rules version for new matches.** No save is converted, which is the project's existing rule.
4. **The economy contract (receipts per good) does not change between phases 0 and 1.** It changes only if phase 2 adds goods.

## 7. Phase 0 procurement basket

**Status.** This is the remaining open decision. All options keep the approved total cost (R-7), buy no aircraft or naval goods, and use the approved mechanics.

| Option | Land equipment / civilian support | Where the split comes from | Army at week 156 (France): no shortage / moderate / prolonged / recovery | Military-industry output, no shortage | Moderate shortage: debt; real GDP |
|---|---|---|---|---|---|
| **Engine-consistent land basket (recommended)** | **57% / 43%** | The engine's own equipment and civilian shares; the equipment part is bought as land goods in the engine's land proportions (6 : 12 : 15) | 75.1% / 46.2% / 26.8% / 75% | +0.82% | +7.36 points; −0.60% |
| Land mix re-weighted | 43% / 57% | The engine mix with aircraft and naval goods removed, re-weighted | 75.1% / 50.7% / 27.9% / 75% | +0.55% | +2.26; −0.70% |
| Land 33% (not approved) | 33% / 67% | Land equipment fixed at its share of the whole mix; civilian goods as the residual | 75.1% / 72% / 28.9% / 75% | +0.36% | +2.68; −0.57% |

Source: [BASKET-REVIEW.md](MIL-00R-data/BASKET-REVIEW.md). A human recruits at Increased, three divisions are engaged, and the approved E-17 and E-18 accounting applies.

**Why the engine-consistent land basket:**
1. **No residual.** Both shares are the engine's own defence-goods split. Only the kind of equipment changes, from the defence-wide mix to the land goods that divisions use.
2. **It answers the owner's objection.** Civilian support is 43%, as in the engine's defence budget, not 67%.
3. **War demand reaches the land arms industry.** Until MIL-ECO-02 models combat consumption, replacements are the only wartime demand for land military goods. This basket more than doubles the effect a war has on the military industry (+0.82% output without a shortage, against +0.36%).
4. **Its weakness is economically consistent.** A more equipment-intensive replacement is hit harder when the land arms industry is short: in the moderate shortage the army ends at 46% instead of 72%. R-37 makes the AI stop recruiting men it cannot equip, and players see the same waiting figure.

**What to watch.** Under the moderate shortage, debt rose 7.4 points by week 156, against about 2 in the other options.
- The jump happens between weeks 104 and 156 while the deficit stays near 1 point a year, so it looks like a one-off change in the stock of debt rather than accumulated spending.
- It does not appear without a shortage (+2.09) or in the prolonged shortage (+1.73).
- It is untraced. MIL-00R-ECONOMY's integration tests should check it, and its mechanism belongs to ECO-REVIEW-01.

**The alternative**, if the owner prefers a less equipment-intensive generic division, is the re-weighted land mix (43% / 57%), the engine's mix without aircraft and naval goods. Phase 1's division tables would then make infantry, mechanised and armoured divisions differ.

**Rules data, phase 0** (illustrative structure, `mil00r-v1`):

```ts
replacementBasket: {
  equipment: { goods: ['small_arms', 'munitions', 'military_vehicles'], share: 'engine-military-industry', weights: 'engine-mix' },
  support: { goods: 'engine-civilian', weights: 'engine-mix' },   // the rest of R-7's cost; carries the Increased premium
}
```

Set quantities and reference prices are computed once at match creation from this rule and the match's economy configuration, and stored in the save (E-17).

## 8. Decisions for the owner

1. **Architecture.** C in phases (recommended), A alone, or B.
2. **Phase 0 basket.** The engine-consistent land basket, 57% / 43% (recommended), or the re-weighted land mix, 43% / 57%.
3. **Phase 1 scope**, when MIL-ECO is scheduled: the nine-category catalogue, three division types and a bottom-up replacement cost. Nothing is proposed for implementation now.

## 9. Limitations

- **No new simulation.** The basket figures come from the existing basket study (human recruitment only).
- **The AI rule was simulated only with the 33% land requirement.** With 57% land equipment per replacement, waiting rises faster in a shortage, so the AI would hold earlier; the mechanics and thresholds are unchanged.
- **Performance for B is estimated** from the goods count, not measured.
- **No data on fleets by equipment type.** The bills of goods and division tables in sections 1 and 6 show structure only.
- **The +7.4-point debt jump is untraced** (section 7).
- **Nothing is implemented,** and nothing was measured on an iPhone.
