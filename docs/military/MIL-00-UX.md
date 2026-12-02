# MIL-00-UX · Strategic command review

Choose **New game → Europe 2023 → France → Start strategic review match** in the private preview. The scenario selector identifies the combat rules as `strategic-land-v1`. The app uses the 46 playable provinces, 61 economic zones and 90 illustrative starting divisions in immutable draft.3. France starts with 15 formations. Türkiye’s 20 starting divisions remain a provisional gameplay assumption.

## iPhone acceptance

1. In World, tap French flags in two different provinces. Select divisions **12** and **14** in their formation lists. In Military, open **Choose formations**. Check that the same numbers are selected and that their combined opening strength is **50,000**. Deselect either one and return to World to check its highlight. Restore the pair.
2. In Military, choose **Defend** and stage one order. Change to **Move** and choose **Centre** (province ID `fra-cen` if inspecting Advanced information). Verify that the ineligible formation is named, both remain selected and staging preserves the previous order. Choose **Attack → Nord-Ovest**. Check the execution week next to **Stage collective order**. Confirm replacement and verify one pending attack contains both divisions.
3. In detailed World, show and hide Orders. Check the attack routes from both provinces and the numbered flags in both states. Advance one week and expand **Military and territorial control**. **Inspect engagement** opens the continuing engagement in Military. It should show two French formations, 47,000 remaining personnel and one combat week.
4. Open that engagement and tap **Choose reinforcements**. Clear the selection, select division **13** and stage it. Under **Review checkpoint**, save a checkpoint. Advance and verify that the same engagement now has three friendly formations and two combat weeks. Restore the checkpoint, confirm the restore and open Military. Verify division 13, the pending reinforcement and the earlier front are back. Advancing again should reproduce the same report.
5. Select only division **12** in **Choose formations**. Open the engagement, tap **Prepare disengagement**, verify **Withdraw Division 12** beside the confirmation and stage the order. The formation remains committed until the week settles. After advancing, check the withdrawal and surviving personnel in the military report. Check the other formations in Active engagements. Locate division 12, rotate the phone and verify the flags, selection, Orders toggle and five navigation buttons.

The review checkpoint lives in tab memory. Reloading the page clears it. The preview never opens the persistent SAVE-01 database. An ordinary game continues using the combat rules and save slot that belong to its own match.

## Physical acceptance and individual disengagement

The owner passed 12 of 13 checks on iPhone SE 2022, iOS 26.2 Safari at `bce360d27ab6bfe25e462e130ba5cde77dc98a05`. The passes covered collective selection, World/Military selection synchronisation, atomic rejection, coordinated attacks, geographic order overlays, persistent engagements, reinforcement, checkpoint restoration and reproducibility, military reports, map fluidity with orders, landscape and navigation, and overall ergonomics. General simplification is deferred to [UX-FINAL #48](https://github.com/alexeypetrichenko-a11y/heartland/issues/48). The owner subsequently passed individual disengagement on `4c4fb59cbb1b746b898cd7030eed5488b40d8945`, completing all 13 physical criteria. **Prepare disengagement** preserved only division 12 and **Pending orders** listed only 12. It withdrew with 22,090 PE. Divisions 13 and 14 continued with 42,855 PE combined. The accepted tree landed in PR #47 at `8a53f7638ed06920ad996ff0e885774ce5cb0792`.

A touch-browser replay of the reviewed artifact reproduced the exact reported sequence. After three quiet weeks, divisions 12 and 14 attacked Nord-Ovest in Week 4. They retained 47,000 PE. Division 13 reinforced in Week 5. Restoring the Week 5 checkpoint and replaying settlement reproduced 67,680 PE. With only 12 checked, opening **Select participants to disengage** replaced the shared selection with every friendly participant. Both the confirmation payload and the pending bundle then contained 12, 13 and 14. Settlement withdrew those members and the report classified each withdrawal correctly. The previous browser check opened the shortcut *before* deselecting, so it missed this ordering. The physical session has no tap trace.

**Prepare disengagement** now opens the picker with the current selection. **Select all 3 to disengage** explicitly selects the whole engagement. Neither stages an order. The exact divisions appear beside **Stage collective order** and in the pending order. The same Week 6 replay with automatic fallback produced these results.

| French division | Reviewed build after shortcut | Corrected build with only 12 selected |
|---|---|---|
| 12 | Withdrew with 22,090 PE | Withdrew with 22,090 PE |
| 13 | Withdrew with 23,500 PE | Remained engaged with 22,090 PE |
| 14 | Withdrew with 22,090 PE | Remained engaged with 20,765 PE |

Nord-Ovest contained Italian defenders when the attack began. France’s authorized formation view hid them. The replay confirmed their participation and friendly losses. A separate uncontested defence and empty-province capture preserved all personnel and generated zero loss events.

For the physical retest, start France, advance three quiet weeks, attack Nord-Ovest with 12 and 14, then reinforce with 13. Save the Week 5 checkpoint with reinforcement pending. After restoring and replaying, select only 12 and tap **Prepare disengagement**. Check **Withdraw Division 12**, the single member under **Pending orders**, and the Week 6 report. **Inspect engagement** should show 13 and 14 with 42,855 PE combined.

## Command and intelligence boundaries

The shared selection in App contains the owned division IDs. Map clusters, individual flags and the Military picker all edit that same selection. The details list scrolls within the Military panel. Status, membership, personnel and action restrictions come from `militarySelection`, `collectivePreview` and `collectiveReasons`. The nominal percentage uses the approved 25,000-personnel division abstraction. Future readiness and replenishment controls can use the same formation IDs and engine status.

Available land destinations come from the union of engine-eligible destinations. This lets a player choose a target and see exactly which selected formations cannot reach it. A confirmation calls `stageCollective` on the entire selection. A conflict names all members of every affected pending bundle, including unselected members. Only explicit confirmation replaces those bundles. Cancelling removes the whole identified pending order. Disengagement requests a withdrawal during the next settlement.

The command panel distinguishes weeks committed and weeks of actual combat on a suspended front. It displays friendly remaining strength, friendly casualties, confirmed withdrawal trouble and territorial outcomes. The engine exposes no player observation of relative momentum, so the interface leaves unobserved progress unconfirmed. Neither enemy strength nor the private numeric progress score enters an overlay or risk calculation. A preferred fallback is a request. The map shows the actual outcome when settlement confirms it.

The latest report uses owned land events and bounded optional observations of the settled week. Combat losses and prisoners have separate records. Captures, repelled assaults, withdrawals, blocked attempts, reinforcements and suspensions have distinct descriptions. A current report can open its ongoing engagement. Older reports retain the historical outcome and province link. An engagement identifier can be reused in a later battle at the same province.

## Save compatibility

The existing version-1 legacy and version-2 strategic envelopes, checksums, scenario identity and economy fingerprint remain authoritative. New observations are optional in the existing report comparison. Older strategic saves can report a retreat without assigning a cause the save never recorded. Individually staged commands in earlier strategic envelopes keep their representation until cancelled or explicitly replaced. Economy and military still settle atomically. The review checkpoint encodes and decodes that same SAVE-01 record and retains selection and recent report history alongside it in memory.

## Reproducing the review

Use the repository's supported Node version and `npm ci`. Build the ordinary app first, then build the licensed review separately.

```sh
npm run build
VITE_GEO_REVIEW_COMMIT="$(git rev-parse HEAD)" npm run build -- --mode mil00-ux-local
python3 scripts/economy/audit_world04_artifact.py
npm run preview -- --mode mil00-ux-local --host 127.0.0.1 --port 4198
```

With local Playwright and its Chromium installation, run the command flow and benchmark against that preview.

```sh
HEARTLAND_PREVIEW_URL=http://127.0.0.1:4198/heartland/ node scripts/economy/check_mil00_ux.cjs
HEARTLAND_PREVIEW_URL=http://127.0.0.1:4198/heartland/ node scripts/economy/check_mil00_ux.cjs --bench
```

The Vite mode gates new strategic matches and uses the existing fail-closed package allowlist. The review build carries the eight approved draft.3 assets including NOTICE and ATTRIBUTION. The ordinary distribution contains zero European scenario assets. The Sites origin is isolated and owner-only.

## Verification

- After the disengagement correction, game, geography and UI suites passed 208/208, including the Week 4–6 replay and uncontested control. Economy tests passed 218/218 and the separate conservation and replay run passed through 10,000 weeks. Both TypeScript checks and both production builds passed.
- SAVE-01 passed in Chromium portrait and landscape with its persistent-profile test. The first runner invocation could not find a Playwright Chromium binary. The successful invocation used the installed system Chromium with the original test assertions. GAME-UX-01 passed all four viewport cases and its restored defeat report. Its known intermittent Week 2 timeout remains documented.
- Browser checks exercised shared selection, all five actions, whole-order rejection and replacement, report navigation, retained collective identities, multiweek combat, reinforcement, withdrawal and checkpoint replay. The isolated browser test counts IndexedDB access attempts. GEO regressions covered geographic camera continuity, fixed controls, actual touch hit-testing, six-country framing, Locate, graphics-context loss and geometry-loading failures.
- Linux WebKitGTK checked 375 × 667 and 667 × 375 layouts, French flags, shared formation selection, a staged attack, the Week 1 report, the continuing engagement and campaign navigation. The final physical acceptance results are recorded above.
- Deterministic engine and replay tests cover automatic retreat with survivors, symmetric surrender with prisoners, blocked/suspended engagements, reopened routes, old strategic and legacy envelopes, and hidden-opponent mutations. The private opening France sequence exercises voluntary withdrawal. Surrender and automatic retreat use deterministic test fixtures.

## Performance

One calm and one heavy-order run each advanced a fresh strategic France match for 156 weeks with all 61 economic zones and 90 divisions. The runner used separate unthrottled Chromium 155 pages on Linux with a mobile viewport. It timed simulation and SAVE-01 independently of map animation. Durations are milliseconds.

| Measurement | Calm | Heavy orders | Limit |
|---|---:|---:|---:|
| Initialization | 208.3 | 169.6 | 1,000 |
| Median week | 22.8 | 22.7 | 250 |
| P95 week | 79.7 | 84.5 | 500 |
| Slowest week | 260.4 | 306.0 | 1,000 |
| Save and restore | 402.4 | 132.1 | 1,000 |

The calm checkpoint was 2,545,258 bytes. The heavy checkpoint was 2,545,344 bytes. Heavy orders produced seven engagement weeks and at most two concurrent fronts. At weeks 52, 104 and 156 the heavy run had nine depleted formations and zero surrendered formations. Long-match exhaustion remains a balance consideration for MIL-00R. The calm run had zero depleted or surrendered formations at all three checkpoints.

The earlier physical MIL-00-ENGINE runs on iPhone SE 2022 and iOS 26.2 measured calm/heavy startup of 554/413 ms, medians 19/31 ms, P95 75/77 ms, slowest turns 164/190 ms and save/restore 164/170 ms. A separate first calm initialization took 4,128 ms. Its cause is still unknown. No physical timing for the new command interface has been supplied. [Historical measurements and throttled-browser limitations](MIL-00-ENGINE.md#benchmark-measurements)

### Geographic input with live orders

At country-fit zoom the first screenshot showed two short order symbols behind formation flags. The review renderer now places the symbols and direction arrows clear of visible flags. Curved connectors identify the origin and destination. Their shape does not specify a travel path. The browser test checks the actual bounds of both badges and arrows.

The touch run panned the detailed map with selected flags and real engagement routes visible. It verified that longitude changed, the active route remained visible and Home retained the selected division. Measurements below are animation-frame callback intervals. Control latency runs from a click to the second animation callback.

| Chromium layout | Samples | Median / P95 / maximum frame interval | Orders toggle | Formation selection |
|---|---:|---|---:|---:|
| 375 × 667 portrait | 34 | 16.7 / 16.8 / 16.8 ms | 29.6 ms | 30.3 ms |
| 667 × 375 landscape | 34 | 16.7 / 33.4 / 99.9 ms | 28.2 ms | 29.8 ms |
| 1280 × 800 desktop | 31 | 16.7 / 49.9 / 50 ms | 31.1 ms | 27.7 ms |

One development run overlapped a local rebuild and requested a superseded JavaScript chunk. All three final layouts ran against one frozen artifact. They also restored both the latest completed report and a previous report and recorded zero persistent storage accesses across reload. These measurements do not measure display presentation or iPhone Safari’s frame pacing. The landscape run included one interval of 99.9 ms. The owner subsequently passed physical Safari map fluidity with orders. The earlier geographic acceptance and the owner-accepted rapid-navigation limitations remain recorded. [Geographic traceability](../world/GEO-01-TRACEABILITY.md)

### Development-browser screenshots

| Layout | Evidence |
|---|---|
| Desktop | [Shared picker](mil00-ux/desktop-formation-picker.png) · [Coordinated order confirmation](mil00-ux/desktop-confirmation.png) |
| Portrait | [Numbered formations](mil00-ux/portrait-formation-picker.png) · [Whole-order rejection](mil00-ux/portrait-rejected-bundle.png) · [Two-origin pending attack](mil00-ux/portrait-pending-map.png) · [Close view of the routes](mil00-ux/portrait-order-detail.png) · [Weekly report](mil00-ux/portrait-weekly-report.png) |
| Landscape | [Picker](mil00-ux/landscape-formation-picker.png) · [Order overlays](mil00-ux/landscape-pending-map.png) · [Continuing engagement](mil00-ux/landscape-engagement.png) |

The European data and map credits accompany the review build and are available from the scenario information button. [Europe 2023 notice](../../scenarios/europe-2023/1.0.0-draft.3/NOTICE.md) · [Attribution](../../scenarios/europe-2023/1.0.0-draft.3/ATTRIBUTION.json)
