# MIL-00R-DESIGN · Military manpower recovery and replenishment

**Design study for owner review, revisions 2–3.** This PR changes no production code, no economy engine file, no scenario package, and nothing in any other pull request. Nothing is merged or deployed.
- **Baseline main:** `3b75461fbedd6d48adbe4b980d5431eb84d303ff` (MIL-00-ENGINE merged in PR #41).
- **Revision 1** (PR #42, on `6f41cdc` before PR #41 merged) is kept and extended, not replaced. Its three tools reproduce byte for byte on the merged main; the engine cross-check now runs directly on main.
- **Revision 2 adds:** a comparison of four player-control models, a national recruitment policy ladder, the delivery backlog rule, an explicit restriction list including maritime transport, the integration requirements for Codex, and a six-country war-economy study at 52, 104 and 156 weeks (`tools/mileco_scenarios.ts`).
- **Scope:** this document is the **immediate** milestone. Future war-economy features (military industry, inventories, mobilisation, research) are in [MIL-ECO-ARCHITECTURE.md](MIL-ECO-ARCHITECTURE.md) and are not proposed for implementation now.
- **Revision 3** ([MIL-00R-READINESS.md](MIL-00R-READINESS.md)) follows the owner's feedback on readiness and retreat.
  - It **withdraws the 90% readiness bar (R-3)**.
  - The owner approved the studied hybrid retreat model: retreat after losing 20% of the strength committed to the engagement, a 30% limit per division, a 25% floor, attacks allowed from 25%, and no extra penalty.
  - R-24 to R-35 are reconciled in the readiness report and final decision matrix. Any references to a 90% bar in historical simulation results are historical only.
- **Owner decisions recorded (2026-11-30):**
  - **Model C is approved** for future implementation as `strategic-land-v2` ([MIL-00R-READINESS.md](MIL-00R-READINESS.md)), but not implemented. MIL-00-UX continues on `strategic-land-v1`.
  - **The planned controls are:** national recruitment levels **Hold, Peacetime and Increased**, and division refit priorities **First, Normal and Hold**. This design restores Hold (revision 1's "Off") in section 4.
- **Decision reconciliation:** the owner approved B1 and initial recruitment/training parameters, national Hold, and hybrid C. The consolidated [MIL-00R-FINAL.md](MIL-00R-FINAL.md) distinguishes approved decisions, remaining proposals and historical P0 assumptions; it takes precedence over earlier study descriptions.

## Summary

- **Problem, confirmed on the merged resolver.**
  - A division repelled in the 1 v 1 case keeps 19,417 of its 25,000 personnel equivalents (PE).
  - It never attacks again: at weeks 52, 104 and 156 the engine rejects its attack with "Division is recovering or depleted".
  - Long matches therefore lose offensive capacity for good, even with most personnel still alive.
- **Recommendation: Alternative B, in a compact first version called B1.**
  - Each country keeps a small depot of trained replacements and recruits to replace its losses.
  - Recruits train for 12 weeks. Replacements go to divisions that are out of combat.
  - Replacements cost money (extra military spending) and workers (recruits leave the civilian labour force).
  - **Controls (hybrid model):** one national recruitment level, **Hold**, **Peacetime** or **Increased** (revision 1 called them Off, Replace losses and Surge), plus an optional refit priority per division (**First / Normal / Hold**). Nothing needs attention in an ordinary week.
  - Partial and general mobilisation are studied here but belong to a later milestone (MIL-ECO-03), because new divisions need map placement and a political cost needs its own design.
- **What P0 gives in simulation.**
  - **Historical P0 result (old eligibility rule): the repelled division** can attack again in week 10 and reaches full strength in week 11. The cost is 1.5% of France's annual military budget.
  - **A three-division offensive** stops after one capture without recovery. With B1 it captures 4, 7 and 11 regions by weeks 52, 104 and 156.
  - **A limited war** (two divisions for 12 weeks) is fully replaced in every playable country for 0.06–0.13% of one year's GDP.
  - **A prolonged war** (three divisions engaged for three years) under Increased recruitment costs 1.3–2.5% of one year's GDP and 0.14–0.33% of real GDP by week 156. Only Türkiye's larger army keeps all its divisions operational. The other five are down to the 2–3 divisions actually engaged by week 156, so such a war is sustainable only at lower intensity or with mobilisation.
- **Economic effect** (France, against the shared peacetime baseline, week 156):

  | Setting | Real GDP | Public debt | Labour force withdrawn |
  |---|---:|---:|---:|
  | Peacetime recruitment, limited war | −0.03% | +0.1 points of GDP | 0.06% |
  | Increased recruitment, prolonged war | −0.22% | +2.1 points | 0.85% |
  | Partial mobilisation (MIL-ECO-03 preview) | −0.56% | +4.9 points | 1.9% |
  | General mobilisation (MIL-ECO-03 preview) | −1.09% | +12.5 points | 3.7% |

  All money and bond audits passed in every week of 75 runs; repeated runs are identical.
- **New finding: payment on delivery.** The economy pays only for goods it receives. An undelivered replacement order must stay as a backlog, otherwise replacements would get their equipment free.
- **Revision 3: weakened divisions may attack.** Under the candidate hybrid rules, full-strength combat is unchanged (all six approved cases are identical). Weakened divisions and coalitions can attack and win, and no exploit tested gains anything. Wars then run on with weaker divisions at the same fiscal cost, leaving a larger army to rebuild ([MIL-00R-READINESS.md](MIL-00R-READINESS.md)).
- **Expansion path:**
  - **B2:** returning wounded, new divisions, and a link between the military budget and the size of the army.
  - **Then the war economy** (MIL-ECO-01 to 04): equipment from the military industry, inventories, mobilisation, research.

## 1. Current behaviour

### 1.1 Combat engine (MIL-00-ENGINE, merged in PR #41)

- **Division state.** Each division carries:
  - its manpower;
  - a retained readiness baseline, which is its starting strength, 25,000;
  - an earliest week for a new commitment.
- **New attack or reinforcement.** The division must be at or past that week, and its manpower must be strictly above 80% of the baseline.
- **Retreat.** A side retreats when its total strength falls to 80% or less of its summed baselines, or when progress reaches −100 or +100. Retreat costs one full recovery week: a retreat in week W allows a new attack from week W + 2.
- **No replenishment.** Nothing raises manpower. MIL-00-ENGINE says that MIL-00R "can update available personnel, retained readiness and recommitment eligibility through a future explicit settlement step".

### 1.2 Verified on the merged resolver

`tools/mil00r_engine_check.ts` runs the resolver on main unchanged (revision 1 ran it in a PR #41 checkout; the results are byte-identical). A prototype recovery step changes manpower between weekly settlements. Results are in [`MIL-00R-data/engine-check.json`](MIL-00R-data/engine-check.json).

| Check | Result |
|---|---|
| 1 v 1, no recovery | Repelled in week 7 at 19,417. Attack rejected at weeks 52, 104 and 156 ("Division is recovering or depleted") |
| Prototype B1 refit (P0) | Accepted by the engine's own rule (above 80%) in week 9. Reaches the proposed 90% bar in week 10 and full strength in week 11 |
| Refitted division attacks a fresh defender | Repeats the approved result exactly: 7 weeks, 5,583 lost |
| Python mirror (`tools/mil00r_calibrate.py`) | Identical to the resolver on every case checked, on main `3b75461` |

**Historical revision-2 finding (v1 only):** re-entry strength decided how long a refitted division lasted because the retreat floor was 80% of the 25,000 baseline, whatever strength it attacked with. The approved v2 rule uses engagement-committed strength instead.

| Strength at re-entry vs. a fresh defender | Weeks before retreat | PE lost |
|---|---:|---:|
| 20,001 (80.0%, accepted today) | 1 | 862 |
| 21,250 (85%) | 2 | 1,702 |
| 22,500 (90%) | 3 | 2,523 |
| 23,750 (95%) | 5 | 4,101 |
| 25,000 (100%) | 7 | 5,583 |

A division topped up just above 80% is accepted for a new attack but retreats after one week. Revision 2 concluded that the readiness bar should sit above the retreat floor (decision R-3). **Revision 3 removes the cause instead.** Retreat is measured against the strength a division commits with, so a refitted 80% division fights a normal engagement, and attacks are allowed from 25% ([MIL-00R-READINESS.md](MIL-00R-READINESS.md)).

### 1.3 Economy engine (main, unchanged)

- **Military budget.** The weekly military budget is the country's military share times its budget base. In draft.3 the shares come from COFOG 02 (France 1.82% of GDP).
  - The engine pays 35% of it as personnel pay, which becomes household income.
  - The other 65% buys military goods.
- **Divisions are free.** They cost and consume nothing; the budget pays for a notional force.
- **Two effects exist but are unused.** The game does not use them yet:
  - `set-mobilization` removes personnel from a zone's labour force (capped at 90% of it).
  - `military-procurement` buys goods for the government. These count as military spending, and the economy's funded share scales them down when cash runs short.
- **Same-week delivery.** `advanceWeekTogether` already passes such effects to the economy in the same atomic week.
- **Starting labour force.** `zone.mobilized` is 0 at the start. By this convention the peacetime forces sit inside the labour force, so only extra recruits should be withdrawn from it.
- **Payment on delivery (new in revision 2).** The engine pays for government goods only when they are delivered. A `military-procurement` quantity that the market cannot fill is neither paid nor carried to the next week. If MIL-00R simply ordered once, a shortage of military goods would give recruits their equipment free. B1 therefore keeps the undelivered value as a **backlog** and orders it again the next week (section 3.5).
- **Pay is not GDP.** The engine's GDP is the value added of firms. Military pay is a cash transfer to households, so recruitment never raises GDP through pay; GDP moves only through production (see [MIL-ECO-ARCHITECTURE.md](MIL-ECO-ARCHITECTURE.md) section 4).

## 2. Three alternatives

**A · Budget-funded replenishment.**
- The player sets a replacement budget, a share of the military budget per year.
- Each week the budget buys replacements at a fixed cost per PE. They go straight to divisions out of combat.
- There is no manpower stock, training delay or labour effect.

**B · National reserves, recruitment, training and budget.**
- **Depot.** Each country has a depot of trained replacements.
- **Recruitment.** Recruitment is limited by a weekly training intake and by a recruitable pool (a share of the population). It is paid as a one-time cost per recruit.
- **Training.** Recruits reach the depot after a training delay.
- **Labour.** Recruits leave the civilian labour force.
- **Pay.** The existing military budget keeps paying the force as it is today.

**C · Detailed accounting.**
- Recruitable cohorts by age, from population structure.
- Casualties split into killed, wounded and missing, with wounded returning after treatment.
- Equipment stocks by type (small arms, vehicles, artillery), fed by military-industry output.
- Training capacity, and replacements that need both a trained recruit and an equipment set.

| Criterion | A | B | C |
|---|---|---|---|
| **Strategic depth** | One trade-off: money for strength | Timing (training delay, depot), money and labour; when to surge; which divisions refit first | Many trade-offs across manpower, equipment, industry and demography |
| **Economic consistency** | Money only. Manpower is unlimited and costs no labour: replacements appear from nowhere | Money and labour, through existing economy channels. The existing military pay is not counted twice | Highest in principle, adding the industrial supply chain |
| **Data availability** | Draft.3 data are enough | Draft.3 data are enough (forces, population, military share, defence pay share). The rest are labelled gameplay assumptions | Age structure exists (Eurostat, cleared). Equipment inventories, reserve strengths and casualty ratios come from IISS or SIPRI (restricted) or would be invented |
| **Implementation complexity**¹ | 1 country field, 1 division field, 4 parameters | 4 country fields, 1 division field, 10 parameters | About 9 country fields, 4 division fields, 18 parameters and coupling to industry |
| **Mobile usability** | One budget control | One three-way setting and an optional priority | Several screens of stocks and pipelines |
| **Large vs. small countries** | Scales with money only: a rich small country can regenerate indefinitely | Scales with each country's own force and population. Small countries refit more slowly and pay a larger share of GDP per front | Scales too, but industry adds a big-country advantage, and an equipment bottleneck can cause a sudden collapse |
| **Repelled division (France, P0)** | Ready week 13, full week 16 | Ready week 10, full week 11 | Ready week 10, full week 11 |
| **3-division offensive: captures by week 52 / 104 / 156** | 3 / 6 / 8 | 4 / 7 / 11 | 5 / 9 / 14 |
| **Three sustained fronts (France, week 156)** | 30% of losses replaced (budget 10% of the military budget a year) | 38% (Replace losses), 74% (Surge) | 34% (limited by equipment) |
| **Sustainability over 52 / 104 / 156 weeks** | Indefinite while money lasts | Bounded by intake and training time; costs and labour build up visibly | Like B, but in one test the defender collapsed by week 156 for lack of equipment (33 captures, against 11 under B) |

¹ Counts from the sketches in this document and in `tools/mil00r_calibrate.py`.

**Recommendation: B, as B1 below.**
- **Against A:** it is simpler, but it produces the free regeneration the brief rules out (unlimited manpower, no labour cost).
- **Against C:** it needs restricted or invented data, more screens and balancing. The simulation also shows it can tip a war into sudden collapse.
- **For B:** it adds real economic cost through the engine's existing channels, with one control and no new data.

**Expansion path:**
1. **B1 (this design):** depot, training pipeline, recruitment settings, refit priority, one-time costs and labour withdrawal.
2. **B2:** returning wounded (a share of losses returns after some weeks), new divisions raised from the depot, and a link between the military budget and the size of the army.
3. **C elements, after MIL-02 and a military-industry design:**
   - replacements need equipment sets delivered by the military industry (the economy already reports arms deliveries);
   - supply connectivity from MIL-02;
   - war-weariness affecting stability.

## 3. Economic design (B1)

**Names.** Sections 2, 3 and 6.1–6.6 keep revision 1's names, which its tools and data files use: **Replace losses** is now **Peacetime**, **Surge** is now **Increased**, and **Off** (depot only) is now **Hold**.

### 3.1 Personnel equivalents are not soldiers

- **What a PE is.** One PE is the defence pay bill of one average whole-economy employee for a year (Rule W: defence compensation of employees ÷ average pay). It measures military labour cost, not people.
- **Why it differs from headcount.** A conscript army pays less than the average wage, so it has more soldiers per PE (Türkiye's count is a documented gameplay assumption).
- **How B1 uses it.** B1 works only in PE. One recruited PE withdraws one average worker from the civilian economy. That keeps costs and labour consistent by construction, whatever the literal headcount.
- **Display.** The interface should say "personnel equivalents" and never claim a soldier count.

### 3.2 Funded strength and the no-double-counting rule

- **Establishment.** The establishment is the force on the map: divisions × 25,000 (France 375,000; Rule W's 382,086 differs only by rounding).
- **Funded strength.** The establishment plus the starting depot (2% of the establishment, P0) is the funded strength.
- **Recurring pay.** The existing military budget keeps paying the funded strength.
  - Losses create vacancies. Vacancies do not lower the budget, so there are no automatic savings.
  - Refilling them adds no new pay.
- **Costs that are added:**
  - a one-time cost per replacement;
  - recurring pay only for personnel kept above the funded strength (the Surge reserve).

### 3.3 National manpower reserve (recruitable pool)

- **Size (gameplay assumption).** The pool is 1% of the population under Replace losses and 2% under Surge (France: 0.66 million and 1.33 million).
- **Depletion.** Recruitment draws the pool down. B1 does not refill it within a match, so it is a safeguard for very long or very heavy wars.
- **Simulation.** In every 156-week run, between 66% and 92% of it remains, depending on the country, setting and number of fronts.
- **Labelling.** The pool is not a fit-for-service estimate. Section 3.10 labels it as a gameplay assumption.

### 3.4 Recruitment, training and the depot

- **Recruitment target.** The aim is funded strength (plus the Surge reserve) minus everything held: divisions, depot, training pipeline and, from B2, returning wounded.
- **Weekly intake.** Intake is the smallest of three limits: that target, the intake capacity and the remaining pool.
  - Capacity under Replace losses is 0.25% of the establishment a week (France 937), about 13% a year. This is a gameplay assumption.
  - Surge doubles it to 0.5% (France 1,875).
- **Training.** Recruits train for 12 weeks (P0) and then join the depot.
- **Handing out replacements.** The depot supplies divisions that may be refitted:
  - at most 10% of the baseline per division per week (2,500 PE);
  - by priority tier, then in proportion to each division's shortfall.
- **Surge reserve.** Surge also keeps an extra trained reserve of 5% of the establishment ready.

### 3.5 Costs

- **One-time cost per replacement (P0).** One year of the country's military budget per PE, measured at week 1 and indexed to the price level. Increased recruitment (revision 1: Surge) costs 1.5 times as much, for compressed training and overtime.
  - It covers recruiting, training and the equipment lost with the casualties.
  - Replacing a whole division costs 0.08% (Italy) to 0.17% (Poland) of GDP, and 0.6% for the synthetic small country.
- **Recurring cost.** Only personnel above the funded strength (the Increased ready reserve, and later mobilised personnel and new divisions) cost more each year.
  - **Revision 1:** paid at the country's defence pay share of military spending (Eurostat and OECD COFOG 02 D1 ÷ total: France 40%, Germany 32%, United Kingdom 27%, Italy 58%, Poland 41%; Türkiye has no cleared data and uses the engine's 35%).
  - **Revision 2 proposal:** 0.6 of the per-PE military budget a year, spent through the military spending line, so 35% reaches households as pay and 65% buys the military goods mix (food, fuel, services, munitions), as for any military spending. It needs no country-specific pay data, so any future country works the same way. Decision R-9 chooses.
- **Delivery backlog (revision 2).** The one-time cost is ordered as the military goods mix and paid as goods arrive. What is not delivered stays as a backlog and is ordered again the next week, so a short military industry delays payment instead of making replacements free. In all 75 runs the military goods were delivered in full (equipment fill ≥ 0.9996), except in the extreme worldwide dual-use embargo (section 6.7).
- **Ceiling.** With no ceiling (P0), the cost is bounded by the intake. With intake used every week (three engagements), it is 0.15–0.29% of GDP a year across the playable countries under Peacetime recruitment, and 0.46–0.86% under Increased (revision 1 figures; the six-country runs in section 6.7 agree: 1.3–2.5% of one year's GDP over three years under Increased).

### 3.6 Budget constraint and funding

- **How it is paid.** Replacements are extra military spending, paid like any other spending: from the treasury, then by borrowing.
- **When cash runs short.** The economy pays only part of planned spending (its funded share below 1). That share also applies to the replacement purchase. At the next settlement, MIL-00R shrinks that week's training cohort by the same share. The unfunded recruits return to the pool and to the labour force. Money and personnel stay consistent with a one-week lag.
- **Optional ceiling.** A player could cap replacement spending at a share of GDP (decision R-10). P0 has none and relies on the visible deficit and debt.

### 3.7 Opportunity cost: labour and civilian production

- **Labour withdrawal.** Each recruit leaves the civilian labour force when training starts.
  - MIL-00R writes `zone.mobilized` for each of the country's own provinces that it still controls, in proportion to population (R-20). The cumulative count is kept and capped by the economy at 90% of labour.
  - The week-1 value stays 0, so the starting economy is unchanged.
- **Casualties.** They are not returned to the labour force in B1.
- **Effect.** Production loses labour, wages rise slightly and unemployment falls.
- **Measured on the draft.3 economy** (`tools/mil00r_economy_check.ts`; France recruiting every week for three years; all other countries on the autopilot):

| France, change vs. baseline at week 156 | Real GDP | Unemployment | Public debt | Budget balance | Military spending | Labour withdrawn |
|---|---:|---:|---:|---:|---:|---:|
| Replace losses (937 a week) | −0.12% | −0.26 pp | +0.80 pp of GDP | −0.23 pp | +0.21 pp | 0.46% |
| Labour withdrawal only | −0.12% | −0.27 pp | +0.08 pp | +0.04 pp | 0 | 0.46% |
| Money only | −0.01% | +0.01 pp | +0.72 pp | −0.26 pp | +0.21 pp | 0 |
| Surge (1,875 a week, cost × 1.5) | −0.25% | −0.52 pp | +2.31 pp | −0.73 pp | +0.63 pp | 0.91% |
| General mobilisation illustration (5,000 a week) | −0.62% | −1.46 pp | +6.16 pp | −2.00 pp | +1.70 pp | 2.44% |

- **What drives what.** Labour withdrawal drives the output loss; money drives the debt.
- **Finding: stability rises slightly** (+0.3 to +1.9 points), because recruitment reduces unemployment. The engine has no war-weariness, so B1 should not claim a political cost (decision R-16).

### 3.8 No double counting: checklist

- **Recurring pay.** The existing budget pays the funded strength. Refilling vacancies adds no pay, and vacancies save none.
- **One-time costs.** They go through the existing military spending line, never a parallel treasury. The budget totals, debt and audits see them once.
- **Labour.** Peacetime forces stay in the labour force as today. Only recruits are withdrawn.
- **Single writer.** MIL-00R is the only writer of `zone.mobilized`.
- **Displayed values.** Economic values shown in the game come from the economy session, never from a second game-side ledger.

### 3.9 Which divisions can be refitted

Statuses as returned by `militarySelection` on main. This table is the complete list of restrictions on replenishment, including those during combat (engaged, suspended), encirclement, retreat and maritime transport:

| Status | Refit? | Reason |
|---|---|---|
| Available (friendly region, not engaged) | Yes | |
| Retreating (the settlement in which it retreats) | No | It is still leaving combat; the week's losses and route are settled first |
| Recovering (after a retreat) | Yes, from the settlement after it left combat | The recovery week is the refit window |
| Depleted (out of combat, at or below 80%) | Yes | The main case |
| Engaged (in an active front, either side) | No | Top-ups in battle would change committed strength and thresholds. Fronts stay self-contained |
| In a suspended front | No | The front is frozen and rechecked weekly |
| Encircled (no friendly land exit) | No | Replacements cannot reach it. MIL-02 will replace this test with supply |
| Surrendered (manpower 0, prisoners recorded) | No | The formation has ended. Rebuilding it means raising a new division (B2) |
| Embarked or in maritime transport (MIL-01A journey) | No | No regional presence (PR #41's presence predicate). Refit resumes on arrival in a friendly region connected to home territory |
| In allied territory (future MIL-01C staging) | No until the host's permission rules exist | Avoids refitting through another country's territory without consent |
| Displaced (in a region its country controls but does not own) | Only if friendly-controlled land joins it to its own territory | Stands in for a supply line until MIL-02 |
| Prisoners | Never return in B1 | Prisoner exchange would be a diplomacy decision |

### 3.10 Data and labels

| Value | P0 | Status | Source |
|---|---|---|---|
| Full strength | 25,000 PE | design (approved M-2) | MIL-00-DESIGN |
| Establishment | divisions × 25,000 | derived | draft.3 `military.countries` |
| Population | by province | data | draft.3 (Eurostat) |
| Military budget share | per country | data | draft.3 (COFOG 02, Eurostat; OECD for the UK) |
| Defence pay share | D1 ÷ total defence spending | derived | WORLD-02 extract of Eurostat `gov_10a_exp` and OECD; cleared for redistribution |
| Türkiye pay share | 35% | assumption (engine default) | no cleared source |
| Labour participation | 0.48 | engine default | `economy-engine/src/config/defaults.ts` |
| Depot, intake, training time, refit rate, readiness bar, cost, pool, Surge reserve | section 3.3–3.5 | assumption (gameplay) | owner decisions R-2 to R-9 |
| Recurring cost above funded strength (revision 2) | 0.6 of the per-PE military budget a year | assumption (gameplay) | decision R-9 |
| Mobilisation levels, trained reserve (50% of establishment), new divisions, stability modifiers (MIL-ECO-03 preview) | section 4.2 | assumption (gameplay) | MIL-ECO-ARCHITECTURE decisions E-9, E-10 |
| Illustrative small country's army | 2 divisions: median PE per inhabitant of the five data countries × Czechia's population ÷ 25,000 | assumption (study only, the draft.3 rule for Türkiye) | not in the scenario |
| Combat fixture loss rate | 345 bp a week (600 under high attrition) | derived from the approved MIL-00 arithmetic at parity | MIL-00-DESIGN |

No new dataset is introduced and no restricted dataset is read.

## 4. Player decisions

### 4.1 Four control models

| | **Automatic under a national budget** | **Priority-based** | **Manual per division** | **Hybrid: national policy + division priority** (proposed) |
|---|---|---|---|---|
| What the player sets | A replacement budget (money a week); the system recruits and allocates within it | A ranking of divisions or fronts; recruitment runs at a fixed rate | A replenishment order for each division each week | One national recruitment level, plus an optional **First / Normal / Hold** priority on any division |
| Decisions per week | 0 (budget changes are rare) | 0–2 (re-ranking as fronts change) | One per refitting division | 0 required; 0–1 typical |
| What it controls well | Money | Where replacements go | Everything | Money, labour and tempo through one setting; where replacements go through priorities |
| What it misses | Labour and tempo stay implicit; a budget does not say how many workers leave the economy | No lever on cost, labour or speed | Nothing, at the price of attention | Fine control below the division level (not needed) |
| Mistakes | Over- or under-funding without seeing why divisions stay weak | A forgotten ranking starves a front | Stranded replacements, forgotten divisions | Hard to waste: replacements go to the most depleted eligible divisions first |
| iPhone | One slider | A sortable list | A new order type, previews and lists | One segmented control and a toggle in the division sheet; priorities use the shared collective selection |
| AI | Budget rule | Ranking rule | Weekly per-division choices | One policy rule and a frontier priority rule (section 4.4) |
| Multiplayer and determinism | One amount per seat | A ranking per seat; ties need a rule | Many intents to validate | One setting per seat; proportional shares; no identity tie-breaks |
| 1–2 hour match (about 46 seconds a week over 156 weeks) | Fits | Fits, with some upkeep | Does not fit | **Fits best** |

**Recommended: the hybrid.** The national level is a policy rather than a money amount, because it fixes the three things a player should feel together: the weekly cost, the workers withdrawn and how fast divisions come back. The military budget control stays as it is (decision R-15).

### 4.2 National recruitment policy ladder (initial MIL-00R levels approved; later mobilisation illustrative)

| | **Hold** | **Peacetime** | **Increased** | Partial mobilisation | General mobilisation |
|---|---|---|---|---|---|
| Milestone | MIL-00R | MIL-00R (default) | MIL-00R | MIL-ECO-03 | MIL-ECO-03 |
| Revision 1 name | Off | Replace losses | Surge | — | — |
| Training intake a week | 0 | 0.25% of establishment | 0.5% | 1% | 2% |
| Depot of trained replacements | Whatever is left; not topped up | 2% | 7% (5% ready reserve) | 10% | 15% |
| Recruitable pool | Not drawn | 1% of population | 2% | 3% | 6% |
| One-time cost per recruit | None (no recruits) | 1 year of military budget per PE | × 1.5 | × 1.5 | × 2 |
| Reservists called up | — | — | — | 20% of establishment over 4 weeks | 50% |
| New divisions | — | — | — | up to +20% | up to +60% |
| Stability modifier | 0 | 0 | 0 | −2 | −6 |

These are gameplay assumptions, not observed manpower data. The owner approved the initial recruitment/training package; partial and general mobilisation values remain illustrative.

**Hold** (restored in line with the owner's planned controls) works as follows:
- It stops new recruitment.
- Previously funded trainees finish their training; deployability is subject to the final equipment-delivery decision. Hold creates no new intake or new intake obligation.
- Existing trained reserves continue to refit eligible divisions according to their priorities. Prior delivery obligations and unpaid procurement backlog remain valid and are settled on delivery, even during Hold; earlier procurement may not have been fully paid.
- Recurring costs for personnel above funded strength continue while they serve. Hold does not demobilise or destroy personnel or release already withdrawn labour automatically.
- Switching back to Peacetime or Increased resumes recruitment at the next settlement, subject to funding and the remaining finite pool. Policy changes never reset cumulative pool use, training or procurement state.

**Evidence.** Revision 1 measured Hold as "B Off" (sections 6.2–6.4): it pays nothing but replaces almost nothing (1–8% of losses at one engagement). Under the approved model C a country on Hold keeps fighting with weakening divisions; the "insufficient replacements" results in [MIL-00R-READINESS.md](MIL-00R-READINESS.md) section 8 show where that leads.

**Consequences** (France, 156 weeks, against the peacetime baseline; section 6.7 has every country):

| | Financial | Demographic | Industrial | Political |
|---|---|---|---|---|
| Peacetime, limited war (2 divisions, 12 weeks) | 0.09% of one year's GDP in total; debt +0.1 points | 18,934 recruits; 0.06% of the labour force | Negligible | None |
| Increased, prolonged war (3 divisions, 3 years) | 2.0% of a year's GDP; deficit +0.76 points; debt +2.1 points; military spending 2.5% of GDP instead of 1.8% | 270,000 recruits; 0.85% of the labour force; pool barely touched | Military-industry capacity +0.5% | Stability +0.7: lower unemployment, no rule-based cost |
| Partial mobilisation (5 divisions, 3 years) | 4.7% of a year's GDP; debt +4.9 points; military 3.3% of GDP | 615,000 recruits and reservists; 1.9% of the labour force; 2 new divisions | Capacity +1.5%; real GDP −0.56% | −0.6 by week 156 (−2 modifier, offset by lower unemployment) |
| General mobilisation (8 divisions, 3 years) | 12.0% of a year's GDP; debt +12.5 points; military 5.6% of GDP | 1.16 million recruits and reservists; 3.7% of the labour force; 8 new divisions | Capacity +7.1% through private investment; real GDP −1.1%; civilian output −1.2% | −3.3 (−6 modifier, partly offset) |

Labour withdrawal drives the GDP loss; money drives the debt (sensitivity, section 6.7). Casualties stay out of the labour force in B1, so a ceasefire does not undo the loss in full.

### 4.3 Controls proposed for MIL-00R

- **Recruitment (one per country):** **Hold**, **Peacetime** (default) or **Increased**. The approved screen wording is **Recruitment: Hold** and **Refit: Hold**, so that the national level and the division priority cannot be confused (decision R-36).
- **The setting's preview shows:**
  - the cost per week and its share of GDP;
  - recruits in training and the depot;
  - the pool left and the labour withdrawn;
  - the weeks until the next division is ready.
- **Refit priority (optional, per division):** **First**, **Normal** (the default) or **Hold**. It can be set for a whole selection from the shared collective-selection model.
- **No manual replenishment orders.**
- **The existing military budget control is unchanged.** In B1 it does not change the size of the army (decision R-15).

### 4.4 AI

- In peacetime: Peacetime recruitment.
- At war: switch to Increased when the depot cannot cover the current shortfall, or when the average strength of committed divisions falls below 70%, and switch back when neither holds.
- Hold only while the country has lost market access or its treasury cannot pay planned spending (funded share below 1).
- Priority **First** goes to divisions in frontier provinces.
- Under the approved model C the AI attacks by force ratio, not by a strength bar. It prefers to refit divisions with First priority before committing them, and avoids committing divisions below 50% except alongside a stronger force ([MIL-00R-READINESS.md](MIL-00R-READINESS.md) section 9).
- It sees only its own forces and the same authorised information as players.

## 5. Integration

**Three components** ([MIL-ECO-ARCHITECTURE.md](MIL-ECO-ARCHITECTURE.md) section 7 has the diagram and proposed signatures):

| Component | Decides | Never does |
|---|---|---|
| Economy engine (unchanged in MIL-00R, or one additive effect) | What was paid and delivered, labour supply, prices, GDP, debt | Store divisions, depots or pipelines |
| Military-economic adapter (new pure module, game side: `planRecovery`, `applyRecovery`) | Intake from policy, pool and capacity; one-time and recurring cost; backlog; labour withdrawal per province; the funded-share correction | Hold money; decide division eligibility |
| Strategic land engine (`strategicLand.ts`) | Which divisions may be refitted and how much they may receive; readiness for new attacks; retreat and surrender | Charge money or touch labour |

The economy determines what was affordable and delivered; the adapter acts only on that, with a one-week correction; the land engine decides eligibility and applies the authorised personnel changes.

### 5.1 State (only in matches that opt in)

The new block lives inside `strategicLand`, version-pinned:

```ts
recovery?: {
  rules: 'mil00r-v1';
  countries: Record<CountryId, {
    setting: 'hold' | 'peacetime' | 'increased';
    depot: number;          // integer PE
    pipeline: number[];     // integer PE per remaining training week (length = training weeks)
    poolUsed: number;       // integer PE recruited from the population so far (the cap is policy x population)
    recruited: number;      // cumulative, net of unfunded cuts; written to zone.mobilized
    lastCohort: { week: number; intake: number } | null;   // to apply the economy's funded share
    backlog: number;        // value of replacement goods ordered but not yet delivered (re-ordered weekly)
  }>;
  priority: Record<DivisionId, 'first' | 'hold'>;   // absent = Normal
}
```

**Weekly identity** (checked every week in `tools/mileco_scenarios.ts`, to become a unit test): division manpower + depot + training pipeline + cumulative losses − starting funded strength = `recruited` = the sum of `zone.mobilized` written for the country.

Division manpower, retained readiness baselines and eligible weeks stay where PR #41 keeps them.

### 5.2 Weekly settlement order

1. **Freeze** the state at the start of week W: game state, drafts and the economy summary of week W − 1.
2. **`planRecovery(frozen)`** is a pure function. For each country it computes:
   - the funded-share correction of last week's cohort;
   - this week's intake and its one-time cost;
   - the province mobilisation totals.

   It returns the economy effects together with the intake plan.
3. **`advanceWeekTogether({ effects })`**, using the parameter that already exists.
4. **Inside `advanceGame`:**
   - diplomacy;
   - land resolution (MIL-00, unchanged);
   - `applyRecovery(afterLand, plan)`, which applies the correction, moves graduates to the depot, hands out replacements and appends the cohort;
   - report events ("replenished", "cohort reduced: funds").
5. **The economy settles** with regional control and the same effects.
6. **Both commit, or neither does.** A failure anywhere keeps the previous game, economy, reports, save and drafts.

The plan is computed once and given to both sides, so the game and the economy always use the same numbers.

### 5.3 Economy interface

- **Labour:** `set-mobilization`, one absolute value per own province, spread by population over the provinces the country still controls (an occupied province contributes no new recruits). MIL-00R is its only writer.
- **Money, two options (decision R-14):**
  - **(i) The existing `military-procurement` effect.** Buy goods worth the cost at last week's prices. This needs no economy change. `tools/mil00r_economy_check.ts` buys land equipment only; `tools/mileco_scenarios.ts` buys the whole military goods mix, which is what (ii) would do.
  - **(ii) A new additive effect, `military-replenishment {countryId, value}`.** It would be spent with the existing military goods mix and the funded share, giving exact value accounting with one effect per country. **Recommended**, as a small additive economy change.
- **Cost basis.** One year of the week-1 military budget per PE, indexed by the price level (nominal ÷ real GDP). A later budget cut therefore does not make replacements cheaper.
- **Backlog.** The adapter orders the one-time cost plus last week's backlog. After settlement it reads the delivered share (government fill of each good in the mix, times the funded share) and keeps the rest as the new backlog. No economy state is added.
- **Recurring cost above funded strength** (Increased ready reserve): through the military spending line. With option (i) the adapter raises the country's military share for the week, which would overwrite the player's own setting; an additive `military-personnel-cost {countryId, value}` effect avoids that and is recommended with (ii).
- **Reads.** Only the authorised economy summary: funded share, price level, population, labour force and the government fill of the military goods. A small additive read-only view, `getMilitaryResources(session, countryId)`, would collect them (MIL-ECO-ARCHITECTURE section 7.2).

### 5.4 Manpower, readiness and eligibility

- **What a replacement changes.** A replacement raises manpower only.
  - The retained baseline (25,000) and the earliest commitment week do not change.
  - Under v2 the side retreat threshold is 80% of engagement-committed strength; the individual withdrawal threshold is 70% of its own committed strength. The nominal baseline remains 25,000, including the absolute disorganisation trigger below 25%. v1 stays unchanged.
- **Eligibility for a new attack or reinforcement (revision 3).** Under recovery rules it requires both of these:
  - the earliest commitment week has been reached;
  - manpower is at least 25% of the nominal baseline (approved; revision 2's 90% bar is withdrawn).
- **Engine change.** The retreat and eligibility changes are listed in [MIL-00R-READINESS.md](MIL-00R-READINESS.md) section 9. They are used only when the new rules are pinned.
- **Defence.** Under v2, recovering formations can defend; disorganised defenders attempt withdrawal before fighting if an eligible exit exists, otherwise the existing blocked/encirclement logic applies. Full-map and same-settlement behavior require integration tests.
- **Reorganising at a lower strength (resetting the baseline) is not proposed** (decision R-12). It would let worn divisions fight on until they are ground away.

### 5.5 Determinism and replay

- **Arithmetic.** PE are integers. Shares are rounded down, and any remainder stays in the depot.
- **No tie-breaks by identity.** Within a priority tier, replacements are shared in proportion to shortfall. No division ID or submission order decides any amount.
- **Inputs.** All inputs are frozen at the start of the week. Events are sorted by the same key as MIL-00.
- **Tested in this study:**
  - every simulation run is repeatable byte for byte;
  - the economy check reproduces its final economy hash.

### 5.6 Saves and rules identity

- **Which matches use it.** Only new matches using the approved paired `strategic-land-v2` and `mil00r-v1` rules pin recovery at creation; existing saves never convert.
- **Older saves.**
  - A strategic save without the block (any PR #41 version-2 save) replays exactly, with no recovery.
  - Legacy version-1 saves are untouched.
- **Validation of the block:**
  - known countries and divisions;
  - a pipeline of the pinned length;
  - bounded non-negative integers;
  - a valid setting;
  - a recruited total consistent with `zone.mobilized`.

  An unsupported version is rejected without replacing the existing save.
- **The economy save format does not change** (`zone.mobilized` is already part of it).

### 5.7 Immutable packages and accounting identities

- **Packages.** No scenario package changes. Parameters belong to the rules version. Country inputs are computed at match start from draft.3 (divisions, population) and from the economy (military budget).
- **Accounting.** Replacement spending is military spending:
  - it sits inside total spending;
  - it is financed by the treasury or borrowing;
  - it passes the engine's money and bond audits (checked every week in the economy run).
- **Mobilisation** only reduces labour supply, within the engine's existing cap.

### 5.8 Extension points

| Future system | Hook in B1 |
|---|---|
| **MIL-02 logistics** | A `canRefit(division)` predicate replaces the encircled and displaced rules. Supply throughput can lower the 10% refit rate. Distance from home can add delay |
| **Military industry** | Replacements would need equipment from an inventory in service on the military side (MIL-ECO-02). `armsStock` is not suitable: it starts at zero and covers one good. The C-lite test shows equipment gating can cause collapse, so it needs its own balancing |
| **MIL-01A transport** | Units at sea are excluded through PR #41's presence predicate |
| **MIL-04 beachheads** | Refit only by maritime supply |
| **B2** | Returning wounded (a delayed share of losses, no cost). New divisions raised from the depot at full cost when the establishment allows. The establishment linked to the military budget |
| **Stability** | A war-weariness effect from losses or mobilisation, if the owner wants a political cost |
| **MIL-ECO-03 mobilisation** | The policy ladder extends with Partial and General; reservists enter the depot directly; new divisions form from depot surplus; demobilisation releases the excess. All prototyped in `tools/mileco_scenarios.ts` |
| **Multiplayer** | The policy and priorities are per-seat standing orders in the weekly bundle; the authoritative settler runs `planRecovery` once; depots and pipelines are private to their owner |

### 5.9 Immediate implementation requirements (for Codex, after approval)

These are the only items proposed for implementation now. They assume the decisions in section 7 are taken as proposed.

1. **Adapter module** (game side, pure, no React or storage): `planRecovery(frozen game, economy summary of W−1)` and `applyRecovery(game after land, plan)`. Integer PE; floors with remainders kept in the depot; proportional shares within a priority tier; no ID or order tie-breaks in amounts.
2. **Land engine:**
   - the revision 3 readiness and retreat changes ([MIL-00R-READINESS.md](MIL-00R-READINESS.md) section 9): committed strength per participant, engagement-relative side retreat, per-division limit, floor, minimum attack strength and bands, under a new pinned rules id;
   - a `refitAllowance(division)` answer that encodes section 3.9 (engaged, suspended, retreating this week, encircled, surrendered, embarked, displaced, allied territory).

   Combat arithmetic and the approved calibration are unchanged.
3. **Economy channel:** `set-mobilization` per own controlled province; one-time cost through the R-14 choice; recurring cost above funded strength through the R-9 choice; the delivery backlog kept in the adapter state. No economy save change.
4. **Settlement:** compute the plan once; pass its effects through `advanceWeekTogether({ effects })`; apply it inside `advanceGame` after land resolution; both commit or neither.
5. **Saves:** the version-pinned `recovery` block (section 5.1) in strategic version-2 saves; validation of every field and of the weekly identity; strategic saves without the block replay exactly; legacy version-1 saves untouched.
6. **New matches only** pin `mil00r-v1`. Existing matches keep their rules.
7. **Reports:** weekly events for replenished divisions, cohorts trained, cohorts cut for lack of funds and the backlog, filtered to the owner.
8. **AI:** section 4.4.
9. **Tests:** the 19,417 case returning to readiness in week 10; every restriction in 3.9; the funded-share cut; the backlog under an embargo; the weekly identity; ID and order permutations; replay of PR #41 saves without the block; rollback after an injected failure; audits on.
10. **Benchmarks:** the 156-week calm and heavy runs with 61 zones and 90 divisions against the five accepted thresholds, then the reference iPhone.
11. **Interface (MIL-00R-UX, after GEO-01 and MIL-00-UX):** the recruitment setting with its preview, refit status and priority in the division sheet and collective selection, and report lines. Not part of the engine step.

## 6. Calibration

### 6.1 Method

- **`tools/mil00r_calibrate.py`** (Python standard library) reads the immutable draft.3 package and the cleared WORLD-02 defence extract.
  - Combat copies PR #41's arithmetic, including retreat against the retained baselines.
  - It reproduces the six approved MIL-00 cases exactly and matches the PR #41 resolver.
  - Results: [`MIL-00R-data/calibration.json`](MIL-00R-data/calibration.json), byte-identical on repeat.
- **`tools/mil00r_engine_check.ts`** runs the PR #41 resolver and compares it with the Python results. Output: [`MIL-00R-data/engine-check.json`](MIL-00R-data/engine-check.json).
- **`tools/mil00r_economy_check.ts`** runs the unchanged economy engine on the draft.3 week-1 save. Output: [`MIL-00R-data/economy.json`](MIL-00R-data/economy.json).
- **Settings.** Every case uses P0 unless stated, with France's data. The campaigns are synthetic single-front fixtures: no map, no AI, no other fronts.

### 6.2 Recovering the repelled division (France)

Weeks are the first game week in which an attack order would be accepted.

| Alternative | Engine bar (> 80%) | Proposed bar (90%) | Full strength | Strength at weeks 52 / 104 / 156 | Cost (% of the annual military budget) | Recruits |
|---|---:|---:|---:|---|---:|---:|
| No recovery | never | never | never | 19,417 at each | 0 | 0 |
| A (10% of the budget a year) | 9 | 13 | 16 | 25,000 | 1.49 | not tracked |
| B Off (depot only) | 9 | 10 | 11 | 25,000 | 0 | 0 |
| **B Replace losses** | 9 | 10 | 11 | 25,000 | 1.49 | 5,583 |
| B Surge | 9 | 10 | 11 | 25,000 | 15.4 (building and paying the 5% reserve) | 24,333 |
| C-lite (35% of wounded return after 8 weeks) | 9 | 10 | 11 | 25,000 | 0.97 | 3,633 |

- **All six playable countries:** ready in week 10 and full in week 11. Each depot (6,500–10,000) covers 5,583. The cost is 0.018% (Italy) to 0.038% (Poland) of GDP.
- **The synthetic small country** (3 divisions, 8.6 million people): ready in week 23 and full in week 36, because its depot holds only 1,500 and it trains 187 a week.

### 6.3 Offensive capacity over 52, 104 and 156 weeks

Three divisions attack two fresh defenders each time (the defender has deep reserves), and attack again once fully refitted:

| | Assaults by week 52 / 104 / 156 | Captures by week 52 / 104 / 156 | Attacker cost over 156 weeks (% of the annual military budget) |
|---|---|---|---:|
| No recovery | 1 / 1 / 1 | 1 / 1 / 1 | 0 |
| A | 3 / 6 / 9 | 3 / 6 / 8 | 20.0 |
| B Off | 1 / 1 / 1 | 1 / 1 / 1 | 0 |
| **B Replace losses** | 4 / 7 / 11 | 4 / 7 / 11 | 26.2 |
| B Surge | 6 / 13 / 19 | 6 / 12 / 19 | 83.8 |
| C-lite | 5 / 10 / 14 | 5 / 9 / 14 | 22.7 |

- **Attacking as soon as eligible (90%) instead:** B Replace losses makes 17 assaults but only 2 captures. Under-strength attacks waste men and money.
- **A lone division against an equal defender (1 v 1):** always repelled. With B1 it can try again about every 10 weeks (16 assaults in 156 weeks). Recovery restores the option to attack, not victory.
- **Rotating defenders** (the defender alternates two groups that both refit): A and B give the same results as above. C-lite diverges after week 104, when the defender's equipment production can no longer keep up.

### 6.4 National sustainability (B1, 156 weeks)

- **What an engagement is here.** One engagement means one continuous loss of 798 PE a week (the 1 v 1 attacker average).
- **Sustainable engagements** = weekly intake ÷ 798.

| Country | Divisions | Depot at start | Intake a week (Replace) | Sustainable engagements, Replace / Surge | 1 engagement: losses replaced | 3 engagements: losses replaced, Replace / Surge | Cost at 3 engagements, % of GDP a year, Replace / Surge | Labour withdrawn at 3 engagements, Replace / Surge |
|---|---:|---:|---:|---|---:|---|---|---|
| France | 15 | 7,500 | 937 | 1.17 / 2.35 | 98% | 38% / 74% | 0.23 / 0.71 | 0.46% / 0.92% |
| Germany | 13 | 6,500 | 812 | 1.02 / 2.04 | 97% | 33% / 64% | 0.16 / 0.48 | 0.32% / 0.63% |
| United Kingdom | 14 | 7,000 | 875 | 1.10 / 2.19 | 97% | 35% / 69% | 0.29 / 0.86 | 0.41% / 0.83% |
| Italy | 15 | 7,500 | 937 | 1.17 / 2.35 | 98% | 38% / 74% | 0.15 / 0.46 | 0.51% / 1.03% |
| Poland | 13 | 6,500 | 812 | 1.02 / 2.04 | 97% | 33% / 64% | 0.28 / 0.86 | 0.71% / 1.44% |
| Türkiye (count is an assumption) | 20 | 10,000 | 1,250 | 1.57 / 3.13 | 100% | 50% / 99% | 0.22 / 0.68 | 0.47% / 0.95% |
| Synthetic small country | 3 | 1,500 | 187 | 0.23 / 0.47 | 23% | 8% / 15% | 0.23 / 0.70 | 0.70% / 1.42% |

- **Capacity follows force size.** A country can sustain wars in proportion to its own army, and pays per front in inverse proportion to it. A small country fighting a large one runs short of replacements first.
- **The pool rarely binds within 156 weeks.** 66–92% of it remains.
- **Off (depot only):** the starting depot covers 1–8% of losses at one engagement, and under 3% at three.

### 6.5 Sensitivity (France, B1)

| Variant | Repelled division ready / full (week) | Captures by week 52 / 104 / 156, fresh defenders | Same, rotating defenders | 3 engagements: losses replaced | Cost, % of GDP a year |
|---|---|---|---|---:|---:|
| **P0** | 10 / 11 | 4 / 7 / 11 | 4 / 7 / 11 | 38% | 0.23 |
| Training 6 weeks | 10 / 11 | 5 / 10 / 16 | 5 / 18 / 44 | 39% | 0.23 |
| Training 26 weeks | 10 / 11 | 2 / 4 / 6 | 2 / 4 / 6 | 34% | 0.23 |
| Refit 5% a week | 11 / 13 | 4 / 7 / 11 | 4 / 7 / 11 | 38% | 0.23 |
| Refit 20% a week | 9 / 10 | 4 / 7 / 11 | 4 / 7 / 11 | 38% | 0.23 |
| No starting depot | 18 / 21 | 3 / 5 / 7 | 3 / 5 / 7 | 36% | 0.23 |
| Depot 5% | 10 / 11 | 6 / 11 / 16 | 6 / 21 / 47 | 41% | 0.23 |
| Intake 0.125% a week | 10 / 11 | 3 / 6 / 8 | 3 / 6 / 10 | 20% | 0.12 |
| Intake 0.5% a week | 10 / 11 | 4 / 7 / 11 | 4 / 7 / 11 | 74% | 0.47 |
| Readiness bar 80% / 85% | 9 / 11 | 4 / 7 / 11 | 4 / 7 / 11 | 38% | 0.23 |
| Cost 0.5 years / 2 years | 10 / 11 | 4 / 7 / 11 | 4 / 7 / 11 | 38% | 0.12 / 0.47 |

- **What sets tempo:** the training time and the depot.
- **What sets capacity in a long war:** the intake.
- **The cost parameter** scales the fiscal burden without changing tempo.
- **The refit rate** hardly matters at P0.
- **A short training time with rotating defenders** lets the side with the initiative snowball (44 captures). This is a balance risk to watch in playtests.

### 6.6 Limitations

- **Simplified fixtures.** The campaigns are single-front fixtures with fixed attack policies and no map, AI or third parties.
- **Weekly loss rate.** The national-sustainability runs use a constant 798 PE a week per engagement.
- **One country in `mil00r_economy_check.ts`.** It covers France only; section 6.7 covers all six playable countries and an illustrative small country. Divisions do not consume goods, and no war-weariness is modelled.
- **Python cross-check scope.** The engine cross-check covers the 1 v 1 cases and the B1 timing. The full map, retreat routing and multiplayer remain MIL-00R-ENGINE acceptance tests.
- **Gameplay assumptions.** All P0 values are gameplay assumptions chosen to produce readable results. None is calibrated against real armies.

### 6.7 Six-country war-economy scenarios (revision 2)

**Method** (`tools/mileco_scenarios.ts`; tables in [MIL-00R-data/SCENARIOS.md](MIL-00R-data/SCENARIOS.md), every value in [MIL-00R-data/scenarios.json](MIL-00R-data/scenarios.json)):
- **Economy:** the unchanged engine on the immutable draft.3 week-1 save, through existing effects only. Each week runs with the conservation audit.
- **Historical simulation assumptions (revision 2):** an integer prototype of the adapter: policy ladder, pool, intake, 12-week pipeline, depot, refits at 10% a week from the settlement after leaving combat, the now-withdrawn 90% readiness bar, reservists, new divisions, demobilisation, the funded-share cut and the delivery backlog.
- **Combat fixture, not the resolver:** a scenario sets how many divisions are engaged each week. An engaged division loses 3.45% of its strength a week, the approved arithmetic at parity (min(600, ⌊300 × 1.15⌋) basis points), or 6% under high attrition. It retreats at 80% of its baseline. The strongest ready divisions fill the slots.
- **Isolation:** one focal country changes per run. The six playable countries and the small country keep fixed fiscal policy in every run (no autopilot), the other 14 economies use the autopilot, and each focal country is compared with its own result in one shared peacetime baseline.
- **Illustrative small country:** Czechia's economy with 2 divisions from draft.3's median rule (personnel equivalents per inhabitant). It is not in the scenario and has no divisions in the game; it tests whether the rules work for a country without military data.
- **Checks:** 75 runs of 155 weeks. Worst money or bond audit error 2.5e-10. A repeated run gives an identical economy hash and manpower state. The weekly manpower identity (section 5.1) held in every week of every run.

**France across the nine scenarios** (values at week 156 unless stated; changes against the peacetime baseline):

| Scenario | Operational divisions, wk 52 / 104 / 156 | Engaged slots filled | Weeks from retreat to readiness (mean) | Labour withdrawn | Real GDP | Civilian output | Deficit | Debt | Cost, % of one year's GDP (3 years) | Military, % of GDP | Military-industry capacity |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Peacetime (baseline) | 15 / 15 / 15 | — | — | 0 | 0 | 0 | 0 | 0 | 0 | 1.80 | 0 |
| Limited conflict | 15 / 15 / 15 | 100% | 3.0 | 0.06% | −0.03% | −0.03% | +0.00 pp | +0.1 pp | 0.09 | 1.80 | +0.02% |
| Prolonged conflict | 12 / 3 / 3 | 95% | 16.6 | 0.85% | −0.22% | −0.23% | +0.76 pp | +2.1 pp | 2.0 | 2.46 | +0.5% |
| High attrition | 0 / 0 / 0 | 55% | 22.2 | 0.85% | −0.22% | −0.23% | +0.76 pp | +2.1 pp | 2.0 | 2.46 | +0.5% |
| Partial mobilisation | 17 / 12 / 12 of 17 | 100% | 4.3 | 1.93% | −0.56% | −0.59% | +1.69 pp | +4.9 pp | 4.7 | 3.28 | +1.5% |
| General mobilisation | 21 / 16 / 23 of 23 | 100% | 3.0 | 3.66% | −1.09% | −1.22% | +4.49 pp | +12.5 pp | 12.0 | 5.61 | +7.1% |
| Military import restrictions | 12 / 3 / 3 | 95% | 16.6 | 0.85% | −0.12% | −0.25% | +0.75 pp | +1.8 pp | 2.0 | 2.46 | +9.5% |
| Debt-financed expansion (no war) | 17 / 18 / 18 of 18 | — | — | 0.30% | −0.15% | −0.21% | +2.12 pp | +5.2 pp | 0.8 on top of the doubled budget | 3.65 | +1.3% |
| Demobilisation after general mobilisation | 21 / 15 / 15 | 100% | 3.0 | 1.02% | −0.79% | −0.80% | +0.36 pp | +5.7 pp | 4.8 | 1.80 | +3.9% |

**All countries, prolonged conflict and general mobilisation** (week 156):

| Country | Prolonged: operational divisions | Prolonged: slots filled | Prolonged: real GDP / debt / cost | General: divisions | General: real GDP / debt / cost | General: labour withdrawn / military % of GDP |
|---|---:|---:|---|---:|---|---|
| France | 3 | 95% | −0.22% / +2.1 pp / 2.0 | 23 | −1.09% / +12.5 pp / 12.0 | 3.7% / 5.6 |
| Germany | 2 | 83% | −0.14% / +1.4 pp / 1.4 | 18 | −0.75% / +8.6 pp / 8.8 | 2.7% / 4.2 |
| United Kingdom | 3 | 90% | −0.18% / +2.6 pp / 2.4 | 20 | −1.01% / +16.1 pp / 15.1 | 3.4% / 7.3 |
| Italy | 3 | 95% | −0.24% / +1.6 pp / 1.3 | 23 | −1.26% / +9.2 pp / 7.9 | 4.1% / 3.8 |
| Poland | 2 | 83% | −0.33% / +2.4 pp / 2.4 | 18 | −1.83% / +15.2 pp / 15.5 | 6.2% / 7.2 |
| Türkiye (count is an assumption) | 20 | 100% | −0.21% / +2.0 pp / 2.0 | 31 | −0.96% / +9.5 pp / 9.3 | 3.1% / 4.6 |
| Small country (1 / 2 engaged) | 1 | 38% | −0.17% / +1.3 pp / 1.4 | 2 | −0.98% / +7.6 pp / 7.9 (74% of slots filled) | 3.2% / 3.6 |

Limited conflict (all six): every loss replaced, 0.06–0.13% of one year's GDP, real GDP −0.02% to −0.05%.

**Sensitivity** (France; prolonged conflict unless stated; week 156):

| Variant | Operational, wk 52 / 104 / 156 | Slots filled | Weeks to readiness | Real GDP | Debt | Cost |
|---|---|---:|---:|---:|---:|---:|
| **P0** | 12 / 3 / 3 | 95% | 16.6 | −0.22% | +2.1 pp | 2.0 |
| Training 6 / 26 weeks | 12 / 6 / 3 and 0 / 6 / 3 | 96% / 88% | 13.6 / 21.4 | same | same | same |
| Intake × 0.5 / × 2 | 6 / 0 / 0 and 15 / 12 / 15 | 59% / 100% | 38.2 / 3.3 | −0.11% / −0.28% | +1.1 / +2.9 pp | 1.0 / 2.8 |
| Recruit cost 0.5 / 2 years | as P0 | 95% | 16.6 | −0.21% / −0.24% | +1.1 / +4.1 pp | 1.0 / 4.0 |
| Readiness bar 80% / 95% | 15 / 15 / 9 and 9 / 3 / 6 | 100% / 91% | 3.5 / 23.8 | same | same | same |
| Refit 5% a week | 12 / 3 / 0 | 96% | 17.8 | same | same | same |
| No starting depot | 12 / 3 / 3 | 95% | 16.6 | −0.24% | +2.2 pp | 2.1 |
| Labour withdrawal off | as P0 | 95% | 16.6 | −0.02% | +2.0 pp | 2.0 |
| Money off | as P0 | 95% | 16.6 | −0.20% | +0.1 pp | 0 |
| General, recurring cost 0.35 / 1.0 | as general | 100% | 3.0 | −1.09% / −1.09% | +11.7 / +13.7 pp | 11.2 / 13.4 |
| General, no stability modifier | as general | 100% | 3.0 | −1.09% | +12.5 pp | 12.0 (stability +2.7 instead of −3.3) |
| General, pool × 0.25 | as general | 100% | 3.0 | as general | as general | as general (18,454 PE left: nearly binding) |
| General, no reservists | 8 / 16 / 11 of 19 | 98% | 3.4 | −0.88% | +12.0 pp | 11.7 |

**Findings**
1. **Recovery restores offensive capacity at a visible price.** A limited war is fully replaced for about a tenth of a percent of one year's GDP.
2. **The intake decides sustainability.** One engaged division loses about 776 PE a week at 90% average strength. France's Increased intake (1,875 a week) sustains about 2.4 engaged divisions, so a three-division war wears its army down to the three divisions in combat by week 104. Doubling the intake keeps 12–15 of the 15 operational. Training time and the depot set the tempo; the cost parameter only moves the debt.
3. **Higher attrition costs capability, not money,** once the intake runs at its limit: France's economic results are identical in the prolonged and high-attrition wars, but no division is ready for a new attack in the second.
4. **Large armies sustain more.** Türkiye's 20 divisions sustain three engaged divisions indefinitely; the small country cannot sustain one (38% of slots filled).
5. **Mobilisation buys capability with labour and debt.** General mobilisation fills every slot of an eight-division war, but costs France 1.1% of real GDP and 12.5 points of debt by week 156. Poland, with the most personnel per inhabitant, withdraws 6.2% of its labour force.
6. **Labour drives the GDP loss, money drives the debt,** as in revision 1: without labour withdrawal France loses 0.02% instead of 0.22%; without money its debt rises 0.1 instead of 2.1 points.
7. **No artificial growth.** Doubling France's military budget by borrowing raises real GDP by at most 0.09% (week 52) and lowers it by 0.15% by week 156, while debt rises 5.2 points. Household consumption rises 0.8% because military pay is a debt-financed transfer; output does not.
8. **Import restrictions on finished military goods did not bind** for any country: domestic military industry expanded by 7–28% and deliveries stayed complete. **A worldwide embargo on dual-use inputs** (electronic components, semiconductors, strategic minerals) is an extreme bound: France's real GDP falls 68% in the first year and 43% by week 156, and the treasury runs dry, so the funded-share cut removed 65,313 recruits. This is a property of the engine's fixed recipes with no substitution, worth a separate economy review; it is not a MIL-00R effect.
9. **Demobilisation recovers employment, not output.** By week 156 unemployment is back within 0.04–0.33 points of baseline, but real GDP stays 0.6–1.2% lower and debt 3.4–7.0 points higher, because casualties do not return to the labour force in B1. Returning wounded (B2) would narrow this.
10. **Occupation and damage reach the economy, not the recruitment pool.** France losing Nord-Est to occupation from week 40 loses 14% of real GDP and gains 27 points of debt; recruitment moves to the remaining provinces without binding. Destroying 1% of Nord-Est's plant a week for 26 weeks costs 3% of GDP, recovering to 2.3% by week 156. An energy embargo in weeks 26–78 costs 0.3% of GDP, and military fuel orders were filled in full every week.
11. **Funding shortfalls and delivery gaps were rare.** Only the dual-use embargo runs left orders undelivered (France and the small country) and only France's lost funding. Every other run was fully funded and fully delivered, so the backlog and the funded-share cut were exercised only there. MIL-00R-ENGINE needs dedicated tests for both.

**Limitations of this study**
- A fixture decides how many divisions fight; there is no map, enemy response or second belligerent's economy.
- The focal countries keep fixed fiscal policy, so the baselines drift (France: deficit 6.2% → 8.4% of GDP, unemployment 7.7% → 10.0%). Results are differences between runs.
- The trained reserve, pools, intakes, costs and modifiers are uniform gameplay assumptions.
- Combat consumes no goods; casualties do not reduce population; prisoners are not modelled in the fixture.

## 7. Historical alternatives and owner decisions

The table below retains the original options and P0 proposals for traceability. **Current decision status is authoritative in [MIL-00R-FINAL.md](MIL-00R-FINAL.md).**

| ID | Decision | Options | Proposal (P0) |
|---|---|---|---|
| R-1 | Model | A, B (B1) or C | **B1**, with the B2 and C path above |
| R-2 | Refit rate per division | 5%, 10% or 20% of the baseline a week | 10% (2,500 PE) |
| R-3 | Readiness bar for new attacks and reinforcements under recovery rules | 80% (as now), 85%, 90%, 95% | **Withdrawn in revision 3** after owner feedback: see R-24 to R-35 in [MIL-00R-READINESS.md](MIL-00R-READINESS.md) |
| R-4 | Training time | 6, 12 or 26 weeks | 12 |
| R-5 | Starting depot | 0%, 2% or 5% of the establishment; optionally a floor for small countries | 2%, no floor |
| R-6 | Training intake | Peacetime 0.125–0.5% a week; Increased double | Peacetime 0.25%, Increased 0.5% |
| R-7 | One-time cost per replacement | 0.5, 1 or 2 years of the military budget per PE; Increased multiplier | 1 year; Increased × 1.5; indexed to prices from week 1 |
| R-8 | Recruitable pool | 1% / 2% of the population; refill or not | 1% / 2%, no refill in B1 |
| R-9 | Increased ready reserve and recurring cost of personnel above funded strength | Reserve 0–10% of the establishment. Cost (a) at the country's defence pay share (revision 1), or (b) 0.6 of the per-PE military budget a year through the military spending line (revision 2) | 5%; **(b)**: one rule for every country, no country pay data needed |
| R-10 | Funding | Extra spending (deficit) or within the military budget; optional ceiling | **Extra spending, no ceiling**. Within-budget would be free, because military goods have no effect yet |
| R-11 | Labour withdrawal | On or off | **On**: recruits leave the labour force; casualties do not return in B1 |
| R-12 | Refit restrictions | As in section 3.9; refit from the settlement after leaving combat; no reorganisation at reduced strength; no rebuilding of surrendered divisions | As proposed |
| R-13 | Player controls | The four models of section 4.1; national levels; division priorities | **Hybrid, no manual orders.** Owner direction (2026-11-30): national levels **Hold / Peacetime / Increased**, division priorities **First / Normal / Hold** |
| R-14 | Economy channel | (i) existing `military-procurement` and the military spending share; (ii) additive `military-replenishment` and `military-personnel-cost` effects and a read-only `getMilitaryResources` view | **(ii)**, small additive economy changes that leave the player's military budget setting untouched. (i) needs no engine change and is what the simulations use |
| R-15 | Military budget and army size | Keep independent in B1, or let the budget set the establishment now | **Independent in B1**; link in B2 with new divisions |
| R-16 | Political cost | None, or war-weariness from losses or mobilisation | **None in B1** (the engine currently shows a small stability gain); a separate design if wanted |
| R-17 | AI policy | As in section 4.4 | As proposed |
| R-18 | Rules identity and sequencing | New matches only (`mil00r-v1`); engine step now that PR #41 is merged; interface after GEO-01 and MIL-00-UX; physical iPhone benchmark before rollout | As proposed |
| R-19 | Undelivered replacement goods | Keep the value as a backlog and order it again each week; or drop it | **Backlog**: otherwise a short industry makes replacements free |
| R-20 | Where recruits come from | Provinces the country still controls (by population); or all its legal provinces | **Controlled provinces** |
| R-21 | Partial and general mobilisation | In MIL-00R; in MIL-ECO-03 after MIL-00-UX; never | **MIL-ECO-03**: new divisions need map placement and the political cost needs its own design |
| R-22 | Casualties and population | Withdrawn from the labour force only (as now); also removed from the population | **Labour only** until returning wounded (B2) exist |
| R-23 | Engagement intensity a country can sustain | Accept the intake limits of section 6.7 (France about 2.4 engaged divisions under Increased) or raise intakes | Accept for playtests; tune R-6 with real matches |
| R-36 | Wording of the two "Hold" controls | "Recruitment: Hold" and "Refit: Hold"; other names (for example "Pause recruitment") | **"Recruitment: Hold" and "Refit: Hold"** |

## 8. After approval

1. **MIL-00R-ENGINE**, on top of merged MIL-00-ENGINE, following the checklist in section 5.9:
   - pure `planRecovery` and `applyRecovery`;
   - the save block and its validation;
   - the approved v2 retreat and eligibility rules, not the withdrawn readiness bar;
   - the economy channel chosen in R-14;
   - the delivery backlog (R-19).
2. **Tests:**
   - the 19,417 case;
   - each restriction in section 3.9;
   - funded-share scaling and the backlog under an embargo;
   - the weekly manpower identity;
   - ID and order permutations;
   - save and replay of PR #41 saves without the block;
   - rollback after an injected failure;
   - audits.
3. **Benchmarks:** 156 weeks with 61 zones and 90 divisions, in calm and heavy runs, against the existing thresholds.
4. **MIL-00R-UX** (Codex, after GEO-01 and MIL-00-UX):
   - the Recruitment setting with its preview;
   - the priority toggle in the division sheet and in collective selection;
   - refit status;
   - weekly report lines.
5. **Physical iPhone check** before rollout.

## Reproduce

Revision 3's combat and economic studies have their own commands in [MIL-00R-READINESS.md](MIL-00R-READINESS.md#reproduce), and the economic review's in [MIL-ECO-ARCHITECTURE.md](MIL-ECO-ARCHITECTURE.md) section 11.

From the repository root, with Node 22.12 or later and Python 3.10 or later. Every output below is byte-identical on repeat.

```bash
python3 docs/military/tools/mil00r_calibrate.py --json docs/military/MIL-00R-data/calibration.json
```

```bash
node --experimental-strip-types docs/military/tools/mil00r_engine_check.ts docs/military/MIL-00R-data/calibration.json docs/military/MIL-00R-data/engine-check.json
```

```bash
node --experimental-strip-types docs/military/tools/mil00r_economy_check.ts docs/military/MIL-00R-data/economy.json
```

```bash
node --experimental-strip-types docs/military/tools/mileco_scenarios.ts --jobs 4 --out docs/military/MIL-00R-data/scenarios.json --md docs/military/MIL-00R-data/SCENARIOS.md
```

- **Engine cross-check:** since PR #41 merged it runs on main directly; revision 1 needed a PR #41 worktree.
- **Times on the development host:** the calibration and the engine check take a few seconds, the economy check about 50 seconds, and the scenario study about three minutes with four parallel jobs (75 runs of 155 weeks; about 7.5 seconds each).
