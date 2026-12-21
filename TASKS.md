# Heartland — Codex Backlog and Execution Plan

## Active roadmap for 2.0

Use the [J0–J6 delivery and acceptance table](docs/vision/ROADMAP-2.0.md). The [J0.2 contracts](docs/vision/J0-CONTRATS-J1.md) include the approved J1 gameplay decisions. The owner closed [J0.2 #59](https://github.com/alexeypetrichenko-a11y/heartland/issues/59) after merging #69 on main at `d052095e43e9ad0c401ceefc07500deb990aa027` and explicitly authorized **J1-A only** on 16 December 2026. This decision supersedes the pending status in the [J0 record](docs/vision/J0-CLOTURE.md). Follow [J1 #60](https://github.com/alexeypetrichenko-a11y/heartland/issues/60), the [seven lots](docs/vision/J1-PLAN.md) and [determinism cases](docs/vision/J1-DETERMINISME.md). The [UI/UX and 3D prototype](docs/vision/UI-UX-2.0-3D.md) proceeds separately. Infrastructure and the disabled mission queue do not control product approval. Earlier priorities below describe the legacy project.

### J1-D2 · Draft review for S3 and S4

[PR #76](https://github.com/alexeypetrichenko-a11y/heartland/pull/76) merged at `c6bd10f48c131bbbdb74707e74264e99a86ef6b7`, the base for `task/j1-d2-resume-compatibility`. The owner confirmed a favorable independent review of both criteria and cleared the generation reuse finding for the single-owner fixture. Keep [#60](https://github.com/alexeypetrichenko-a11y/heartland/issues/60) open.

- Preserve the six qualified files. Match the native baseline of 549 passing tests on both copies, including all 448 prior cases. Check for failures, skips and cancellations.
- **S3.** Compare [recovery](src/game/d2Resume.test.ts) and [disk restarts](src/game/d2Disk.test.ts) at all five speeds. Match 75 references, 750 in-memory comparisons, 60 forced exits, 115 child processes and 825 daily comparisons on disk. Check [generation rejection](src/game/d2Generation.test.ts) after a second interruption without a new checkpoint. Preserve the journal, pending facts, receipts and clock fraction.
- **S4.** Check [six valid reads and eleven rejections](src/game/d2Compatibility.test.ts), including seven original hashes before and after each trial. Preserve the readers and existing invariants.
- Verify the exact tested SHA in each [Windows log](docs/windows-validation.md). Check game, economy, adapter and browser results. Record the evidence on #60, keep the PR in draft and stop for the owner’s decision. Diagnose any failure before editing the qualified files.

### J1-D3 · Open, awaiting authorization

[Criterion S5](docs/vision/J1-DETERMINISME.md#d-et-e--sauvegardes-votes-et-interruptions) remains open. On corruption of the latest point, identify and date the last verified state and announce the fallback. If two instances attempt to write the same generation, only one writer may confirm. The D2 process tests assume a single session owner and an intact generation record. No J1-D3, J1-E, J2 or production integration is authorized here.

### Previous J1-D1 acceptance checklist for S1 and S2

[PR #75](https://github.com/alexeypetrichenko-a11y/heartland/pull/75) merged at `7ac78c22b503e9ffc01091f2eff693ba37780200`, the base for `task/j1-d1-durable-storage`. The owner confirmed both independent D1 review items are resolved. Keep [#60](https://github.com/alexeypetrichenko-a11y/heartland/issues/60) open.

- Preserve the seven qualified files. Recheck all 448 tests, including the ten initial D1 tests, eight [catalogue regressions](src/game/d1Catalogue.test.ts) and six [disk tests](src/game/d1Disk.test.ts). No skipped or cancelled cases.
- **S1.** Restore each slot into a paused branch. Keep D10, the five automatic saves from D14 through D42 and the D43 recovery point distinct. Reject inconsistent individual points. A repeated D10 fork request must retain its receipt and any subsequent progress.
- **S2.** Verify built-in SQLite, actual writer termination and a fresh reader on Windows. At each speed check four cuts before D42 confirmation and two after it, plus one lost fork acknowledgement. Match all 35 restarts and the 220 daily observations to the native evidence.
- Retain the [four D1 Windows results](https://github.com/alexeypetrichenko-a11y/heartland/actions/runs/50659955843) on `78334349374fe2f3963d12b0d2c5d4db3b4db0c4` and the [Windows validation guide](docs/windows-validation.md).

### Previous R3-A and R3-B acceptance checklist

The owner confirmed the independent financial review cleared all R3 reservations. The R3 publication used `task/j1-c-r3-succession` from the [R2 merge](https://github.com/alexeypetrichenko-a11y/heartland/commit/1e810c06df4089d94f74401638718c91ba557427). Keep [#60](https://github.com/alexeypetrichenko-a11y/heartland/issues/60) open.

- Preserve the four qualified files exactly. Check [R3-A](src/game/r3Estate.test.ts) against [F2–F4](docs/vision/J0-REVUE-FINANCIERE.md), including the closed inventory, both monetary choices, M3 before, at and after succession, and the original receipt on retry.
- Check [R3-B](src/game/r3Settlement.test.ts) against F1 and F4. Distinguish D4 recovery (120/90 U) from Nord returning at D4 (160/50 U). Verify the D7 and D8 outcomes with and without independence. No contested territory incurs an automatic final loss.
- Compare the full admission journal, refusals, orders and estate after interruption and checkpoint replay. Only a fresh explicit request may follow a refused instruction. Preserve the 418 original tests plus six regressions, 3,600 daily comparisons and 180 reference hashes.
- Retain the [four Windows results](https://github.com/alexeypetrichenko-a11y/heartland/actions/runs/50538863110) and the 424-test baseline from #75.

### Previous R2 acceptance checklist

The owner validated R1 and merged [#73](https://github.com/alexeypetrichenko-a11y/heartland/pull/73). Review [R2](src/game/r2Settlement.ts) and its [tests](src/game/r2Settlement.test.ts) on `task/j1-c-r2-settlement` from `e595c70775f8ffc4f8dcb4c10cdb03ea445aca31`. Keep [#60](https://github.com/alexeypetrichenko-a11y/heartland/issues/60) open.

- Verify [R2](docs/vision/J1-DETERMINISME.md#b-et-c--ordres-et-règlement) against the financial example. Order 10, fund 8 and deliver 6 at 2 M each. Pay 12 M once. Track P/V cash 85/0 → 73/12 M and available units 0/10 → 0/4 with 6 in transit → 6/4. Both week counters advance from 1 to 2 on D7.
- Reject any inconsistent batch before publication. Test missing and duplicate receipts, identities, units, prices, quantities, funding, week, counterparties and amounts 0, 11 and 13 M. Check that retries return the original receipt and conflicts preserve it.
- Recheck interruptions, technical failure, five speeds and catch-up. Preserve all 341 tests and verify the four Windows logs on the exact draft head. The owner approved R2 and [#74](https://github.com/alexeypetrichenko-a11y/heartland/pull/74) merged. Retain the 353-test baseline.

### Previous R1 acceptance checklist

The owner validated J1-A and J1-B after the [#71](https://github.com/alexeypetrichenko-a11y/heartland/pull/71) review and confirmed the independent favorable financial opinion on [#72](https://github.com/alexeypetrichenko-a11y/heartland/pull/72). The R1 base is `d7be3ee111d76a437ef6d5a244f79488dfff548f`. Keep [#60](https://github.com/alexeypetrichenko-a11y/heartland/issues/60) open.

- Keep the [R1](src/game/r1Settlement.ts) baseline of 25 J1-A, 31 J1-B and 14 R1 tests, including the eight originals.
- Recheck the D7 and D14 read failures, rollback before confirmation, refusal of a movement, stale tokens and repeated acknowledgements. Compare each day's state and SHA-256 at all five speeds. A refusal must leave the unit in place and the day must still count.
- Verify the [financial example](docs/vision/J0-REVUE-FINANCIERE.md) with 37 U outside civil flows, 70 U then 140 U, 210 U cumulative and the next rate effective from D8. The 15% and denied-rate cases must yield 175 U and 140 U cumulative.

### Previous J1-B acceptance checklist

The owner merged [#70](https://github.com/alexeypetrichenko-a11y/heartland/pull/70), closed J1-A and authorized J1-B on [main at `2e61be4955bc9ae368bfa0300a0e24aa7fb1a319`](https://github.com/alexeypetrichenko-a11y/heartland/commit/2e61be4955bc9ae368bfa0300a0e24aa7fb1a319). Preserve the 25 calendar tests, including H5-a to H5-f, AST-01 and R01. The [J1 issue](https://github.com/alexeypetrichenko-a11y/heartland/issues/60) stays open.

- Review [O1–O5 and edge cases](src/game/orderAuthority.test.ts) against the current draft SHA and all four Heartland Windows results. Check the original and revised deadlines, terminal receipts, admission sequence, seat isolation and duplicate requests across reconnection.
- Verify identical daily order projections across all five speeds with the same admissions. The movement and tax orders have synthetic effects only.
- Recheck the catch-up regression from `65144cb`. With D1 due and D0 confirmed, replace the 50 M condition with a D7 date during pause. Losing visibility on D1 must yield exactly one refusal for revision 1, even after recovery on D2. Verify no D7 or D14 effect, including after an interrupted attempt, reconnection or replay. Check partial target loss and legitimate future edits separately.
- J1-B is now validated. Retain the checks above for regressions.

### Six financial review items covered by #72

Keep [Claude’s original review of #69](https://github.com/alexeypetrichenko-a11y/heartland/pull/69#issuecomment-7785381137) and the [reviewed documentation](https://github.com/alexeypetrichenko-a11y/heartland/commit/38b2232caece3377040f0cfef78a63b448579c2e) with the J0.2 evidence. The examples below remain reference checks. The R3 review covered the provincial and succession examples below.

1. Quantify the D7 independence case and distinguish opening from closing for provincial flows and tax changes.
2. Classify the G2 asset transfer outside the budget balance and distinguish consolidation changes in debt and interest.
3. Check named accounts separately even when totals coincide. Give the opening week a distinct nonzero amount.
4. Specify currency, units, price and receipt inconsistencies in R2, including identity, counterparty and week.
5. Check movement at exactly T, succession priority and the currency of the central claim of 12 in F4.
6. Disambiguate restoring a checkpoint after D4 from a change of control in Nord at the opening of D4 in R3.

## Historical backlog

**Version:** 1.0 (2026-11-07)  
**Purpose:** Turn approved `GAME_DESIGN.md` decisions into small, testable tasks.  
**Status disclaimer:** This is a *plan*, not a record of implemented features. Check the repository before claiming completion.

## Project snapshot, verified in GitHub on 2026-11-07

- Repository: `alexeypetrichenko-a11y/heartland`, default branch `main`.
- Existing: React 19, TypeScript 5.9, Vite 7, `AGENTS.md`, `README.md`, `src/app`, `src/ui`, GitHub Pages workflow and initial responsive title screen.
- `README.md` explicitly states that **game features are not yet implemented**.
- `GAME_DESIGN.md`, `TASKS.md`, `STATUS.md` were not present in root when inspected. Create them as documentation before feature changes.
- Published site configured for `https://alexeypetrichenko-a11y.github.io/heartland/`.
- Never redo scaffolding, PWA setup, remote hosting or deployment as a preliminary task.

## Working rules for Codex

1. Read `AGENTS.md`, `GAME_DESIGN.md`, `TASKS.md` and `STATUS.md` if present, then inspect relevant source files.
2. Do **one numbered task per request**; do not bundle adjacent tasks or implement future features.
3. Keep the core game engine independent from React UI and network synchronization.
4. For every task, define acceptance criteria, run `npm run build`, add focused automated tests when game rules change, and explain what is and is not working.
5. Preserve the existing GitHub Pages base path and responsive iPhone design.
6. Work remotely on a dedicated branch and stop at the PR. Follow `AGENTS.md` §7 for the team's review of the latest commit and the owner's merge decision.
7. Keep `STATUS.md` grounded in facts and mark the current task's checkboxes only after verified completion.
8. If a decision depends on a rule still marked unresolved in `GAME_DESIGN.md`, ask the owner or propose the *smallest explicitly temporary demo assumption*, clearly labeled and reversible; do not silently adopt it as design.

## Milestone 0 — Document baseline, no gameplay coding

### T00 — Commit the agreed design documents and create status snapshot

**Scope:** Add `GAME_DESIGN.md`, `TASKS.md` and `STATUS.md` to repo root; preserve existing `AGENTS.md`. The supplied files are the proposed source for the first two; create an honest `STATUS.md` identifying implemented scaffold and pending functionality.

**Acceptance:** All three files are visible in repository; `STATUS.md` says game logic is not yet present unless source proves otherwise; no gameplay/UI or deployment changes; code still builds.

## Milestone 1 — The earliest useful playable solo loop

### T01 — Inspect existing UI and add an accessible game-view placeholder

- [x] Completed and verified: title/prototype navigation, placeholder HUD and build.

**Scope:** Preserve title screen. Add a clearly labeled local prototype/play view with a basic game HUD container (country/week/orders/status). No real game logic or map library yet.

**Acceptance:** Title and prototype screen can be reached on iPhone and desktop; nothing falsely presented as a working game; build passes.

### T02 — Define small typed game-state data and a fictional test world

- [x] Completed and verified: pure TypeScript models, fixed three-country/six-region fixture, consistency and JSON serialization tests, and production build.

**Scope:** Pure TypeScript data models for countries, regions, numeric economy, relations, divisions, game week, player selection, AI ownership and seed. Create **three fictional countries** and a handful of named fictional regions with explicit adjacency; do not import real global borders.

**Acceptance:** Initial state is valid, testable and serializable; no React imports in game models; explicit data are stable across reloads; tests for consistency.

### T03 — Render tappable region map using existing stack

- [x] Completed and locally verified: six-region SVG using the T02 fixture, country colors, touch/mouse selection, region/owner/neighbor details, keyboard activation, responsive production-preview checks and build. Merged into `main` in PR #7.

**Scope:** Show a **small, simple illustrative map** (SVG or similarly low-complexity approach) tied to game-state regions, with country colors, region selection and details. Avoid new mapping libraries unless approved.

**Acceptance:** Region selection works with touch, visible owner/details update, map fits small iPhone viewport and desktop, keyboard accessibility if practical; build passes.

### T04 — Choose a player country and display dashboard

- [x] Completed and locally verified: one player country, two AI-control labels, national regions/economy/division overview using T02 data, preserved T03 map, focused tests, responsive Chromium checks and production build. Merged into `main` in PR #8.

**Scope:** Select one of the available fictional countries. Show state overview and selected-country regions; other countries are designated AI-controlled. No online lobby.

**Acceptance:** A player can start a local scenario, select a unique country and see relevant stats. No misleading claim of multiplayer.

### T05 — Implement pure weekly turn resolution and standing orders

- [x] Completed and locally verified: pure deterministic one-week engine, validated set/cancel commands, persistent inert standing orders, Next week button, progression/validation/persistence/replay tests, responsive Chromium checks and production build. Merged into `main` in PR #9.

**Scope:** One-week increment via a deterministic `advanceTurn` engine, standing order persistence, action validation and explicit separation of commands from simulation. Use one seeded random source or none initially. No automatic real-time timer yet.

**Acceptance:** Multiple weeks can be advanced; unchanged orders persist; invalid orders rejected; unit tests for replay and turn increments; no UI-specific simulation logic.

### T06 — Add minimal economy and treasury feedback

- [x] Superseded by INT-01 (decision A1): the economic engine replaces this treasury and policy. See [docs/economy/INT-01.md](docs/economy/INT-01.md).
- [x] Completed and locally verified: deterministic weekly budgets for all three fictional countries, one persistent tax policy with a measurable income effect, dashboard feedback, explicit atomic insufficient-funds rejection and recovery, focused economic/persistence/replay tests, responsive Chromium checks and production build. Provisional parameters/formulas are documented in `STATUS.md`. Merged into `main` in PR #10.

**Scope:** For the fictional test world only, track small illustrative resource/income/expense/budget variables and one government policy/order that affects them weekly. No full market, debt or industry simulation yet.

**Acceptance:** A visible policy choice changes next week's measurable numbers; no negative resources without explicit handling; calculations covered by tests; parameters marked as prototype-only.

### T07 — Add a minimal land-division order and outcome

- [x] Completed and locally verified: player-owned division selection and staged move/defend/attack orders, ownership/availability/adjacency validation with atomic rejection, deterministic weekly casualties and territorial capture, persistent attacks, active orders/results in the dashboard, existing map ownership updates, preserved economy/policies, 14 focused military tests and mobile/desktop Chromium checks. Provisional combat rules are documented in `STATUS.md`; production build passes. Merged into `main` in PR #11.

**Scope:** Add land divisions to fictional regions and one or two actions (move, defend, attack) with a small deterministic resolution model. Don't implement air, naval, manpower training, technology or full supply chains yet.

**Acceptance:** Player can move or fight across adjacent valid regions; ownership/strength changes according to a documented provisional model; cannot attack nonadjacent region; tests for casualties/ownership where appropriate.

### T08 — Add basic diplomacy and proactive AI decisions

- [x] Completed and locally verified: public goodwill/condemnation declarations, private bilateral cooperation offers and replies, shared relationship indicators and visible consequences, one deterministic rule-based diplomatic decision per AI country per week, player-action reactions, preserved economy/combat/map and existing responsive layout, 18 focused diplomacy/AI tests, mobile/desktop Chromium checks and production build. All parameters and limitations are documented in `STATUS.md`. Merged into `main` in PR #12.

**Scope:** Add simple public declaration or bilateral offer, a relationship indicator and **one meaningful autonomous AI action per turn based on basic national priorities**. Keep private/public distinction in the model even if the UI is minimal. Do not invent a comprehensive treaty framework.

**Acceptance:** Non-player country does not remain inert; AI decision is deterministic for a given state/seed; visible reaction to player choices; no cloud APIs required; tests for AI action and bilateral visibility.

## Interface redesign milestone — Mobile-first interface (before T09)

This is a separate UI milestone. UI-01A, UI-01A.2, UI-01B.1 and UI-01B.2 are merged. The atlas through MAP-01C is merged in PRs #17–#19, #21 and #22. The current assignment covers MAP-01D administrative region inspection. Other interface and simulation work awaits separate approval.

### UI-01A — Compact map-first navigation

- [x] Implemented and locally verified on `task/ui-01a-map-first` in PR #13: compact top bar, primary map, five section views, mobile bottom navigation, responsive desktop layout, preserved gameplay controls/drafts, touch/keyboard checks, 57 passing existing tests and production build. Merged into `main` in PR #13. See `STATUS.md` for validation and limitations.

**Scope:** Replace the stacked prototype dashboard with a compact country/week/treasury top bar, a primary interactive map and five navigation sections in this exact order: **World, Politics, Economy, Diplomacy, Military**. World contains the existing map; Politics is a placeholder for future domestic stability and regime management, without political mechanics. Use bottom navigation on phone-sized screens and a responsive desktop layout. Keep Next week available in every section, preserve the existing controls, country selection and title screen, and retain drafts and map selection across section navigation. Maintain touch and keyboard access and iPhone safe-area spacing without adding dependencies.

**Visual reference:** The owner-selected `design/Heartland-interface.html`, now committed to the repository. Read the actual HTML before further interface work. Its navy palette is background `#0E1620`, surface `#16222F`, secondary surface `#1D2D3E`, borders `#2A3B4E`, primary text `#EAE6DA`, muted text `#A9B8C7`, accent `#E3B15C`.

**Acceptance:** Only the selected section is displayed; the existing gameplay workflows work at mobile and desktop sizes, with no horizontal overflow or inaccessible controls. Run `npm test` and `npm run build`; record browser checks and device limitations in `STATUS.md`. Do not implement UI-01B, UI-01C or T09, change approved gameplay rules or merge without owner approval.

### UI-01A.2 — Compact interface based on the approved Claude mockup

- [x] Implemented and locally verified on `task/ui-01a-2-compact`: actual mockup inspected, viewport-fitted header/map/overviews/icon tabs, internally scrolling secondary panels, preserved gameplay and drafts, 57 passing existing tests, production build and all requested Chromium sizes. Merged into `main` in PR #14. See `STATUS.md` for evidence and compact-screen limits.

**Scope:** Adapt the actual `design/Heartland-interface.html` layout and density to the existing React game. Keep header and five icon tabs fixed within the dynamic viewport, with a central map/compact region sheet and concise economy, diplomacy and military overviews. Open tax settings, orders, offers, declarations, results and explanations in secondary panels with internal scrolling. Retain country/title navigation, drafts across sections, keyboard/touch access, safe areas and the permanently accessible Next week action. Use real T01–T08 state only; Politics remains a placeholder. No simulation, dependency, UI-01B/UI-01C or T09 work.

**Acceptance:** At normal text size, initial World, Economy, Diplomacy and Military show essential information without page scrolling at 320×568, 390×844, 844×390, 1024×768 and 1440×900 whenever practical. Verify internal scrolling/focus, resizing, policies, attacks/capture, offers, draft retention and weekly progression. Run `npm test` and `npm run build`; record limitations in `STATUS.md`. Dedicated branch `task/ui-01a-2-compact` and PR targeting `main`; do not merge without owner approval.

### UI-01B — Map interaction, delivered in separate phases

#### UI-01B.1 — Interactive map zoom and pan

- [x] Implemented and locally verified on `task/ui-01b1-map-zoom-pan`: pinch zoom, one-finger/mouse pan, mouse wheel zoom, in-frame +/−/reset controls, keyboard navigation, bounded 100–400% zoom, preserved selection and compact World layout. `npm test`: 63 passed (57 existing and 6 camera tests); production build passed. Merged into `main` in PR #15. Browser evidence and device limitations are in `STATUS.md`.

**Scope:** Improve the existing six-region fictional map without changing geography, country ownership colors, the approved compact interface or gameplay. Zoom follows the pointer or moving pinch midpoint; panning stops at the world edges and centers axes that fit. Use a small drag threshold and suppress gesture-generated clicks. Keep the selected-region summary, header and bottom navigation accessible without document scrolling. Provide touch, mouse and keyboard access without new dependencies.

**Architecture:** A presentation-only camera transforms fixed SVG world coordinates together. Future cities, divisions, fortifications, roads, railways, ports and airports can use the same coordinates and camera. No overlay system or new geographical game-state fields are implemented here.

**Acceptance:** Run `npm test` and `npm run build`. Verify portrait, landscape, desktop and keyboard interaction, pointer/pinch anchoring, one-to-two-finger transitions, pan/zoom limits, reset, tap/click selection and no accidental selection during gestures. Check economy, military, diplomacy and weekly progression. Preserve `src/game`, approved rules, dependencies and deployment configuration. Physical iPhone/Safari verification remains an owner playtest item.

#### UI-01B.2 — Horizontal overlay toolbar and Divisions layer

- [x] Implemented and locally verified on `task/ui-01b2-map-overlays`: horizontal icon/label toolbar, independent layer flags, real division region markers under the shared camera, isolated marker input and a separate visibility adapter. `npm test`: 71 passed; production build passed. Merged into `main` in PR #16. See `STATUS.md` for browser verification and limitations.

**Scope:** Place a compact navy/gold toolbar directly below the World map, before the region sheet on phones. Prepare **Divisions, Cities, Bunkers / fortifications, Roads, Railways, Ports and Airports** with separate on/off flags. All start off. Only Divisions is available after country selection; the other six controls are visibly disabled because they have no corresponding data/rendering. Independent flags support simultaneous future layers, without making unavailable controls appear functional.

**Divisions:** Show existing living divisions at stable illustrative anchors inside their current region polygons. Anchors share zoom/pan; symbols and hit targets retain readable screen sizes. Markers update from existing turn results/state, without modifying the simulation. Gold solid symbols identify the player's units; outlined symbols identify reported opponents. Tap or Enter/Space inspects the unit and its correct region. Marker drags are ignored. The interface labels these as illustrative region markers, not real geographical military positions.

**Prototype visibility choice:** A UI-only selector shows the player's living divisions and surviving opposing defenders explicitly named in the latest existing player combat report, only while still in the reported region. Other units are not disclosed; replaced reports do not create permanent sightings. Show name, owner and region; show personnel only for the player's own units, never opponents' headcounts/orders. This reuses information already exposed by Military results and adds no detection, fog-of-war, geographical positioning or intelligence mechanics. This conservative display choice is documented for owner review.

**Acceptance:** Run `npm test` and `npm run build`. Check layer toggling, disabled controls, marker visibility/redaction, positions after movement/combat/capture, zoom/pan and region selection with Divisions on/off, marker input isolation, keyboard access, at least 44px targets, iPhone toolbar swiping, gameplay workflows and no document overflow. Keep portrait map height and persistent navigation. Use internal scrolling when short screens/enlarged text require it. Preserve `src/game`, approved rules, dependencies and deployment settings. No UI-01B.3, UI-01C or T09 work.

**Deferred within the layer categories:** Cities, fortifications, roads, railways, ports and airports need separately authorized data and renderers before their controls can be enabled. No objects are invented for them.

#### UI-01B.3 — Unit interaction and geographical positioning (deferred)

- [ ] Not implemented or authorized by UI-01B.1. Future military units must have meaningful positions inside regions; proximity to borders will eventually affect movement and engagement time. Unit positioning, draggable units, movement/engagement timing and all related military rules require a separate assignment and approved mechanics. The current region-based military model and calculations remain unchanged.

### UI-01C — Interface redesign, third phase

- [ ] Deferred. Detailed scope and acceptance criteria require a separate owner assignment. No implementation is included in UI-01A.

### HOME-01 — Minimal cinematic main menu

The owner approved a dedicated home screen. Physical GEO-01 acceptance is complete. HOME-01 remains deferred. Keep HOME-01 in its own review-only draft PR. [GEO-01 stability review](https://github.com/alexeypetrichenko-a11y/heartland/pull/43)

- [ ] Open on a fullscreen composition containing only the **HEARTLAND** title, a cinematic geopolitical background, **Start game** and **Resume game**. Follow the owner's visual reference with dark cartographic imagery and restrained gold accents. Keep the background lightweight for iPhone Safari.
- [ ] **Start game** opens the existing interactive 3D globe for country selection and campaign configuration. Keep the same geographic interface as the match starts. The globe, geographic toolbar, campaign controls, navigation and technical identifiers belong on the subsequent screens.
- [ ] **Resume game** restores a compatible saved match. Keep it disabled for an empty or incompatible save and throughout isolated reviews with persistent saves disabled. Preserve the existing confirmation before replacing a saved match, including the ability to cancel and resume it.
- [ ] Verify both buttons are visible and reachable on desktop and on iPhone Safari in portrait and landscape. Exercise compatible legacy and strategic saves, an incompatible save, an empty slot and the storage-disabled review. Recheck the physically accepted GEO-01 flow from country selection into play.

## Geographic foundation milestone — Data before rendering

This assignment prepares a separate geographic reference. It does not replace the fictional scenario or authorize political/gameplay ownership decisions. Full source, coverage, processing and size documentation: [docs/geography/README.md](docs/geography/README.md).

### MAP-01A — Real-world geographic data foundation

- [x] Merged in PR #17: verified and checksum-pinned Natural Earth 5.1.1 layers; 258 Admin-0 entities and 4,596 Admin-1 source features; compact overviews plus country/regional assets; independent WGS84 types and lazy loading; source/quality documentation; 82 passing tests and production build. PR targets `main`; do not merge without owner approval.

**Scope:** Use 110m and 50m Admin-0 overviews, 10m country/territory detail and 10m Admin-1 detail. Preserve source multipolygons, holes, islands, overseas grouping, identifiers, parent references and political classification/notes. Use geographic identity separately from gameplay. No extra shape simplification; document numeric precision and inherited defects. Keep high-resolution assets out of initial loading; provide country indexes and bounded regional chunks.

**Acceptance:** Verify source URLs/version/license/coverage before importing. Test identifiers, exact country/region references, polygon/multipolygon structure, coordinates, continents, representative France/Germany/USA/Russia/China/Brazil/Australia, asset hashes/budgets/lazy requests and preservation of the existing fictional scenario. Run `npm test` and `npm run build`. Document actual administrative coverage, missing/unnamed/unclassified records, disputed/dependent territories and source geometry limitations. Preserve all `src/game`, current map/UI/zoom/pan, deployment settings and dependencies.

### MAP-01B — World political and physical rendering

The owner authorized a two-PR split to protect mobile performance, geographic accuracy and the playable scenario.

#### MAP-01B.1 — World renderer and country colors

- [x] Implemented on `task/map-01b1-world-renderer`: read-only world atlas, all-continent WGS84 view, independent 1×–128× touch/mouse/keyboard camera, 258 stable unique country/entity colors with 344 checked neighbor pairs, clear national outlines, progressive country detail and bounded loading. Scenario menu opens the atlas; returning preserves the existing fictional map and all game workflows. 89 tests and production build pass; responsive browser/gameplay checks are documented in [docs/geography/RENDERING.md](docs/geography/RENDERING.md). Merged by the owner in PR [#18](https://github.com/alexeypetrichenko-a11y/heartland/pull/18).

#### MAP-01B.2 — Physical terrain layers

- [x] Implemented on `task/map-01b2-physical-terrain`, based on MAP-01B.1: real Natural Earth I relief/land-cover reference, 110m/50m/10m source rivers and lakes, progressive viewport tiles/chunks, an independent Terrain toggle, political outlines above physical imagery, 96 passing tests, production build and mobile/desktop browser checks. 218 physical assets total 16,952,158 bytes, with only 167,321 physical-data bytes needed for the first atlas world view. Source/accuracy/size/test details: [docs/geography/TERRAIN.md](docs/geography/TERRAIN.md). Merged by the owner in PR [#19](https://github.com/alexeypetrichenko-a11y/heartland/pull/19).

**Explicit limitations for owner review:** The available pinned publisher raster is an older 2009/2012 snapshot, not current land cover. Broad mountain/wooded/arid patterns are shown; separate classified forest/desert/grassland boundaries and geomorphological plains are not reliably represented or invented. ESA WorldCover and GEBCO were investigated but not imported. One geometry-less river record and two invalid lake polygons are documented. Source-scale alignment and old-device/Safari performance need review. No simulation, terrain bonuses, military commands or fictional-scenario replacement.

#### MAP-01B.3 — Interactive spherical Earth and flat-map handoff

- [x] Implemented on `task/map-01b3-spherical-earth`, revised after physical iPhone feedback: native WebGL sphere, **north-up geographic navigation** with unrestricted longitude wrapping and ±89.9° latitude limits, pinch/wheel/buttons/keyboard, shared geographic focus/local scale and a 220ms flat-map crossfade with hysteresis. **Separate vector borders** match globe/flat screen thickness; 280ms source fades and post-handoff country-detail staging reduce the sharpness jump. Date-line and polar safeguards, Terrain preference and functional WebGL fallback remain. No new dependency or geographic assets. **119 tests**, production build, six-size Chromium checks, 2,000 DOM drag/GPU-orientation probes and gameplay regressions passed. The owner merged the globe in PR #21. [Rendering details](docs/geography/GLOBE.md) · [PR #21](https://github.com/alexeypetrichenko-a11y/heartland/pull/21)

**Acceptance/verification:** World dezoom displays a genuine 3D sphere, not a circular image. Verify visible hemisphere, rotation/pinch/pan/zoom, retained pointer/focus/scale through both directions, real rendered country colors, physical alignment, date-line/poles/islands/multipolygons, portrait/landscape/desktop/keyboard, 44px controls, no document overflow and preserved gameplay. Run `npm test` and `npm run build`. Keep `src/game`, division overlay, independent economy engine, dependencies and deployment settings unchanged.

**Explicit compromises:** A camera-matched dissolve replaces a full animated projection morph; peripheral features can change shape. Both projections stay north-up, using local equirectangular scale correction in the plane. Focus stops just short of each pole; extreme near-polar/limb pinch anchors can move to their nearest attainable position. Polar caps retain overview detail, and the globe's 2K fill/terrain texture can remain softer than the flat map even though vector borders match. The owner tested the initial build on an iPhone; this revision still requires a fresh physical Safari/mobile-GPU check. WebKit is unavailable in the cloud environment. No selection or new military/geographic simulation.

#### MAP-01B.4 — World map as default home

- [x] The globe opens by default. **Fictional game → country setup → Start local scenario** is the explicit route to gameplay. **Return to globe / Resume game** preserve state, and Terrain preference survives refresh where browser storage is available. The 123-test suite, production build, six-size browser checks and gameplay regressions passed. The owner merged PR #21 and confirmed successful startup on a physical iPhone. [Entry architecture and captures](docs/geography/HOME.md)

#### MAP-01B.5 — Persistent terrain cache improvements (deferred)

- [ ] Not implemented. This task uses only bounded in-memory renderer/data resources; no persistent terrain cache, IndexedDB, Cache Storage or service worker is added. Requires a separate assignment.

### MAP-01C — Interactive country selection

- [x] The globe and flat atlas support tap/click and keyboard country inspection. The gold fill and borders follow the selected Natural Earth ID through zoom and projection changes. The compact card shows the name, geographic ID, subregion and undecided playability. A separate ID-keyed flag registry is ready for the owner's future six-country roster. All 129 tests, the production build, viewport checks and gameplay regressions passed. The owner merged [PR #22](https://github.com/alexeypetrichenko-a11y/heartland/pull/22). [Implementation and screenshots](docs/geography/COUNTRY_SELECTION.md)

### MAP-01D — Interactive administrative regions

- [x] Close flat-map zoom enables a Regions toggle and progressive Natural Earth Admin-1 loading for the selected country in view or the country under the settled map center. Tap a region for a gold highlight, name, parent and geographic source codes. Clear the region to return to the parent card, or turn Regions off to select countries at the same zoom. [Implementation, source limits and verification](docs/geography/ADMIN_REGIONS.md)
- [x] The country card shows **Regions** at every zoom. The shortcut centers the selected landmass and opens the regional layer at an extent-based zoom. Countries without usable source data show a disabled control.
- [x] The owner merged [PR #23](https://github.com/alexeypetrichenko-a11y/heartland/pull/23) and confirmed the Regions shortcut on physical iPhone Safari.
- [x] The MAP-UX follow-up fits the main territory in the available viewport. Choosing **Regions** shows selectable boundaries on the globe or flat map at the fitted scale, with loading and partial coverage indicated. [Framing behavior and preview](docs/geography/ADMIN_REGIONS.md)
- [ ] Real-country game setup and the playable roster await separate approval.

MIL-01, UI-01B.3, UI-01C, T09, multiplayer, real military positions, movement/engagement timing and transport-route mechanics remain outside this assignment.

## Milestone 1 (continued) — Complete the solo loop

### T09 — Playable game loop, lightweight result and small-screen QA

**Scope:** Connect game HUD, map, economy, army, diplomacy and turns into a coherent local flow. Provide a simple, **explicitly provisional** match endpoint/result without pretending full 35/30/20/15 + 50/50 scoring is implemented. Make limitations prominent.

**Acceptance:** From iPhone, choose country -> issue an order -> advance multiple turns -> see economy and borders respond -> get a visible ending/result; `npm run build` passes; existing deployment still works.

### Gate G1 — Stop and playtest

Owner tests T01–T09 on real iPhone. Correct usability/game-breaking bugs **before** starting additional large systems. No assumption that all nine tasks can be delivered in one Codex prompt or one week.

### INT-01 — Connect the economic engine to the playable game

- [x] The owner merged PR #26 and validated INT-01 on a physical iPhone. Contract 1.0.0 supplies the economy and loads its week-1 save at scenario start. [Integration and validation](docs/economy/INT-01.md)

### INT-02 — Seven direct fiscal controls

- [x] Economy → Fiscal policy shows current percentages and editable proposals for the player's seven settings. The combined weekly turn applies valid proposals and clears drafts on success. A refused week retains all drafts.
- [x] Merged into main in PR #27.

**Scope:** In the Economy panel, editable drafts for income, consumption and corporate profit tax and for administration, social, military and infrastructure spending:
- limits from `fiscalLimits`;
- commands from `fiscalCommands`;
- validation with `checkEconomyCommands`;
- sent with Next week through `advanceGameWeek`.

No other economic commands and no mapping from the retired presets.

**Acceptance:** Each control takes effect the next week. Out-of-range drafts show the engine's message. Drafts survive navigation and refused weeks. Mobile layout with 44 px targets. `npm test`, `npm run build`, browser checks and owner iPhone test.

## Milestone 2 — Make the solo game strategically rich (incremental)

### SAVE-01 (T10) — Persistent local single-player save

- [x] One versioned IndexedDB slot with autosave after resolved weeks and when returning to the globe. Restore includes the authoritative economy and in-game drafts.
- [x] The globe offers Resume game and requires confirmation before starting a replacement. Unreadable saves and storage errors are reported.
- [x] Verify deterministic continuation, interrupted writes, refresh and browser reopen in automated checks.
- [x] Merged into main in PR #28. [Save format and iPhone test steps](docs/saves/SAVE-01.md)

### WINDOWS-01 — Windows test compatibility

- [x] Preserve verified asset bytes, normalize test paths and use portable ESM imports. Synchronize fiscal corrections with rejection focus in SAVE-01 and GAME-UX-01 and cover both Windows desktop sizes.
- [ ] Owner review of Windows results. Keep private review builds out of CI.

### GAME-UX-01 — Weekly turn report and decision feedback

- [x] Open a compact, dismissible report after a successfully committed week. Show authoritative indicators, applied fiscal rates, and relevant game and engine events.
- [x] Make recent reports available in the current game and rebuild the latest one on restore, including available prior figures and rates.
- [ ] Review on physical iPhone Safari. [Verification and acceptance steps](docs/economy/GAME-UX-01.md)

### Remaining milestone tasks

- **T11:** Implement national fiscal policy, debt, interest/default survival, strategic reserves (one thin layer at a time).
- **T12:** Regional economic outputs, demand/inputs and the first regional prices; later expand trade/transport capacity without replacing it with one global price.
- **T13:** Road/rail/sea transport connectivity and supply priorities, then military/civilian competition.
- **T14:** More complete standing orders, division supply/morale/organization, multiweek combat and retreat.
- **T15:** Manpower, equipment stocks, private defense procurement, production and training; then tech generations, research and modernization.
- **T16:** Internal stability, protests, strikes, rebellions and crisis-episode regime changes; independent-state creation after rebellions.
- **T17:** Peace negotiation, limited versus full defeat, annexation, direct-control dependent states and their economic consequences.
- **T18:** Expand AI economic/diplomatic/military decisions and balancing; respect treaty rules.
- **T19:** Implement end-of-match scoring: approved weights (35/30/20/15), 50/50 absolute/progress, normalization and final thresholds **only after owner approval of formula details**.

Each item above is a **feature family** to be broken into small PRs before implementation. None is preauthorized as a single giant change.

## Milestone 3 — Advanced military, diplomacy and world simulation

- **T20:** Strategic points with independent capture and local sieges; POW handling.
- **T21:** Air formations, missions, aircraft losses, fixed ground-based PVO coverage and suppression.
- **T22:** Naval task forces, submarines, ASW, convoys and partial naval blockade.
- **T23:** Carrier/land-based naval aviation, amphibious transports, staged landings and logistics.
- **T24:** Treaty notice/trust rules, public/private diplomacy refinement, aid/loans, sector sanctions and coalition participation.
- **T25:** Border visibility: infrastructure within 75 km, probabilistic concentrations/movement sightings, fog of war; never reveal exact unit composition automatically.
- **T26:** Country-level 0.3% weekly random-event trigger, eligible event consequences and seeded tests.
- **T27:** Replace the fictional test map stepwise with vetted modern-world data. **Ask for a decision about disputed territories and scope before importing.** The owner's MAP-01A assignment separately authorizes Natural Earth reference-data preparation with its source treatment documented and unchanged. That scoped authorization does not settle political/game ownership decisions, authorize scenario replacement or implement T27.

## Milestone 4 — Internet multiplayer and deployment maturity

- **T28:** Technical design spike: evaluate minimal authoritative turn-sync approach and persistence; explain operational costs and limitations, request owner's approval **before adding a service**.
- **T29:** Private match invitations, lobby, unique country choice, start readiness and 2–4 player state management.
- **T30:** Simultaneous turn submission, configurable 30/60/90/120-second or unlimited timer, early unanimous ready, single authoritative resolution.
- **T31:** Multiplayer saves/restore, unanimous pause, disconnection/reconnection and voluntary withdrawal -> AI.
- **T32:** Offline-capable installable PWA for single-player, including caching rules/version changes. Maintain online requirement for internet multiplayer.
- **T33:** Multiplayer usability, synchrony and resilience tests on mixed device types and weak connections.

## What NOT to do now

- No full global realistic map import in the first coding task.
- No rewriting the React/Vite project or GitHub Actions pipeline.
- No expensive cloud AI integration; no assumption that GitHub Pages itself is a multiplayer server.
- No broad new dependencies or comprehensive back-end before the owner approves architecture.
- No implementation of all design systems in one prompt.
- No arbitrary final victory formulas, crisis probabilities, military constants or territorial-policy decisions disguised as approved rules.

## Current delivery and remaining phases

The owner merged the atlas through MAP-01C. MAP-01D administrative region inspection is ready for owner review and iPhone validation. The playable roster, terrain caching, scenario replacement and other gameplay phases remain deferred.

### WORLD-05-FINAL — Licensed Europe data

- [x] Merge and verify immutable Europe 2023 draft.3, licence and attribution metadata, and approved illustrative starting forces. [WORLD-05 handoff](docs/world/WORLD-05-CODEX-HANDOFF.md)

### WORLD-04 — First Playable Europe

- [x] Integrate licensed draft.3, its existing land combat graph, illustrative divisions, and versioned saves in the local review build.
- [x] Accept WORLD-04-FINAL on a physical iPhone and merge PR #36. Record the two approved 156-turn benchmark runs. [Accepted baseline](docs/military/MIL-00-DESIGN.md#existing-architecture-and-accepted-baseline)

### MIL-00 — Strategic land combat

- [x] Accept individual disengagement and all 13 MIL-00-UX checks on physical iPhone. Only division 12 was staged and withdrew with 22,090 PE. Divisions 13 and 14 continued with 42,855 PE combined. [MIL-00-UX acceptance criteria](docs/military/MIL-00-DESIGN.md#mil-00-ux-acceptance-criteria-for-collective-orders)
- [x] Record owner approval of Model B and the initial calibration. [Design](docs/military/MIL-00-DESIGN.md)
- [x] Record owner approval of the MIL-00 safeguards.
- [x] Accept MIL-00-ENGINE on physical iPhone Safari and merge PR #41. [Measurements and loading anomaly](docs/military/MIL-00-ENGINE.md#benchmark-measurements)
- [x] Record physical Stage A navigation, French flags and Home at `811d71c`. At `c27e3cd` the owner passed eight Stage B checks, including numbered flags, multiple selection, Military synchronisation, Locate, Orders, Details, landscape usability and overall interface ergonomics. [Owner results](docs/world/GEO-01-TRACEABILITY.md#stage-b-physical-results)
- [x] Accept the six final detailed 2D fluidity checks at `b4f8e52` on iPhone SE 2022, iOS 26.2 Safari. The owner accepted residual jumps during rapid intercontinental navigation and abrupt direction changes. [Final GEO-01 acceptance](docs/world/GEO-01-TRACEABILITY.md#physical-review-history)
- [x] Record MIL-00-UX acceptance and squash merge of PR #47. General simplification remains in UX-FINAL #48.
- [ ] Defer HOME-01 implementation. Its approved design remains a separate milestone. Provide a lightweight cinematic title screen with Start game and compatible-save Resume game on desktop and iPhone. Preserve the globe entry, save replacement confirmation and disabled Resume in isolated reviews.

### MIL-00R — Recovery and replenishment

- [x] Record owner approval of hybrid combat model C for a future `strategic-land-v2` (2026-11-30): offensives from 25% of nominal strength, collective retreat after losing 20% of committed strength, individual withdrawal after 30%, disorganised below 25%, one recovery week, no extra effectiveness penalties. The land resolver is available in an isolated v2 fixture. The strategic review picker uses v1. [Readiness and retreat](docs/military/MIL-00R-READINESS.md)

- [x] Accept MIL-00R design: B1 and hybrid C, R-36 distinct Hold labels, paired v2/recovery for new matches, E-14 model B and complementary B1 defaults including provisional 0.6 recurring cost. R-3 withdrawn. [Final decision matrix](docs/military/MIL-00R-FINAL.md). Production integration and physical acceptance remain separate.
- [x] Record owner approval of the economic refinements (2026-12-01):
  - E-17: replacement equipment counted in delivered physical quantities at match-start reference prices;
  - E-18: a provisional 4× reservation price for replacement equipment;
  - R-37: AI Recruitment: Hold while trained men wait for equipment;
  - the ECO-REVIEW-01 scope extension.

  [Decision matrix](docs/military/MIL-00R-FINAL.md) · [Specification and contract](docs/military/MIL-00R-ECONOMY-DESIGN.md)
- [x] Record owner approval of the remaining PR #49 decisions (2026-12-02):
  - the R-37 hysteresis thresholds (resume at 50% of the depot target after 4 weeks on Hold);
  - the atomic post-settlement receipt contract, with equipment available from the following week;
  - synchronisation with main.

  The "Land 33%" basket was not approved. [Final review](docs/military/MIL-00R-ECONOMY-DESIGN.md#12-final-review-2026-12-01)
- [x] Record the owner direction on land equipment (2026-12-02):
  - architecture C;
  - one standard combined-arms establishment for every land division (25,000 PE; small arms, main battle tanks, armoured personnel carriers and infantry fighting vehicles, artillery, military transport, ground-based air defence, munitions), with quantities subject to separate calibration;
  - the catalogue and establishment as versioned rules data;
  - no specialised division types now;
  - no detailed equipment model in MIL-00R.

  [Equipment taxonomy](docs/military/MIL-00R-EQUIPMENT-TAXONOMY.md)
- [x] Record final approval of the 57% / 43% initial replacement basket: small arms 10.36%, munitions 20.73%, military vehicles 25.91%, civilian support 43%, as versioned rules data. [Basket](docs/military/MIL-00R-ECONOMY-DESIGN.md#35-selected-basket-approved-initial-calibration)
- [x] Trace the 7.36-point debt divergence. It is treasury cash borrowed against undeliverable replacement orders, not new spending or an accounting defect. A paced-order remedy was tested. [Calibration](docs/military/MIL-00R-data/BASKET-CALIBRATION.md)
- [x] Record final approval of PR #49: 57/43 basket, R-37 verification and paced replacement orders (factor 2, probe 200 basis points of opening backlog). All eight studies reported reproducible; 243 game and 218 economy tests reported passing. Production pacing validation remains mandatory. [Final calibration](docs/military/MIL-00R-ECONOMY-DESIGN.md#13-final-basket-calibration-and-the-debt-divergence-2026-12-02)
- [ ] Later, separate: calibrate the standard establishment's equipment quantities for owner approval (MIL-ECO).
- [x] MIL-00R-ECONOMY (Claude), implementation approved for squash merge in PR #52:
  - the additive replacement-procurement and personnel-cost effects;
  - physical delivery receipts;
  - funding and payment accounting;
  - the reservation-price safeguard;
  - economy-side tests and the integration API.

  Codex builds `strategic-land-v2`, the recovery adapter, credit consumption, AI integration, replenishment, saves and the interface against the same contract.

  **Status:** reviewed and approved for squash merge in PR #52. Production effects remain inactive until integrated acceptance. It includes:
  - the effects, receipts, funding and payment accounting, reservation price and `getMilitaryResources`;
  - 23 economy acceptance tests, including the paced-order debt-spike fixture, the personnel cost paid above plan and `armsStock`;
  - a 10,000-week test and treasury-cash bounds for six countries;
  - a reproducible compatibility harness against Codex's merged adapter. It found one blocking discrepancy (D1, the personnel-cost check); `--patch-d1` previews the fix.

  D1–D7 and contract version 1.0.0 were accepted on 2026-12-03. [Accepted resolutions](docs/military/MIL-00R-ECONOMY.md#11-accepted-resolutions-and-remaining-questions)
- [ ] Next Codex assignment, before activation (accepted 2026-12-03):
  - D1: correct the adapter's personnel-cost check. The economy pays the personnel cost's goods at clearing prices. Check with `docs/military/tools/mil00r_adapter_compat.ts`: it must exit with status 0 without `--patch-d1`;
  - D6: improve the adapter ledger's precision;
  - in ENGINE-B: D2 (settled week), D3 (deflator relative to its frozen opening value) and D5 (bond-market access).
- [x] Approved 2026-12-04: six revised treasury-cash diagnostic acceptance bounds in place of design 8.5’s former "within rounding" wording. [Approved bounds](docs/military/MIL-00R-ECONOMY.md#61-approved-revised-treasury-cash-acceptance-bounds). ECO-REVIEW-01 remains separate.
- [ ] Validate military sustainability at 52, 104 and 156 weeks. The current engine retains personnel and readiness state indefinitely unless a later approved rule changes it. An isolated six-country study is ready for review; acceptance needs the implemented engine. [Scenario results](docs/military/MIL-00R-data/SCENARIOS.md)
- [x] Record owner approval of suspended-front closure at held positions and defer physical v2 testing to integrated acceptance.
- [x] MIL-00R-LAND merged through PR #50. [Implementation report](docs/military/MIL-00R-LAND.md)
- [x] MIL-00R-ENGINE-A implements the isolated game-side adapter, simulated receipt settlement, and paired v2 fixture checkpoints for review. [Adapter handoff](docs/military/MIL-00R-ENGINE-A.md)
- [x] Implement the MIL-00R-ENGINE-B review fixture on the merged PR #52 baseline, with real economic settlement, D1 and D6 corrections, paired saves and 52/104/156-week measurements. [Review report](docs/military/MIL-00R-ENGINE-B.md)
- [ ] Review #53 after WINDOWS-01 using the paired save corruption tests, historical saves, standalone engine install, eight reference runs, CI timing verdicts and Chromium journeys on Windows and Linux. Record physical acceptance separately.
- [ ] Owner review and physical acceptance of the integrated local benchmark. Player-facing recruitment controls and ordinary new-match activation require subsequent approval.

### MIL-02 — Island supply

- [ ] Implement maritime supply routes between connected ports, capacity-limited automatic convoys for replacement personnel and equipment, and local island reserves. Apply naval interdiction and blockades to deliveries. Limit replenishment to supplies actually available locally. Corsica is the national-island acceptance case. [Requirements and acceptance example](docs/military/MIL-01-DESIGN.md#mil-02-island-supply)

### MIL-ECO — War economy (provisional, not scheduled)

- [ ] Review the war economy architecture and decisions E-1 to E-16 before any MIL-ECO-01 to MIL-ECO-04 work. [Architecture](docs/military/MIL-ECO-ARCHITECTURE.md)
### ECO-REVIEW-01 — Economic resilience, input substitution and sanctions (approved future study)

- [ ] Trace France/Poland embargo divergence, fixed input recipes, bottlenecks, domestic adaptation, trade substitution, inflation/nominal GDP and default under extreme shocks. Complete before unrestricted worldwide dual-use embargoes become a player or AI tool. Separate from MIL-00R and MIL-ECO implementation.
- [ ] Scope extension approved 2026-12-01, not to be implemented now:
  - military goods price formation;
  - supply and demand elasticity, and inelastic government procurement demand;
  - industrial capacity adjustment and persistent equipment shortages;
  - extreme military price inflation, including the mechanism behind the observed 136-fold rise;
  - the interaction between sanctions and procurement;
  - supply-chain adaptation and input substitution;
  - the unexplained collapse of France's military-industry output under the separate-reserve model.

  The temporary replacement reservation price (E-18) stays separate from any permanent engine change.
- [ ] Treasury cash planning against undeliverable purchases (found 2026-12-02). The engine borrows to hold five weeks of every planned purchase, including orders a short market cannot fill, and draws on the central bank when the bond market cannot supply. Review it engine-wide. MIL-00R handles its own orders with paced ordering. [Evidence](docs/military/MIL-00R-ECONOMY-DESIGN.md#9-eco-review-01-approved-scope-extension-not-implemented-now)
