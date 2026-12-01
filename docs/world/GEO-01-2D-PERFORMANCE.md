# GEO-01 detailed 2D navigation

On iPhone SE 2022, iOS 26.2 Safari, the owner passed eight of nine Stage B checks at `c27e3cd761b32a2904c3c0cdf2f77c289e6cee22`. Globe navigation felt smooth. The owner observed occasional jumps while navigating the detailed map. No physical frame trace accompanied that observation. [Physical acceptance record](GEO-01-TRACEABILITY.md#stage-b-physical-results)

At `b4f8e52e36501786e21b6c5b803fcb42a43248b8` the owner passed all six final 2D fluidity checks on that iPhone. The owner accepted occasional residual jumps during rapid intercontinental navigation and abrupt changes of direction. The test did not measure physical frame timings. The measured timings below come from the development host.

## What the reviewed build spent time drawing

In detailed 2D, each camera update changed the SVG group's transform under the country borders, province outlines and political fills. The France opening view contained 89,285 province fill path commands and 89,140 province outline commands. The country definitions added 47,138 commands. Province paths generally retained their geometry in React, but a transform on their SVG group still caused the browser to rasterize that large vector scene. View-dependent country filtering could also join new SVG path strings and publish changes to the DOM.

A separate Chromium trace used a 375 × 667 touch viewport at DPR 2, France at 11.27×, terrain off and 60 small alternating wheel zoom samples. Each row suppresses one layer in the **test browser**. Worker times sum across parallel raster workers.

| Visible layers during the same input | Raster-worker time over the sequence |
|---|---:|
| Complete reviewed scene, two runs | 1,036 / 1,034 ms |
| Hide division flags only | 1,153 ms |
| Hide political fills and borders | 584 ms |
| Hide province fills and edges | 664 ms |
| Hide the geographic SVG | 36 ms |

The complete scene spent 179–181 ms in main-thread layout over the sequence. Hiding the geographic SVG reduced that to 12 ms. Both political and province vectors contributed appreciably, even with terrain disabled. The globe draws its borders with WebGL and does not repaint this SVG while fully global. These trace results identify a repeatable cost on the test host. They cannot establish the cause of every interruption seen on the phone.

## Choice of correction

| Option | Evaluation |
|---|---|
| A · Optimize existing SVG | Stable component inputs avoid rebuilding unchanged political, regional and terrain subtrees. Country-label placement can be skipped while campaign province labels are shown. Memoization alone still lets a changed SVG transform trigger rasterization. |
| B · Move already-painted geography during navigation | Chosen together with the small changes above. The detailed view paints a padded SVG into a separate composited layer. Short drags and pinches change its CSS transform. The camera, flags, order routes, labels and hit tests continue using the current geographic position. |
| C · Draw geography in Canvas or WebGL | Could further reduce vector repaint cost. It adds separate drawing, styling, fallback and visual-equivalence work. The existing SVG can be reused as a composited layer, so a renderer migration is deferred. |

The padded area extends 30% of each viewport dimension on either side, capped at 160 CSS pixels per edge. A fresh paint occurs before motion can expose an edge, at magnification above 1.4× relative to the painted view, after a resize, or after 150 ms without another camera update. During a pinch, lines on the moving layer can temporarily scale with the map. A settled repaint restores the original vector detail. Numbered flags and text stay at screen resolution. Tests compare the live camera with the transformed plane across the date line and at different latitudes, and check its actual screen position during native touch input. Safari decides how much of the painted layer to keep in graphics memory. The existing projection handoff and globe navigation keep their own rendering paths.

## Geometry assembly and marker clustering

A second diagnostic timed the bodies of `politicalLayers`, `ProvincePaths` and the formation clustering loop in the browser's loaded JavaScript. These temporary probes were absent from both delivery artifacts and the frame-time comparison below. Each sweep began at settled France in portrait with terrain off and then issued 120 small alternating wheel inputs. Both builds showed 119 distinct changes in zoom. Under this diagnostic load, call counts are more repeatable than elapsed wall time.

| Work over the zoom sweep | Reviewed, France 15 | Candidate, France 15 | Reviewed, synthetic 90 | Candidate, synthetic 90 |
|---|---:|---:|---:|---:|
| Political geometry assembly, calls / total ms | 121 / 232.30 | 5 / 9.76 | 121 / 285.55 | 0 / 0 |
| Marker clustering, calls / total ms | 123 / 12.60 | 123 / 1.91 | 121 / 2.26 | 121 / 5.46 |
| Province fill path strings rebuilt during motion | 0 | 0 | 0 | 0 |

All four cases assembled 46 province fill paths at initialization. The candidate kept marker projection and grouping live. All four runs retained seven visible flag groups. The isolated timers ran during regression checks and include occasional scheduling pauses. The measured saving is in geographic drawing and assembly. No marker memberships, simulated positions or clustering thresholds changed.

## Matched measurement procedure

Serve the reviewed artifact and the candidate on separate loopback origins with the same base path. Use the same Chromium binary, touch input, DPR 2 and profile script against each. The 64 detailed cases cross two orientations, two formation counts, terrain on/off, Orders on/off and four gestures. Two opening-globe rotation cases provide a control. France starts with 15 owned formations. The labelled stress fixture represents 90 synthetic formations. The test returns Home between gestures. All measurements here are Linux browser measurements.

The profiler uses browser-delivered touch events and an animation-frame sampler. Frame median and P95 use the first 900 ms of each gesture, or 300 ms for a fast pan. Counts use strict thresholds of 33 ms and 50 ms. Work counters span the complete prescribed input sequence and its last two frames. A React DevTools hook counts root commits, including commits that do not change the camera. A mutation observer counts geographic path updates and marker DOM writes. CDP provides layout, script, garbage collection and raster-worker time. Probes and software graphics affect absolute timings. Main-thread long tasks are entries of at least 50 ms and exclude time on raster workers.

For each gesture the script resets the camera with reduced motion enabled, restores ordinary motion, checks that the starting geographic pose matches and then measures. The output records RAF times, camera samples and browser metrics for each case. Reproduce in a clean browser context against each checkout's `geo01-local` build and loopback preview. Supply the same installed Playwright module and Chromium executable to both runs.

```sh
HEARTLAND_PREVIEW_URL=http://127.0.0.1:4195/heartland/ \
  node scripts/economy/profile_geo01_2d.cjs /tmp/geo-profile.json
```

[Profiler and environment options](../../scripts/economy/profile_geo01_2d.cjs)

## Detailed 2D results

Chromium 155.0.8059.79, DPR 2, one instrumented run per build and case. Frame statistics pool individual intervals, so long intervals contribute fewer samples within each fixed time window. The workload table below covers identical gesture sequences. [All 66 paired cases](geo01/detailed-2d-profile.csv)

| Gesture | Median ms, before → after | P95 ms, before → after | Frames >33 ms, before → after | Frames >50 ms, before → after |
|---|---:|---:|---:|---:|
| Slow pan | 16.7 → 16.7 | 16.7 → 16.7 | 2 → 1 | 0 → 0 |
| Fast pan | 16.7 → 16.7 | 16.8 → 16.7 | 0 → 0 | 0 → 0 |
| Continuous pinch | 16.7 → 16.7 | 16.8 → 16.7 | 18 → 3 | 1 → 0 |
| Repeated zoom | 16.7 → 16.7 | 16.8 → 16.8 | 13 → 0 | 0 → 0 |
| All detailed cases | 16.7 → 16.7 | 16.8 → 16.8 | 33 → 4 | 1 → 0 |
| 3D globe rotation control | 16.7 → 16.7 | 33.3 → 33.3 | 8 → 11 | 1 → 0 |

| Work across 64 detailed cases | Reviewed | Candidate |
|---|---:|---:|
| Sampled frame intervals | 2,772 | 2,810 |
| Highest case P95, ms | 49.9 | 16.8 |
| Longest sampled interval, ms | 66.7 | 33.3 |
| Long main-thread tasks | 0 | 0 |
| React root commits | 2,304 | 2,304 |
| Geographic path attribute writes | 4,832 | 1,056 |
| Characters in geographic path writes | 119,513,720 | 25,156,408 |
| Marker DOM attribute writes | 8,232 | 8,232 |
| Raster-worker time, summed ms | 18,707.2 | 2,771.6 |
| Main-thread layout, ms | 2,038.1 | 464.3 |
| Browser script time, ms | 3,588.8 | 1,925.4 |
| Main-thread minor GC, ms | 88.8 | 16.1 |
| Main-thread major GC, ms | 12.7 | 0.0 |
| Geographic resources completed during measurement | 0 | 0 |

**Camera continuity.** All 66 paired inputs reached exactly the same recorded final longitude, latitude and zoom on the two builds. For horizontal 2D drags, intermediate poses followed the positions delivered by the touch input along the pan track (maximum longitude residual below 0.000001°) and latitude stayed constant. Observed pinch zooms matched the ratios of actual finger separation. Reduced frame frequency can show two or more input steps at once even when their geographic calculations are continuous. These results cover the recorded gestures. Physical Safari can deliver different events and has its own compositor.

**Loading during navigation.** An intermediate candidate treated an unchanged painted surface as a settled camera. In two landscape pinch cases, 12 geographic resource responses per case finished during motion and P95 increased from about 16.8 to 33.3–33.4 ms. Both effects repeated with the heavy trace probes removed. The final candidate defers country and terrain detail requests while reusing a moving surface, keeps the displayed layers available, and refreshes detail after the live camera settles. No geographic responses completed during the final 64 detailed gesture measurements. This experiment establishes the timing relationship on this host. It cannot attribute a specific delayed frame on the phone to a particular download.

**Limits.** Per-case P95 improved by more than 1 ms in three detailed cases and stayed within 1 ms in the other 61. The pooled median and P95 were already close to one 60 Hz refresh on this host. The clearest difference was in the slower frames and work needed to draw each gesture. Peak sampled JavaScript heap was 91.0 MiB before and 92.6 MiB after. GPU texture memory was unavailable. The comparison used Linux x64 software graphics, two CPU cores of quota and 8 GiB of container memory. One matched run per configuration cannot predict iPhone frame times, memory pressure or browser chrome behavior. The owner subsequently completed the 2D fluidity check.

**Lightweight cross-check.** With detailed tracing, the mutation observer, the DOM inventory and the React commit probe disabled, the 15-formation portrait pinch P95 changed from 33.4 to 16.7 ms and repeated zoom from 33.3 to 16.8 ms. Both landscape pinch controls (15 and 90 formations) were within 0.1 ms of their reviewed P95 and completed zero geographic requests. One candidate landscape repeated-zoom run recorded a 33.4 ms frame where its baseline peaked at 16.8 ms. The later physical acceptance retained the two residual limitations above.

## Regression and delivery checks

- Game, geography and UI tests passed 197/197. Economy tests passed 218/218. The long economy test passed through 10,000 weeks. Typechecks and both standard and review builds passed.
- Native Chromium touch checks covered retained SVG alignment and repaint, held pan/pinch across resize, replacement fingers, hard zoom limits and independent panel scrolling. The fault suite covered failed geography loading, graphics-context loss, retained navigation and 15 hittable French formations.
- The all-country mobile framing, multi-selection, shared Military roster, Locate, Home, live Orders, Details and short-viewport checks passed in the unchanged browser suite on its rerun. The first run under concurrent regression load timed out waiting for the Military roster after Locate in portrait. Its page showed World. The cause of that first timeout is unconfirmed.
- SAVE-01 passed in both mobile orientations. GAME-UX-01 passed its four viewport cases and restored defeat report. Its previously documented intermittent Week 2 timeout remains in the project history.
- WebKitGTK 2.52.6 checked the composed SVG center against the live camera while moving in 375 × 667 and 667 × 375 test frames. The largest displacement was below 0.001 CSS pixel in each case. Home restored all 15 visible formations. This check used keyboard pan in Linux WebKit and does not measure touch or physical iPhone performance.
- The owner-only review continues to disable persistent saves. The project keeps its original five simulation thresholds. The owner subsequently accepted detailed-map navigation. [iPhone retest](GEO-01-STABILITY.md#physical-2d-retest)
