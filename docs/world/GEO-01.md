# GEO-01 · Unified campaign geography

Europe 2023 uses the same mounted atlas, WebGL globe and geographic camera before and after selecting a country. Starting a match animates the existing camera to the selected country. A camera-matched 220 ms dissolve shares the same focus, local scale and orientation across the globe and flat view. The projection exit threshold is 82% of the viewport-adjusted entry threshold. The camera retains its geographic context across panel navigation and resizing, and the map retains its selected province. The existing Windows, Mac and fictional paths continue using their existing geographic and fictional-map controls.

## Persistent control bars

After reviewing `fca779f`, the owner approved the map-first layout and reported missing controls on the opening globe. The toolbar previously mounted only during a campaign. Its Orders button mounted only while the detailed view could draw formations. One toolbar now occupies the same position beneath the map during exploration, Europe country selection and a European match.

| View | Map, Terrain and Details | Orders | Home |
|---|---|---|---|
| Opening globe and Europe setup | Available. Map configures geographic layers. Details includes the geographic reference, map sources and full review commit. | Disabled | Disabled |
| Campaign globe | Available | Disabled | Centers on the player’s country |
| Detailed campaign map | Available | Toggles routes. Numbered flags stay visible. | Centers on the player’s country |

The header, map frame and toolbar share the available dynamic viewport height. The five campaign sections remain accessible from every gameplay section. The owner review disables browser save storage.

| Chromium viewport | Opening globe | Campaign globe | Detailed campaign |
|---|---|---|---|
| Desktop · 1280 × 800 | [Opening](geo01/bars-initial-desktop.png) | [Globe](geo01/bars-globe-desktop.png) | [Detail](geo01/bars-detail-desktop.png) |
| Phone portrait · 375 × 667 | [Opening](geo01/bars-initial-portrait.png) | [Globe](geo01/bars-globe-portrait.png) | [Detail](geo01/bars-detail-portrait.png) |
| Phone landscape · 667 × 375 | [Opening](geo01/bars-initial-landscape.png) | [Globe](geo01/bars-globe-landscape.png) | [Detail](geo01/bars-detail-landscape.png) |

The browser checks hit-test the center of each toolbar button before interacting, verify button order and availability, and measure the gap between the frame and toolbar. They also shorten and restore each viewport by 60 CSS pixels during exploration, setup and play. Safari’s live browser chrome and hardware safe areas still require a physical check. The WebKit browser download returned HTTP 403 on the test host.

**Physical Safari check**

1. Open the owner preview and tap **Details** to see the full commit. On the opening globe, try Map, Terrain and Details. Home and Orders should appear dimmed.
2. Tap **New game**, choose France and start. In detail, toggle Orders twice. The numbered flags should remain visible both times.
3. Zoom out to the globe. Orders should dim in place. Tap Home to return to France. Repeat in landscape with Safari’s address bar expanded and collapsed. Check the five geographic buttons and all five campaign sections are reachable without scrolling.

## Owner review of GEO-01-FINAL

On the iPhone SE 2022 with iOS 26.2, the owner confirmed pre-game globe rotation, a continuous France match start, automatic projection changes, detailed-only markers and multi-province selection at `6e8e323`. Military → Map selection failed. The other checks and physical measurements of this revision are pending.

| Report | Finding and correction |
|---|---|
| Globe felt loose | The previous camera already derived north-up from longitude and latitude. Its yaw sensitivity could rise to ten times the equatorial rate near a pole. A finger left on screen after a pinch could immediately pan. The revised globe uses 80% drag gain, caps polar acceleration at 1.67 times equatorial sensitivity, and ends the gesture when fingers lift. Longitude wraps and latitude stays within ±89.9°. The camera has no roll state or inertia. |
| Zoom at a limit displaced the page | The previous layout put a fixed-height map inside a scrolling campaign slot. Wheel cancellation and CSS touch handling left Safari-native gestures unhandled. The atlas now fills the available dynamic viewport and consumes touch movement, wheel and Safari gesture events on its surface. An outward gesture at a zoom limit returns the same camera. The drawer, menu and section scroll areas keep native scrolling. Physical Safari rubber-banding needs owner confirmation. |
| Selections appeared lost | Selected IDs already lived in the application. A cluster indicated selection only if *every* member was selected. The roster was a collapsible sibling of the scrollable Military overview and could shrink and clip its contents. Locate carried only a province. Both views now read the same authorized roster and IDs. Any selected member outlines its cluster, selected rows come first, and the roster participates in the overview's scroll area. Locate carries the formation ID and province, centers the camera and displays that formation's number. |
| Crowded map and misaligned overlays | The campaign frame requested 54% of viewport height, permanent secondary panels consumed more space, and the old Europe SVG height could differ from its overlay viewport. The SVG, flags and picking now use the same frame. The desktop drawer or phone sheet opens over the map. A short landscape resize preserves detail when its new projection threshold rises. |

### Using the campaign map

The top bar keeps the flag, country, week, **Next week**, scenario information and menu in reach. The menu includes treasury and access to the latest report. The scenario information button retains sources, licences and attribution. The World toolbar offers territorial shading and close-zoom labels under **Map**, the existing physical representation under **Terrain**, **Orders** in detailed view, **Home** and **Details**. The five main sections remain available. Roads, military supply and other future layers have no controls here.

**Details** follows the inspected country, province or formation. Use the country and province lists to navigate, inspect control and connections, or select all available formations in a province. Identifiers are in expandable sections. Closing Details, using Home, changing sections, changing orientation and toggling orders preserve the selected division IDs for the running match. In Military, expand **Map selection** to inspect the selected count and combined strength, adjust checkboxes, locate one unit, clear the selection or return to the map.

### Identity, disclosure and cartography

- The number on a flag is the national serial assigned by the draft.3 opening initializer. The UI indexes that immutable opening roster by the existing division ID and reads the initializer's numbered designation. Current list position, name in a save, location, strength, status and display order play no part. Legacy and strategic envelopes retain their existing format. For future recruitment, persist a per-country high-water mark and the assigned serial alongside the new stable division ID in a versioned save. Seed each high-water mark above the highest opening serial, allocate atomically and never reuse a retired number.
- The centered number identifies one formation. The separate **×N** badge gives the group's size. A gold frame marks selections. At 24× and above, collocated formations form a screen-space strip around their shared province anchor. Colliding or edge-constrained markers can still group. Tap a group to see individual names and actual provinces. Representatives prioritize the located formation and selected members. Narrow straits and touching counters have no effect on movement eligibility.
- Only the player's authorized roster with a known land province contributes to positions, counts, selected strength and routes. No hostile formation contributes to a cluster. The read model can accept MIL-01A's future land-presence predicate and returns a null province for an embarked formation. Capture, combat, trade links and legal movement continue to come from the simulation.
- The detailed layer uses the existing Natural Earth 5.1.1 Admin-1 membership for the 46 provinces. React, WebGL, SVG, the political vectors and existing terrain assets are reused. Six national flag designs are drawn locally from basic vector geometry. The revision introduces no third-party flag artwork, font, tile service or rendering dependency. [Geographic sources and terms](../geography/README.md)
- Orders start hidden. Pending movement, attack, active engagement, reinforcement and retreat use distinct symbols and line patterns. The owner review labels its illustrative reinforcement and retreat routes. The optional `?marker-stress=90` fixture repeats owned placements for a display-only load test. The display test renders all 90 synthetic formations. [Stress view](geo01/marker-stress.png) Directional naval and allied operations await their own milestones.

## Screenshots

All captures below are from the Chromium test host. Phone dimensions reproduce CSS viewports.

| Desktop | Phone portrait | Phone landscape |
|---|---|---|
| [Country Details drawer](geo01/desktop-details.png) | [Numbered flags and clusters](geo01/detail.png) | [Full campaign viewport](geo01/landscape.png) |
| [Campaign globe](geo01/globe.png) | [Selected flags across provinces](geo01/selected-flags.png) | [Orders and fixtures](geo01/orders.png) |
| [Individual formation markers](geo01/individual.png) | [Formation Details sheet](geo01/selection.png) | [The same selection in Military](geo01/military.png) |

| France | Germany | United Kingdom | Italy | Poland | Türkiye |
|---|---|---|---|---|---|
| ![French flag counter](geo01/flag-fra.png) | ![German flag counter](geo01/flag-deu.png) | ![British flag counter](geo01/flag-gbr.png) | ![Italian flag counter](geo01/flag-ita.png) | ![Polish flag counter](geo01/flag-pol.png) | ![Turkish flag counter](geo01/flag-tur.png) |

## Physical iPhone acceptance

1. Open the private preview in Safari. Open Details to verify the build SHA and **Saves disabled**, then close it. Drag horizontally, vertically and diagonally on the globe, including near a pole. Repeat a pinch at minimum zoom and check the page stays in place.
2. Start France. Try the same gestures on the detailed map, including at maximum zoom. Rotate the phone. Keep **Next week**, the map toolbar and all five sections in sight.
3. Tap a numbered flag with an **×N** badge. Select formations from two provinces, close Details, and check the gold frames. In **Military → Map selection**, compare the names, count and strength. Uncheck one and return to World.
4. Zoom out to the globe. In Military, **Locate** a division. Check its number at the center in detailed view. Zoom closer to distinguish formations sharing its province.
5. Open and scroll **Details**, inspect connections and identifiers, then dismiss. Switch terrain, toggle orders twice and tap Home. Check that flags remain visible in detail, overlays and flags disappear on the globe, and selections survive.
6. Open scenario information and Sources and Licences. Use **Next week** and return from the weekly report. Repeat in landscape. Record any unexpected scroll, missed tap or slow transition with the orientation and build label.

## Rendering targets for review

Proposed goals for the iPhone SE (2022), measured separately from the five unchanged simulation limits. Cold geographic startup to interactive globe ≤ 2,000 ms. Settled wheel/pinch or drag feedback within two display frames under normal load. Country start to settled detail ≤ 2,500 ms on a warm geometry cache. Tap to selection feedback and orientation relayout each ≤ 250 ms. Idle geometry should schedule zero frames after settling. Review heap trends after repeated navigation and rotation. Browser heap figures exclude GPU allocations and cannot establish device memory use.

The projection dissolve changes the shape of geography near the edges. Globe-unavailable devices use the existing flat fallback. The geographic view keeps selection for the running match, while save records retain the existing game-only schema. Strategic order entry remains part of MIL-00-UX.

## Final verification

The game suite passed 189/189 and the economy suite passed 218/218. The separate economy run passed 10,000 consecutive weeks. Both TypeScript checks, the standard production build and both review modes passed. The distribution audit found 1,048 files with zero European package assets in the public build and 1,056 files with exactly eight approved draft.3 assets in the owner artifact, including NOTICE and ATTRIBUTION. The reviewed scenario, save code, combat rules, economy and Pages workflow have no changes in this correction.

- The GEO browser test compared exact formation IDs, strength, partial cluster highlights, single-formation expansion, selection across provinces, Home, locating a specific member, orientation changes, province-wide selection and clearing. It exercised Map, Terrain, Orders, Details and the initial closed state. It checked a bounded document, toolbar placement, an identical atlas DOM node across setup and play, and intermediate blend frames. Its review context throws on attempted IndexedDB, localStorage or sessionStorage access.
- Native two-contact Chromium input covered outward pinches at both limits, fixed geographic focus, two-finger twist, unchanged browser scale and a finger swipe that scrolls the open sheet while the document stays still. The renderer-independent tests cover 10,000 drags, repeated diagonals, poles, identity after an actual move and combat, save/restore, viewer filtering and the future land-presence predicate.
- WORLD-04 passed all six countries in portrait and landscape, including real flag markers, save/reload and fiscal feedback. SAVE-01, the WORLD-04 save and military acceptance checks, and GAME-UX-01 passed. GAME-UX-01's previously reported intermittent Week 2 timeout remains documented. The standard atlas selection suite passed its five sizes and the fallback path.
- Two additional older atlas scripts failed on both this revision and the separately built reviewed head. `check_globe.cjs` counts **Next week** before asynchronous match initialization finishes. `check_home.cjs` waits for the former **Tax policy for next week** selector. Their assertions remain intact. The dedicated GEO test, SAVE-01 and current weekly-report tests exercised those entry points.
- WebKit was absent and its browser download returned HTTP 403. The screenshots, gesture runs and rendering figures are Chromium observations. Physical Safari confirmation of rubber-banding, safe areas, touch ergonomics and timings remains with the owner.

Run the rendering checks against a loopback `geo01-local` preview. Set `HEARTLAND_PREVIEW_URL` to the app's base URL, `HEARTLAND_PLAYWRIGHT_MODULE` to the external Playwright module and `HEARTLAND_CHROMIUM` to the installed browser. Run `node scripts/economy/check_geo01.cjs --throttled` and `node scripts/economy/check_geo01_gestures.cjs`. Set `HEARTLAND_BROWSER_OUTPUT` to collect screenshots. The review build disables saves and uses the existing eight-file distribution allowlist.

### Rendering on the development host

One Chromium run per configuration. Times are milliseconds and include event delivery and browser automation waits. The rotation row is a complete eight-step input sequence. The projection row measures the observed handoff including frame scheduling. Heap samples exclude GPU memory.

| Measurement | Desktop 1280×800 | Portrait 375×667 | Landscape 667×375 | Portrait, 6× CPU |
|---|---:|---:|---:|---:|
| Initial globe | 659 | 665 | 572 | 1,361 |
| Eight-step globe rotation | 375 | 259 | 174 | 521 |
| Wheel to two animation frames | 22 | 23 | 26 | 12 |
| Match start to settled detail and flags | 1,373 | 1,340 | 1,351 | 1,760 |
| Projection switch to completed dissolve | 338 | 250 | 239 | 348 |
| Tap marker to list | 119 | 83 | 53 | 151 |
| Open Details | 76 | 47 | 35 | 102 |
| Close Details | 45 | 61 | 36 | 1,520 |
| Zoom controls to settled globe | 386 | 410 | 338 | 1,156 |
| Orientation change to resized viewport | 127 | 37 | 33 | 1,040 |
| Idle frame callbacks in 350 ms | 0 | 0 | 0 | 0 |
| JavaScript heap (MiB) | 68 | 59 | 70 | 74 |

The separate 90-formation fixture showed all 90 after 1,699 ms from match start. Two subsequent animation frames took 10 ms. There were no settled idle callbacks in any orientation. Under 6× throttling, closing Details took 1,520 ms and resizing took 1,040 ms. The resize exceeded the proposed 250 ms target. These are end-to-end samples and cannot attribute a delay to input, geometry loading or painting individually. The five simulation limits and previously reported throttled save/restore misses are recorded below.

## Earlier GEO-01 measurements

These are development-host Chromium browser measurements. Portrait and landscape use mobile viewports. The 6× run simulates a slower CPU on the same host. Startup includes asset loading, country-to-detail includes the flight and first marker paint, and drag measures an eight-step browser input sequence. Heap is a single JavaScript sample after navigation and rotation.

| Geographic measurement | Portrait 375×667 | Landscape 667×375 | Portrait, 6× CPU |
|---|---:|---:|---:|
| Interactive globe startup | 1,003 ms | 912 ms | 1,765 ms |
| Eight-step globe drag | 378 ms | 396 ms | 1,294 ms |
| Wheel to two animation frames | 32 ms | 42 ms | 29 ms |
| Start match to settled detail and counters | 1,382 ms | 1,471 ms | 3,746 ms |
| Tap counter to formation list | 75 ms | 159 ms | 445 ms |
| Zoom out to settled globe | 481 ms | 589 ms | 2,148 ms |
| Orientation resize response | 32 ms | 41 ms | 298 ms |
| Animation callbacks in settled 350 ms | 0 | 0 | 0 |
| JS heap after interaction | 31 MiB | 79 MiB | 49 MiB |

All three runs observed intermediate projection opacity. A separate desktop Chromium run rendered all 90 synthetic formations as clustered counters in 2,124 ms from match start. The owner preview exposes this optional workload with `?marker-stress=90`. Physical GEO-01 measurements remain pending.

The 156-turn simulation benchmarks ran separately with the immutable draft.3 roster and 61 economic zones. All figures are milliseconds. The physical rows are the owner's accepted MIL-00 baseline.

| Simulation environment | Start | Median | P95 | Slowest | Save and restore |
|---|---:|---:|---:|---:|---:|
| Existing limits | 1,000 | 250 | 500 | 1,000 | 1,000 |
| Desktop Node, calm | 45 | 48 | 105 | 219 | 117 |
| Desktop Node, heavy | 27 | 50 | 75 | 153 | 129 |
| Chromium, calm | 254 | 25 | 67 | 336 | 110 |
| Chromium, heavy | 171 | 23 | 72 | 198 | 85 |
| Chromium 6×, calm | 422 | 152 | 299 | 827 | **1,062** |
| Chromium 6×, heavy | 328 | 157 | 338 | 469 | **1,546** |
| Physical Safari baseline, calm | 554 | 19 | 75 | 164 | 164 |
| Physical Safari baseline, heavy | 413 | 31 | 77 | 190 | 170 |

The throttled simulation misses the save and restore limit in both modes. The original thresholds still apply. The first MIL-00 physical calm attempt initialized in 4,128 ms. Its cause remains unconfirmed.

Verification passed 184 game tests, 218 economy tests, the 10,000-week economy test, both typechecks, standard and review builds, and the distribution audit. The existing WORLD-04 browser suite passed all six countries at both sizes and checked save and reload. SAVE-01 passed in portrait and landscape. A targeted browser check passed a two-contact pinch and an actual staged move overlay. The unmodified GAME-UX-01 check reproduced its known intermittent Week 2 report timeout.
