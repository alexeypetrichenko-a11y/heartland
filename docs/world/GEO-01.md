# GEO-01 · Unified campaign geography

Europe 2023 uses the same mounted atlas, WebGL globe and geographic camera before and after selecting a country. Starting a match animates the existing camera to the selected country. A camera-matched 220 ms dissolve shares the same focus, local scale and orientation across the globe and flat view. The projection exit threshold is 82% of the viewport-adjusted entry threshold. The camera retains its geographic context across panel navigation and resizing, and the map retains its selected province. The existing Windows, Mac and fictional paths continue using their existing geographic and fictional-map controls.

At Stage A the owner confirmed navigation and flags on `811d71c`. At Stage B on `c27e3cd761b32a2904c3c0cdf2f77c289e6cee22`, all eight functional checks passed on the iPhone SE 2022 with iOS 26.2 Safari, including Military selection synchronisation, Locate and landscape usability. The owner reported smooth 3D globe navigation and instability and jumps in detailed 2D. The owner subsequently passed all six final 2D checks at `b4f8e52e36501786e21b6c5b803fcb42a43248b8` and accepted GEO-01, including occasional residual jumps during rapid intercontinental navigation and abrupt direction changes. Physical frame timings were not measured. [All eight Stage B results](GEO-01-TRACEABILITY.md#stage-b-physical-results) · [Focused owner retest](GEO-01-STABILITY.md#physical-2d-retest) · [2D performance investigation](GEO-01-2D-PERFORMANCE.md)

## Physical Safari corrections for owner review

The owner tested commit `8d6b725` on an iPhone SE 2022 running iOS 26.2. Four checks passed for persistent geographic controls, north-up rotation, minimum-zoom gesture isolation and available map space. Eight checks failed at that revision.

| Report | Evidence from the reviewed build | Correction to test |
|---|---|---|
| Regions | The fitter maximized zoom in any rectangle left by floating controls. France's main-extent midpoint was 26 pixels left and 76 above the map center in portrait, and 72 pixels right in landscape. Two visible buttons said Regions. | **Regions** docks the inspection card and frames the catalog's main territory in the actual map. **Borders** controls administrative outlines. Campaign country Details also offers Regions for playable countries. |
| Toolbar blocks | The stylesheet gave the buttons a transparent background, no border and a zero corner radius. | Five equally sized rectangular blocks have borders, rounded corners, a 44-pixel minimum height, a gold active state and dimmed disabled states. |
| Numbered flags | A 37 × 25 flag carried a 19-pixel number and 10-pixel cluster badge. The inspection list had no enlarged flags. | Map flags measure 48 × 32 within 62 × 52 targets. A bold outlined 25-pixel serial, separate ×N badge and gold selection ring distinguish the three meanings. Inspection rows show 56 × 38 flags. Close-zoom offsets are typesetting around a province pin. |
| Shared selection | A single-flag tap selected a division and opened the sheet. Tapping its row to choose it deselected it. Chromium touch reproduced a closed Military disclosure with zero selected after that sequence. | Tapping any flag inspects it. **Select** and **✓ Selected** in the formation list explicitly change membership. Military immediately shows the selected numbers, provinces, combined count and strength. Only the remaining roster is collapsible. |
| Locate | Returning from Military could consume the request before the visible viewport finished resizing. An interrupted flight had no remaining destination. | The camera retains the requested province across viewport changes. Locate enters close detail, reserves the province pin for the requested flag, and labels it. Other selected IDs survive. |
| Orders | The old examples shared a straight path and symbol position. An empty overlay had no feedback. A small change of button color gave little indication that the toggle worked. | A visible status names the first route and its endpoints, or says **No current orders**. Opposing examples curve apart and are identified as fixtures. Pending and active routes have different symbols and line styles. Flags remain visible. |
| Home | Home used the country's label point and generic zoom. After Reset → Home on a 375 × 667 viewport, shortening the height during the flight left the old build at 1× over 6.31° E, 35.48° N. | Home fits the same domestic extent as Regions and retains that target across Safari viewport changes until the player takes over navigation. |
| Details and landscape | The drawer used a fixed toolbar-height offset. Its close control was a small ×. Map-marker clicks participated in the viewport's pointer capture and gesture cancellation. The tests did not establish a single hardware cause for every missed tap. | The drawer stays inside the map frame with its own scroll area and sticky **Close**. Markers and panels are siblings of the gesture surface. The shell responds to the visual viewport height, including short landscape layouts. |

**Geography and privacy.** The catalog groups nearby islands with the largest landmass. France includes Corsica and excludes distant overseas holdings from the fit. These camera bounds have no effect on territory or movement rules. The owner preview disables persistent storage. Details contains the exact build and expandable map diagnostics with dimensions, projection, zoom and center. [Geographic policy](../geography/ADMIN_REGIONS.md)

### Owner evidence

The phone-sized captures below use Chromium touch input. The WebKit image uses the Linux desktop port. The later physical Stage A and B results appear above.

| Check | Evidence |
|---|---|
| Initial controls | [Desktop](geo01/safari/desktop-globe.png) · [Portrait](geo01/safari/portrait-globe.png) · [Landscape](geo01/safari/landscape-globe.png) |
| Regions and Home | [UK regional boundaries](geo01/safari/portrait-regions-gbr.png) · [Türkiye in landscape](geo01/safari/landscape-regions-tur.png) · [France after Home](geo01/safari/desktop-home.png) |
| Numbering, selection and Locate | [Expanded flag list](geo01/safari/portrait-expanded-formations.png) · [Military selection](geo01/safari/portrait-military-selection.png) · [Located flag](geo01/safari/portrait-locate.png) |
| Orders and Details | [Staged legacy order](geo01/safari/portrait-pending-order.png) · [Active engagement in WebKit](geo01/safari/webkit-active-landscape.png) · [Short landscape drawer](geo01/safari/landscape-short-details.png) |

### Verification on the development host

- The new coordinate-tap suite exercises a complete match with browser storage access trapped. It checks the source extents and drawn internal boundaries for all six countries in portrait and landscape, drags to a distant longitude, returns Home from foreign territory, compares exact division numbers, checks the combined strength and removes one selection. Locate must place the requested numbered counter at the center inside the correct province, including when locating a different, unselected division. [Touch regression](../../scripts/economy/check_geo01_physical.cjs)
- Debian 13 WebKitGTK MiniBrowser 2.52.6 rendered the WebGL globe and all six detailed fits at 375 × 667. The Home flight completed after a resize to 375 × 604. Locate reached 28× and placed French division 3 at the center with zero measured CSS-pixel offset after another in-flight resize. At 667 × 315 and 667 × 375 the toolbar and section buttons passed center-point hit tests. The drawer scrolled and closed. A real staged attack became an active engagement after settlement. WebKitGTK's WebDriver emitted mouse events. Chromium supplied the separate touch-input runs.
- The game suite passed 190/190, the economy suite passed 218/218 and the 10,000-week run passed. Both typechecks and the production and review builds passed. SAVE-01 and GAME-UX-01 passed. The previously reported intermittent GAME-UX-01 Week 2 timeout remains documented in the project history.

To reproduce the touch suite, serve the `geo01-local` build on loopback, set `HEARTLAND_PREVIEW_URL` to its `/heartland/` URL and run `node scripts/economy/check_geo01_physical.cjs` with the project's external Playwright installation. `HEARTLAND_BROWSER_OUTPUT` selects a screenshot directory. [All captures](geo01/safari/)

### Physical iPhone checklist

1. Open the owner preview. In **Details**, verify the commit, then close it. Try all five blocks in portrait and landscape. Before play, Orders and Home should be dimmed.
2. Tap **New game**. Select a country, then **Regions**. Look for centered land and internal boundaries. Repeat for the other five, including Türkiye in landscape. Choose France and start.
3. Tap a flag, then **Select** one numbered formation. Close the panel and repeat in another province. Open **Military**, compare both numbers and their combined strength, remove one, and tap **Return to map**. Look for the remaining gold ring.
4. Zoom out or pan away. Tap **Home**. In Military, use **Locate** for a different division. Check that its numbered flag appears at the center and the earlier selection is still present. Rotate during a flight.
5. Tap **Orders** on the detailed map to view the labelled examples. Tap again and check the flags remain. To test live data only, use the review URL with `?orders=live`. Start France and try Orders before staging anything. In Military stage an attack from Nord-Est into Baden-Württemberg with an eligible formation. Before advancing, look for **Pending attack**. Advance a week and check the report and route state.
6. With the Safari address bar shown, then hidden, open, scroll and close **Details**. Tap Next week and visit the five main sections. If a control misses, record the formation number or country, orientation, and the values in **Details → Map diagnostics**.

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

On the iPhone SE 2022 with iOS 26.2, the owner confirmed pre-game globe rotation, a continuous France match start, automatic projection changes, detailed-only markers and multi-province selection at `6e8e323`. Military → Map selection failed. The owner did not report other checks or physical measurements for that revision.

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
