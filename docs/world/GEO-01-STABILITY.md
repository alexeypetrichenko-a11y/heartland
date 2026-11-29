# GEO-01 stability review

The owner rejected revision `b1207e0` on an iPhone SE 2022 running iOS 26.2 Safari. Navigation, the five toolbar blocks, Regions and Home passed. Division visibility, selection, Military, Orders, Details and overall usability failed. Locate and landscape were untested on the phone. Physical Stage A remains open.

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

## Stage A on the physical iPhone

1. Open the owner link directly in Safari in portrait. Choose **New game → France → Start game**. Confirm the header says **France** and **Week 1**.
2. Check the five sections across the bottom. Tap **Military**, then **World**, and confirm the bar remains reachable.
3. Tap **Home**. Look for numbered French flags. Open **Diagnostics** and check **Owned 15**, **anchored 15**, **represented at hittable flags 15** and **hittable 5/5**. Close diagnostics.
4. Pan and pinch several times, including a pinch starting on two flags. Zoom out to the globe, then tap **Home**. The map should settle on France with the flags visible again. The campaign bar should stay on screen throughout.
5. If any check fails, copy diagnostics **while the failure is visible**, before Home or reload, and record the last action. Stop after Stage A and send its result.

After physical Stage A approval, Stage B will cover multi-selection, Military agreement, Locate, Orders, Details and landscape.

## Regression coverage

The stability test traps access to browser save storage. It uses coordinate taps on the actual visible rectangles, validates the unique French formation IDs inside the visible clusters, injects a geography failure, and uses the WebGL context-loss extension. It checks top-level and embedded layouts, including a negative control that puts a touch interceptor above an iframe. The existing geographic, save and game suites retain their assertions. [Stability regression](../../scripts/economy/check_geo01_stability.cjs) · [Camera tests](../../src/geography/worldCamera.test.ts) · [Country framing tests](../../src/geography/regionFraming.test.ts)
