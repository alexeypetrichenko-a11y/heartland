# MIL-00R · Delivery gating on the real economy engine (evidence for approved E-14 B)

**Owner decisions, 2026-12-01.** The owner approved the notes in this document:
- **E-17:** physical delivery accounting;
- **E-18:** the reservation price;
- **R-37:** the AI recruitment policy;
- **the ECO-REVIEW-01 scope extension.**

They are specified in [MIL-00R-ECONOMY-DESIGN.md](MIL-00R-ECONOMY-DESIGN.md) and listed in [MIL-00R-FINAL.md](MIL-00R-FINAL.md). This document remains the evidence they rest on.

This study's 57% equipment basket (all five military-industry goods) is a study assumption, not an approved parameter. The procurement basket is still an open owner decision, set out with the owner's land equipment direction in [MIL-00R-EQUIPMENT-TAXONOMY.md](MIL-00R-EQUIPMENT-TAXONOMY.md); the basket comparison is in [BASKET-REVIEW.md](MIL-00R-data/BASKET-REVIEW.md).

**Review only, 2026-11-30. Nothing here reopens a decision.** [MIL-00R-FINAL.md](MIL-00R-FINAL.md) remains authoritative for decision status. It approves:
- E-14 model B (cumulative delivery credits);
- R-19;
- the B1 defaults;
- the Hold acceptance contract.

This note adds evidence that the normalized fixture in [MIL-00R-DELIVERY.md](MIL-00R-DELIVERY.md) could not give. It runs the three delivery models on the **unchanged economy engine** and the immutable draft.3 save, with the approved combat rules (the engine-arithmetic fixture of [MIL-00R-READINESS.md](MIL-00R-READINESS.md)). It then lists points for the receipt contract that FINAL says "must be specified and tested".

No production code, economy engine file or scenario package changes.

## Method

`tools/mileco_scenarios.ts --study equipment` runs 24 isolated runs:
- France on Increased recruitment, with three divisions engaged from week 13;
- the small country with one division;
- money and bond audits every week;
- a repeat run, which must be identical.

Full tables: [MIL-00R-data/EQUIPMENT.md](MIL-00R-data/EQUIPMENT.md).
- **Replacement cost.** The approved one-time cost is split into two parts:
  - the military-industry share of the engine's military goods mix (57%), ordered as **physical equipment sets**, one per recruit, sized at match-start prices;
  - the rest, ordered as value, as today.
- **Payment and obligations.** Sets are paid on delivery at market prices. Undelivered sets stay owed (R-19).
- **Opening depot.** It starts with an equal opening credit, as FINAL requires.
- **The three models:**
  - **A:** financial backlog only;
  - **B:** a replacement deploys only against a delivered set;
  - **C:** a separate equipped reserve, 2% of the establishment above the depot target.

## Results (France, week 156 unless stated)

| Case | A · backlog only | B · delivery credits (approved) | C · separate reserves |
|---|---|---|---|
| No shortage | Army at 75.1% of nominal; cost 2.02% of a year's GDP | Identical | Identical |
| Moderate shortage (military industry at 30%, arms embargo) | 24,839 replacements deployed before their equipment existed; army 75.1% | 15,367 trained PE waiting; 59 weeks in which this held back a refit; army 70.9% | 7,802 waiting; 9 such weeks; army 73.1%; real GDP −0.88% instead of −0.41% (not explained) |
| Prolonged shortage (industry at 10%, permanent embargo) | 201,336 deployed without equipment; army unchanged at 75.1%; owed 0.62% of a year's GDP | 201,336 waiting; army 29%; 1.75 PE lost per PE inflicted (1.44 with no shortage) | 185,268 waiting; army 31.7% |
| Recovery (supply restored in week 65) | Owed paid off in week 65 | Paid off in week 65; the 46,666 waiting are deployed by week 68 | As B |
| Funding shortfall (no borrowing in weeks 26–78; at worst 83% funded) | Unfunded recruits and their orders cancelled; nothing owed | Identical | Almost identical |
| Small country, prolonged shortage | 26,855 deployed without equipment | 26,855 waiting; combat slots filled 51% | 24,584 waiting; 56% |

**Reading:**
- The results support FINAL's choice: B is consistent, A lets equipment that was never produced enter service, and C adds an inventory that belongs to MIL-ECO-02.
- **Unlike the normalized fixture, B and C are not identical here.** The difference is C's extra reserve, which buffers short disruptions slightly better.

## National Hold (economy engine)

Hold is in weeks 53–104, during a shortage, under all three models. The study fails if any check fails. All passed:
- no new recruits;
- all 22,500 PE in training at the start graduated;
- nothing released from reserves;
- owed sets were delivered (46,666 under A and B);
- **the standing military budget was kept at its level and paid in all 52 Hold weeks.**

This covers the economy side of FINAL's Hold contract. Recurring costs and labour conservation still need testing in the integrated game engine, as FINAL states.

## Notes for the receipt contract (approved 2026-12-01 as E-17, E-18 and R-37)

1. **Price basis of credits.** FINAL converts paid delivery amounts to PE credits at the cohort's frozen, indexed unit cost. In the engine, a military-goods shortage shows mainly as a *military* price rise, which the general price index barely follows.
   - **The problem:** a receipt measured in value then counts as fully delivered while fewer goods arrive.
   - **The evidence:** value-based orders showed no undelivered equipment at week 156 even under embargo ([MIL-ECO-ARCHITECTURE.md](MIL-ECO-ARCHITECTURE.md) section 11.2). With physical orders, the moderate shortage left 15,367 trained PE waiting under B.
   - **Suggestion:** measure receipts as delivered quantities valued at match-start prices. This keeps B's cumulative, proportional, fixed-point credits; only the price basis changes. **Approved as E-17.**
2. **Maximum unit price.** Ordering fixed quantities into a deep shortage drives the engine's military prices up without limit. In the prolonged shortage under B:

   | | Price index of military goods (peak) | Cost of replacements, % of a year's GDP | Public debt |
   |---|---:|---:|---:|
   | No maximum price | 136 × peacetime | 22.7% | +52 points of GDP |
   | Maximum of 4 × the match-start price (a good above it is not bought that week and stays owed) | 7 × | 1.6% | +1.8 points |

   - The study applies the maximum in the adapter as a safeguard. **Approved as E-18** (provisional coefficient 4).
   - The cause, price formation under inelastic government demand, is an economy-engine question. **Added to the ECO-REVIEW-01 scope.**
3. **AI under a persistent shortage.** B keeps training France's full Increased intake (1,875 PE a week) even when none of it can be equipped.
   - **Approved as R-37:** the AI switches to Recruitment: Hold while more trained replacements wait for equipment than its depot target. Tests with hysteresis are in [AI-RECRUITMENT.md](MIL-00R-data/AI-RECRUITMENT.md).
   - Players see the waiting total, as FINAL requires.
4. **Already consistent with FINAL:**
   - the unfunded part of a cohort is cancelled with its obligations;
   - delivered amounts are applied oldest-first to outstanding obligations;
   - the depot and the credits are decremented together;
   - Hold keeps every obligation and the credit balance.

## Limitations

- The delivery models run in the study adapter, not in the game. The combat is the engine-arithmetic fixture, not full-map play.
- The 57% equipment share, the 4× maximum and C's 2% reserve are study parameters, not approved values.
- Nothing was measured on an iPhone.

## Reproduce

```bash
node --experimental-strip-types docs/military/tools/mileco_scenarios.ts --study equipment --jobs 4 --out docs/military/MIL-00R-data/equipment.json --md docs/military/MIL-00R-data/EQUIPMENT.md
```

It takes about one minute with four jobs. It fails on an audit error, a non-repeatable run or a failed Hold check. The other study modes (`revision2`, `readiness`, `review`) reproduce their committed outputs byte for byte.
