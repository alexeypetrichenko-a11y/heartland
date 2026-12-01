# GEO-01 stability review

The owner rejected revision `b1207e0` on an iPhone SE 2022 running iOS 26.2 Safari. Navigation, the five toolbar blocks, Regions and Home passed. Division visibility, selection, Military, Orders, Details and overall usability failed. Locate and landscape were untested on the phone. That report led to the Stage A investigation below.

## Final physical acceptance

The owner passed all six final 2D fluidity checks at `b4f8e52e36501786e21b6c5b803fcb42a43248b8` on iPhone SE 2022, iOS 26.2 Safari. The owner accepted occasional residual jumps during rapid intercontinental navigation and abrupt changes of direction. No physical frame timings were measured. [Owner acceptance history](GEO-01-TRACEABILITY.md#physical-review-history)

## Physical Stage B result

The owner tested `c27e3cd761b32a2904c3c0cdf2f77c289e6cee22` on an iPhone SE 2022 running iOS 26.2 Safari. Numbered division flag readability, multiple division selection, synchronisation with Military, Locate, Orders, Details, landscape usability and overall interface ergonomics passed. The owner reported that the 3D globe was smooth with no noticeable problems. Map navigation smoothness failed specifically in detailed 2D, where the owner observed instability and jumps. That observation prompted the final 2D retest. [Stage B results](GEO-01-TRACEABILITY.md#stage-b-physical-results) · [2D performance investigation](GEO-01-2D-PERFORMANCE.md)

### Physical 2D retest

1. Open the private candidate directly in Safari and check its build label. Start France, tap **Home** and wait for province borders and numbered flags.
2. Keep the map in detailed 2D. Drag slowly across several provinces, then change direction. Spread and pinch two fingers through nearby zoom levels. Watch whether the map, flags and selection track your fingers together.
3. Repeat in landscape. Record **pass** if the view follows the gestures smoothly, or **fail** if it visibly jumps or stalls. On failure, copy **Diagnostics** before using Home and note the orientation and gesture.

## Physical Stage A result

The owner tested `811d71cf42e9fd4d40ec3eb73e5a1c07e51b4e12` on an iPhone SE 2022 running iOS 26.2 Safari.

| Owner observation | Result |
|---|---|
| All five bottom navigation sections were visible | Pass |
| Military and World navigation worked | Pass |
| Numbered French division flags appeared | Pass |
| After zooming out, Home returned to France and restored the flags | Pass |
| Bottom navigation stayed visible during geographic interactions | Pass |
| Panning and zooming were consistently smooth | **Fail.** The owner observed occasional jumps. |

At this revision the owner had confirmed both critical visibility fixes and requested Stage B. Flag legibility, exact selections and landscape had yet to be tested. [Cumulative requirements and owner evidence](GEO-01-TRACEABILITY.md)

## Camera and frame-time investigation after Stage A

| Reproduction on the reviewed build | Change and measured result on the candidate |
|---|---|
| Start a 156 px drag over France and shorten the viewport by 50 px halfway through. All 18 movement steps arrived. Resize released pointer capture after step 9. Longitude changed by 3.638° instead of 7.276°. A pinch stopped at 1.429× instead of 1.857×. | Retain active contacts in screen coordinates and rebase the pinch on the current camera and new viewport. Both gestures used all 18 steps and reached 7.276° and 1.857× in a browser tab and a standalone app window. |
| Lift one finger, slide the remaining finger, put the other finger back, then move 1 px. The stored separation included the survivor's old position. Zoom dropped from 2.500× to 1.475×. | Keep the surviving finger's current position while suppressing accidental one-finger panning and taps. The replacement pair starts at its actual separation. |
| At 667 × 201 with a manually zoomed flat camera at 9.85434×, reducing the height by one pixel forced 12.31763×. Restoring the height kept the 25% increase. A pinch jittering outward at a hard limit could also restore a previous focus. | Resizing keeps geographic focus and zoom and adjusts the exit threshold when detail can still be shown safely. Outward movement at a hard limit retains the most recent committed focus. Reverse zoom and polar safeguards remain covered. |
| On a 375 × 520 globe focused at 2° E, 46° N, a stationary pinch midpoint at (33, 237) and zoom change from 1.001× to 1.005× switched between two inverse-projection solutions. Latitude jumped from 56.455° to 20.974°. | Anchor on the starting meridian branch. In the globe's outer fifth the zoom pivot gradually approaches the center to avoid the unstable horizon geometry. The same two samples now differ by less than 0.001° latitude. Two-finger translation is retained. Interior and flat-map zoom keep their geographic anchor. |

**Rendering evidence.** The browser comparison used Linux Chromium with touch input at 375 × 667 and DPR 2. We verified the browser's actual display mode in a normal tab and a standalone Chromium app window. Each run started France, returned Home between gestures and sampled the geographic camera and frame timestamps during 18-step drags and pinches. Both modes produced the same endpoints. On the candidate the ordinary pan's 95th-percentile frame interval was 16.7 ms in both modes. Pinch P95 was 50.0 ms in the tab and 16.7 ms standalone. Both modes reached 50 ms during the resized pinch. These individual runs can reveal missed frames even when the camera path is continuous. They do not establish a general standalone performance advantage.

**Geometry and handoff.** No geographic requests overlapped the two steady gestures in either measured mode. In a separate baseline control, eight geography responses overlapped a drag after delayed province loads were released. The camera reached the full 7.276° rotation, with one coalesced camera update, frame P95 of 16.8 ms and a maximum of 33.4 ms. The one-pixel threshold reproduction above is independent of loading. These runs do not identify which events the owner experienced. Installed iOS PWA behavior, Safari frame pacing and the owner's exact jump sequence remain unverified. The renderer, geometry loader, Home framing, controls and flags retain their previous implementations. [Camera regressions](../../src/geography/worldCamera.test.ts) · [Native touch regressions](../../scripts/economy/check_geo01_gestures.cjs)

## What the comparison established

| Experiment | Reviewed build | Correction and candidate result |
|---|---|---|
| Start France, select a formation, visit the packaged licence notice, then use browser Back | Real WebKitGTK page-cache restoration retained the document and fired a persisted pageshow. The app explicitly returned to the opening atlas. Both the campaign bar and flags disappeared. | The private review keeps the active in-memory match during page-cache and standalone visibility restoration. WebKit returned to France, Week 1, with the same division selected. A full document reload still starts a new review session. |
| Keep a 375 × 667 layout viewport and change the visible screen to y=35…565 with a visual-viewport scroll event | The bar remained at y=618…667. All five sections fell below the test's visible screen. The previous code handled only resize events at scale 1. | The geographic shell follows the visual viewport's width, height and offsets on both scroll and resize. The header and navigation have dedicated grid rows. The map and its toolbar share the remaining space. The navigation remains outside the renderer and its error boundary. All five sections passed actual touch and hit tests at three viewport configurations. |
| Pinch across flags compared with `8d6b725` | On the earlier build, pinches starting on two flags zoomed the map and browser scale stayed at 1. On `b1207e0`, the flags were siblings of the gesture surface. Two flags magnified the browser to 2.852× with no map zoom. One flag and one background contact panned instead. | The map and flags share one gesture surface. A stationary flag tap retains its native button target. The same three touch sequences zoomed the map from 11.27× to 23.68× while browser magnification stayed at 1. |
| Make one Turkish province chunk return HTTP 503 during a France start | One rejected promise discarded all six countries' geometry. The roster still had 15 divisions and the correctly centered map showed zero pins. Home did not restore them. | Countries load and retry independently. Successful province geometry and its anchors remain available. With the same fault WebKit displayed 37 province shapes and all 15 French divisions in seven hittable groups. Retry restored all 46 shapes. |
| Pan six pixels from a fitted country in a short landscape viewport | The fitted France camera at 10.38× was already below its ordinary 12.38× exit threshold. The next pan could switch to the globe, which hides flags. Repeated samples within one pinch also reused its initial projection classification after crossing the handoff. | A regional fit carries its own exit threshold. Pan and resize respect that threshold. A pinch retains the original geographic anchor and uses the preceding frame to decide whether the projection should change. Zooming back out still returns to the globe. |

A forced graphics-context loss on its own retained French flags on the reviewed build. On the corrected build, a real context loss while Turkish geography was unavailable retained all 15 French divisions in four hittable fallback groups. A failed map component has a separate error boundary from the campaign shell. The fallback supports regional flags and keeps them off the global overview.

The preceding review ZIP matched all 1,056 files in the private hosting checkout byte for byte, including the labelled JavaScript. The tests did not find a mismatched release artifact. They cannot inspect the owner's Safari cache, identify the events that occurred on the device or reproduce the physical address bar. A host overlay in an iframe experiment could also intercept touches despite a successful hit test inside the frame. Open the direct preview link in Safari.

## Owner diagnostics

The owner link includes `?diagnostics=1`. Tap **Diagnostics** in the header to take a snapshot before the panel opens. It remains accessible independently of the map. **Copy diagnostics** copies the build identifier, screen and campaign state, map and visual viewport geometry, navigation hit tests, owned and represented formations, selection count, WebGL state, renderer mounts, resize and restore counts, and recent error categories. A represented formation belongs to a flag or cluster whose center can receive a touch in the current view. Panning off France or opening a panel may reduce that count. Use Home and close the panel for the opening roster check.

Diagnostics read only the player's formations. Reports are held in memory and copied on request. The review disables persistent saves. The normal launch URL omits the diagnostics control.

## Original Stage A procedure

1. Open the owner link directly in Safari in portrait. Choose **New game → France → Start game**. Confirm the header says **France** and **Week 1**.
2. Check the five sections across the bottom. Tap **Military**, then **World**, and confirm the bar remains reachable.
3. Tap **Home**. Look for numbered French flags. Open **Diagnostics** and check **Owned 15**, **anchored 15**, **represented at hittable flags 15** and **hittable 5/5**. Close diagnostics.
4. Pan and pinch several times, including a pinch starting on two flags. Zoom out to the globe, then tap **Home**. The map should settle on France with the flags visible again. The campaign bar should stay on screen throughout.
5. If any check fails, copy diagnostics **while the failure is visible**, before Home or reload, and record the last action. Stop after Stage A and send its result.

## Original Stage B procedure

1. Open the private review link in Safari in portrait. Start France and tap **Home**. Recheck that the five bottom tabs and numbered flags stay visible. Slowly pan, pinch across the globe/detail transition and lift and replace one finger mid-pinch. Report smoothness separately.
2. Open a cluster. Read the number over the French flag and the separate group count. Select one division, then another in a different province. Note both numbers and confirm their highlights.
3. Open **Military → Map selection**. Compare the two numbers, selection count and combined strength. Remove one and return to **World**. Check that only the remaining flag is selected. Zoom out, then use **Locate** in Military. World should open on the requested numbered formation in detail.
4. In detail, tap **Orders** on the live-only review link. Check the empty message. In Military stage an eligible legacy attack from Nord-Est to Baden-Württemberg. Show and hide its pending route, check the flags both times, then advance one week and inspect the resulting order state. Orders should be disabled on the globe.
5. Open **Details** for a province or division, scroll to its advanced information, close it and tap the map again. Confirm the same location and selection.
6. Turn to landscape. Repeat a selection, Orders and Details with Safari's bars expanded and collapsed. Check **Next week**, five map controls and five bottom tabs are reachable. If a jump recurs, copy **Diagnostics** before Home or reload and note the gesture, projection and whether this was a Safari tab or a Home Screen launch. If a standalone launch is available, repeat the same gesture there.

The owner’s subsequent results are recorded against the reviewed commit. [Stage B results matrix](GEO-01-TRACEABILITY.md#stage-b-physical-results)

## Regression coverage

The stability test traps access to browser save storage. It uses coordinate taps on the actual visible rectangles, validates the unique French formation IDs inside the visible clusters, injects a geography failure, and uses the WebGL context-loss extension. It checks top-level and embedded layouts, including a negative control that puts a touch interceptor above an iframe. The existing geographic, save and game suites retain their assertions. [Stability regression](../../scripts/economy/check_geo01_stability.cjs) · [Camera tests](../../src/geography/worldCamera.test.ts) · [Country framing tests](../../src/geography/regionFraming.test.ts)
