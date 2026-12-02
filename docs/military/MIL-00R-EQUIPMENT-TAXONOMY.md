# MIL-00R · Land equipment taxonomy, standard establishment and procurement basket (review)

**Review only, 2026-12-02. No production code, no economy engine change, no scenario package change, no change to existing saves.**

**Owner decisions recorded:**
- **Approved from PR #49:** the AI hysteresis thresholds, the atomic post-settlement receipt contract (equipment available from the following week), and synchronisation with main.
- **Not approved:** the "Land 33%" procurement basket.
- **Owner direction (2026-12-02), standardised land divisions:**
  - **One establishment for every land division.** It is a standard combined-arms establishment of 25,000 personnel equivalents with seven equipment categories: small arms, main battle tanks, armoured personnel carriers and infantry fighting vehicles, artillery, military transport vehicles, ground-based air defence, and munitions.
  - **Equipment quantities** are subject to a separate calibration and owner approval.
  - **Architecture C is maintained:** aggregated economic production, with a future detailed military equipment catalogue.
  - **Versioned rules data.** The catalogue and the establishment are versioned rules data, so specialised division types can be added later without redesigning the economic architecture.
  - **Not now:** no specialised division types, and no detailed equipment model in the current MIL-00R milestone.

**Since then (2026-12-02):** the 57% / 43% basket is provisionally accepted (section 8).

**Still open:**
- the owner's final review of the basket verification;
- the paced-order remedy ([MIL-00R-ECONOMY-DESIGN.md](MIL-00R-ECONOMY-DESIGN.md) section 13);
- the establishment's equipment quantities (separate calibration).

PR #49 is not to be merged until the owner's final review.

**Unchanged and not reopened:**
- the approved combat mechanics (hybrid model C and its thresholds);
- B1;
- E-14 B, E-17 and E-18;
- R-19, R-37 and its thresholds;
- national Hold and refit priorities;
- the 0.6 recurring cost;
- joint activation;
- the one-week receipt contract;
- the approved total replacement cost (R-7);
- scenario packages and existing saves.

**Related documents:**
- [MIL-00R-ECONOMY-DESIGN.md](MIL-00R-ECONOMY-DESIGN.md): approved mechanics and implementation contract;
- [MIL-ECO-ARCHITECTURE.md](MIL-ECO-ARCHITECTURE.md) section 5.2: equipment models E1–E3;
- [GAME_DESIGN.md](../../GAME_DESIGN.md) sections 7–9: categories and technology generations, Produce and Upgrade, air defence, navy.

## Summary

- **Today every land vehicle is one economic good.** Tanks, infantry vehicles, artillery, trucks and air-defence launchers are all "military vehicles": one recipe, one price, one industry. That is enough for MIL-00R's replacement accounting, but not for equipment tracked by category, category-specific embargoes, or technology generations.
- **All land divisions share one standard combined-arms establishment** (owner direction). It combines 25,000 PE with seven equipment categories.
  - It is defined as versioned rules data now, as a design, and used by MIL-ECO later.
  - MIL-00R's code does not change: replacements keep their goods-level equipment set.
- **Architecture C, in phases** (maintained by the owner).
  - The economy keeps its aggregated industrial goods.
  - MIL-ECO adds an equipment catalogue on the military side. Each category is made from economy goods by a "bill of goods". Equipment is held, lost, replaced and upgraded by category, and distributed automatically by refit priority.
  - Specialised division types can later be added as new establishments in a new rules version.
- **The 67% civilian support share was a balancing figure:** what remained of the approved total cost after fixing land equipment at 33%.
- **Recommended initial MIL-00R basket: the engine-consistent land basket.**
  - It keeps the engine's own split of defence goods: 57% equipment, 43% civilian support.
  - The equipment part is bought as land goods only. Neither share is a residual.
  - It is also closest to an equipment-heavy combined-arms establishment.

## 1. Equipment catalogue (taxonomy)

| Category | What it covers | In the standard land establishment | Economy good today (phase 0) | Possible bill of goods in MIL-ECO (illustrative, no values proposed) |
|---|---|---|---|---|
| Small arms | Rifles, machine guns, personal weapons | Yes | `small_arms` | `small_arms` |
| Main battle tanks | Heavy armour | Yes | `military_vehicles` | `military_vehicles`, `electronic_components` |
| Armoured personnel carriers and infantry fighting vehicles | Protected infantry transport and support | Yes | `military_vehicles` | `military_vehicles`, `electronic_components` |
| Artillery | Towed and self-propelled guns, rocket launchers | Yes | `military_vehicles` | `military_vehicles`, `munitions` (initial load) |
| Military transport vehicles | Trucks, utility and logistics vehicles | Yes | `military_vehicles` | `vehicles` (civilian industry), `military_vehicles` (protection) |
| Ground-based air defence | Short- and medium-range launchers and radars | Yes | `military_vehicles` | `military_vehicles`, `electronic_components`, `semiconductors` |
| Munitions | Ammunition, shells, missiles | Yes | `munitions` | `munitions` |
| Military aircraft | Combat and transport aircraft | No: air formations (GAME_DESIGN §8, Stage 3) | `military_aircraft` | `military_aircraft` |
| Naval vessels | Surface combatants, submarines, amphibious ships | No: task forces (GAME_DESIGN §9, Stage 3) | `naval_vessels` | `naval_vessels` |

The bill-of-goods column shows the structure only. Every coefficient is a future gameplay assumption for the owner, and there are no cleared data for national fleets by type ([MIL-ECO-ARCHITECTURE.md](MIL-ECO-ARCHITECTURE.md) section 5.2).

## 2. The standard combined-arms establishment (owner direction)

**What it is.** Every land division has the same establishment:
- 25,000 PE (unchanged; approved M-2);
- a quantity of each of the seven land categories per division.

There are no infantry, mechanised or armoured types. The quantities will come from a separate calibration and need owner approval; none is proposed here.

**Rules data** (illustrative structure; quantities deliberately left unset):

```ts
equipmentCatalogue: {                       // versioned with the rules, keyed by stable ids
  version: 1,
  categories: {
    small_arms:      { bill: { small_arms: 'TBD' } },
    main_battle_tank:{ bill: { military_vehicles: 'TBD' } },
    apc_ifv:         { bill: { military_vehicles: 'TBD' } },
    artillery:       { bill: { military_vehicles: 'TBD' } },
    transport:       { bill: { military_vehicles: 'TBD' } },
    air_defence:     { bill: { military_vehicles: 'TBD' } },
    munitions:       { bill: { munitions: 'TBD' } },
  },
},
landEstablishments: {                       // one entry now; specialised types would be added entries
  version: 1,
  standard: { personnel: 25000, equipment: { small_arms: 'TBD', main_battle_tank: 'TBD', apc_ifv: 'TBD',
    artillery: 'TBD', transport: 'TBD', air_defence: 'TBD', munitions: 'TBD' } },
},
```

**How this keeps the door open without building anything now:**
- **Ids, not code.** Categories and establishments are referred to by id. A specialised type later is a new `landEstablishments` entry, plus a division attribute naming it, in a new rules version.
- **No redesign.** The economy, the receipt contract and the E-17 mechanics do not change.
- **The bills can start simple.** Each category can at first map onto one aggregated good, which is what phase 0 already does implicitly. Category-specific inputs (air defence on semiconductors, transport on the civilian vehicle industry) can be added by editing the bills.

**What it means for MIL-00R now: nothing changes in code.**
- MIL-00R replacements keep the approved goods-level set (E-17), whose land goods are `small_arms`, `munitions` and `military_vehicles`.
- Under phase 0, all seven categories fall into these three goods: tanks, infantry vehicles, artillery, transport and air defence are all `military_vehicles`.
- So the MIL-00R set is the aggregated form of the standard establishment. The basket (section 8) decides how much of the approved cost is equipment.

## 3. Three architectures

**A · Keep the aggregated economic goods.** The five military goods stay as they are, and every land category is "military vehicles", "small arms" or "munitions". Replacement sets are expressed directly in these goods, as in E-17 today.

**B · Separate military equipment categories in the economy engine.** New goods would replace `military_vehicles`: tanks, infantry vehicles, artillery, military trucks and air defence (31 goods become 35). Each would get its own recipe, labour, capital, prices, capacity per province, trade and sanctions.

**C · Aggregated production now, detailed equipment through a future adapter (maintained by the owner).**
- The economy keeps producing the aggregated goods.
- The military side gains the equipment catalogue of section 1.
- Procurement orders each category's bill of goods. Deliveries complete equipment by category, limited by the scarcest good as in E-17. Holdings, losses, replacement and upgrades are kept by category.
- MIL-ECO-ARCHITECTURE's E1 (aggregated categories) and E3 (generation index) fit inside it.

## 4. Comparison

| Criterion | A · Aggregated goods | B · Categories in the economy | C · Aggregated production, detailed adapter |
|---|---|---|---|
| **Economic consistency** | Consistent but coarse: tanks and trucks share one recipe, one price and one industry | The most detailed, but each new good needs recipes, prices, labour and capacity that have no cleared data; risk of false precision | Consistent with the aggregated economy. A category's cost follows the goods it is made of. There is no separate market or scarcity price per category |
| **Industrial production and supply chains** | One vehicle industry; no air-defence dependence on semiconductors beyond the average vehicle recipe | Separate tank, vehicle, artillery and air-defence industries, each with capacity, investment (39–52 weeks to build) and inputs | All vehicle categories compete for the one vehicle industry. Category-specific dependencies appear through the bills |
| **Standard establishment now, specialised types later** | The establishment can only be expressed as amounts of three goods; categories cannot be told apart | Supported | Supported: the establishment is rules data by category; later types are new entries |
| **Procurement and replacement** | E-17 works today: required goods, the scarcest decides | E-17 works directly; each category is a good | E-17 generalises from goods to categories. A category unit is complete when its bill is delivered. Sharing a delivered good between categories needs a deterministic rule (oldest obligation first) |
| **Trade and sanctions** | An embargo can only target "military vehicles" as a whole | Per-category embargoes and trade, for example air defence only | Industrial embargoes stay on the aggregated goods and their inputs. Arms sales and export licences (GAME_DESIGN §7) can be per category, as government contracts on the military side |
| **Technology generations** (GAME_DESIGN §7: Produce and Upgrade) | Only as a national quality index (E3) | Would need one good per generation, or a military-side layer anyway | Natural: equipment carries a generation; newer generations change the bill; Upgrade consumes goods |
| **Save and scenario compatibility** | No change | The goods list is inside the immutable draft.3 economy save, and its arrays are sized by it. This needs a new scenario package version, a re-calibrated week-1 world and new provenance. Existing matches stay on draft.3 with no conversion | No economy or package change. A new military rules version for new matches; existing MIL-00R saves keep their goods-level ledger |
| **Performance** | Baseline. Accepted Node median about 48 ms a week against a 250 ms limit (main's MIL-00R-LAND measurements) | About 13% more work in every per-goods loop and per-goods save array (31 → 35 goods); estimated, not measured | Negligible: seven land categories and a few generations per country and division |
| **Implementation complexity** | None now | Large: engine data, world builder and calibration, scenario package, provenance, AI autopilot, sanctions lists, tests; owner approval for a new package | Medium and incremental: catalogue, bills, category ledger, holdings per division; no engine change |
| **Main risk** | A dead end for equipment by category and for generations if it stayed for good | Effort and invented data before the gameplay needs them | No category-specific prices or capacity limits unless B is added later |

**Reading.**
- A suffices for MIL-00R now.
- B gives the richest economy at the highest cost, against the immutable-package rule.
- C gives equipment by category, generations and category-level arms trade without touching the economy. B stays possible later, because the catalogue's bills would simply point at new goods.

## 5. Is the 67% civilian support share justified?

**No; it was a balancing assumption.**
- "Land 33%" fixed the land equipment in each replacement at the land goods' share of the engine's military goods mix (33%).
- The approved total replacement cost (R-7: one year of the week-1 military budget per PE, × 1.5 under Increased) then left 67% for everything else.
- Nothing in the economy or in data says that 67% of a replacement's cost is fuel, food, services and civilian goods.

**The engine's own mix is also a calibration default, not data** ([MIL-00R-ECONOMY-DESIGN.md](MIL-00R-ECONOMY-DESIGN.md) section 3.1).
- Of all defence goods, 57% are military-industry goods and 43% civilian goods, for a whole defence budget (army, air force and navy).
- Using its 43% civilian share for replacements is a stated assumption: that replacement support consumption looks like defence-wide consumption. It is not a residual.

## 6. What a soldier costs: recruitment and training, equipment, maintenance

| Cost | When it arises | What drives it | In MIL-00R (approved) | In MIL-ECO (phase 1) |
|---|---|---|---|---|
| **Recruitment and training** | Once per recruit, over the 12-week course | Trainee upkeep (food, accommodation, services), instructors, training fuel and training ammunition | The **support part** of the one-time cost (R-7): civilian goods, value order, R-19 backlog. The Increased × 1.5 premium falls here. Trainees' pay is covered by the standing budget for vacancies (no double count) | A per-recruit training cost, separate from equipment |
| **Equipment acquisition** | Once per equipment item lost or newly issued | Equipment destroyed or lost in combat. It is not proportional to personnel lost: one tank lost is worth many rifles | The **equipment part** of the one-time cost, as one goods-level set per recruit (E-17, E-18, R-19) | Equipment replaced as it is lost, by category and generation, against the standard establishment |
| **Recurring maintenance and operations** | Every week the force exists | Fleet size and age, activity, fuel, spare parts | The standing military budget's goods (65% of the military budget), set by the player; personnel above funded strength add 0.6 of the per-PE budget a year (R-9) | Per item in service; higher in combat (munitions and fuel consumed) |

**Two consequences.**
- MIL-00R's one-time cost bundles training and equipment per recruit. That is a deliberate first-version simplification (approved R-7), and the basket only decides how the bundle splits.
- A faithful split needs equipment losses counted separately from personnel losses, which is a MIL-ECO requirement (section 7). Until then, any split is a provisional gameplay value.

## 7. Roadmap: architecture C in phases

| Phase | Milestone | What changes | What stays |
|---|---|---|---|
| **0** | MIL-00R-ECONOMY (Claude) with Codex's recovery adapter | Nothing new beyond the approved MIL-00R. One goods-level replacement set (rules data; the basket of section 8). The E-17 ledger is keyed by good id. Every division follows the standard establishment implicitly (25,000 PE). The catalogue and establishment exist only as the design in section 2 | All approved mechanics; no economy, package or save change |
| **1** | MIL-ECO (after MIL-00R plays well and the establishment is calibrated) | The equipment catalogue and the standard establishment become live rules data, and the requirements below are implemented. A bottom-up replacement cost replaces R-7's proxy, by separate owner decision | The economy's goods, the receipt contract and the E-17 mechanics, now at category level. A new rules version for new matches; MIL-00R saves keep their goods-level ledger, with no conversion |
| **Later** | When the owner wants them | Specialised division types, as new establishments in a new rules version | Catalogue, economy and mechanics |
| **2** (optional) | A later economy milestone, only if the single vehicle industry proves a real limitation | Split `military_vehicles` into category goods (B) in a new scenario package version | The military side: only the bills change |
| **Stage 3** | Air and naval forces (GAME_DESIGN §8–9) | Aircraft and naval categories gain users and their own replacement | Land replacements never buy aircraft or naval goods |

**MIL-ECO requirements** (owner direction; design intent, not implemented):
1. **Personnel losses and equipment losses are separate.** Combat records PE lost and equipment lost by category. How equipment shortfalls might affect combat is not proposed: the approved combat model C and its manpower-based thresholds stay as they are, and any change would be a separate owner decision.
2. **Availability is tracked by category.**
   - Each country keeps national stocks by category (delivered, not yet issued) and on-order quantities.
   - Each division holds equipment by category, compared with the standard establishment.
   - The interface shows shortfalls by category, not item lists.
3. **Production, procurement, replacement and upgrades.**
   - Procurement orders each category's bill of goods through the approved E-17 and E-18 mechanics and the one-week receipt contract.
   - Replacement covers losses and new divisions.
   - Upgrades follow GAME_DESIGN §7: a newer generation per category through research and modernisation, using goods and time; existing equipment never upgrades automatically.
4. **Automated distribution by refit priority.**
   - Each week, divisions eligible for refit (the approved rules) receive personnel and each equipment category in priority order: First, then Normal; Hold receives nothing.
   - Within a tier, each category is shared in proportion to each division's shortfall against the establishment, in whole units. No division id or order decides an amount.
   - Personnel follow the approved 2,500 PE-a-week limit; equipment limits per category are to be set with the calibration.
5. **Little micromanagement.**
   - Players set national levels: recruitment (Hold, Peacetime, Increased) and, in MIL-ECO, national procurement and upgrade programmes per category.
   - Refit priorities are per division.
   - There are no per-division equipment orders.
   - The AI uses the same controls.

**Why this avoids a dead end:**
1. **Nothing is hard-coded.** The set composition, the catalogue, the establishment and every quantity are versioned rules data keyed by stable ids.
2. **The E-17 rules apply at any level of detail.** Funded obligations in quantities, receipts, the scarcest component limiting completion, E-18 on purchases, and credits consumed with trained men work for a good (phase 0) or an equipment category (phase 1).
3. **Each phase is a new rules version for new matches.** No save is converted, which is the project's rule.
4. **The economy contract (receipts per good) stays the same through phases 0 and 1.** It changes only if phase 2 adds goods.

## 8. Initial MIL-00R procurement basket (phase 0)

**Status (2026-12-02): the 57% / 43% engine-consistent land basket is provisionally accepted.**
- Shares: small arms 10.36%, munitions 20.73%, military vehicles 25.91%, civilian support 43%.
- They are versioned rules data derived from the engine's mix ([MIL-00R-ECONOMY-DESIGN.md](MIL-00R-ECONOMY-DESIGN.md) section 3.5).
- **Verification** is in section 13 of that document, with the evidence in [BASKET-CALIBRATION.md](MIL-00R-data/BASKET-CALIBRATION.md).
- **The debt rise noted below is traced.** It is cash borrowed and held against undeliverable orders, not new spending, and paced orders remove it.

The comparison that led to the choice is kept below. All options:
- keep the approved total cost (R-7);
- buy no aircraft or naval goods;
- use the approved mechanics;
- treat every land category as part of `military_vehicles`, `small_arms` or `munitions`.

| Option | Land equipment / civilian support | Where the split comes from | Army at week 156 (France): no shortage / moderate / prolonged / recovery | Military-industry output, no shortage | Moderate shortage: debt; real GDP |
|---|---|---|---|---|---|
| **Engine-consistent land basket (recommended)** | **57% / 43%** | The engine's own equipment and civilian shares; the equipment part is bought as land goods in the engine's land proportions (small arms 6 : munitions 12 : military vehicles 15) | 75.1% / 46.2% / 26.8% / 75% | +0.82% | +7.36 points; −0.60% |
| Land mix re-weighted | 43% / 57% | The engine mix with aircraft and naval goods removed, re-weighted | 75.1% / 50.7% / 27.9% / 75% | +0.55% | +2.26; −0.70% |
| Land 33% (not approved) | 33% / 67% | Land equipment fixed at its share of the whole mix; civilian goods as the residual | 75.1% / 72% / 28.9% / 75% | +0.36% | +2.68; −0.57% |

Source: [BASKET-REVIEW.md](MIL-00R-data/BASKET-REVIEW.md). A human recruits at Increased, three divisions are engaged, and the approved E-17 and E-18 accounting applies.

**Why the engine-consistent land basket:**
1. **No residual.** Both shares are the engine's own defence-goods split. Only the kind of equipment changes, from the defence-wide mix to the land goods that divisions use.
2. **It answers the owner's objection.** Civilian support is 43%, as in the engine's defence budget, not 67%.
3. **It fits the standard establishment best.** A combined-arms division with tanks, infantry vehicles, artillery and air defence is equipment-intensive, so the most equipment-weighted option is the closest aggregated form. The calibrated quantities may later show otherwise.
4. **War demand reaches the land arms industry.** Until MIL-ECO models combat consumption, replacements are the only wartime demand for land military goods. This basket more than doubles a war's effect on the military industry (+0.82% output without a shortage, against +0.36%).
5. **Its weakness is economically consistent.** A more equipment-intensive replacement is hit harder when the land arms industry is short: in the moderate shortage the army ends at 46% instead of 72%. R-37 makes the AI stop recruiting men it cannot equip, and players see the same waiting figure.

**What to watch (traced on 2026-12-02).** Under the moderate shortage, gross debt rose 7.4 points by week 156, against about 2 in the other options.
- **The cause:** treasury cash. The engine borrowed to hold five weeks of replacement orders that the market could not deliver, partly from the central bank.
- **Net of that cash,** debt rose about as much as with the other baskets.
- **Every basket has the mechanism;** it grows with the equipment backlog.
- **Paced orders remove it** ([MIL-00R-ECONOMY-DESIGN.md](MIL-00R-ECONOMY-DESIGN.md) section 13).

**Alternative.** If the owner prefers a less equipment-intensive standard division until the establishment is calibrated, choose the re-weighted land mix (43% / 57%).

**Later.** Once the establishment's quantities are calibrated and approved, MIL-ECO can derive the equipment part of a replacement from the establishment's equipment per PE instead of a share. Any change to R-7's total would be a separate owner decision.

**Rules data, phase 0** (illustrative structure, `mil00r-v1`):

```ts
replacementBasket: {
  equipment: { goods: ['small_arms', 'munitions', 'military_vehicles'], share: 'engine-military-industry', weights: 'engine-mix' },
  support: { goods: 'engine-civilian', weights: 'engine-mix' },   // the rest of R-7's cost; carries the Increased premium
}
```

Set quantities and reference prices are computed once at match creation from this rule and the match's economy configuration, and stored in the save (E-17).

## 9. Decisions

| Item | Status |
|---|---|
| Architecture C (aggregated production, future detailed catalogue) | **Approved** (owner direction, 2026-12-02) |
| One standard combined-arms establishment for all land divisions: 25,000 PE; small arms, main battle tanks, armoured personnel carriers and infantry fighting vehicles, artillery, military transport, ground-based air defence, munitions | **Approved** (composition). Quantities subject to separate calibration and owner approval |
| Catalogue and establishment as versioned rules data | **Approved** |
| Specialised division types | **Deferred** (possible later as new establishments) |
| Detailed equipment model | **Not in MIL-00R**; MIL-ECO, with the requirements of section 7 |
| Initial MIL-00R procurement basket | **Provisionally accepted (2026-12-02):** engine-consistent land basket 57% / 43% (small arms 10.36%, munitions 20.73%, military vehicles 25.91%, civilian support 43%), as versioned rules data |
| Paced replacement orders (remedy for the debt spikes) | **Proposed for acceptance** ([MIL-00R-ECONOMY-DESIGN.md](MIL-00R-ECONOMY-DESIGN.md) section 13) |

## 10. Limitations

- **No new simulation.** The basket figures come from the existing basket study (human recruitment only).
- **The AI rule was simulated only with the 33% land requirement.** With 57% land equipment per replacement, waiting rises faster in a shortage, so the AI would hold earlier; the mechanics and thresholds are unchanged.
- **Performance for B is estimated** from the goods count, not measured.
- **No equipment data.** There are no cleared data on fleets by equipment type. The bills of goods and the establishment show structure only, and quantities await calibration.
- **The +7.4-point debt jump is traced** (section 8): it is a treasury-cash artefact with a tested remedy.
- **Nothing is implemented,** and nothing was measured on an iPhone.
