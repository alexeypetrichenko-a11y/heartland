# MIL-00R-DESIGN revision 3 · Combat readiness and retreat thresholds

**Owner decision recorded (2026-11-30).** The owner approved hybrid model C for future implementation under a new rules identity, `strategic-land-v2`:

| Approved value | Setting |
|---|---|
| Minimum offensive strength | 25% of nominal strength |
| Collective retreat | after losing 20% of committed engagement strength |
| Individual withdrawal | after losing 30% of its own committed strength |
| Disorganised | below 25% of nominal strength |
| Recovery | one full week |
| Effectiveness penalties | none beyond those of actual remaining manpower |

**Not implemented.** The production engine still runs `strategic-land-v1`, and MIL-00-UX continues on v1 (section 12). Section 11 shows which decisions the approval covers and which remain open.

This document changes no production code, no economy engine file, no scenario package and no other pull request. Baseline main is `3b75461fbedd6d48adbe4b980d5431eb84d303ff`; the branch now includes later main through `9c00c36`.

**Owner feedback recorded:**
- The owner disagrees with revision 2's 90% minimum strength for new offensives (decision R-3).
- The owner agrees the automatic retreat threshold should be reconsidered.
- Players should be able to take risks with weakened formations instead of being blocked from attacking.
- Historical study candidates (25% minimum offensive strength and 20% engagement-relative losses) were subsequently approved by the owner on 2026-11-30.

**Scope.** This revision covers:
- offensive eligibility;
- automatic retreat;
- coordinated attacks;
- exploit safeguards;
- the economic consequences of all of the above;
- the changes MIL-00-ENGINE would need.

It supersedes revision 2's readiness bar (R-3) and leaves the rest of [MIL-00R-DESIGN.md](MIL-00R-DESIGN.md) in place. The continued economic review (recruitment ceilings, equipment deliveries, GDP accounting, sanctions) is in [MIL-ECO-ARCHITECTURE.md](MIL-ECO-ARCHITECTURE.md) section 11.

## Summary

- **Problem confirmed on the real resolver.**
  - Today the same 80% figure decides both who may attack and when a side retreats, measured against each division's retained full strength.
  - Any division at or below 20,000 PE can never attack again.
  - A side retreats at its first settlement if its weakened members pull its total below 80% of their full strength.
  - Revision 2's 90% bar would add to that.
- **Approved for future implementation: hybrid model C** (`strategic-land-v2`):
  1. **The force retreats after losing 20% of the strength it committed** to this engagement, rather than 20% of its full strength. Retreat at ±100 progress is unchanged.
  2. **A division withdraws on its own after losing 30% of its own committed strength.** This only matters when reinforcements arrive at different times.
  3. **Below 25% of full strength a division is disorganised.** It cannot attack or reinforce, it withdraws from any engagement, and as a defender it steps back without fighting if it has an exit.
  4. **Any division from 25% may attack or reinforce.** There is no extra effectiveness penalty, because the engine already makes weak formations lose a larger share and inflict less.
  5. **One full recovery week after any retreat or withdrawal** (unchanged). No fatigue or morale system.
  6. **Strength bands are labels only:** fully operational, weakened, severely weakened, critical, disorganised.
- **Compatibility.** C changes nothing for full-strength formations: all six approved MIL-00 cases (1 v 1 to 3 v 2) give identical weeks and losses (60 checks). Only depleted formations behave differently.
- **What it changes in play** (real resolver):
  - three divisions at 60% capture a full division's province in week 5, where today they cannot attack;
  - three at 40% capture in week 7;
  - a full division attacking with a 70% and a 30% division captures in week 4, where today only the full one may go and it is repelled in week 7.
- **Exploits.** Restarting attacks, rotating depleted divisions, adding and removing reinforcements and attacking with near-empty formations bring no advantage in any test. The 25% floor removes the case of a small remnant holding up a large army for 3 weeks.
- **Economic consequences** (all six countries and the small country, 156 weeks):
  - **Spending, GDP and debt are identical under every rule set.** Recruitment already runs at its weekly limit.
  - **Under C, wars run on with weaker divisions.** In France's war without enough replacements, every combat slot stays filled (55% under the 90% bar) and France inflicts 47% more losses, but it loses 1.73 PE for each PE inflicted instead of 1.43.
  - **That leaves a larger army to rebuild:** 8.4 divisions' worth of personnel (about 1.0% of a year's GDP to replace) instead of 2.4.
  - **The incentive to replenish therefore comes from the engine itself,** not from an extra rule.

## 1. Current rules (merged main)

| Rule | Code (`src/game/strategicLand.ts`) | Effect on depleted divisions |
|---|---|---|
| Attack or reinforce eligibility | `manpower × 100 > baseline × 80` and the recovery week has passed | A division at or below 20,000 PE can never attack again |
| Side retreat | `side strength × 100 ≤ 80 × Σ baselines`, or progress at ±100 | The baseline is the retained full strength, so a side containing weakened divisions starts below the line and retreats at once |
| Recovery | `eligibleWeek = week + recoveryWeeks + 1` (one full week) | — |
| Revision 2 proposal | attack only from 90% | Stricter still |

Because one number drives both rules, the current engine cannot let a weakened division attack without also making it retreat at once.

## 2. How the evidence was produced

| Evidence | Tool | What it is |
|---|---|---|
| **Integrated engine evidence** | `tools/mil00r_readiness_study.ts` | **The unchanged resolver** on a synthetic map with 26 scenarios and 24 rule sets (624 runs). The candidate rules are emulated around it, between settlements. The retreat percentage and recovery weeks are set on the exported `LAND_RULES` object. Model A keeps baselines at 25,000. Models B and C set the baseline of every division not in a front to its current strength, so it is measured against its strength when it joins. The minimum attack strength is applied when orders are written. C's individual withdrawals use the engine's own `disengage` order at the next settlement, with the recovery week corrected to what a same-settlement rule would give |
| **Arithmetic mirror** | `tools/mil00r_land_rules.ts` | An exact replica of one front's arithmetic. It matched the resolver in all **82** cases it covers before being used for anything the resolver cannot run: effectiveness penalties and the economic fixture |
| **Simplified economic simulation** | `tools/mileco_scenarios.ts --study readiness` | The unchanged economy engine and the immutable draft.3 save. Each engaged division fights its own 1 v 1 front against a fresh defender with the mirror's arithmetic: 136 runs over 156 weeks, audits on |

**Limits of the emulation.**
- An individual withdrawal under C happens one settlement later than an implemented rule would, without losses in that settlement. A capture that depends on it is therefore one week late.
- The synthetic map has one target province with exits on both sides, so the study does not exercise full-map retreat routing or multiplayer.
- The economic fixture's defenders are abstract and fresh for each engagement.

Every number in the tables below is reproducible from the commands at the end. Generated tables: [READINESS-COMBAT.md](MIL-00R-data/READINESS-COMBAT.md) and [READINESS-ECONOMY.md](MIL-00R-data/READINESS-ECONOMY.md).

## 3. Offensive eligibility

### 3.1 Penalties would penalise twice

The resolver already uses actual manpower. One lone attacker against a full defender, first week:

| Strength | Own loss | Own loss rate | Inflicted | PE lost per PE inflicted | Progress |
|---|---:|---:|---:|---:|---:|
| 100% | 862 | 3.45% | 650 | 1.33 | −3 |
| 90% | 861 | 3.83% | 585 | 1.47 | −5 |
| 70% | 861 | 4.92% | 455 | 1.89 | −10 |
| 50% | 750 | 6.00% | 325 | 2.31 | −17 |
| 25% | 375 | 6.00% | 162 | 2.31 | −28 |

Adding a candidate penalty (strength below 70% counts at 90%, below 50% at 75%) on top (mirror):

| Attackers against one full division | Without penalty | With penalty |
|---|---|---|
| One at 60% | Repelled week 4; 2.28 lost per inflicted | Repelled week 4; 2.67 |
| Three at 60% | Capture week 5; 0.69 | Capture week 5; 0.86 |
| Three at 40% | **Capture week 7**; 1.09 | **Repelled week 6**; 2.04 |
| 100% + 70% + 30% | Capture week 4; 0.62 | Capture week 5; 0.70 |

**No extra penalty is recommended.** Weakness already costs a higher loss rate, fewer losses inflicted and faster negative progress. A penalty nearly doubles the exchange ratio for weak coalitions and turns wins into defeats.

### 3.2 Minimum strength to attack (rule set C with the threshold varied; real resolver)

| Scenario | 10% | **25%** | 40% | 50% | 70% | 90% |
|---|---|---|---|---|---|---|
| One division at 30% against a full division | Repelled week 4 | Repelled week 3 (withdraws at the floor) | Not allowed | Not allowed | Not allowed | Not allowed |
| Three at 40% against one full | Capture week 7 | **Capture week 7** | Capture week 7 | Not allowed | Not allowed | Not allowed |
| 100% + 70% + 30% against one full | Capture week 4 | **Capture week 4**; 3,171 lost | Capture week 5; 3,918 lost (30% excluded) | same as 40% | same as 40% | Repelled week 7 (full division alone) |
| One division attacking whenever allowed, 52 weeks, no replacements | 9 assaults; ends at 11% | **6 assaults; ends at 24%** | 4; ends at 37% | 3 | 2 | 1 |
| Four 60% divisions taking turns, 52 weeks | 11 assaults, no capture | **11 assaults, no capture** | 8 | 4 | Not allowed | Not allowed |
| A 12% division attacks | Allowed; loses 508, inflicts 216 | Not allowed | Not allowed | Not allowed | Not allowed | Not allowed |

France at war with insufficient replacements (economic simulation, week 156):

| Minimum strength | 10% | **25%** | 40% | 50% | 70% | 90% |
|---|---:|---:|---:|---:|---:|---:|
| Combat slots filled | 100% | **100%** | 100% | 96.5% | 77.1% | 57.6% |
| PE lost per PE inflicted | 1.73 | **1.73** | 1.73 | 1.72 | 1.61 | 1.45 |
| Personnel to rebuild (divisions' worth) | 8.4 | **8.4** | 8.4 | 8.0 | 5.5 | 2.7 |

**Reading.**
- **10%** only adds near-empty attacks that achieve nothing.
- **25% to 40%** behave alike in sustained wars, because the strongest divisions are committed first. They differ only for weak coalitions (25% lets a 30% division contribute briefly).
- **50% and above** progressively reintroduce the lock-out the owner rejected.
- **Recommended: 25%**, matching the "disorganised" band. **40%** is the conservative alternative.

## 4. Automatic retreat

### 4.1 The three architectures, on the real resolver

Values: outcome and week; attacker / defender losses in PE.

| Scenario | A · nominal 80% (today) | A · nominal 60% | B · lose 10% | **B · lose 20%** | B · lose 30% | B · lose 40% | **C** (candidate) |
|---|---|---|---|---|---|---|---|
| Full against full | Repelled wk 7; 5,583 / 4,102 | wk 14; 10,276 / 7,257 | wk 3; 2,519 / 1,885 | **wk 7; 5,583 / 4,102** | wk 10; 7,691 / 5,561 | wk 14 | **= B 20%** |
| Division at 70% against full | Not allowed | wk 3 | wk 3 | wk 5; 4,156 / 2,051 | wk 7 | wk 8 | wk 5 |
| Division at 50% against full | Not allowed | Not allowed | wk 2 | wk 4; 2,739 / 1,186 | wk 6 | wk 6 (progress) | wk 4 |
| Three at 60% against one full | Not allowed | Not allowed | Capture wk 3 | **Capture wk 5**; 3,894 / 5,649 | Capture wk 7 | Capture wk 9 | Capture wk 5 |
| Three at 40% against one full | Not allowed | Not allowed | Repelled wk 4 | **Capture wk 7**; 5,478 / 5,017 | Capture wk 12 | Capture wk 16 | Capture wk 7 |
| 100% + 70% + 30% against one full | Full one alone: repelled wk 7 | 100% + 70%: capture wk 10 | Capture wk 2 | **Capture wk 4**; 3,171 / 5,079 | Capture wk 7 | Capture wk 8 | Capture wk 4 |
| 100% + 70% + 30% against two full | Full one alone: repelled wk 4 | Repelled wk 8 | Repelled wk 3 | Repelled wk 7 | Repelled wk 10 | Repelled wk 14 | Repelled wk 7; the 30% division withdraws at the floor |
| 60% division, two full reinforce in week 2, against two full | Not allowed | Not allowed | Capture wk 4 | **Capture wk 8** | Capture wk 11 | Capture wk 15 | Capture wk 8 |

**Reading.**
- **The 20% engagement-relative threshold keeps the approved tempo.** For full-strength divisions it is the same rule as today, so the approved calibration is untouched.
- **10% halves engagements** (3 weeks) and makes attacks fragile.
- **30% and 40% lengthen them** (10 and 14 weeks) and raise losses by about 40% and 85%.
- **A with a lower nominal line (60%)** behaves like B 40% for fresh divisions but still locks out anything below 60%. It also makes fresh divisions fight to 60% of full strength, which is the opposite of what the owner asked for.
- **Retreat by progress still works independently.** At 50% strength, the 30% and 40% thresholds both end in week 6, when progress reaches −100.

### 4.2 Recommendation

**C: engagement-relative side retreat at 20%, a 30% per-division limit, a 25% absolute floor and the existing recovery week.**
- **Player freedom:** any formation from 25% can attack, alone or in a coalition.
- **Combat duration:** fresh-division engagements keep the approved durations, and weak attacks end quickly because their loss rate is higher.
- **Formation survival:** the 25% floor triggers withdrawal; losses may cross it and blocked withdrawals may continue to incur losses, and the floor also removes near-empty defenders.

## 5. Coordinated attacks

**How losses fall.** The resolver applies the same loss rate to every division on a side, so divisions that joined together lose the same percentage. Collective and individual thresholds therefore differ only when reinforcements arrive at different times.

| Rule | Result |
|---|---|
| **Collective only** (B 20%) | A 40% division attacking with two full divisions against four full, with a fresh reinforcement every 2 weeks: the force captures in week 9. The 40% division loses 29.6% of its committed strength, because the defender breaks after losing 20% of its own committed strength first. A mirror search over 36 force sizes and reinforcement rhythms (3–5 defenders, 1–3 full partners, 6 or 10 reinforcements every 1 or 2 weeks) found that the weak division never lost more than 29.7% before the engagement ended; the longest lasted 9 weeks. Staggered joins are outside the resolver cross-check |
| **Individual at the same 20%** | The same attack **fails**: 5 divisions withdraw one by one as they reach 20% while the force as a whole is still healthy, and it is repelled in week 10 |
| **Hybrid (C): side 20%, division 30%, floor 25%** | Captures in week 9, like collective-only. The division limit is a backstop for long, reinforced engagements. The floor removes divisions that become disorganised: in 100% + 70% + 30% against two full, the 30% division stops at the floor (6,048 PE, 24%) instead of fighting on to 5,827 (23%) |

**Reinforcements** add their strength at joining to the side's committed total. Progress, rounds and earlier losses stay; a departure removes the leaver's committed strength and survivors. Tested: one full division attacks two full, and two full divisions reinforce in week 3 → capture in week 7, identical under today's rules and C. A 60% division reinforced in week 2 → capture in week 8 under C, where today it may not attack at all.

## 6. Exploits

| Possible abuse | Test (real resolver, rule set C) | Result | Safeguard |
|---|---|---|---|
| Withdraw and restart to reset the threshold | Two full divisions step out at 81% of committed strength and restart, against two full, 52 weeks | 7 assaults, 38,036 lost / 23,610 inflicted, **no capture**. Attacking until the automatic retreat instead: 6 assaults, same losses, no capture | **None needed.** A restart loses the engagement's progress and costs the recovery week |
| Rotating depleted divisions | Four 60% divisions take turns against one full, 52 weeks | 11 assaults, **30,127 lost for 14,796 inflicted, no capture**; the defender ends at 41% | **None needed**: the rotation pays twice what it inflicts |
| Small formations delaying a large force | Three full divisions against a 5%, 12% or 30% defender | Today: capture in week 1 (the remnant retreats at once). B 20%: week 3 in all three. **C: week 1 for 5% and 12%** (below the floor, they step back without fighting); week 3 for 30% | **The 25% floor.** A remnant above the floor delays as long as any defender would: progress can rise by at most about 44 a week, so even a full division holds 3–4 weeks. An optional overrun rule (defenders below 25% of the attackers step back) would cut the 30% case to week 1, but it would also speed up attacks on full-strength garrisons at 4 to 1 or more, which the approved calibration never tested. Decision R-32 |
| Adding and removing reinforcements | A fresh division joins and leaves a full division's attack on two full as often as allowed | Repelled week 6, no capture; churning gains nothing | **None needed** |
| Offensives with formations near zero | A 12% division attacks whenever allowed | Not allowed at the 25% minimum; at 10% it loses 508 and inflicts 216 | **The 25% minimum and floor** |
| Skipping recovery by recommitting | One division attacking whenever allowed, 52 weeks | 1-week recovery: 6 assaults, ends week 36. 2 weeks: same losses, ends week 41. 4 weeks: ends week 51 | **The existing recovery week**. Longer recovery only stretches the same losses over more time |

**Safeguards compared:**

| Safeguard | Effect in tests | Mobile simplicity | Recommendation |
|---|---|---|---|
| Recovery of 1, 2 or 4 weeks | Slows repeated assaults; same total losses; no exploit to stop | One number | **Keep 1 week** |
| Cumulative combat fatigue | No exploit found that it would stop | Another hidden meter | Not needed |
| Temporary readiness penalties | Double-penalise (section 3.1) | Hidden modifiers | Not recommended |
| Absolute minimum strength | Removes near-empty attackers and remnant delays | One visible band | **25%** |
| Retained campaign-level loss indicator | Useful as information: full strength stays the reference for the band shown | A label | **Display only** |

**No morale system is needed:** no simulation showed a problem that one would solve.

## 7. Encirclement and surrender

| Scenario (no friendly exit for the defender) | Today | C |
|---|---|---|
| Three full against one full | Surrender week 5, 18,349 prisoners | Identical |
| Three full against one 50% defender | Surrender week 2 (it qualifies at once as weakened), 11,045 prisoners | Surrender week 5, 9,176 prisoners |

C makes weakened defenders hold longer, as it lets weakened attackers fight. Surrender still needs two consecutive qualifying weeks of the whole side; an individual withdrawal that has no exit does not count towards surrender.

## 8. Economic consequences (all six countries and the small country)

**Method.** Three divisions are engaged from week 13, each in a 1 v 1 front against a fresh defender. Rules A80-E90 (revision 2) and C are compared; today's rule (A80) and B 20% are in the generated tables. Values are at week 156.

**What does not change.** Recruitment demand exceeds the weekly intake in every war under every rule set, so recruits, training, costs, military spending, deficit, debt and GDP are identical across rule sets. For France:

| War | Recruits | Cost, % of a year's GDP | Debt | Real GDP |
|---|---:|---:|---:|---:|
| Prolonged, Increased recruitment | 270,000 | 2.0 | +2.1 pp | −0.22% |
| Insufficient replacements (Peacetime recruitment) | 134,000 | 0.7 | +0.7 pp | −0.11% |
| Exhausted reserves | 66,000 (pool empty) | 0.5 | +0.6 pp | −0.09% |

**What changes** (revision 2 → C):

| Country | War | Combat slots filled | PE lost per PE inflicted | Average strength of all divisions | Personnel to rebuild, divisions' worth | Rebuilding cost, % of a year's GDP |
|---|---|---|---|---|---|---|
| France | Prolonged | 88% → 100% | 1.42 → 1.44 | 85% → 75% | 1.6 → 3.1 | 0.20 → 0.38 |
| Germany | Prolonged | 78% → 100% | 1.45 → 1.59 | 83% → 60% | 1.7 → 4.7 | 0.16 → 0.45 |
| United Kingdom | Prolonged | 83% → 100% | 1.44 → 1.51 | 84% → 68% | 1.7 → 3.9 | 0.26 → 0.62 |
| Italy | Prolonged | 88% → 100% | 1.42 → 1.44 | 85% → 75% | 1.6 → 3.1 | 0.13 → 0.25 |
| Poland | Prolonged | 78% → 100% | 1.45 → 1.59 | 83% → 60% | 1.7 → 4.7 | 0.29 → 0.80 |
| Türkiye | Prolonged | 100% → 100% | 1.36 → 1.36 | 98% → 98% | none (intake exceeds losses) | — |
| Small country (1 engaged) | Prolonged | 36% → 100% | 1.46 → 1.96 | 82% → 26% | 0.3 → 1.4 | 0.17 → 0.86 |
| France | Insufficient replacements | 55% → 100% | 1.43 → 1.73 | 83% → 43% | 2.4 → 8.4 | 0.29 → 1.02 |
| Germany | Insufficient replacements | 49% → 100% | 1.43 → 1.80 | 82% → 34% | 2.3 → 8.4 | 0.22 → 0.81 |
| United Kingdom | Insufficient replacements | 52% → 100% | 1.43 → 1.77 | 82% → 39% | 2.3 → 8.5 | 0.37 → 1.33 |
| Italy | Insufficient replacements | 55% → 100% | 1.43 → 1.73 | 83% → 43% | 2.4 → 8.4 | 0.19 → 0.67 |
| Poland | Insufficient replacements | 49% → 100% | 1.43 → 1.80 | 82% → 34% | 2.3 → 8.4 | 0.38 → 1.42 |
| Türkiye | Insufficient replacements | 72% → 100% | 1.42 → 1.52 | 84% → 65% | 2.9 → 6.9 | 0.25 → 0.59 |
| Small country | Insufficient replacements | 21% → 83% | 1.44 → 1.92 | 86% → 24% | 0.3 → 1.5 | 0.16 → 0.92 |
| France | Exhausted reserves | 41% → 100% | 1.37 → 1.67 | 82% → 32% | 3.0 → 10.5 | 0.37 → 1.27 |
| Poland | Exhausted reserves | 31% → 97% | 1.38 → 1.74 | 80% → 24% | 2.8 → 10.1 | 0.48 → 1.72 |
| Small country | Exhausted reserves | 18% → 50% | 1.42 → 1.84 | 81% → 24% | 0.4 → 1.6 | 0.25 → 0.96 |

*Personnel to rebuild* = losses not yet replaced by week 156. *Rebuilding cost* values it at one year of the week-1 military budget per PE. Germany, the United Kingdom and Italy under exhausted reserves are in the generated tables and match France closely.

**Reading.**
- **Operational divisions.** Under C every division above 25% and out of recovery counts as eligible (France: 12 of 15 while 3 fight). Under the 90% bar France had 0 eligible at week 104.
- **Sustainable intensity.** C sustains every combat slot until the formations are worn down. The limit is no longer eligibility but how much a weakened force can achieve: it inflicts 47% more losses than under the 90% bar in France's insufficient-replacement war, and 90% more once reserves are exhausted, at a worse exchange ratio.
- **Incentive to replenish.**
  - Fighting at half strength or less raises the cost of each PE inflicted by 74% (2.31 against 1.33 at full strength).
  - Under C, 54% of France's combat weeks are fought below 70% when replacements are insufficient, against 4% with Increased recruitment.
  - Choosing Increased recruitment buys effectiveness, not just permission to attack.
- **The small country** fights at about a quarter of full strength under C. It can stay in the fight, but each PE it inflicts costs nearly 2 PE.
- **High attrition (1 v 2):** the loss rate is capped at 6%, so the exchange ratio is 2.31 under every rule. C fills every slot (France 55% → 100%) and leaves 6.9 divisions' worth to rebuild instead of 1.7.

**Sensitivity** (France, prolonged war, rule set C with one value changed):

| Variant | Slots filled | Average strength when committed | PE lost per PE inflicted | Personnel to rebuild (divisions' worth) |
|---|---:|---:|---:|---:|
| Side threshold 10% / **20%** / 30% / 40% | 100 / **100** / 100 / 100% | 89 / **94** / 99 / 100% | 1.52 / **1.44** / 1.40 / 1.41 | 3.7 / **3.1** / 2.5 / 1.9 |
| Minimum attack 25–70% | 100% | 94% | 1.44 | 3.1 |
| Minimum attack 90% | 94% | 96% | 1.43 | 2.3 |
| Recovery 2 or 4 weeks | 100% | 94% | 1.44 | 3.1 (mean weeks from retreat to eligibility 3 and 5, against 2) |
| Floor 15% | 100% | 94% | 1.44 | 3.1 |

## 9. Required changes to MIL-00-ENGINE (after approval)

| Area | Change |
|---|---|
| Rules identity | A new pinned rules id (`strategic-land-v2`) for new matches only. Joint activation with `mil00r-v1` is recommended pending owner confirmation. Saves on `strategic-land-v1` and legacy saves replay unchanged |
| `LAND_RULES` | Add `minOffensive: 25`, `divisionLimit: 70`, `floor: 25`. `retreat: 80` now means 80% of the committed strength |
| Front record | Add `committed: Record<divisionId, number>`: strength when each participant joined (attacker at commitment, defender when assigned or when it joins later). Removed when the division leaves |
| Side retreat | `strength(ids) × 100 ≤ retreat × Σ committed` instead of `Σ readiness.baseline`. Progress retreat unchanged |
| Individual withdrawal | After the side check, each remaining participant with `manpower × 100 ≤ committed × divisionLimit` or `manpower × 100 < baseline × floor` retreats on its own, through the existing fallback, blocked and recovery logic. A blocked individual stays; it does not start a surrender count unless its side qualifies |
| Disorganised defenders | Defenders below the floor when an assault opens step back before losses if they have an uncontested friendly exit; otherwise they defend |
| Eligibility (`collectiveReasons`) | Replace `manpower × 100 ≤ baseline × retreat` with `manpower × 100 < baseline × minOffensive` ("Division is disorganised"). The recovery check is unchanged |
| `readiness.baseline` | Stays the nominal reference (25,000), used for the floor and the bands. It no longer drives retreat |
| `militarySelection` | Add `band`: fully operational ≥ 90%, weakened 70–90%, severely weakened 50–70%, critical 25–50%, disorganised < 25%. `depleted` becomes `disorganised` |
| Saves and validation | The strategic version-2 payload for v2 rules carries `committed`. Validate integers, participants only, `0 < manpower ≤ committed` |
| AI | Attack by force ratio instead of a strength bar; avoid committing divisions below 50% except alongside a stronger force; prefer refitting to First before committing |
| Tests | The six approved cases unchanged; selected harness cases as regression fixtures; mirror equality; ID and order permutations; save and replay; rollback after an injected failure |
| Performance | One extra integer per participant; no measurable cost expected. Re-measure the 156-week benchmarks |
| Read-model stability (for MIL-00-UX) | Keep `militarySelection`, `collectivePreview` and `collectiveReasons` field names. `band` and the `disorganised` status are additive; new report event kinds are additive and documented. The interface built on v1 then keeps working (section 12) |

## 10. Implications for MIL-00R recruitment and replenishment

- **Revision 2's readiness bar (R-3, 90%) is withdrawn.** The minimum attack strength (R-27) replaces it.
- **"Recovery duration" changes meaning.** Revision 2 measured weeks from retreat to 90% strength (mean 16.6 weeks for France in a prolonged war). Under C a division is eligible again two weeks after retreating, so replenishment speed shows as strength, not as availability.
- **Replenishment rules are unchanged:**
  - refit to full;
  - 10% of baseline a week;
  - from the settlement after leaving combat;
  - priorities First / Normal / Hold.

  The refit priority becomes more valuable, because a player chooses between attacking now at 60% and waiting two weeks for 80%.
- **Recruitment policy.** Under C, Peacetime recruitment no longer forces a pause in war. It produces a weaker army instead. The Recruitment preview should show the average strength of committed divisions and the personnel left to rebuild.
- **AI recruitment policy:** switch to Increased when the average strength of committed divisions falls below 70%, as well as when the depot cannot cover the shortfall.
- **Budget:** no change while the war lasts. After a war, the larger personnel gap is a one-time rebuilding bill (France 1.0% of a year's GDP after a war with insufficient replacements, against 0.3%).

## 11. Owner decisions (reconciled)

The consolidated authority for approved, proposed and deferred decisions is [MIL-00R-FINAL.md](MIL-00R-FINAL.md). Earlier numeric studies remain historical evidence.

| ID | Decision | Options | Proposal | Status (2026-11-30) |
|---|---|---|---|---|
| R-3 | Readiness bar for new attacks | — | **Withdrawn**, replaced by R-27 | Withdrawn |
| R-24 | Retreat architecture | A (nominal), B (engagement-relative), C (hybrid) | **C** | **Approved** |
| R-25 | Side retreat after losing … of committed strength | 10%, 20%, 30%, 40% | **20%**: approved calibration unchanged | **Approved: 20%** |
| R-26 | Individual division withdrawal | None; at the side threshold (20%); at 30% | **30%** of its own committed strength | **Approved: 30%** |
| R-27 | Minimum strength to attack or reinforce | 10%, 25%, 40%, 50%, 70%, 90% | **25%** (40% as the conservative alternative) | **Approved: 25%** |
| R-28 | Absolute floor (disorganised) | 10%, 15%, 25%, 40%, 50% | **25%**, equal to R-27 | **Approved: below 25%** |
| R-29 | Effectiveness penalties by band | None; penalties | **None** | **Approved: none** |
| R-30 | Recovery after retreat or withdrawal | 1, 2 or 4 weeks | **1 week** (unchanged) | **Approved: one full week** |
| R-31 | Fatigue, morale or campaign loss indicator | None; fatigue meter; morale | **None**; bands shown against full strength | **Approved: no independent fatigue or morale** |
| R-32 | Overrun of weak defenders | None; defenders below 25% of the attackers step back | **None now**; playtest | **Approved: defer overrun** |
| R-33 | Symmetry | Same rules for attackers and defenders | **Yes** (MIL-00 principle) | **Approved: symmetric rules** |
| R-34 | Rules identity | New pinned `strategic-land-v2` for new matches with `mil00r-v1` | **Yes** | **Approved: `strategic-land-v2`**. Joint activation with `mil00r-v1` is recommended, pending explicit owner confirmation |
| R-35 | Strength bands | The five bands of the brief, labels only | **Yes**, labels only | **Approved: labels only** |

## 12. MIL-00-UX compatibility (v1 now, v2 later)

MIL-00-UX ships on `strategic-land-v1`. The approved C rules arrive later as `strategic-land-v2`, and the interface should not need a redesign when they do.

**Checked on main `9c00c36`:**
- The merged interface reads formation strength and status from `militarySelection` (`src/ui/formationSelection.ts`).
- No file in `src/ui` hardcodes the 80% rule.
- The MIL-00-UX acceptance criteria already require `militarySelection`, `collectivePreview` and `stageCollective`, with the engine owning eligibility.

| Topic | v1 today | v2 later | What MIL-00-UX should do now |
|---|---|---|---|
| Eligibility | Engine: more than 80% of the retained baseline, and the recovery week has passed | At least 25% of nominal, and the recovery week has passed | Take eligibility and reasons only from `collectiveReasons` and `collectivePreview`. **Select all eligible** asks the engine for each formation and never compares strengths |
| Reason text | "Division is recovering or depleted." | Separate reasons for recovering and disorganised | Show the engine's reasons as given; never parse them |
| Operational status | `available`, `depleted` (80% or less of the baseline), `recovering`, `engaged`, `suspended`, `displaced`, `in-transit`, `surrendered` | `disorganised` (below 25%) replaces `depleted`; a `band` is added | Map statuses through one label table with a neutral fallback for unknown values |
| Strength | `strength` is remaining manpower | Same, plus `band` | Show remaining strength and its share of the nominal 25,000. Do not label 80% as a retreat line |
| Retreat point | 80% of the summed retained baselines | 80% of the summed committed strengths, a 70% limit per division, and the floor | Do not preview retreat points in MIL-00-UX. If wanted later, add an engine helper |
| Report events | `loss`, `retreat`, `capture`, `prisoners`, `moved`, `suspended`, `blocked`, `rejected`, `contested` | Adds individual withdrawal and disorganised defenders stepping back | Show an unknown event kind as a plain line instead of failing |
| National recruitment level | None | **Hold / Peacetime / Increased** (MIL-00R) | Placeholder only, visibly disabled (for example "Available with MIL-00R"), with no game state and no stored value |
| Division refit priority | None | **First / Normal / Hold** | The same: a disabled placeholder. Keep space for it in the division sheet and in collective selection |
| Saves | Strategic version 2 with `strategic-land-v1` | v2 matches pin `strategic-land-v2` and store `committed` per front participant | Keep the current save path. Never resume a v1 save under v2 rules |

**Implementation notes and outstanding decisions:**
1. **Two meanings of "Hold".**
   - National "Hold" stops new recruitment.
   - A division's "Hold" priority means "do not refit this division".

   Recommended wording (awaiting explicit approval): **Recruitment: Hold** and **Refit: Hold** (decision R-36 in [MIL-00R-DESIGN.md](MIL-00R-DESIGN.md)).
2. **Stable read model.** v2 must keep v1's field names and only add to them (section 9, last row).
3. **What national Hold does.** Defined in [MIL-00R-DESIGN.md](MIL-00R-DESIGN.md) section 4.2.
4. **Acceptance tests.** Under v2, **Select all eligible** will include divisions between 25% and 80% that v1 excludes. MIL-00-UX tests should derive expectations from the engine's answers, not from fixed lists of eligible divisions, so they stay valid when v2 lands.

## Reproduce

From the repository root, with Node 22.12 or later:

```bash
node --experimental-strip-types docs/military/tools/mil00r_readiness_study.ts --out docs/military/MIL-00R-data/readiness-combat.json --md docs/military/MIL-00R-data/READINESS-COMBAT.md
```

```bash
node --experimental-strip-types docs/military/tools/mileco_scenarios.ts --study readiness --jobs 4 --out docs/military/MIL-00R-data/readiness-economy.json --md docs/military/MIL-00R-data/READINESS-ECONOMY.md
```

- **Combat study:** a few seconds. It fails if the current rule does not reproduce the approved 1 v 1 case, if any approved case changes under the B and C rule sets with a 20% threshold, if the mirror differs from the resolver, or if a repeat run differs.
- **Economic study:** about five minutes with four jobs (136 runs). It fails on any audit error or a non-repeatable run.
- **Revision 2 outputs:** running `mileco_scenarios.ts` without `--study` still produces them byte for byte.
