# Heartland — Implementation Status

## Heartland 2.0 · J1-D2 in draft review

[PR #76](https://github.com/alexeypetrichenko-a11y/heartland/pull/76) merged J1-D1 into main at `c6bd10f48c131bbbdb74707e74264e99a86ef6b7`. All four [D1 Windows checks](https://github.com/alexeypetrichenko-a11y/heartland/actions/runs/50659955843) passed on `78334349374fe2f3963d12b0d2c5d4db3b4db0c4`. The owner confirmed a favorable independent review of [S3 and S4](docs/vision/J1-DETERMINISME.md#d-et-e--sauvegardes-votes-et-interruptions) and cleared the generation reuse finding within J1-D2. [Mission #60](https://github.com/alexeypetrichenko-a11y/heartland/issues/60) stays open. Authorization covers the draft PR and four automatic Windows checks only.

### J1-D2 · Deterministic recovery and historical saves

- **[S3 replay](src/game/d2Resume.ts).** The isolated D0–D14 scenario rebuilds active intervals and accepted inputs, verifies the full point and stops the clock. [Five speeds](src/game/d2Resume.test.ts) yielded 75 daily references and 750 matching state and clock comparisons across 50 interruptions. D7 and D14 settled 70 U and 140 U once each. The 37 U opening history stays separate.
- **[Session generations](src/game/d2Generation.test.ts).** A second interruption before the next checkpoint could previously let a delayed cancellation enter the journal as a new decision. Recovery now reserves a new generation durably before returning the session. Reopening generation 2 from the generation 1 point fails. Generation 3 rejects the stale packet and admits a fresh instruction once.
- **[SQLite restarts](src/game/d2Disk.test.ts).** The [worker](src/game/d2CrashWorker.ts) restarts from disposable D1 storage alone. Across five speeds, 50 single and five double interruptions used 115 child processes and 60 forced exits. All 825 daily comparisons matched. No offline catch-up or duplicate settlement occurred.
- **[S4 compatibility](src/game/d2Compatibility.test.ts).** The existing readers accepted six cases covering V1, V2, V3, Europe and pre-ECON-07 SAVE-01. Eleven invalid cases returned the expected diagnostics. All seven original hashes matched before and after each case.

Native Linux qualification under Node 24.22.1 passed 549 tests on each of two clean copies, including the 448 D1 baseline tests, 65 S3, 17 S4 and 19 additional regressions. TypeScript, 241 economy tests including four historical checks, three long tests, MIL-00R (10 scenarios over 540 weeks) and the ordinary build passed. The six-file patch has SHA-256 `129a4412f6a37c89106302fa7aa12657cec71b7d583fe9e99ce2a6fd295aa33f`.

**Scope.** One session owner must retain the generation record alongside the recovery point and preserve each packet’s original generation. The fixture covers process termination on temporary storage. Production integration, power loss, rollback of the entire store and concurrent writers remain outside this qualification. J1-D3 (S5) remains open.

### J1-D1 · Merged baseline

[PR #75](https://github.com/alexeypetrichenko-a11y/heartland/pull/75) merged J1-C R3-A and R3-B into main at `7ac78c22b503e9ffc01091f2eff693ba37780200`. The [R3 Windows run](https://github.com/alexeypetrichenko-a11y/heartland/actions/runs/50538863110) passed all four checks on `a832258ab6c5f9cc5396f6328ec5ae6db6bb802e`. The owner confirmed a favorable independent J1-D1 review and clearance of both reservations. PR #76 covered [S1 and S2](docs/vision/J1-DETERMINISME.md#d-et-e--sauvegardes-votes-et-interruptions). [Mission #60](https://github.com/alexeypetrichenko-a11y/heartland/issues/60) stays open.

### J1-D1 · Durable saves, catalogue rotation and atomic writes

- **[Campaign](src/game/d1Campaign.ts).** The isolated 43-day fixture reconstructs each saved point and receipt from the original scenario, branch history and manual request dates. After six closes, the automatic catalogue holds D14, D21, D28, D35 and D42. D10 remains a separate manual save with three unsettled facts. The D43 recovery point has six receipts and 770 U of settled civil income, excluding the 37 U opening history.
- **[Restore and retry](src/game/d1Catalogue.test.ts).** Each manual or automatic point can start a paused branch without changing the source. After a lost D10 acknowledgement, the same request returns the existing branch with its original receipt, including after the branch advances. A different request cannot overwrite it.
- **[Disk storage](src/game/d1Disk.ts).** The [store contract](src/game/d1Storage.ts) stages a separate image for readback and validation. SQLite commits the catalogue, journal and recovery point together. [Process tests](src/game/d1Disk.test.ts) kill the [writer](src/game/d1CrashWorker.ts) and launch a fresh reader against the same temporary database. Four pre-commit interruptions retain D41 and D7. The two post-commit cases recover D42 and its receipt.

The qualified seven-file patch has SHA-256 `40a8f1eb9184b109bc9f6bb2af93463b72a0c7f02b19f61d4048a366562ce3a7`. Native Linux qualification under Node 24.22.1 passed 448 tests on each of two clean copies, including the 424 R3 baseline tests, [ten original D1 tests](src/game/d1Campaign.test.ts) and 14 new cases. All 220 daily observations at five speeds matched the 44 reference hashes. Each run covered 30 D42 cuts and five D10 fork acknowledgement losses. TypeScript, economy (241 regular and three long tests), MIL-00R (540 weeks) and the ordinary build passed.

Run `npm test` with Node 24 and its built-in `node:sqlite`. The fixture uses disposable databases only. The results cover process termination. The D1 tests cover neither power loss nor production save integration. Existing save readers are unchanged.

### J1-C · Accepted baseline

The owner confirmed approval of J1-A and J1-B. [#71](https://github.com/alexeypetrichenko-a11y/heartland/pull/71) and [#72](https://github.com/alexeypetrichenko-a11y/heartland/pull/72) have merged. The owner reported a favorable independent opinion on the six financial items for the [documentary revision](https://github.com/alexeypetrichenko-a11y/heartland/commit/38b2232caece3377040f0cfef78a63b448579c2e). The owner validated R1 and merged [#73](https://github.com/alexeypetrichenko-a11y/heartland/pull/73) at `e595c70775f8ffc4f8dcb4c10cdb03ea445aca31`. The [R1 Windows run](https://github.com/alexeypetrichenko-a11y/heartland/actions/runs/50163018987) preserves the 341-test baseline.

### J1-C R3 · Provincial control, succession and continuity of mandates

[PR #74](https://github.com/alexeypetrichenko-a11y/heartland/pull/74) merged R2 at `1e810c06df4089d94f74401638718c91ba557427`. The owner confirmed a favorable independent financial review with all reservations cleared and authorized the R3 draft and its four automatic Windows checks. [Mission #60](https://github.com/alexeypetrichenko-a11y/heartland/issues/60) stays open. The qualified four-file patch has SHA-256 `e91984cce96cbd171bdd882d574567609955a8b66c27757943b33bf1c243fdf5`.

- **[R3-A](src/game/r3Estate.ts)** reconciles claims and debts in both directions and checks the physical inventory at succession. The standard G2 transfer of 60 U leaves P/A/B cash at 85/35/30 U and net assets at 17/155/30 U. Assets, debt and net assets total 312/110/202 U across all three parties, 167/120/47 U for P+B and 175/20/155 U for A. The 30 U owed by P to A becomes external to P+B. No borrowing or budget payment occurs at succession.
- **[R3-B](src/game/r3Settlement.ts)** assigns the 14 weekly facts to the authorities in control on their dates. With Nord changing at D3 and Sud at D6, independence at D7 yields 120/60/30 U for P, the provisional authority and A. Independence at D8 leaves D7 at 120/90/0 U. Resolution without independence at D7 or D8 gives 150/60/0 or 120/90/0 U respectively, with no transfer of title or final loss.
- **Recovery** preserves the complete J1-B admission journal. A post-succession request made during interruption retains its `closed` refusal across replay. A new explicit request with a distinct ID can move M3 once at the next open day. Its movement leaves the succession receipt unchanged.

Native Node 24 qualification passed 424 tests, including the 353-test R2 baseline, [30 R3-A tests](src/game/r3Estate.test.ts) and [41 R3-B tests](src/game/r3Settlement.test.ts). All 3,600 daily comparisons at five speeds passed and all 180 reference hashes matched. Economy passed 241 regular and three long tests. MIL-00R passed ten scenarios over 540 weeks. The production build passed. Recovery covers this isolated two-week fixture in memory. PR #75 has merged.

### J1-C R2 · Payments, deliveries and receipts

The owner authorized only the isolated [R2 case](docs/vision/J0-REVUE-FINANCIERE.md#r2--paiement-quantités-et-reçu--réserve-4) and a draft PR for [#60](https://github.com/alexeypetrichenko-a11y/heartland/issues/60). M is a separate fictional currency. It has no multiplier and is never added to the historical or civil amounts in U. One standard physical unit costs 2 M.

The [R2 fixture](src/game/r2Settlement.ts) uses one private R1 run for the clock, orders, facts and counters. Its only purchase is due at the end of W1 on D7. P orders 10 units, funds 8 and receives 6. The receipt must agree with the fixed contract and a separate warehouse observation. The transfer moves 6 units from V into transit, then to P. The dispatch record is historical. Available stock P/V ends at 6/4, cash at 73/12 M and both week counters at 2.

The fixture prepares a private candidate and acknowledges settlement only with day confirmation. If the call fails it checks the R1 cursor. An unconfirmed attempt releases D7 for retry. A lost reply after confirmation retains the prepared ledger and its immutable receipt. An identical retry returns the receipt even in a later week. Changed contents under the same identity produce a conflict. Recovery covers this in-memory run only.

The [12 R2 tests](src/game/r2Settlement.test.ts) cover invalid batches, both sides of confirmation and 30 runs across five speeds through D14. The native suite passed 353 tests, including the 341 baseline tests. The [R2 Windows run](https://github.com/alexeypetrichenko-a11y/heartland/actions/runs/50403722903) covered all four checks before the merge.

### J1-C R1 · Daily movement and weekly settlement

The [fixture](src/game/r1Settlement.ts) starts from [main at `d7be3ee`](https://github.com/alexeypetrichenko-a11y/heartland/commit/d7be3ee111d76a437ef6d5a244f79488dfff548f). The [unaltered first commit](https://github.com/alexeypetrichenko-a11y/heartland/commit/8ec605d8db99109377a05accd4e8fa252d05eac9) preserves both source files from the original patch (SHA-256 `b2d19d08353475c8966e4c93e3bddaf38c98a5afdf784d7d07e777f3208808e7`). All 64 initial targeted tests passed under native Node 24.22.1. Injecting an exception in the public order read at confirmation then reproduced a split state at D7 and D14.

The authority now supplies a detached projection of the proposed outcomes to the fixture before committing the day. The fixture computes movement, facts, weekly revenue and the next rate on a private copy. On failure it aborts the attempt and retains the day credit. After confirmation only synchronous private field assignments remain. This guarantee covers one in-memory authority. Durable recovery remains outside R1.

The nominal run has 14 military days and 14 synthetic moves. It excludes the 37 U opening history. At 100 U per day the 10% rate yields 70 U at D7, then 20% yields 140 U at D14. The civil total reaches 210 U and both week counters go from 1 to 2 to 3. The [R1 tests](src/game/r1Settlement.test.ts) compare daily states and SHA-256 across five speeds, interruptions, retries and catch-up. No production engine, network, UI or storage integration.

The public PC baseline includes [#53](https://github.com/alexeypetrichenko-a11y/heartland/pull/53) and the unified Windows workflow [#57](https://github.com/alexeypetrichenko-a11y/heartland/pull/57). The [Windows audit](https://github.com/alexeypetrichenko-a11y/heartland/actions/runs/49641946303) covers `d544050c5ce48d17c6f0795fb9407f7d9cf67bee`. Private data and a future standalone distribution require separate qualification.

The [approved vision](docs/vision/GAME-VISION-2.0.md) and [J0–J6 roadmap](docs/vision/ROADMAP-2.0.md) set the direction. Astra’s J0.2 work is reflected in the [J1 contract supplement](docs/vision/J0-CONTRATS-J1.md). The [closure record](docs/vision/J0-CLOTURE.md) tracks the 16 December decisions on provincial control, physical assets at independence and V1 during pause ballots. The [test matrix](docs/vision/J1-DETERMINISME.md) describes expected results. On 16 December 2026 the owner confirmed final J0.2 closure after merging [#69](https://github.com/alexeypetrichenko-a11y/heartland/pull/69) at `d052095e43e9ad0c401ceefc07500deb990aa027` and explicitly authorized **J1-A only**. See [#59](https://github.com/alexeypetrichenko-a11y/heartland/issues/59) and [#60](https://github.com/alexeypetrichenko-a11y/heartland/issues/60) for the decisions superseding the pending status in the J0 planning documents.

The owner merged [#70](https://github.com/alexeypetrichenko-a11y/heartland/pull/70) on main at `2e61be4955bc9ae368bfa0300a0e24aa7fb1a319`, closed J1-A and explicitly authorized **J1-B only**. The baseline includes the isolated [campaign clock](src/game/campaignClock.ts) and [H1–H5 tests](src/game/campaignClock.test.ts). Monotonic nanosecond inputs accrue exact fractions. A day is 8,000 units of 1,000,000 parts each. D1 is the scenario's first civil day. The weekly phase counts days since the previous weekly marker at D0. AST-01 freezes active time at pause adoption even if the current day has yet to confirm or abort. An in-memory checkpoint keeps the credit and any finalization lock. The clock emits calendar markers only. Run `node --experimental-strip-types --test src/game/campaignClock.test.ts` or `npm test`. [J1-A Windows results](https://github.com/alexeypetrichenko-a11y/heartland/actions/runs/49908778349) cover AST-01 and the return speed fix R01.

### J1-B · Order authority and programmable orders

The [authority](src/game/orderAuthority.ts) accepts two synthetic actions, a move to a named destination and a tax rate in basis points. The [scheduler](src/game/orderSchedule.ts) supports the next boundary, a day number or one visible treasury threshold in M. The first true observation fixes a date. A value edit preserves it. Only explicit rescheduling replaces it.

- The trusted driver binds seat handles, grants versioned mandates and supplies visibility, funds and feasibility. A seat can preview, submit and retrieve its own orders. Reconnecting invalidates its prior handle. The global admission sequence and journal stay with the authority.
- Each request names the last closed day it saw (`after`, the J1-A due cursor). The authority rejects stale or frozen requests. Retrying the same request ID with the same contents returns the original reply. The seat view retains the final outcome per independent target or indivisible group. The effect key includes campaign, branch, original seat and creation request, and the target group. A revision never creates a new effect identity.
- During catch-up, each closed day checks the revision in force when its inputs closed. Even a condition that already fixed D7 can lose visibility on D1. A paused edit or cancellation can still be admitted for future days. Its acknowledgement records admission only. A refusal on an earlier day takes precedence for the affected targets, and the authority retires closed revisions only after confirmation.
- J1-A day tokens gate publication. Only a confirmed attempt can publish synthetic receipts. Aborting or interrupting an attempt discards its provisional balances, mandates and checks while retaining the previous orders and the clock credit. A terminal refusal stays final. The [O1–O5 tests](src/game/orderAuthority.test.ts) exercise both daily and weekly boundaries, including nonzero weekly phase, pauses, backlog and recovery.

Run `node --experimental-strip-types --test src/game/campaignClock.test.ts src/game/orderAuthority.test.ts src/game/r1Settlement.test.ts src/game/r2Settlement.test.ts src/game/r3Estate.test.ts src/game/r3Settlement.test.ts` or `npm test`. See the [J1-B Windows results](https://github.com/alexeypetrichenko-a11y/heartland/actions/runs/50150263214) for the accepted baseline. J1-B keeps state and replay protection in memory for one authority. J1-D1 exercises storage separately.

The isolated [3D prototype](https://github.com/alexeypetrichenko-a11y/heartland/pull/66) has a [separate review track](docs/vision/UI-UX-2.0-3D.md). The mission queue and branch rules are proposals only. No autonomous execution is authorized.

## Earlier implementation records

**Snapshot date** 2026-11-21
**Source** GAME-UX-01 on `task/game-ux-01-weekly-report`, synchronized with `main` at `84f8a53` after the merge of ECON-07 PR #29.

## Windows validation for pull requests

A single [Heartland Windows workflow](.github/workflows/windows-pr.yml) checks the exact PR head automatically and supports on-demand checks by full commit SHA. The four independent jobs cover the game, economy, adapter and ordinary browser build. Review the tested SHA in each summary. One-off audits are reported separately from PR checks. No deployment, approval or merge is performed. [Triggers, evidence and limits](docs/windows-validation.md)

## Verified existing scaffold

- [x] GitHub repository exists.
- [x] `AGENTS.md` exists with Codex change-control rules.
- [x] React + TypeScript + Vite application and build script configured.
- [x] GitHub Pages deployment workflow and `/heartland/` base path configured.
- [x] Responsive starting screen described in README.

## Current implementation and pending work

- [x] Illustrative region map with region selection (T03).
- [x] Player country selection and national dashboard (T04, economy updated in T06).
- [x] Manual weekly turn progression and inert standing-order persistence (T05).
- [x] Minimal weekly treasury simulation and persistent tax policy (T06).
- [x] Minimal land-division movement, defence, combat and territorial capture (T07).
- [x] Basic public/private diplomacy, bilateral relationships and autonomous rule-based diplomatic AI (T08).
- [x] Compact map-first navy interface with World, Politics, Economy, Diplomacy and Military navigation; Politics is a placeholder (UI-01A).
- [x] Viewport-fitted compact overviews and on-demand detail panels based on the actual approved HTML mockup (UI-01A.2).
- [x] Interactive map zoom/pan, bounded camera and in-frame controls (UI-01B.1).
- [x] Horizontal overlay toolbar and real Divisions layer with a separate prototype visibility policy (UI-01B.2).
- [x] Separate Natural Earth longitude/latitude data and real-world political/physical atlas (MAP-01A, MAP-01B.1/.2); fictional scenario remains separately playable.
- [x] Spherical atlas navigation and camera-matched flat-map handoff (MAP-01B.3), merged in PR #21.
- [x] Default globe exploration screen (MAP-01B.4), explicit game access and retained navigation state.
- [x] Geographic country inspection on the globe and flat map (MAP-01C), merged in PR #22.
- [x] Admin-1 boundary display and selection at close flat-map zoom (MAP-01D), merged in PR #23.
- [ ] Persistent terrain cache (MAP-01B.5) and playable-country roster.
- [ ] Data/rendering for Cities, Bunkers, Roads, Railways, Ports and Airports; their toolbar controls are disabled.
- [ ] Unit interaction/geographical positioning (UI-01B.3) and UI-01C (separate assignments pending).
- [ ] Full economy/military systems, comprehensive diplomacy and advanced AI.
- [ ] Actual playable match and final score.
- [ ] Save/resume gameplay.
- [ ] Multiplayer invite links, synchronization, pause.
- [ ] Offline-capable installable PWA.

## T01 — Accessible prototype view

- [x] Existing title and subtitle preserved, with an Open local prototype button.
- [x] Local prototype view includes Country, Week, Orders and Status placeholders.
- [x] Clear notice that gameplay is not implemented; return button reaches the title screen.
- [x] Keyboard navigation, focus on view changes, touch-sized buttons and responsive safe-area spacing.
- [x] No game engine, map data or additional gameplay features added.

## T02 — Typed state and fictional test world

- [x] Pure TypeScript models in `src/game/models.ts` for countries, regions, economy, relations, divisions, week, player selection, AI ownership and seed; no React imports.
- [x] `createInitialState()` in `src/game/initialState.ts` returns fresh, deterministic JSON-compatible data: Alden, Belora and Cyrin, six named regions with reciprocal adjacency, three neutral relations and three divisions.
- [x] Initial week is 1, seed is 2401, and player selection is null. Countries have AI ownership labels only; no AI behavior runs.
- [x] Economy numbers and division headcounts are explicitly temporary fixture values; no economic, combat or diplomatic rules are implemented.
- [x] Six focused tests in `src/game/initialState.test.ts` verify references/ownership, unique IDs, connected reciprocal adjacency, complete neutral relations, stable initialization, independent copies and JSON round trips (including a manually represented player selection).
- [x] `npm test` uses Node's built-in test runner and TypeScript stripping; no dependencies added. TypeScript permits explicit `.ts` imports for this runner.
- [x] T01 application/UI files and GitHub Pages configuration unchanged.

## Current delivery

The owner merged MAP-01A through MAP-01B.4 into `main` in PRs #17–#19 and #21 and confirmed the globe opens on a physical iPhone. MAP-01C adds tap/click country inspection to both projections. The card and highlight follow the selected geographic ID as the user navigates. The fictional scenario remains available from **Fictional game**. [Country inspection tests and separate preview](docs/geography/COUNTRY_SELECTION.md)

The playable roster, real-country setup, Admin-1 selection, MAP-01B.5, the independent economy engine and the later gameplay milestones are outside this assignment.

Historical sections below retain their original verification scope. The latest sections describe the current geographic work.

## Verification

- `npm run build`: passed (TypeScript check and Vite production build).
- Chromium checks at 320×568, 390×844 and 1440×900: title/prototype round trip, HUD labels, keyboard focus/navigation, touch return, minimum 44px button height, no horizontal overflow and no runtime errors all passed.
- Browser checks used the production preview at `/heartland/`. Real iPhone/Safari testing remains for the owner.
- The first dependency install failed because the default npm cache was not writable; installation succeeded with a temporary cache. No dependency files changed.
- GitHub Pages workflow and Vite base path are unchanged. Live deployment was not independently verified.

### T02 validation

- `npm test`: passed, 6 tests, 0 failures on Node 24.22.1.
- `npm run build`: passed (TypeScript check, including tests, and Vite production build).
- No new browser/iPhone checks were run for T02 because UI source is unchanged; prior T01 checks above remain historical evidence, not a new device verification.
- Serialization is verified in memory only; save/load storage, runtime validation of imported saves, simulation and gameplay remain unimplemented.

## T03 — Interactive fictional region map

- [x] `App.tsx` creates the existing T02 fixture once and passes it through `PrototypePage.tsx` to the new `src/ui/RegionMap.tsx`. Game models and fixture data are unchanged.
- [x] Six labeled SVG polygons use distinct colors for Alden, Belora and Cyrin, with a named country legend. Illustrative shared edges match the fixture's adjacency; no mapping library or dependency added.
- [x] Touch or mouse selection marks one region with a dashed border. The details panel displays its name, owning country and neighboring region names from the fixture. No demographic/resource details were invented.
- [x] Each region is a focusable button with an accessible name and pressed state. Tab/Shift+Tab navigate; Enter/Space select. Keyboard focus has a visible border, and details have a polite live region.
- [x] Map scales to the available width. Details stack below it on small screens and sit beside it on desktop; existing iPhone safe-area spacing, title navigation and placeholder HUD are preserved.
- [x] Only T03 implemented. No player-country selection, turns, economic simulation, combat, AI behavior, multiplayer, PWA or deployment changes.

### T03 validation and limitations

- `npm test`: passed, all 6 existing fixture tests, 0 failures.
- `npm run build`: passed (TypeScript check and Vite production build).
- Automated Playwright/Chromium checks against the production preview at `/heartland/`: passed at 320×568, 390×844, 844×390 and 1440×900. Every region was selected using touch emulation on the first three sizes and mouse on desktop; names, owners, neighbor lists, country colors, single selection, minimum 44px target bounds, map width and absence of horizontal overflow were checked.
- Keyboard checks at all four sizes passed: complete region Tab order, visible focus, Enter/Space activation, focus alone preserving selection, return to title and focus restoration. Existing HUD labels and fresh empty selection after reopening the prototype were checked.
- No JavaScript runtime errors or application asset failures. Chromium reported the existing missing `/favicon.ico` (404); the baseline has no favicon. This warning remains unchanged.
- Screenshots were visually inspected at small-screen and desktop sizes. Browser checks use Chromium touch emulation, not a physical iPhone or Safari/WebKit; real-device touch, safe areas and VoiceOver remain unverified.
- The map is a static fictional illustration with native page scrolling/browser zoom, no custom pan/zoom. Selection is inspection only and resets when leaving the prototype. Details are limited to the region fields available in T02; no simulation or persistence is implemented.

## T04 — Player country selection and national dashboard

- [x] Choose Alden, Belora or Cyrin and press **Start local scenario**. A choice is required; exactly one country is player-controlled and the other two are AI-controlled labels, with no AI behavior.
- [x] `src/game/selectCountry.ts` performs the selection as a pure state update, validates the country ID, preserves fixture/world statistics and leaves the original state unchanged. T02 models and fixture are unchanged.
- [x] `src/app/App.tsx` holds the selected state in memory. Returning to the title and reopening retains the country; reloading clears it. No save/load feature is implied.
- [x] `src/ui/PrototypePage.tsx` displays the selected name, initial week, owned regions, treasury, weekly income/expenses, division count, and each owned division's name, location and headcount. Values are explicitly labeled temporary static fixture data with illustrative economic units.
- [x] Native labeled country selector, disabled start before selection, dashboard focus after starting, touch-sized controls and responsive styles in `src/ui/styles.css`.
- [x] Existing T03 `RegionMap` is reused unchanged, including country colors, all six tappable/keyboard-accessible regions, owner and neighbor details. Map inspection does not change the player country.
- [x] Clear local single-player/prototype wording. No weekly simulation, economic calculations, combat, diplomacy, AI behavior, multiplayer or new dependencies. Deployment configuration and base path remain unchanged.

### T04 validation and limitations

- `npm test`: passed, 8 tests, 0 failures (6 existing fixture tests and 2 focused country-selection tests). New tests cover all three choices, exactly one player/two AI controllers, unchanged world/statistics, original-state preservation, JSON serialization, replacement choice and invalid IDs.
- `npm run build`: passed (TypeScript check and Vite production build).
- Playwright with installed Chromium against the production preview at `/heartland/`: passed at 320×568, 390×844, 844×390 and 1440×900. All three countries were started at every size; displayed statistics, owned regions, military details and controller labels matched the fixture.
- Touch emulation on the first three sizes and mouse on desktop verified all six map regions. Keyboard country selection/start, dashboard focus, map Enter/Space activation, title navigation, in-memory country retention, region-selection reset on reopening, country reset on reload, minimum 44px form/button targets, no horizontal overflow and no JavaScript runtime errors passed.
- Small-screen and desktop screenshots were visually inspected. These are Chromium checks, not physical iPhone/Safari/VoiceOver verification; owner real-device testing remains pending. Live GitHub Pages deployment was not independently verified.
- An initial browser-check script used an unreliable native select popup key sequence. The check was corrected to use native keyboard typeahead; the complete suite then passed. No application changes were needed for this test-script issue.

## T05 — Deterministic weekly turns and standing orders

- [x] Pure TypeScript `advanceTurn(state, commands = [])` in `src/game/advanceTurn.ts`, independent of React. Each successful call returns a new state exactly one week later; a selected player country is required. Invalid/overflowing week values are rejected.
- [x] `StandingOrder` and `TurnCommand` types in `src/game/models.ts`; `createInitialState()` now includes an empty `standingOrders` array. Existing fictional statistics, seed and ownership data are unchanged.
- [x] Minimal, explicitly temporary `placeholder` orders contain ID, country ID and an inert label. These test order lifecycle only and have no economic, military or other gameplay effects. No gameplay order types or order-editing UI are introduced.
- [x] `set-standing-order` inserts/replaces an order by ID; `cancel-standing-order` removes it. Commands are processed in array order. Unchanged orders persist across turns; only the selected player can change their orders. Unknown/AI-country commands, malformed/unsupported commands, foreign order IDs and missing cancellation targets are rejected.
- [x] Rejected command batches throw without advancing time or mutating the input state/commands, even after earlier valid commands. Commands are not stored as standing orders. No random source is used; the seed is preserved.
- [x] `App.tsx` calls the engine through a functional state update. `PrototypePage.tsx` adds a touch-sized **Next week** button after country selection, shows the current week with a polite live announcement, and explains that only time advances. Existing responsive styles and safe-area spacing are reused.
- [x] Country selection, dashboard, controller labels and unchanged T03 interactive map are preserved. Country/week remain in memory through title navigation and reset on reload.
- [x] T05 only: no economic calculations, movement/combat, diplomacy, AI behavior, real-time timer, multiplayer, persistence storage, dependencies or deployment changes.

### T05 validation and limitations

- `npm test`: passed, 16 tests, 0 failures (8 existing tests and 8 focused engine tests). Covers repeated exact one-week increments for all countries, unchanged world statistics, selection/week guards, order persistence/replacement/cancellation, ordered batches, runtime command validation and ownership, atomic rejection, frozen-input immutability and deterministic replay including JSON round trips.
- `npm run build`: passed (TypeScript check and Vite production build). `git diff --check`: passed.
- Production-preview Playwright/Chromium checks at `/heartland/`: passed at 320×568, 390×844, 844×390 and 1440×900. All three countries advanced from week 1 to week 8 at every size; touch/mouse and keyboard Enter/Space activation advanced exactly once per activation, with unchanged dashboard statistics and country control.
- Browser checks also passed for all six map regions, map keyboard activation, selected region retained across a turn, title navigation retaining week/country, reload resetting selection, minimum 44px Next week target height, no horizontal overflow and no JavaScript runtime errors. Small-screen and desktop screenshots were visually inspected.
- Physical iPhone/Safari/VoiceOver and live GitHub Pages deployment remain unverified. Order lifecycle is tested through the engine API only; no gameplay order controls or effects exist. Turns are manual, local and in memory; this is not yet a complete playable simulation or save/load system.

## T06 — Minimal weekly economy and treasury feedback

> **Superseded by INT-01.** The owner merged PR #26 and validated it on a physical iPhone. The economic engine (`economy-engine/`, contract 1.0.0) is the sole economy. This section records the earlier T06 implementation. [INT-01 implementation and validation](docs/economy/INT-01.md)

INT-01 passed 141 game tests, 190 engine tests, the starting-save check and the production build after synchronization. Chromium validated lockstep turns, occupation, rollback, defeat and game resumption. [INT-01 test details](docs/economy/INT-01.md)

- [x] Reuses the deterministic `advanceTurn` engine. Each successful week settles all three countries' fixed budgets once, including AI-labeled countries without adding AI decisions. Country selection, regions, map, divisions, controller labels and placeholder order lifecycle are preserved.
- [x] Pure `src/game/economy.ts` calculates effective income, expenses and balance, and resolves treasury. `src/game/models.ts` adds one `EconomicPolicy` setting to each country and a validated `set-economic-policy` turn command; `src/game/initialState.ts` starts every country at standard taxation.
- [x] Only the selected player can change their policy. Commands apply in array order before budget settlement; the final policy persists across empty turns and JSON round trips. Existing `weeklyIncome` remains base income, so the policy adjustment never compounds.
- [x] `src/ui/PrototypePage.tsx` displays treasury, effective weekly income, expenses, weekly balance, active policy and its numeric income effect. A labeled, touch-sized native selector stages the next week's policy; a pending-policy message distinguishes it from the active policy. The choice applies when **Next week** successfully resolves.
- [x] Insufficient funds explicitly reject the entire turn: week, all countries, active policy and standing orders stay unchanged. The error names the country, treasury, income, expenses and shortfall. `src/app/App.tsx` catches errors and shows an alert, allowing a retry with an affordable policy. Zero treasury is valid. No negative treasury, borrowing, unpaid bills or automatic policy reset.
- [x] Updated `src/game/advanceTurn.test.ts` for weekly economic changes while preserving its progression, order lifecycle, validation, immutability and replay coverage. Added nine focused tests in `src/game/economy.test.ts`.
- [x] No dependencies, deployment configuration, GitHub Pages base path or approved `GAME_DESIGN.md` rules changed. Only T06 is implemented.

### Provisional economic parameters and rules

All figures and formulas here are **prototype-only, reversible demo assumptions** for the fictional test world, not final balance, real currency, or implementation of the full economic design.

| Country | Starting treasury | Base weekly income | Fixed weekly expenses | Standard weekly balance | Tax-relief income | Tax-relief weekly balance |
|---|---:|---:|---:|---:|---:|---:|
| Alden | 100 | 12 | 8 | +4 | 6 | -2 |
| Belora | 90 | 11 | 7 | +4 | 5 | -2 |
| Cyrin | 110 | 13 | 9 | +4 | 7 | -2 |

- The starting treasury, income and expenses reuse the T02 fixture without rebalance. Amounts use whole illustrative units; invalid negative, fractional, non-finite or unsafe integer inputs and treasury overflow are explicitly rejected.
- One tax policy has two settings: **Standard taxation** reduces base income by 0; **Tax relief** reduces it by 6 units each week, with a floor of zero. The reduction is defined in `ECONOMIC_POLICIES` in `src/game/economy.ts`. There is no separate social, growth or political benefit in T06.
- Effective income = `max(0, base weekly income - policy reduction)`; weekly balance = `effective income - fixed weekly expenses`; next treasury = `current treasury + weekly balance`. The same week's income can pay that week's expenses; there is no rounding or randomness.
- If any country's calculated treasury would be negative, the whole week fails atomically. This is a temporary no-debt rule for T06, not a sovereign default or defeat mechanic. Standard taxation yields +4 for each fixture country and permits recovery from an exhausted treasury. The AI-labeled countries retain their standard policy without decisions.
- The active policy, treasury and week survive title navigation in memory. Reload resets the scenario. An unapplied selector choice is only a draft and resets to the active policy when leaving the prototype; it is not a saved order.

### T06 validation and limitations

- `npm test`: passed, **25 tests, 0 failures** (16 existing tests, with the progression expectation updated, plus 9 new economic tests). Covers all three countries' standard and tax-relief budgets, non-compounding policy persistence/replacement, income floor, current-week income funding, exact-zero treasury, insufficient funds and recovery, atomic rejection including pending commands and another country's shortfall, invalid amounts/overflow, runtime command validation/ownership, and deterministic replay including failed turns and JSON round trips.
- `npm run build`: passed (TypeScript check and Vite production build). `git diff --check`: passed.
- Automated Playwright/Chromium against the production preview at `/heartland/`: passed for all three selected countries at **320×568, 390×844, 844×390 and 1440×900**. Touch/mouse policy changes, staged versus active policy, weekly numbers, persistence through turns/title navigation, restoration of standard taxation, keyboard selector and Next week activation, country reset on reload, all six map regions/owners, retained map selection across a turn, unchanged division details, minimum 44px policy/turn controls and no horizontal overflow were checked.
- At 390×844, 50 tax-relief weeks exhausted Alden's treasury exactly. The next press displayed the shortfall without advancing week 51 or changing treasury/policy; selecting standard taxation then advanced to week 52 with treasury 4 and cleared the error. No JavaScript runtime errors or application asset failures occurred. Small-screen, desktop and insufficient-funds screenshots were visually inspected.
- These are Chromium touch-emulation checks; physical iPhone/Safari/VoiceOver and live GitHub Pages deployment remain unverified. No markets, resources beyond treasury, industry, debt, military actions, diplomacy, AI behavior, multiplayer, storage or PWA were added. The local prototype remains incomplete beyond T06.

## T07 — Minimal land-division orders and combat

- [x] Reuses the existing TypeScript division/region models and deterministic `advanceTurn` engine. `src/game/models.ts` adds typed move/defend/attack orders, `set-military-order` commands and latest-week military results. `src/game/initialState.ts` reuses the three existing 1,000-person divisions, initially defending their current regions, with no initial combat results.
- [x] Pure `src/game/military.ts` normalizes runtime orders, validates division ownership/availability, friendly origin, target existence, adjacency and friendly/enemy target ownership, then resolves orders during weekly processing. Invalid new commands reject the entire batch, including earlier policy/order changes, with no change to the input state or commands.
- [x] Commands are validated and applied to staged state in array order; the last valid command for a division replaces its earlier order. Budgets settle before military outcomes within the same atomic turn. An economic or military failure leaves week, treasury, policies, divisions, territory and results unchanged.
- [x] Friendly moves complete in one week and become Defend. Defend persists and stops an ongoing attack. Unfinished attacks persist across empty turns; capture or destruction completes the attack. Obsolete standing orders (for example, an attack whose target another friendly unit captured) are cancelled with a visible reason and become Defend.
- [x] `src/ui/MilitaryPanel.tsx` adds native labeled division/order/adjacent-target selectors, staging/discard controls, division locations/headcounts/active orders, and latest-week movement/combat/cancellation results. Only player-owned divisions can be selected; zero-personnel units are disabled. Staged commands are separate from active orders, retained after a failed turn and cleared after success.
- [x] `src/ui/PrototypePage.tsx` submits staged military commands and the chosen tax policy together with Next week. `src/app/App.tsx` reports success/failure so rejected turns retain their staged orders. Existing responsive controls, safe-area styles and overall layout are reused without a redesign.
- [x] Existing `RegionMap.tsx` already reads ownership from game state: captures update country color, accessible owner label, region details and the national region list without changing the map implementation. Country selection, title navigation, economy/policy behavior, placeholder orders and deployment configuration are preserved.
- [x] Fourteen focused tests added in `src/game/military.test.ts`. No dependencies added; no aviation, navy, advanced logistics, recruitment, technology, autonomous AI decisions, diplomacy, multiplayer or timers implemented. T08 and later tasks remain pending.

### Provisional combat parameters and rules

These are **prototype-only, reversible demo rules**, not final combat balance or implementation of the full military design. Constants live in `COMBAT_PARAMETERS` in `src/game/military.ts`.

| Parameter/behavior | Provisional value or rule |
|---|---|
| Starting manpower | Existing T02 fixture: 1,000 per division; no new forces |
| Move | One adjacent friendly region per completed week; no casualties or extra cost |
| Defend | Hold current region; no numerical bonus; also the default for idle units |
| Attacker damage budget | `max(1, floor(attacker manpower / 2))` |
| Return damage | `ceil(total living enemy defenders in target / 4)` |
| Loss application | Both sides use pre-round manpower; losses are simultaneous within each combat, capped at available manpower |
| Capture | Only if attacker survives and every enemy defender in the target is at zero; attacker enters and changes ownership |
| Undefended target | Captured without casualties |
| Zero manpower | Retained as an unavailable/destroyed division record at its last location; cannot receive orders, move, defend or capture |
| Resolution order | Player divisions by stable string ID; defender damage allocated by stable defender ID until the damage budget is exhausted |

- Each division acts at most once per week. Multiple combats resolve sequentially by division ID; this is a deterministic local prototype, not full simultaneous multiplayer resolution. All living enemy divisions in a target contribute to return damage. Defence in place is passive, with no autonomous AI movement or attack decisions.
- With the fixture's 1,000 versus 1,000, repeated attacks produce attacker/defender survivors of **750/500**, **625/125**, then **593/0** with capture. Attackers stay at the origin until capture. Both sides reaching zero leaves ownership unchanged; there is no retreat, surrender, occupation, reinforcement or regime-defeat system.
- Capturing territory does not change fixed national income/expenses or create additional military expenses in T07. The T06 provisional budget formulas and insufficient-funds behavior remain unchanged. No clock or randomness is used; the seed is preserved.
- Military results show only the latest resolved week, labeled with the week just completed; a quiet turn clears the previous results. Active orders, casualties and ownership remain in memory through title navigation; unapplied form/staged choices are discarded on leaving the prototype. Reload resets the scenario; no save/load feature is implied.

### T07 validation and limitations

- `npm test`: passed, **39 tests, 0 failures** (all 25 existing tests plus 14 focused military tests). Covers valid friendly movement for all countries, defend persistence/attack replacement, wrong ownership/unavailable units/unfriendly origins, self/nonadjacent/missing targets, friendly/enemy target rules, malformed runtime commands, atomic rejection of mixed batches, exact simultaneous casualties, multiweek capture, undefended capture, defeat/both sides destroyed, nonnegative manpower, multiple defenders and stable resolution order, obsolete-order cancellation, no autonomous AI attacks, policy settlement during combat, insufficient-funds rollback, invalid/unsafe manpower, and deterministic replay including invalid turns and JSON round trips.
- `npm run build`: passed (TypeScript checking includes the new tests; Vite production build). `git diff --check`: passed.
- Production-preview Playwright/Chromium at `/heartland/`: all three player countries passed at **320×568, 390×844, 844×390 and 1440×900**. Touch/mouse checks cover own-division selection, staged versus active orders, move/defend/attack, discarding drafts, exact casualties, standing attack persistence, territorial capture with map color/owner/detail updates, all six map regions, national economy/policy values during combat, title navigation preserving active state, reload reset, keyboard map/Next week activation, minimum 44px controls and absence of horizontal overflow.
- At 390×844, an attack against stronger defenders exhausted a division and correctly disabled further orders without capturing territory. A separate keyboard-staging/budget check exhausted treasury with 50 tax-relief weeks, staged a move, verified the rejected week kept location/treasury/week unchanged and retained the draft, then restored standard taxation and completed the move with treasury 4. No JavaScript runtime errors or application asset failures were observed. Mobile/desktop military and captured-map screenshots were visually inspected.
- Physical iPhone/Safari/VoiceOver and live GitHub Pages deployment remain unverified. Combat is a small headcount-only demonstration with fixed national budgets, no geographic defence modifiers, no retreat/supply/equipment/morale systems and no combat history beyond the latest week. The wider playable match remains incomplete; interface redesign is intentionally deferred.


## T08 — Basic diplomacy and proactive AI decisions

- [x] Reuses the three-country/six-region fixture, existing neutral bilateral relations, seed and atomic weekly engine. `src/game/models.ts` adds serializable public declarations, private cooperation offers/replies and diplomatic commands; `src/game/initialState.ts` starts with an empty diplomatic history.
- [x] Pure `src/game/diplomacy.ts` validates commands, updates shared bilateral scores, enforces recipient-only replies and one pending offer per unordered pair, and filters public/private records through `visibleDiplomaticMessages`. Offers retain their original channel after acceptance or rejection. Unknown viewers receive no feed. Unknown/self targets, unauthorized/duplicate replies and malformed commands are rejected.
- [x] Independent `src/game/ai.ts` chooses and applies exactly one diplomatic action per non-player country per successful week. National priorities, acceptance thresholds and stable tie-breaking are explicit. AI reads public declarations and its own bilateral messages; public explanations never announce a pending private offer. No cloud API, randomness, network, long-term planning or new dependency is used.
- [x] `advanceTurn` validates external player commands, applies player diplomacy, runs AI countries in stable string-ID order, settles the unchanged national budgets, resolves unchanged military rules and advances one week. Later AI countries can react to earlier AI actions in that week. Any failure rolls back the whole turn, including diplomatic records, AI replies, scores, economy and military outcomes.
- [x] `src/ui/DiplomacyPanel.tsx` adds native labeled action/counterpart selectors, one staged diplomatic draft, accept/reject buttons for incoming offers, shared relationship indicators, public declarations and only the player's private bilateral offers. Actual score changes, response reasons and completed-week labels are visible. The existing layout, responsive styles, map, economy and military panels are retained; no interface redesign.
- [x] `PrototypePage.tsx` combines diplomatic/military/policy drafts with Next week; successful turns clear applied drafts, failures preserve them. Active diplomacy and scores persist in memory through title navigation; leaving the prototype discards drafts, and reloading resets the scenario, as with existing orders.
- [x] Added `src/game/diplomacy.test.ts` and `src/game/ai.test.ts`. Updated only the old turn test's assumption that diplomatic state remains inert; its checks for unchanged geography, military data and base economics remain. No deployment, package, combat, economic formula or approved `GAME_DESIGN.md` changes.

### Provisional diplomatic parameters and decisions for owner review

All choices below are **temporary, reversible T08 demonstration rules**, not final balancing or a treaty design. Constants live in `DIPLOMACY_PARAMETERS` (`src/game/diplomacy.ts`) and `AI_PRIORITIES` (`src/game/ai.ts`). Owner review is needed before adopting them as lasting design.

| Parameter/behavior | Provisional value or rule |
|---|---|
| Relationship | One shared integer per unordered pair, initially 0; clamp to -100…+100 |
| Public goodwill / condemnation | +5 / -10 to the targeted bilateral relationship; declaration visible to all three countries |
| Private cooperation offer | No immediate score change or payment; one pending offer per pair, in either direction |
| Accept / reject | +10 / -5 to that pair; only the recipient can reply, exactly once; reply remains private |
| Player action allowance | At most one diplomatic command per successful week, including an offer response; new UI staging replaces the draft |
| AI action allowance | Exactly one diplomatic command per AI country per successful week |
| Alden priority | Strengthen its highest relationship; accept offers at a score of at least -10 |
| Belora priority | Repair its lowest relationship; accept offers at a score of at least -30 |
| Cyrin priority | Repair its lowest relationship cautiously; accept offers at a score of at least 0 |
| Offer lifetime | Pending until answered; no expiry, withdrawal, cooldown or negotiation chain |
| Display/history | All records stay in local memory; show latest 12 public declarations, latest 12 resolved own offers and all pending own offers |

- AI decision priority: answer the oldest-week incoming pending offer (string-ID tie-break), otherwise mirror a player declaration addressed to it in the current week, otherwise select a counterpart by the national priority (string-ID tie-break). Propose cooperation if the score meets its acceptance threshold and no offer is pending for that pair; otherwise issue public goodwill. Offer responses take precedence over declaration reactions. Old player declarations do not trigger repeat retaliation in later weeks.
- A public goodwill declaration normally receives +5 goodwill back from the targeted AI, producing +10 total that week; condemnation can receive -10 back, producing -20. Other AI decisions can also affect publicly visible scores. Offer acceptance/rejection uses the score at the moment of decision; this makes player diplomacy affect subsequent AI behavior.
- At relationship bounds, actual changes may be smaller or zero and are reported accurately. Repeated offers/goodwill can saturate relationships; there is no balance against repetitive diplomacy in this small demonstration.
- Public scores can reveal that a relationship changed, but private offer participants, content, status and reasons are not published to outsiders. This is gameplay visibility in a local single-player app: the complete simulation state still exists in browser memory. It is not a multiplayer security boundary or encrypted messaging.
- Cooperation means only improving the relationship. There are no treaties, alliances, ceasefires, trust/reputation scores, transfers, trade bonuses, obligations or constraints on attacks. Diplomatic AI does not change taxes, treasury formulas, military orders, damage or territorial ownership. It does not react to military invasions in T08. Military/economic AI and wider strategy remain later work.

### T08 validation and limitations

- `npm test`: passed, **57 tests, 0 failures** (39 existing tests plus 18 focused diplomacy/AI tests). Covers diplomatic validation/ownership, all three public/private country perspectives before and after replies, symmetric bilateral scores, limits and actual deltas, duplicate/persistent offers, autonomous decisions for every player choice, national priorities and threshold boundaries, player-action reactions, private-information isolation, stable AI ordering, frozen-input immutability, mixed-system atomic rollback, unchanged economic/military outcomes and deterministic replay with multiple seeds and JSON round trips. The seed is preserved and no random draw is needed.
- `npm run build`: passed (TypeScript check including tests and Vite production build). `git diff --check`: passed.
- Production-preview Playwright/Chromium at `/heartland/`: passed for all three player countries at **320×568, 390×844, 844×390 and 1440×900**. Checks cover country selection, all six map regions, weekly progression, staged/discarded diplomacy, public goodwill and AI replies, shared score updates, combined tax policy and combat, exact casualties and capture, map owner updates, friendly movement, title navigation, reload reset, keyboard Enter/Space Next week activation, at least 44px form/button controls and no horizontal overflow.
- Additional mobile/desktop checks passed for AI-generated private offers, player acceptance/rejection, player-initiated private offers, accepted neutral versus rejected post-condemnation offers, and exclusion of AI-to-AI private offers. At 390×844, 50 tax-relief weeks exhausted treasury; the failed next week preserved both diplomatic/military drafts and resolved messages, and standard taxation successfully retried the week. No browser runtime errors or application asset failures occurred. Mobile/desktop diplomacy and private-offer screenshots were visually inspected.
- A browser-script assertion initially expected country selection directly after reload; corrected it to reopen the prototype from the existing title screen. The full browser suite then passed. During implementation, the new action-count test was corrected to count an AI reply to an offer created earlier in the same week; a TypeScript test narrowing error was also corrected. All final checks above passed.
- Physical iPhone/Safari/VoiceOver and live GitHub Pages deployment remain unverified. Turns/state are local and in memory; no networking, multiplayer, save/load, PWA, advanced negotiation, treaty framework or new military systems were added. The separate mobile-first redesign and T09 remain unimplemented.

## UI-01A — Compact map-first interface

- [x] Replaces the stacked dashboard with a sticky country/week/treasury top bar and an always-accessible **Next week** action. The five sections are ordered **World, Politics, Economy, Diplomacy, Military**. World is the default view and contains the existing interactive map. Politics is a simple future domestic stability/regime-management placeholder, with no political mechanics. A compact bottom bar serves phone-sized screens (including landscape); desktop keeps side navigation, a wider map/details layout and side-by-side economic figures/policy controls.
- [x] Uses the owner's exact navy palette from the `Heartland-interface.html` design reference: background `#0E1620`, surface `#16222F`, secondary surface `#1D2D3E`, borders `#2A3B4E`, primary text `#EAE6DA`, muted text `#A9B8C7` and accent `#E3B15C`. Shared color variables apply to the title/setup screens, cards, navigation, native controls, map surroundings and focus/error states; browser theme color matches the background. Existing spacing and responsive structure are retained with rounded cards and restrained surfaces. The reference HTML was unavailable in the repository/workspace, so the owner's stated palette and principles are the visual source; no other design was substituted.
- [x] Exactly one section is visible and keyboard-accessible at a time. Hidden sections remain mounted, preserving selected regions, unfinished forms and staged commands while navigating or resizing. A shared draft summary makes pending changes visible from every section; Next week continues to submit the existing military, diplomatic and policy commands together.
- [x] Existing economy, military and diplomacy controls/results remain functional. The country selector and title screen are preserved. Active game state survives title navigation; leaving the prototype discards drafts and map selection, and reload resets the scenario, as before. Country-control labels, owned regions, provisional-rule explanations and placeholder-order counts are available under World's **Scenario information** disclosure.
- [x] Native buttons/selectors, at least 44px control targets, visible focus, focused section headings, labeled navigation with a current-section indicator and iPhone safe-area padding. Hidden controls are excluded from keyboard traversal. A rejected turn focuses the shared error and retains drafts for correction from any section.
- [x] Presentation changes only: `PrototypePage.tsx`, `styles.css`, `index.html` theme color, and heading/focus adjustments in `RegionMap.tsx`, `MilitaryPanel.tsx` and `DiplomacyPanel.tsx`. Updated `TASKS.md` with a separate UI-01A/UI-01B/UI-01C milestone before T09. No engine, model, economy/combat/diplomacy/AI rule, dependency, approved `GAME_DESIGN.md`, title-screen component or deployment configuration changes. UI-01A was subsequently merged in PR #13; UI-01A.2 supersedes its layout below. UI-01B, UI-01C and T09 remain unimplemented.

### UI-01A validation and limitations

- `npm test`: passed, **57 existing tests, 0 failures**. `npm run build`: passed (TypeScript and Vite production build). `git diff --check`: passed. Source comparison against `origin/main` confirms `src/game`, `GAME_DESIGN.md`, dependency files and deployment configuration are unchanged.
- Production-preview Playwright with installed Chromium at `/heartland/`: all three countries passed at **320×568, 390×844, 844×390, 1024×768 and 1440×900**. Touch emulation at the first three sizes and mouse on desktop covered country selection, all six map regions, single-section navigation, selection/form/draft retention, policy changes, staged/discarded military and diplomatic commands, combined weekly submission, exact multiweek casualties/capture, map ownership updates, friendly movement, title navigation and reload reset.
- Keyboard checks at all five sizes passed for country selection/start, navigation with Enter/Space, native policy/military/diplomatic controls, map selection and Next week. Repeated Tab traversal skipped hidden panels and kept focused controls clear of the persistent bars. Resizing preserved the active section and unfinished form. No horizontal overflow or targets below 44px at normal or 200% root text size; the enlarged-text check prompted a correction to prevent the desktop details column shrinking the map targets.
- Additional checks at **390×844 and 1440×900** passed for incoming private offers, acceptance/rejection, outgoing cooperation offers and exclusion of other countries' private records. Fifty tax-relief weeks exhausted Alden's treasury; the rejected week preserved time, treasury, military position, diplomatic records and both staged actions, focused the shared error, and then successfully applied both drafts after restoring standard taxation. No JavaScript runtime errors or failed application assets were observed. Mobile and desktop screenshots were visually inspected.
- These are Chromium checks with touch emulation, not physical iPhone/Safari/VoiceOver verification. Real-device safe areas and assistive-technology behavior remain for owner playtesting. Live GitHub Pages deployment is unchanged and was not independently verified. The existing fictional map has no custom pan/zoom; local state is still in memory with no save/load, PWA or match endpoint added.

### UI-01A owner design correction — PR #13

- Updated the existing branch/PR to the specified navy visual identity and five-section order. Politics remains a text-only placeholder. No simulation or political rules were added. `index.html` now sets the browser theme color to the same navy background; no dependency or deployment configuration changed.
- `npm test`: **57 passed, 0 failures**. `npm run build` and `git diff --check`: passed. Confirmed `src/game`, `GAME_DESIGN.md`, dependency files and deployment configuration are unchanged against `origin/main`.
- Repeated the existing gameplay browser checks for all three countries at **320×568, 390×844, 844×390, 1024×768 and 1440×900**: map selection, policies, staged military/diplomatic drafts, exact multiweek combat/capture, movement, turn progression and title/reload behavior passed. Additional checks at every size verified the exact computed palette, ordered five-button navigation, World as the initial view, and Politics as a placeholder with no gameplay controls. Advancing from Politics applied the same combined policy/military/diplomatic drafts correctly for each country.
- Keyboard traversal through all five sections, resizing with an unfinished form, 200% text, minimum 44px targets and absence of horizontal overflow passed. All labels fit on one line at normal text size even at 320px, including the active state. Mobile/desktop private-offer acceptance/rejection and insufficient-funds rollback/recovery also passed. No runtime errors or failed application assets; screenshots were visually inspected.
- At that validation the reference HTML was unavailable, so visual verification followed the owner-specified palette and principles. The HTML has since been uploaded to `design/Heartland-interface.html` and PR #13 merged. Physical iPhone/Safari/VoiceOver and live deployment were unverified; UI-01A.2 below uses the actual reference.

## UI-01A.2 — Compact interface from the approved HTML reference

- Read and visually inspected `design/Heartland-interface.html`. Adapted its dynamic-height app, compact brand/section header, icon tabs, rounded cards, four budget tiles, short rows and map/region sheet to React. The reference HTML and standalone JavaScript are unchanged; no mock data or standalone architecture was copied into gameplay.
- The active game occupies `100dvh`, with the header and bottom tabs outside the scrolling content. Next week, week, treasury and selected country remain accessible in the compact header. Only an overview/detail panel scrolls when content exceeds its space; the document stays fixed. Safe-area insets are respected. Short landscape and desktop layouts use columns; desktop content is bounded rather than stretched across the whole screen.
- World keeps the original six-region geometry, adjacency, ownership and touch/keyboard selection. A player's first owned region is selected for immediate real region/owner information. Muted country fills and a gold selection follow the reference's visual treatment; the named legend and accessible owner labels remain. Neighbor names and instructions open on demand. Selection persists through turns and section navigation.
- Economy shows treasury, income, expenses and weekly balance immediately. `EconomyPanel.tsx` moves the existing tax selector, active policy/effect and rules into a secondary panel. Diplomacy shows public bilateral scores and incoming-offer count/counterparts; composition, public declarations and private offers/replies open separately. Military shows divisions, personnel, locations, active orders and latest-operation summary; all order/discard controls and full combat/movement results remain available in secondary panels. Politics stays a placeholder with no invented data or mechanics.
- `DetailPanel.tsx` provides a back action, focused heading and keyboard-scrollable body. Panels and forms stay mounted behind `hidden`, retaining drafts and unfinished selections across tabs and detail changes. Navigation remains available while editing. Scenario explanations, country controllers/AI priorities, owned regions, placeholder-order count and Back to title are in the header's Scenario menu. Title navigation/reload retain their existing in-memory/reset behavior.
- No `src/game` files, models, economic/combat/diplomacy/AI rules, `GAME_DESIGN.md`, dependencies, deployment settings or design reference files changed. UI-01B, UI-01C and T09 were unimplemented in this phase. Dedicated branch: `task/ui-01a-2-compact`, subsequently merged into `main` in PR #14.

### UI-01A.2 validation and limitations

- `npm test`: **57 existing tests passed, 0 failures**. `npm run build`: passed (TypeScript and production Vite build). `git diff --check`: passed. Compared simulation/design/dependency/deployment paths against `origin/main` to confirm they are unchanged.
- Production-preview Playwright/Chromium at `/heartland/`: **all three countries passed at 320×568, 390×844, 844×390, 1024×768 and 1440×900**. At normal text size, the complete initial map, selected-region summary, header and bottom tabs fit; Economy, Diplomacy and Military primary cards fit without overview or document scrolling. The initial landscape check prompted side-by-side overview groups and a single row of budget tiles to fit the short viewport.
- Gameplay checks passed for all six regions/owners and neighbor details, active/pending economic policy, staged/discarded military and diplomatic drafts, cross-tab form/selection retention, combined weekly commands, exact multiweek casualties/capture, changed map ownership, friendly movement, defend staging, title round trips and reload reset. Next week also worked from secondary panels and Politics.
- Keyboard Enter/Space navigation, native selectors, map activation, focused detail headings/back return, exclusion of hidden controls, focus visibility, internal detail scrolling and 44px-or-larger touch targets passed at all five sizes. Resizing, including a shorter 390×620 viewport, preserved unfinished orders and kept the bars accessible. At 200% text, panels may scroll internally; the document still has no horizontal/vertical overflow and tab labels stay within the viewport.
- Additional mobile/desktop checks passed for private incoming/outgoing offers, acceptance/rejection and private-feed isolation. Fifty tax-relief weeks exhausted treasury; a rejected week retained military/diplomatic drafts, position, week, treasury and diplomatic records, focused the error, and then resolved both drafts after restoring standard taxation. A destroyed-division check verified zero personnel and disabled new orders. No JavaScript runtime errors or failed app assets. Reference and application screenshots were visually inspected.
- Unavoidable compact-screen tradeoff: expanded orders, explanations, long diplomatic histories and enlarged text require internal panel scrolling, especially at 320×568 or short landscape heights. Primary views fit at the tested normal text size. Title/country setup retain ordinary page flow; the fixed viewport applies after starting the scenario. Chromium touch emulation does not verify physical iPhone/Safari/VoiceOver, real browser chrome or device safe areas; those remain owner playtest items. Live deployment was not independently checked. No save/load, custom map pan/zoom, PWA or match endpoint was added.

## UI-01B.1 — Interactive map zoom and pan

- Pinch-to-zoom and one-finger pan use Pointer Events; desktop supports mouse drag and wheel zoom. The moving pinch midpoint and wheel pointer anchor the zoom. Wheel deltas are normalized and capped; continuous gestures update directly without animation lag or inertia. Zoom is limited to **100–400% of the fitted map**. Panning keeps the world covering each enlarged axis and centers axes that fit. Resizing reclamps the view without changing geographical coordinates or the selected region.
- Compact **+, − and reset** controls sit in a 44px-wide rail inside the existing map frame. They have 44×44px targets, accessible names, visible focus and a live zoom readout. The rail leaves all six labels visible, including at 320px wide. Reset fits the entire map and retains the selected region. The approved header, region sheet, five bottom tabs, navy palette, country fills and gold selection are retained.
- A **6 CSS-pixel movement threshold** distinguishes a tap/click from a drag. Any two-finger gesture suppresses selection until all contacts end. Captured pointers continue outside the map, and compatibility clicks from gestures are blocked. Cancellation, lost capture, window blur, hidden views and resizing clear active gestures. Ordinary taps/clicks, small pointer jitter and keyboard region activation remain supported.
- Keyboard: focus the map or a region; **+/−** zoom, **arrows** pan, **Shift+arrows** take larger steps, and **0/Home** reset. Tab still reaches each region, and Enter/Space selects. Focusing an offscreen region brings it into view without changing selection. Browser keyboard zoom shortcuts are left available. Selection and camera state survive section/detail navigation and weekly turns; leaving the prototype resets the map view as before.
- `mapViewport.ts` holds presentation-only camera math; `useMapNavigation.ts` handles input and resize/capture lifecycle. A single SVG group transforms the existing fixed world geometry and grid together, so future geographic overlays can share the camera. No overlay renderer, layer controls, markers, unit coordinates or game-state changes were added. Future units must have meaningful positions inside regions, with border proximity eventually affecting movement/engagement time; those simulation rules are explicitly deferred.
- Changed files: `src/ui/RegionMap.tsx`, `src/ui/styles.css`, new `src/ui/mapViewport.ts`, `src/ui/useMapNavigation.ts` and `src/ui/mapViewport.test.ts`, `package.json` (test command only), `TASKS.md` and `STATUS.md`. No dependencies added. Compared with `origin/main`: `src/game`, `AGENTS.md`, `GAME_DESIGN.md`, the design reference, dependency versions and deployment configuration are unchanged. Dedicated branch: `task/ui-01b1-map-zoom-pan`, subsequently merged into `main` in PR #15.

### UI-01B.1 validation and limitations

- `npm test`: **63 passed, 0 failures** — all 57 existing gameplay tests plus 6 camera tests covering fitted centering, cursor anchoring, moving pinch anchoring, all pan boundaries, zoom-limit drift and resize behavior. `npm run build`: passed (TypeScript and Vite production build). `git diff --check`: passed.
- Production-preview Playwright/Chromium at `/heartland/`: passed at **320×568, 390×844, 844×390, 1024×768 and 1440×900**. Checked all six region taps/clicks, mouse drag with release outside the frame, wheel/pinch anchoring, minimum/maximum zoom, limits on both pan axes, reset, sub-threshold jitter, gesture selection suppression, one-finger drag, two-finger pinch, transition back to one finger, touch cancellation and subsequent selection. Touch checks used browser multi-touch input in touch-emulated Chromium, not synthetic clicks alone. No document scrolling/overflow; the selected-region summary and bottom navigation stayed visible at normal text size. Controls stayed inside the frame with 44px targets.
- Keyboard map zoom/pan/reset, control activation, all six regions' Tab/Enter/Space behavior, revealing offscreen focus, detail back navigation, retained camera/selection through tabs and portrait/landscape/desktop resizing all passed. Extra checks passed for line/page wheel-delta modes, blur/capture recovery, 200% root text and repeated keyboard traversal at all five sizes. At enlarged text sizes the existing region sheet/details can require **internal scrolling**, particularly on small or short screens; header/navigation and the document remain fixed.
- Gameplay checks passed for **all three countries at all five sizes**: tax-policy drafts/settlement, staged/discarded military and diplomatic commands, cross-section form retention, public declarations and AI reactions, combined weekly submission, exact three-week casualties/capture (750 → 625 → 593 survivors), map ownership/summary updates while zoomed, friendly movement, title round trips and reload reset. Mobile/desktop checks also exhausted treasury after 50 tax-relief weeks, verified atomic rejection retained both drafts and existing diplomatic records, then restored standard taxation and successfully applied both drafts. No JavaScript runtime or application-asset errors were observed. Production-preview screenshots were visually inspected.
- Initial checks exposed a floating-point centering error and a small pinch-anchor drift from processing contacts sequentially. Both were corrected, and final unit/browser checks passed. WebKit launch was attempted but its executable is not installed in this environment. Physical iPhone/Safari/VoiceOver, real browser chrome/safe areas and live GitHub Pages remain unverified; owner device playtesting is still required.

### Deferred at UI-01B.1

- **UI-01B.2 — Map overlays:** not implemented. Cities, divisions, fortifications, roads, railways, ports and airports, their data/visibility and any layer controls require a separate assignment.
- **UI-01B.3 — Unit interaction/geographical positioning:** not implemented. No draggable units, positions inside regions, border-distance calculations, movement/engagement timing or military mechanics changed. Future position-sensitive behavior requires separately approved mechanics and model changes. UI-01C and T09 also remain deferred.

## UI-01B.2 — Horizontal overlay toolbar and Divisions layer

- A single horizontally scrolling row of icon buttons sits directly below the map, before the region sheet on phones. It prepares **Divisions, Cities, Bunkers / fortifications, Roads, Railways, Ports and Airports** with separate boolean flags; all start off. Only Divisions is enabled after choosing a country. The six unsupported categories visibly say **Unavailable**, are disabled and render no objects. Separate flags can coexist; there is no exclusive layer mode or simulated functionality for missing data.
- Uses the approved navy palette, restrained gold active borders/text, short labels, native pressed-state buttons and 44px-or-larger targets. The row supports horizontal touch swipes, normal horizontal scrolling and keyboard Left/Right/Home/End when focused. Horizontal movement stays inside the row. Portrait map-frame height is retained; landscape/desktop keep map and toolbar in the existing left column and region information on the right. The persistent header/bottom navigation remain accessible and the document does not scroll at the verified sizes.
- Division markers come only from existing game-state records. A region-relative illustrative anchor is derived from its unchanged polygon/label geometry and checked inside all six polygons. It is **not stored in game state**, is not a real military position and never affects movement, borders or combat. Markers follow the shared geographic camera; symbols and 44×44px hit targets keep their screen size. Movement and capture use the division's updated `regionId`; zero-personnel divisions have no active marker.
- Solid gold symbols with dark borders identify the player's units. Muted outlined/dashed symbols identify reported opponents; the legend and accessible names also distinguish them. Tap/click or Enter/Space selects the marker's actual region and displays its unit summary. Own personnel counts update from game state. Marker drags are ignored rather than repositioning a unit or starting map drag; normal canvas zoom/pan and region selection remain available. Region selection, camera and flags survive section/detail navigation and turns. Hiding the layer clears unit inspection while retaining the currently selected region, including after the selected unit has moved. Title navigation resets map UI as before.

### Exact prototype visibility policy — for owner review

- `selectMapDivisions` is a **UI-only information adapter**, separate from `DivisionLayer` rendering. With a selected valid player, it includes the player's living divisions plus surviving opposing defenders explicitly named in the latest existing player combat result, only while their current region still matches that report. No selected/recognized player means no markers. Units not named in a player report remain undisclosed. Replacing the latest report removes its contacts; these are not permanent sightings or a new detection mechanic.
- All displayed markers disclose only existing name, owner and region. The player's selected-unit summary additionally shows their personnel, already available in Military. Opposing headcounts and orders are **not passed to the renderer**. The existing Military results already name defenders, their combat region and losses; the overlay reuses those reports without treating every stored enemy division as visible. Destroyed units remain inspectable through the existing Military/results interface, not as active map markers.
- This is a deliberately conservative prototype display choice for review, **not an approved final military-intelligence or fog-of-war rule**. No detection range, reconnaissance, remembered contacts, equipment information or new visibility state is implemented. The full single-player simulation still exists in local browser memory; the UI adapter is not a networking/security boundary.

### Architecture and scope

- `mapGeometry.ts` extracts the existing six shapes without changing their coordinates. `mapLayers.ts` contains independent UI flags/category metadata. `MapLayerToolbar.tsx` renders controls; `mapDivisions.ts` projects permitted real unit information; `DivisionLayer.tsx` renders markers beneath the existing `map-world` camera. Future city/infrastructure overlays can be additional camera children with their own information adapters. No speculative data objects or unavailable renderers were added.
- Changed files: `src/ui/RegionMap.tsx`, `src/ui/styles.css`, `src/ui/useMapNavigation.ts`, new `src/ui/mapGeometry.ts`, `src/ui/mapLayers.ts`, `src/ui/MapLayerToolbar.tsx`, `src/ui/mapDivisions.ts`, `src/ui/DivisionLayer.tsx`, `src/ui/mapOverlays.test.ts`, `TASKS.md` and `STATUS.md`. No `src/game`, approved design, package/dependency, deployment or design-reference changes. No geographical unit coordinates, dragging, movement timing, combat changes, military commands, UI-01B.3, UI-01C or T09 implementation. Branch: `task/ui-01b2-map-overlays`, subsequently merged into `main` in PR #16.

### UI-01B.2 validation and limitations

- `npm test`: **71 passed, 0 failures** (57 existing gameplay tests, 6 existing camera tests and 8 overlay tests). New tests cover independent simultaneous flags/immutability, all three player views, absent/unknown viewers, combat-report filtering/expiry, enemy-field redaction, actual engine movement/capture, dead/missing references, anchor containment and stable positions. `npm run build` and `git diff --check`: passed. Compared protected simulation/design/dependency/deployment paths against `origin/main`; unchanged.
- Production-preview Playwright/Chromium at `/heartland/`, **320×568, 390×844, 844×390, 1024×768 and 1440×900**: layer on/off, six disabled categories, pressed states, keyboard and iPhone-width native horizontal swiping, retained portrait map height, toolbar placement, 44px controls/markers, marker tap/drag isolation, selection, pan/wheel/pinch, camera alignment, offscreen keyboard focus, resizing and view retention passed. The map's existing bounds/reset/selection/gesture checks also passed with the overlay off. No document overflow or runtime/application-asset errors; the selected-region summary, selected unit at normal text size and bottom navigation remained accessible. Screenshots were visually inspected.
- All three countries passed gameplay checks at all five sizes with Divisions enabled: existing policy/diplomatic/military draft staging/discarding and retention, combined weekly commands, AI declarations, exact combat casualties/capture, visible enemy appearance/removal, unit region/owner/personnel updates, friendly movement, selection retention when hiding the layer after movement, title navigation and reload reset. Separate checks at all five sizes verified reported-opponent styling and inspection without strength/orders, report expiry, destruction of a player division, subsequent marker removal, 200% text/keyboard traversal and fixed document/navigation. Mobile/desktop insufficient-funds rejection and recovery retained both drafts and resolved correctly. Existing gameplay also passed with the layer off.
- Review caught a selection reverting to its earlier region when hiding the overlay after a selected unit moved; fixed and covered by browser checks. Browser assertions about off-center zoom were corrected to respect the existing rule that a fitted/clamped axis stays centered. Final checks passed.
- Physical iPhone/Safari/VoiceOver, real browser chrome/safe areas and live GitHub Pages are unverified. WebKit launch was attempted; its executable is absent here. Checks use Chromium with touch/multi-touch emulation. Short landscape, enlarged text, expanded unit information and errors may need **internal** panel/column scrolling; the document and navigation stay fixed. Only one category currently has data/rendering, so multiple functional overlay combinations cannot yet be exercised in the UI; independent simultaneous flags are unit-tested.

### Remaining deferred work

- Cities, fortifications, roads, railways, ports and airports need separately authorized data and rendering before their controls can be enabled. No corresponding objects have been invented.
- **UI-01B.3:** meaningful geographical positions within regions, unit dragging and position-dependent movement/engagement timing remain deferred pending approved mechanics. Current markers are one illustrative anchor per region for this three-division fixture; they are not a placement or stacking system. UI-01C, T09 and final military-intelligence rules also remain deferred.

## MAP-01A — Real-world geographic data foundation

- Prepared an independent geographic module and static assets, **not a new map or scenario**. `src/game`, `src/ui`, `src/app`, `src/main.tsx`, the approved design/reference, current zoom/pan controls and deployment configuration are unchanged. No production component imports or requests the geographic module. The fictional Alden/Belora/Cyrin scenario remains the only rendered/playable map.
- Verified Natural Earth's source pages, public-domain terms, de facto boundary policy, layer versions and actual file coverage before repository data import. Selected **110m/50m Admin-0 country overviews, 10m Admin-0 country detail and 10m Admin-1 regions**. All selected layer versions are **5.1.1**, pinned to official repository tag **v5.1.2**, commit `f1890d9f152c896d250a77557a5751a93d494776`. All 26 source-component URLs/checksums are recorded in `scripts/geography/sources.lock.json`; malformed website archive links were bypassed using the publisher's immutable GitHub URLs, not an unrelated mirror.
- Imported **258 Admin-0 geographic entities and 4,596 Admin-1 source features referencing 251 parents**. Every source parent resolves. This is not a sovereign/playable-country count or a claim that every source region is a modern legal first-level unit. Source classification, sovereignty grouping, disputed-area notes, viewpoint codes and original identifiers are retained separately from game ownership. The lower-detail Admin-1 investigation found 51 USA features at 110m and 294 features across nine countries at 50m; the older website prose is incomplete. Only the worldwide 10m regional geometry is shipped.
- Seven entities lack Admin-1 features, seven regional records lack names, and 40 source codes are nonstandard. Missing indexes/names remain `null`; source stand-ins/fragments and mixed administrative levels are preserved and explicitly documented. France has 101 source records, Germany 16, USA 51, Russia 86, China 32, Brazil 27 and Australia 11. Full coverage, named missing entities and source grouping/dispute examples are in [docs/geography/README.md](docs/geography/README.md) and generated `quality.json`.
- Standard GeoJSON preserves all source Polygon/MultiPolygon parts, holes, islands and supported overseas geometry in WGS84 longitude/latitude degrees (`OGC:CRS84`). There is **no extra shape simplification, clipping, dissolving, vertex/ring/island removal or political reassignment**. Coordinates normally use six decimals; the 110m USA and Sudan retain 9/17 decimals to avoid introducing topology defects. Ring vertex order is normalized for RFC 7946 winding. Two pre-existing self-intersections (10m Egypt and Goiás) remain flagged `source-invalid`; no automatic repair or unreported source edit was performed.
- Generated **817 assets totaling 48,550,794 raw bytes** (15,883,755 bytes measured gzip-equivalent, not duplicated `.gz` files or promised server transfer sizes). The manifest is **1,704 bytes**; 110m overview **259,773**; optional 50m overview **2,276,382**. Detailed country geometry is split into 258 files; regional metadata into 251 indexes; regional geometry into 302 chunks targeting 256 KiB. Three indivisible source features exceed that target (Nunavut, Antarctica, Alaska), the largest 885,091 bytes. Largest country detail: Canada, 1,573,819 bytes. The current application downloads **zero geographic bytes**. A future coarse-world request needs only manifest + overview (261,477 raw bytes), without country/regional detail.
- `src/geography` defines source-specific IDs, reusable geographic position/bounds types, geometry checks and explicit lazy reads under the existing Pages base path. Region relationships use source `adm0_a3`; region IDs use unique `ne_id` rather than names or malformed codes. The loader bounds its detail cache to one active country index/chunk, surfaces missing data/request errors and performs no eager fetching. This prepares data for MAP-01B; projection, rendering, wrapping and selection are not implemented.
- Changed/created: `public/geography/natural-earth-5.1.1/` generated assets; `scripts/geography/build.py` and source lock; `src/geography/types.ts`, `geometry.ts`, `loadGeography.ts`, `geography.test.ts`; `docs/geography/README.md`; `package.json` (test command only); `TASKS.md` and `STATUS.md`. No application dependencies/frameworks added. Reimport uses existing GDAL/OGR 3.10.3 tooling; ordinary tests/build need only the committed assets and existing Node stack. Branch: `task/map-01a-geographic-foundation`; PR targets `main`, unmerged pending owner approval.

### MAP-01A verification and remaining limitations

- `npm test`: **82 passed, 0 failures** — 71 existing tests plus 11 geography tests. Checked source identity/versions, stable unique IDs, exact parent references, all geometry/rings/winding/coordinate ranges and asset hashes/size budgets, all continents, the seven representative countries and preservation of their multipolygon parts, coverage/unknowns/source defects, lazy-loading behavior, base path/errors and the unchanged fictional weekly scenario. `npm run build` and `git diff --check`: passed. An initial TypeScript build caught a directory-listing type in the new test; explicit UTF-8 typing corrected it before the passing final build.
- Reprocessing verified inputs into a separate directory produced **817 byte-identical assets**. Import-time GDAL checks preserve all polygon/ring/vertex counts and introduce no new invalid geometry from source-valid inputs. Structural tests pass for all assets; the two inherited source topologies remain explicitly invalid and require review before precise use.
- Real production-preview HTTP loading at `/heartland/` passed for the coarse overview and country/regional detail for France, Germany, USA, Russia, China, Brazil and Australia, including missing-region handling. Existing production app hashes remain **`index-CxTOJuHB.js` / `index-BjWDoYa5.css`**, identical to UI-01B.2. Playwright/Chromium gameplay checks passed for all three fictional countries at **320×568, 390×844, 844×390, 1024×768 and 1440×900**, with division layers, economy, diplomacy/AI, staging/discarding, combat/capture, movement, title/reload and insufficient-funds rollback/recovery. No geographic requests occurred during those normal gameplay workflows.
- Natural Earth is a cartographic snapshot with mixed administrative levels and its own de facto/overseas/disputed-territory treatment, not live authoritative boundaries or an approved neutral-start political scenario. Small entities can be absent at coarse scales. Deep zoom cannot create ground accuracy beyond source detail; antimeridian/polar rendering and source defects need handling in MAP-01B. Alternate-worldview geometry, current administrative normalization, points, roads/railways and military/transport geography require separate approved data/features.
- MAP-01B, MAP-01C, MIL-01, UI-01B.3, UI-01C, T09, multiplayer and replacement of the fictional scenario remain unimplemented. Physical iPhone/Safari/VoiceOver and live GitHub Pages were not newly verified; this task changes no interface or production behavior. The PR must not be merged without owner approval.

## MAP-01B.1 — World rendering and stable country colors

- Added a separate, lazy read-only atlas through the scenario menu, with a return to the unchanged fictional map. All continents, islands/holes where source scale supports them, source country groupings and political boundary treatment are retained. The atlas creates no game countries, ownership or selectable regions.
- A deterministic metadata builder derives 258 unique geographic colors and 344 neighboring pairs from real 10m country geometry. Minimum checked adjacent CIELAB ΔE76: **40.137**. The **66,718-byte** index stores source-derived label positions and coarse polygon-envelope coverage cells. Colors are stable through 110m/50m/10m rendering, independent of military/diplomatic state.
- Independent equirectangular lon/lat camera: world fit through **128×**, touch pinch/one-finger pan, wheel/mouse pan, keyboard, +/−/reset. A quarter-viewport edge margin preserves anchors from portrait letterboxing while bounding pan. Existing fictional camera, controls and unit visibility are unchanged. Clear country outlines and collision-checked labels remain compact in the navy/gold shell.
- Geographic assets load only in the atlas: 110m initially, 50m at 2.5×, viewport-country 10m at 8×; 220ms debounce, two concurrent detail requests and 12-country cache. Failed/cancelled requests do not affect gameplay. Full loading, color, source and projection limitations are in [docs/geography/RENDERING.md](docs/geography/RENDERING.md).
- `npm test`: **89 passed**; `npm run build` and `git diff --check`: passed. Production Chromium checks at **320×568, 390×844, 844×390, 1024×768 and 1440×900** cover world/close LODs, colors, keyboard/wheel/mouse, reset, touch pinch/pan at 390px, 44px targets, help/scenario return/selection, turn progression, fixed nav and no document overflow/runtime errors. All three countries at the same five sizes passed existing economy/diplomacy/AI/combat/capture/movement/draft/title/reload checks, plus rollback/recovery. No geographic requests occur during normal scenario play.
- MAP-01B.2 terrain follows in a separate PR; MAP-01C selection, MIL-01, UI-01B.3, UI-01C, T09, multiplayer and scenario replacement remain deferred. Color separation is not a universal color-vision guarantee; similar distant countries are possible. Polar distortion, bounded/no-wrap date line, tiny entities absent at overview scales, inherited defects and source-scale accuracy are documented. Physical iPhone Safari/VoiceOver and live Pages were not verified. No simulation, dependencies or deployment changes. Do not merge without owner approval.

## MAP-01B.2 — Physical reference layers

- Added a physical renderer independent from political colors: real Natural Earth I satellite-derived land-cover coloring and shaded relief, plus basic source rivers/centerlines and lakes at 110m/50m/10m. Imagery, water, country fills/outlines and labels share the existing WGS84 atlas camera. Clear national outlines sit above the physical overlay. A compact 44px Terrain toggle preserves political colors/camera and usable map height; short-landscape zoom controls use a horizontal rail. Existing compact scenario interface and all simulation code remain unchanged.
- Verified/pinned **40 source components** before processing. Vectors are Natural Earth **5.0.0** from publisher vector tag v5.1.2/commit `f1890d9f152c896d250a77557a5751a93d494776`. Raster comes from the publisher's **2012-01-22 quick-start snapshot** (`856bd7ab3a3a10dbe604eadad843b81b29f627e2`), TIFF date **2009-09-19**; no per-file semantic version is available. It is explicitly not labeled current raster 3.2.0 or current forest cover. Natural Earth licensing is public domain; source attribution, attempted/current downloads, alternative ESA WorldCover/GEBCO investigation and exact checksums are in [docs/geography/TERRAIN.md](docs/geography/TERRAIN.md).
- Actual renderable water coverage: **110m: 13 river / 24 lake features; 50m: 477 / 412; 10m: 1,473 / 1,355**. The extra 50m Loire source record has no geometry and is recorded without a replacement. Repeated NE_IDs retain every record with pinned-layer FID disambiguation. Two invalid source lake polygons (an unnamed Canadian lake and Bratsk Reservoir) remain flagged, without silent repair. Basic water coverage omits regional supplements and some seasonal/minor water; source alignment defects remain.
- **218 generated assets, 16,952,158 bytes**: 38,356-byte world image; 168 higher-detail WebP tiles (3,148,742 bytes); two water overviews (1,316,576 bytes); 46 whole-feature 10m viewport chunks (12,365,805 bytes); 82,679-byte manifest/inventory/quality data. No raw TIFF/archive ships. First atlas world view uses **167,321 physical bytes**, or **493,812 total geographic/physical bytes**, before HTTP compression. Normal gameplay requests none. Detailed tiles load only when zooming; two raster requests, a 24-URL cache, revocation/cancellation, 240ms debounce and ten water collections bound loading. Largest raster tile 59,736 bytes; largest water chunk 1,410,552 bytes. Bilinear downsampling, quality-82 lossy WebP and one-pixel tile gutters are documented; maximum raster level is 8,192×4,096, not ground precision.
- `npm test`: **96 passed**. Production TypeScript/Vite build and `git diff --check`: passed. All binary/JSON hashes, actual image dimensions, world tile coverage/gutters, coordinates/rings, water identities/named features, source defects, lazy base paths/caches/retries, unchanged geography and simulation are tested. Source-pixel alignment checks passed at **32 registered patches** (maximum RGB MAE about **7.173/255**). Independent source reprocessing produced **218 byte-identical assets**.
- Chromium production checks with device scale 2 at **320×568, 390×844, 844×390, 1024×768 and 1440×900**: world and Alps close views, progressive loading, terrain toggle/color/camera independence, source-ID deduplication, keyboard/pan/reset, navigation/scenario return/region selection and turn progression, no page overflow/runtime errors. Physical failure/retry recovered without losing political boundaries. MAP-01B.1 gesture checks were repeated with terrain, including real browser two-contact pinch and one-finger pan at 390px. Additional Himalaya/Amazon/Sahara close-view screenshots, portrait↔landscape resizing and source-alignment checks are documented. Seven sampled neighboring pairs with terrain enabled retain minimum median-color ΔE76 **49.706**; political registry minimum for all 344 neighbors remains **40.137**.
- Repeated existing gameplay workflows for all three countries at **390×844 and 1440×900**: economy/policy, diplomacy/AI, combat/capture/movement, division layers, staged/discarded orders, turns, title/reload and insufficient-funds rollback/recovery passed with zero geography requests. MAP-01B.1 also verified all three countries at five screen sizes.
- **Review limitations:** raster source is old and generalized; no separate reliable forest/desert/grassland class masks, current deforestation or geomorphological plains classification is claimed. No RGB thresholding or invented biome polygons. Physical terrain has no gameplay effects. Source water/shoreline mismatch and finite resolution persist at close zoom. A 390px Chromium multi-continent run used about 56–60 MB JS heap in the two observed runs without forcing garbage collection, excluding a complete image/GPU memory accounting; physical iPhone Safari/VoiceOver, real-device frame rates and live Pages remain unverified. Owner review should decide whether to accept the older reference raster or require a newer classified-data phase.
- Delivery history: MAP-01B.1/#18 and terrain PR [#19](https://github.com/alexeypetrichenko-a11y/heartland/pull/19) were subsequently merged by the owner. The preceding checks describe their original branch validation. MAP-01C, MIL-01, UI-01B.3, UI-01C, T09, terrain bonuses, geographical military positioning and multiplayer remain deferred.

- Resolved validation findings: asset-inventory checks caught GDAL auxiliary XML sidecars; these are excluded and further generation disables them. An extra 568×320 browser check caught a clipped reset rail caused by CSS cascade precedence; the corrected horizontal rail passed the repeat check, with world/close view, toggle/navigation, failure/retry and no page overflow.

## MAP-01B.3 — Initial interactive spherical Earth

Historical first implementation/validation follows. The physical-iPhone-feedback revision below supersedes its unrestricted trackball navigation, texture-baked borders and related limitations.

- Added a genuine native **WebGL 1 sphere**: 6,305 unit-sphere vertices, 12,288 outward/depth-tested/back-face-culled triangles, quaternion rotation and a geographic texture generated from the existing country/physical assets. Only the visible hemisphere is drawn. Existing 258 geographic IDs/colors, islands/multipolygon parts/holes and source boundary policy remain unchanged. Artificial date-line/pole clipping strokes are suppressed only in presentation. No dependency, new geographic asset, gameplay/ownership or simulation change.
- Unified camera supports free one-finger/mouse rotation, moving-midpoint pinch, wheel, +/−/reset, keyboard and bounded 1×–128× zoom. A **220ms camera-matched crossfade** connects to the existing SVG detail renderer, retaining geographic focus, local scale and bearing. Aspect/latitude thresholds and 18% hysteresis prevent repeated switches. Reduced motion removes the fade. Date-line views wrap/load both source sides; polar caps or rotated views crossing a pole stay spherical. Geographic/detail budget now favors the focus, fixing Fiji being displaced by distant small entities without expanding the 12-country/two-request limit.
- Terrain preference survives both directions. The globe uses overview imagery/basic water; flat rendering retains progressive tiles/chunks. The first globe needs the existing **493,812 geographic/physical bytes** before HTTP compression with Terrain on; normal scenario play requests none. No high-resolution world preload or persistent cache. Atlas code remains lazy (about **34 KB / 13 KB gzip**), main app about 278 KB. One 2K RGBA texture (8 MiB before mipmaps), about 200 KB mesh, capped 2×/two-million-pixel drawing buffer and no continuous idle rendering limit work. Real-device memory/frame rates remain unverified.
- Missing/failed WebGL or context loss falls back to the fitted/functioning flat atlas; explored focus is retained where flat bounds allow. Shader/texture errors cannot break the game. Resources/listeners/pending frames are released; hidden 3D views stop drawing. No backend, renderer framework, PWA, MAP-01B.4 default home, MAP-01B.5 persistent caching or MAP-01C selection.
- `npm test`: **112 passed**, including all previous 96 simulation/data/camera/overlay tests. New tests cover sphere proportions, 3D winding/UV seams, quaternion rotation and hemisphere picking, globe/flat pointer and pinch anchors, focus/scale/bearing agreement, hysteresis/thresholds, polar viewport safeguards, date-line copies, zoom/GPU budgets, fallback and real date-line/polar outlines. Country-detail focus ordering is covered. `npm run build` and `git diff --check`: passed.
- Production Chromium checks at **320×568, 390×844, 844×390, 568×320, 1024×768 and 1440×900**, device scale 2, passed: global sphere/indexed 3D draw/depth/culling, idle drawing, mouse/wheel/keyboard, intermediate fade frames, repeated round trips, focus/scale and terrain retention, 44px controls, fixed nav/scenario/turns and no overflow/runtime errors. At 390px, real browser two-touch pinch/one-finger drag, France zoom, Fiji date-line globe/flat/pan and both-side terrain, north-pole 128×/south-pole views and portrait/landscape resizing passed. Seven actual GPU center-pixel country probes match France, Germany, USA, Russia, China, Brazil and Australia. Deliberately absent WebGL, forced context loss with focus recovery, injected GPU texture-allocation failure and reduced-motion checks passed. Reproducible optional browser script: `scripts/geography/check_globe.cjs` (uses an external Playwright installation).
- Repeated existing gameplay for all three countries at **390×844 and 1440×900**: economy/policy, diplomacy/AI, combat/capture/movement, division overlay, staged/discarded drafts, turns, title/reload and insufficient-funds rollback/recovery passed. No geographic startup requests, `src/game` changes, independent economy-engine changes, dependency or deployment changes. All geographic/physical asset hashes and scenario fixtures remain covered and unchanged.
- Resolved validation findings: restored the isolated ocean backdrop so flat and globe terrain composition agree; focused detail priority fixes the Pacific/Fiji budget case. Browser checks account for native high-DPI wheel coordinates and wait for committed zoom limits before another click. Final checks pass. Source/approach, test evidence and review captures are in [docs/geography/GLOBE.md](docs/geography/GLOBE.md).
- **Known compromises:** orthographic spherical rendering; camera-matched dissolve rather than full projection morph, with peripheral shape changes; retained bearing rather than a north-up reset; 2K overview texture and overview-level polar detail. Old terrain/shoreline/biome/source-defect limits remain. Physical iPhone/Safari/VoiceOver and mobile GPU performance are unverified. WebKit launch was attempted but its executable is absent. Chromium uses software WebGL in this environment; it is not a hardware performance guarantee. Live Pages is unverified. The new PR must not be merged without owner approval.

## MAP-01B.3 — Physical iPhone feedback revision

- The owner observed a blurry-to-sharp border jump and accumulated globe roll on a physical iPhone. Replaced orientation state with **longitude/latitude focus**. Horizontal dragging follows parallels, vertical dragging follows meridians, and rendering derives a fresh north-up orientation each frame. Longitude wraps continuously; focus latitude stops at ±89.9° to prevent inversion while retaining visible poles. Globe, flat map, fallback, wheel/pinch, keyboard and reset share this camera. Extreme polar/limb pinch anchors use the nearest attainable position rather than introduce roll.
- Removed thick country strokes from the globe texture. Existing outlines now form a lightweight static **3D vector line buffer**, with far-hemisphere clipping. The native one-framebuffer-pixel line matches the flat SVG's non-scaling CSS width, color and smooth zoom-dependent opacity. 110m/50m border-source changes fade over **280ms**. No new geographic asset, texture-size increase or dependency.
- Globe and first flat view share the available overview geometry. Country-detail loading starts after the projection fade, at 1.15× the latitude/aspect-adjusted handoff threshold, with a smooth contribution reaching full at 1.8×. Completed bounded detail batches fade in over 280ms, retaining available geometry during loading; opaque political stages avoid a color-darkening pulse. Physical terrain is drawn once above political fills. No persistent cache work.
- Border buffers: **258,504 bytes / 10,771 segments** at 110m; **2,351,544 / 97,981** at 50m. Buffers are built on source changes, not camera gestures; previous/current source geometry is transient. Hidden flat stages are not prepared during globe rotation. Idle and hidden globe drawing remain stopped. Lazy atlas bundle is about **38.3 KB / 14.2 KB gzip**; the main application remains about 278 KB.
- `npm test`: **119 passed**, including existing simulation, overlay and geographic integrity tests. Added/revised checks cover 20,000 drags across portrait/landscape aspect ratios, independent axes, continuous date-line navigation, polar bounds, Europe-to-Japan navigation, 2,400 focus-preserving zoom operations, stable north-up projection handoffs, equal border screen thickness/opacity, gradual detail and real-source vector registration/memory budgets. `npm run build` and `git diff --check`: passed.
- Production Chromium at **320×568, 390×844, 844×390, 568×320, 1024×768 and 1440×900** passed. The 390px stress check performs **2,000 DOM drag sequences** using a captured native pointer and probes the actual GPU rotation matrix after settled frames. It also checks Europe/Asia without roll or latitude drift, matched globe/SVG stroke width, sub-0.1-CSS-pixel handoff focus change, delayed detail and intermediate source-fade frames. Existing touch/pinch, source/color/terrain, date-line/polar, zoom/reset/keyboard, fallback/context-loss/allocation/reduced-motion and no-overflow checks pass. Updated before/after/detail, Asia and portrait/landscape captures are linked in `docs/geography/GLOBE.md`.
- Gameplay regression passed for all three countries at **390×844 and 1440×900**, including region/division overlays, economy/policy, diplomacy/AI, movement/combat/capture, drafts, turn progression, title/reload and insufficient-funds recovery. No `src/game`, independent economy-engine, division-overlay implementation, dataset, package/dependency, design-reference or production deployment changes. Work remains on PR #21; no merge.
- **Remaining limits:** cloud Chromium/software-WebGL checks do not establish physical Safari performance. This revision needs a fresh device retest. The 2K color/terrain texture and overview polar source can remain soft; vector borders remain independently thin, with possible driver/SVG antialiasing differences. Projection-periphery and source-LOD shapes can differ; this is a crossfade, not a full morph. Near-polar longitude navigation changes the viewed meridian, and unreachable pinch anchors can slip within geographic constraints. Existing old terrain/geopolitical/source limitations remain. No new mechanics or deferred map phases implemented.

## MAP-01B.4 — Globe-first opening (2026-11-16)

- On fresh entry or refresh, App opens the existing north-up interactive Earth directly. There is no title-button, World-button, scenario or country-selection prerequisite and no fictional-map flash. Loading/error states cover pending or unavailable assets. Atlas and game UI remain lazy; one atlas renderer lives at the application root.
- **Fictional game** is an always-accessible secondary header option. No game state is created before that explicit action; country choice remains empty and **Start local scenario** requires a choice. **Return to globe / Resume game** keep the game component mounted and retain game week/budget, pending policy/military/diplomacy drafts, unfinished forms, selected region/map/division layer, atlas focus/zoom and Terrain preference. Game rules/callbacks are unchanged.
- Document restoration and standalone/Home Screen visibility resume return to exploration while retaining current game/camera state. Normal browser-tab visibility changes keep the current view. Cold/refresh entry starts at the global sphere; reloading resets the in-memory fictional game as before. No save-game or PWA system was added.
- Terrain preference is one guarded localStorage boolean. Blocked storage or quota failures do not break startup/navigation; current-tab state still works. This stores no geographic/terrain assets and does not implement MAP-01B.5. Existing 493,812-byte coarse startup budget with Terrain on is preserved; the hidden atlas stops requests/drawing during gameplay.
- Build keeps separate atlas (~38.7 KB / 14.3 KB gzip) and game UI (~38.8 KB / 11.9 KB gzip) chunks; main JS is ~239.4 KB / 74.9 KB gzip. No dependency, dataset, `src/game`, `economy-engine/`, Claude PR #20, approved design or production Pages configuration changes.
- `npm test`: **123 passed** (all previous 119 plus storage preference/failure cases). Production build and `git diff --check`: passed. New `scripts/geography/check_home.cjs` passes at **320×568, 390×844, 844×390, 568×320, 1024×768 and 1440×900**: automatic entry, explicit country setup, refresh, coarse/lazy loading, retained camera/Terrain/selection/drafts/forms/week/budget and no overflow/startup errors. Slow startup, geographic failure/retry, code failure with retained game access and denied storage pass. Standalone flag/visibility-resume and ordinary-tab behavior were tested through emulation.
- Existing globe checks passed at all six sizes, including touch/pinch, north-up 2,000-DOM-drag GPU checks, zoom/flat transitions, terrain/colors/borders, poles/date line and WebGL/reduced-motion fallbacks. Gameplay regression passed for all three countries at mobile/desktop sizes, including economy, diplomacy/AI, movement/combat/capture, turns, drafts and insufficient-funds recovery.
- [Entry architecture, screenshots and iPhone instructions](docs/geography/HOME.md). Physical Safari/Home Screen cold/warm launching and VoiceOver remain unverified; no device or WebKit executable is available here. Test the refreshed separate preview URL through Safari → Share → Add to Home Screen. All work remains in open PR #21; no merge or production deployment.

## MAP-01C — Country selection (2026-11-17)

- Select countries and territories in either atlas projection using existing Natural Earth IDs and polygons. A gold fill and border follow the selected entity, and a compact card displays its name, geographic ID, source subregion or map point, and undecided playability. The camera and selection persist during projection changes and visits to the fictional game.
- The picker uses the current projection and visible detail stage. Existing even-odd fill paths preserve islands, holes and enclaves. The six-pixel gesture threshold rejects drags, and the pointer lifecycle excludes pinches and cancellations. Touch misses search visible land within six CSS pixels. A direct hit takes precedence. Enter/Space inspects the center, and Escape or the card button clears selection.
- Selection uses a single on-demand globe mask, a selected outline and the existing SVG paths on the flat map. Startup requests the same coarse assets. Geographic labels load from the existing country catalog only after selection. The separate roster flags remain empty for all 258 entities.
- `npm test` passed **129 tests** and `npm run build` passed. Browser selection checks passed at five sizes, covering touch/mouse and keyboard, fill and outline, Monaco and Luxembourg, Lesotho, Fiji on both sides of the date line, viewport fit, zoom persistence and WebGL fallback. Opening screen and globe regressions passed at six sizes. All three fictional countries passed the gameplay workflow at mobile and desktop sizes.
- The owner merged [PR #22](https://github.com/alexeypetrichenko-a11y/heartland/pull/22). Very small entities require an available detail scale. [Architecture, limitations, screenshots and iPhone instructions](docs/geography/COUNTRY_SELECTION.md)

## MAP-01D — Administrative regions (2026-11-18)

- At close flat-map zoom, the Regions toggle shows Natural Earth Admin-1 boundaries for one country at a time. Region selection reuses the camera and tap classifier and shows a compact card with its parent and source identifiers. The country card returns on clearing the region or zooming out. Turning Regions off allows country selection at the same zoom.
- The country card now offers **Regions** from the opening globe. It centers the selected landmass before zooming, fits the view to its extent and activates the layer. A coverage list in the atlas catalog identifies countries where the button should be disabled.
- The atlas requests one country index and up to four visible geometry chunks within a 1.2 MB source-file budget. Requests wait for motion to settle and cancel when their view changes. The global globe loads zero Admin-1 files. The geographic records and IDs are independent of gameplay.
- Regional coverage follows the pinned source. Mixed administrative levels and island fragments retain their source identity. A sole whole-country placeholder or missing regional source leaves the country inspectable. [Source limits, verification and iPhone preview](docs/geography/ADMIN_REGIONS.md)
- All 136 tests and the production build passed for MAP-01D. The owner merged [PR #23](https://github.com/alexeypetrichenko-a11y/heartland/pull/23) and verified the Regions shortcut on physical iPhone Safari.

## MAP-UX — Country-adaptive Regions zoom

- The country card fits a source-derived main territory into the usable map, with space around the card and controls. It recalculates after orientation and card-size changes until the player takes over manually.
- Choosing **Regions** shows selectable Admin-1 outlines at the fitted scale on either projection. Loading starts during the camera move, and the status identifies partial coverage or unavailable geometry. [Behavior, tests and iPhone preview](docs/geography/ADMIN_REGIONS.md)

## INT-02 — Fiscal policy (2026-11-21)

- Merged into main in [PR #27](https://github.com/alexeypetrichenko-a11y/heartland/pull/27).
- **Economy → Fiscal policy** offers three tax rates and four government spending shares for the player's country. Current rates come from the engine. Draft percentages accept decimal points or commas. A blank entry keeps the current rate.
- The editor shows the limits from `fiscalLimits`. It creates changed commands through `fiscalCommands` and displays refusals from `checkEconomyCommands`. **Next week** submits all drafts through the existing combined turn. Refusals retain the drafts and both states. Applied policy persists across weeks.
- **Return to globe → Resume game** retains proposals and applied rates in the current session. Reloading starts a new session. Current percentages are shown to four decimal places when needed. Proposed rates are sent at the engine's numeric precision.
- `npm test` passed 146 game tests. The economy-engine suite passed 190 tests and its 10,000-week run passed. The production build passed.
- Production Chromium checks passed at 320×568, 390×844, 568×320, 844×390 and 1440×900. They verified the seven 44px controls, draft review, an invalid fiscal turn retaining military and diplomatic drafts, corrected application, standing rates, occupation, session resumption and viewport fit. The existing INT-01 and geographic selection checks also passed. Physical Safari review is pending.

## SAVE-01 — Persistent local saves

- The globe opens first and offers **Resume game** for a discovered save. The game autosaves to one IndexedDB slot and prompts before a new scenario can replace it.
- Each versioned save contains the complete game, the engine's serialized session and staged military, diplomatic and fiscal drafts. Restore checks the week, player country, territorial control and game-ending state. A single transaction protects the previous save during interrupted or failed writes.
- The game suite passed 150 tests, the engine suite passed 190 tests and the 10,000-week stress check, and the production build passed. Chromium production tests verified refresh, browser reopen, game and draft resumption, interrupted writes, storage failures and stale-tab protection at iPhone portrait and landscape sizes.
- Merged into main in [PR #28](https://github.com/alexeypetrichenko-a11y/heartland/pull/28). [Save format, browser limits and manual iPhone checks](docs/saves/SAVE-01.md)

## WINDOWS-01 — Windows test compatibility

The Windows checks preserve the bytes of verified map and draft.3 assets and use file URLs for dynamic Node imports. The ordinary Chromium report test covers 1366×768 and 1920×1080 with keyboard resume after reload. Both fiscal rejection checks wait for the game's scheduled focus change before editing again. The separate D1 adapter discrepancy remains MIL-00R-ENGINE-B work.

## GAME-UX-01 — Weekly turn report

- An accepted **Next week** opens a report for the completed week. GDP, treasury and balance lead the report. Expand the economic indicators, applied and continuing fiscal policies, diplomacy, and military results as needed.
- Event severity comes from the economy API. Occupation and combat entries can open the current fictional region details. Weekly figure changes compare observed values.
- ECON-07's budget detail shows surplus returned to households when it occurs. Default notices use the engine's description. Saves created before ECON-07 keep their original calibration.
- The latest report is reconstructed from the saved session and its optional prior-week comparison. Original SAVE-01 saves open with the comparisons available to them. Up to four recent reports are available in the current session.
- The production build, 156 game tests, 205 engine tests, the 10,000-week engine check, and production browser checks passed. All three fictional countries completed a 52-turn simulation with an identical save-and-resume continuation.
- Physical iPhone Safari review is pending. [Test results and iPhone acceptance](docs/economy/GAME-UX-01.md)

## WORLD-05-FINAL — Licensed Europe data

- Merged in PR #37 at `a8257a70fa1640ef72aa7c2b0d99d64b1ae1fb22`. The approved immutable draft.3 provides 46 playable provinces, 61 zones, and 90 illustrative starting divisions with P-1 placement. Türkiye’s 20 divisions are a gameplay assumption. [Handoff](docs/world/WORLD-05-CODEX-HANDOFF.md)

## WORLD-04-FINAL — Licensed playable Europe

- PR #36 is merged. The owner accepted the draft.3 review build on iPhone SE (2022), iOS 26.2. The approved two physical 156-turn runs with 61 zones and 90 divisions passed all five thresholds. [Measurements and accepted baseline](docs/military/MIL-00-DESIGN.md#existing-architecture-and-accepted-baseline)
- MIL-01-DESIGN is merged in PR #38. PR #39 remains separate. MIL-00-DESIGN records the approved Model B and initial calibration. The owner approved the safeguards for MIL-00-ENGINE. [Design and calibration](docs/military/MIL-00-DESIGN.md)

## MIL-00-ENGINE and MIL-00R

- The owner accepted MIL-00-ENGINE on physical iPhone Safari and PR #41 is merged. The accepted runs passed all five simulation limits. A first calm run took 4,128 ms to initialize, and its cause remains unconfirmed. The strategic ruleset is available through an explicit new-match initializer. Existing matches and the current interface retain legacy combat entry behavior. [Engine review and reproduction](docs/military/MIL-00-ENGINE.md)
- MIL-00R will address manpower replenishment, recruitment and recovery duration, budget and logistics integration, and military sustainability. MIL-00-ENGINE records depletion and recovery eligibility without regenerating manpower.
- The owner approved hybrid combat model C for a future `strategic-land-v2` ruleset (2026-11-30):
  - offensives allowed from 25% of nominal strength;
  - collective retreat after losing 20% of committed engagement strength;
  - individual withdrawal after losing 30% of a division's own committed strength;
  - disorganised below 25%;
  - one recovery week;
  - no extra effectiveness penalties.

  The owner approved symmetric rules, informational strength bands, B1 recovery, national Hold and joint activation for new matches. The recovery design distinguishes Recruitment Hold from Refit Hold and uses E-14 model B with the provisional 0.6 recurring cost. Overrun, independent fatigue and morale remain deferred. [Final decision matrix](docs/military/MIL-00R-FINAL.md) · [Readiness and retreat](docs/military/MIL-00R-READINESS.md)

  MIL-00R-LAND implements the v2 resolver for isolated testing. The owner approved closing a suspended front at held positions. The final verification covers its report, rematch restrictions and save replay. Physical v2 acceptance is deferred to complete MIL-00R integration. The MIL-00-UX review picker uses v1. Joint new-match activation awaits recovery integration and owner acceptance. [Land implementation](docs/military/MIL-00R-LAND.md)
- The owner approved four economic refinements (2026-12-01):
  - **E-17:** replacement equipment counted in delivered physical quantities at match-start reference prices, with no substitution between goods;
  - **E-18:** a provisional 4× reservation price for replacement equipment;
  - **R-37:** AI Recruitment: Hold while trained men wait for equipment;
  - **the ECO-REVIEW-01 scope extension.**

  On 2026-12-02 the owner also approved:
  - the AI hysteresis thresholds;
  - the atomic post-settlement receipt contract, with equipment available from the following week;
  - synchronisation with main.

  The "Land 33%" procurement basket was not approved. [MIL-00R-ECONOMY-DESIGN.md](docs/military/MIL-00R-ECONOMY-DESIGN.md) specifies the approved rules and the contract between the economy engine and the recovery adapter (review-only; nothing implemented). Supporting studies on the unchanged economy engine:
  - [delivery models and national Hold](docs/military/MIL-00R-data/EQUIPMENT.md);
  - [AI recruitment](docs/military/MIL-00R-data/AI-RECRUITMENT.md);
  - [baskets and hysteresis](docs/military/MIL-00R-data/BASKET-REVIEW.md).
- **Land equipment direction (owner, 2026-12-02).**
  - **Architecture C:** aggregated economic production, with a future detailed equipment catalogue as versioned rules data.
  - **One establishment.** Every land division follows one standard combined-arms establishment (25,000 PE and seven equipment categories). Quantities await separate calibration.
  - **Deferred:** specialised division types; the detailed equipment model (MIL-ECO).
  - **Equipment taxonomy:** [MIL-00R-EQUIPMENT-TAXONOMY.md](docs/military/MIL-00R-EQUIPMENT-TAXONOMY.md).
- **Replacement basket, approved for initial implementation:** 57% land equipment (small arms 10.36%, munitions 20.73%, military vehicles 25.91%) and 43% civilian support.
  - **Verification:** a 62-run calibration study traced the earlier +7.36-point debt rise to treasury cash borrowed against undeliverable orders. Net debt is unchanged, and there is no accounting defect.
  - **Remedy:** paced replacement orders approved (factor 2, probe 200 basis points of opening backlog); integrated implementation and verification are mandatory before activation.
  - **Other checks:** R-37 holds under the 57% basket with unchanged thresholds, and the 57% basket was cross-checked in six other countries.
  - **Final review:** approved, with conditional squash merge authorization. All eight studies reported reproducible; 243 game and 218 economy tests reported passing. No production code in this design PR. [Final calibration](docs/military/MIL-00R-data/BASKET-CALIBRATION.md)
- **MIL-00R-ECONOMY implementation: review-only draft on `claude/mil00r-economy`, not merged.**
  - **What it adds:**
    - the economy engine accepts the additive `replacement-procurement` and `military-personnel-cost` effects;
    - it returns one physical delivery receipt per country (ordered, funded, refused at the reservation price, delivered and paid);
    - it pays at the clearing price;
    - it provides the read-only `getMilitaryResources`, including the week-1 annual military budget the recovery adapter needs.
  - **Not activated:**
    - `strategic-land-v2` and `mil00r-v1` stay inactive;
    - games that do not send the new effects are byte-identical to `main`.
  - **Verification** (synchronised with `main` `0355a3c`): 241 economy and 262 game tests pass. The long suite passes, including a new 10,000-week conservation test and the treasury-cash bounds for five more countries.
  - **Compatibility with Codex's merged recovery adapter (ENGINE-A),** checked with real receipts:
    - compatible in every scenario without a personnel cost;
    - one adapter check refuses ordinary weeks that carry the 0.6 personnel cost, because goods are paid at clearing prices (D1);
    - the harness's `--patch-d1` preview of the adapter fix lets every scenario settle, with every weekly treasury and ledger check holding.
  - **Accepted resolutions (2026-12-03):**
    - D1: Codex corrects the adapter in its next assignment; the economy keeps clearing-price accounting;
    - D2, D3, D5: ENGINE-B maps the settled week, the deflator ratio and bond-market access;
    - D4: `annualMilitaryBudget` stays in the view;
    - D6: Codex improves ledger precision before activation;
    - D7: no receipt in personnel-cost-only weeks;
    - the contract stays at version 1.0.0; backward compatibility is verified.
  - **Final verification:**
    - the treasury and funding invariants hold when the personnel cost is paid above plan;
    - replacement deliveries are counted once: the ledger credits receipts only, and `armsStock` is a statistic nothing reads.
  - **Paced orders:**
    - a diagnostic fixture confirms that they remove the debt spikes (largest weekly gross-debt rise 0.42 points of GDP against 8.97) and the central-bank lending;
    - known limitation: they leave extra treasury cash in short bursts, up to 0.85 points of GDP across six countries. All six revised diagnostic acceptance bounds were approved on 2026-12-04; the cash rule itself falls under the separate ECO-REVIEW-01 study.
  - **Final decision (2026-12-04):** PR #52 approved for squash merge; ENGINE-B (Codex) authorized, including D1 and D6, the game bridge and joint saves. UI, activation and physical iPhone acceptance remain separate gates.

  [Implementation report](docs/military/MIL-00R-ECONOMY.md)

## GEO-01 — Unified geography

- Europe uses one interactive atlas across exploration, country selection and the campaign map. Geography review runs use a dedicated no-save build. [GEO-01 review](docs/world/GEO-01.md)

- GEO-01-FINAL incorporates the first physical iPhone review and revises geographic gestures, the campaign layout and shared formation selection. The owner approved the map-first layout. The opening globe, Europe setup and campaign now share five persistent geographic controls. Physical Safari verified the persistent buttons, north-up navigation, minimum-zoom gesture isolation and map size. The owner rejected the other eight checks at `8d6b725`. At b1207e0 the owner confirmed Regions and Home but reported missing campaign navigation and flags. At `811d71c` the owner passed all five navigation/flag observations and failed pan/zoom smoothness on iPhone SE 2022 Safari. [Requirements matrix](docs/world/GEO-01-TRACEABILITY.md) · [Earlier review evidence](docs/world/GEO-01.md)

- At `c27e3cd` the owner passed all eight Stage B checks on the iPhone SE 2022 with iOS 26.2 Safari. The 3D globe was smooth. Detailed 2D navigation still jumped in that Stage B session. [2D performance investigation](docs/world/GEO-01-2D-PERFORMANCE.md) [Physical 2D retest](docs/world/GEO-01-STABILITY.md#physical-2d-retest)

- At `b4f8e52e36501786e21b6c5b803fcb42a43248b8`, all six final 2D fluidity checks passed on iPhone SE 2022, iOS 26.2 Safari. The owner explicitly accepted occasional jumps during rapid intercontinental navigation and abrupt direction changes. Physical frame timings were not measured. PR #43 was squash-merged at `06236045286b53718bad182a4f32742f3e32394d`. [Final physical acceptance](docs/world/GEO-01-TRACEABILITY.md#physical-review-history)

## MIL-00-UX — Collective military orders

- The owner passed all 13 MIL-00-UX checks on iPhone SE 2022, iOS 26.2 Safari. At `4c4fb59`, Prepare disengagement and Pending orders both contained only division 12. It withdrew with 22,090 PE. Divisions 13 and 14 continued with 42,855 PE combined. PR #47 was squash-merged at `8a53f7638ed06920ad996ff0e885774ce5cb0792`. General simplification remains in UX-FINAL #48. [Acceptance report](docs/military/MIL-00-UX.md#physical-acceptance-and-individual-disengagement)

- The isolated draft.3 review exposes the five collective commands, shared numbered formations, continuing engagements, authorized reports and a tab-memory SAVE-01 checkpoint. [Owner checklist and verification](docs/military/MIL-00-UX.md)

## MIL-00R-ENGINE-A — game-side recovery adapter

PRs #49 and #50 are merged. On the review branch, isolated strategic-land-v2 fixtures can recruit, graduate and refit formations using a finite manpower pool, a physical equipment ledger and simulated weekly receipts. The ordinary match picker and economic bridge retain their existing behavior. ENGINE-B is authorized following the PR #52 economy merge. [Implementation and verification](docs/military/MIL-00R-ENGINE-A.md)

## MIL-00R-ENGINE-B — Integrated recovery and economy

Based on the merged PR #52 economy, the local draft.3 review now exercises strategic-land-v2 and mil00r-v1 together through the atomic weekly bridge. Real deliveries fund the physical ledger. Paired checkpoints include military and financial history. The six-country treasury diagnostic passed all approved limits. Physical iPhone measurements and player-facing activation remain pending. [Implementation, measurements and local review](docs/military/MIL-00R-ENGINE-B.md)

The final qualification branch incorporates WINDOWS-01 (#56). Experimental V3 saves now reconcile national reports with the economic ledger and weekly history. The standalone engine has a lockfile for `npm ci`. The Node benchmark retains every case and returns a failing exit code for missed limits. Review the exact commit and remote qualification runs in #53 before acceptance.
