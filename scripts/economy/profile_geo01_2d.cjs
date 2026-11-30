// Profile a served, immutable GEO-01 review build with Chromium. The app bundle is untouched.
// HEARTLAND_PREVIEW_URL, HEARTLAND_PLAYWRIGHT_MODULE and HEARTLAND_CHROMIUM match the other browser checks.
// node scripts/economy/profile_geo01_2d.cjs /tmp/geo-profile.json
// Optional GEO_PROFILE_REPEATS repeats the matrix; GEO_PROFILE_QUICK=1 exercises one reference case; GEO_PROFILE_LIGHT=1 omits the detailed probes.
// GEO_PROFILE_ORIENTATION and GEO_PROFILE_ROSTER select the quick reference (portrait/landscape, 15/90).
// The JSON includes measurement definitions and raw samples. Compare identical browser/host/settings.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const { chromium } = require(process.env.HEARTLAND_PLAYWRIGHT_MODULE || 'playwright');

const url = new URL(process.env.HEARTLAND_PREVIEW_URL || 'http://127.0.0.1:4195/heartland/');
const filename = process.argv[2];
if (!filename) throw Error('Provide an output JSON path.');
const quick = process.env.GEO_PROFILE_QUICK === '1';
const light = process.env.GEO_PROFILE_LIGHT === '1'; // matched RAF/input-only timing control
const referenceOrientation = process.env.GEO_PROFILE_ORIENTATION || 'portrait';
const referenceRoster = Number(process.env.GEO_PROFILE_ROSTER || 15);
assert.ok(['portrait', 'landscape'].includes(referenceOrientation) && [15, 90].includes(referenceRoster));
const repeatCount = Number(process.env.GEO_PROFILE_REPEATS || 1);
assert.ok(Number.isInteger(repeatCount) && repeatCount > 0);
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const windowsMs = { 'globe-rotation': 900, 'slow-pan': 900, 'fast-pan': 300, 'continuous-pinch': 900, 'repeated-zoom': 900 };
const round = value => Math.round(value * 100) / 100;
const total = values => values.reduce((sum, value) => sum + value, 0);
function percentile(values, fraction) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return round(sorted[Math.max(0, Math.ceil(sorted.length * fraction) - 1)]);
}

// Runs before React loads. Each onCommitFiberRoot call is an actual React root commit.
// Camera poses come from the shipping DOM. No synthetic application state is injected.
function installProbe(light) {
  let commits = 0;
  let active;
  if (!light) window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true,
    inject: () => 1,
    onCommitFiberRoot: () => { commits++; },
  };
  const names = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'];
  for (const name of names) document.addEventListener(name, event => {
    if (active) active.inputs.push([performance.now(), name, event.pointerId, event.clientX, event.clientY]);
  }, { capture: true, passive: true });

  const pose = element => [Number(element.dataset.longitude), Number(element.dataset.latitude), Number(element.dataset.zoom)];
  const inventory = element => {
    const paths = [...element.querySelectorAll('.atlas-svg path[d]')];
    const markers = element.querySelector('.geo-counters');
    return {
      paths: paths.length,
      pathCharacters: paths.reduce((sum, p) => sum + p.getAttribute('d').length, 0),
      instances: element.querySelectorAll('.atlas-svg use').length,
      provincePaths: element.querySelectorAll('[data-province]').length,
      labels: element.querySelectorAll('.atlas-labels text').length,
      markers: element.querySelectorAll('[data-geo-counter]').length,
      roster: Number(markers?.dataset.markerRoster || 0),
      represented: Number(markers?.dataset.markerVisible || 0),
      orders: element.querySelectorAll('[data-geo-order]').length,
      projection: element.dataset.projection,
    };
  };
  const tasks = [];
  if (PerformanceObserver.supportedEntryTypes.includes('longtask')) {
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) tasks.push([entry.startTime, entry.duration]);
    }).observe({ type: 'longtask', buffered: true });
  }
  performance.setResourceTimingBufferSize(4000);
  window.geo2dProfile = {
    start(id) {
      const element = document.querySelector('.atlas-viewport');
      assertIdle();
      const workload = { pathAttributeWrites: 0, pathWritesCharacters: 0, markerAttributeWrites: 0, markerNodesAdded: 0, svgTransforms: 0, orderPathWrites: 0, geographicPathWrites: 0, geographicPathCharacters: 0, surfaceStyleWrites: 0 };
      const observer = new MutationObserver(records => {
        for (const record of records) {
          const node = record.target;
          if (record.attributeName === 'd') {
            workload.pathAttributeWrites++;
            const characters = (node.getAttribute('d') || '').length;
            workload.pathWritesCharacters += characters;
            if (node.closest('.geo-orders')) workload.orderPathWrites++;
            if (node.closest('.atlas-svg')) {
              workload.geographicPathWrites++;
              workload.geographicPathCharacters += characters;
            }
          }
          if (record.attributeName === 'transform') workload.svgTransforms++;
          if (record.attributeName === 'style' && node.classList.contains('atlas-flat-surface')) workload.surfaceStyleWrites++;
          if (record.type === 'attributes' && node.hasAttribute('data-geo-counter')) workload.markerAttributeWrites++;
          if (record.type === 'childList') for (const added of record.addedNodes) {
            if (added.nodeType === 1 && added.hasAttribute('data-geo-counter')) workload.markerNodesAdded++;
          }
        }
      });
      const before = light ? null : inventory(element);
      if (!light) observer.observe(element, { subtree: true, attributes: true, childList: true,
        attributeFilter: ['d', 'transform', 'style', 'data-members', 'data-representative'] });
      const data = active = { id, before, observer, workload, frames: [], inputs: [], startPose: pose(element), initialCommits: commits };
      data.start = performance.mark('geo2d-start-' + id).startTime;
      const frame = timestamp => {
        data.frames.push([timestamp, ...pose(element)]);
        data.frame = requestAnimationFrame(frame);
      };
      data.frame = requestAnimationFrame(frame);
    },
    finish() {
      const entry = active;
      entry.end = performance.mark('geo2d-end-' + entry.id).startTime;
      cancelAnimationFrame(entry.frame);
      entry.observer.disconnect();
      active = undefined;
      const element = document.querySelector('.atlas-viewport');
      const resources = performance.getEntriesByType('resource').filter(resource =>
        resource.responseEnd >= entry.start && resource.responseEnd <= entry.end &&
        /\/(atlas|geography)\//.test(resource.name));
      return {
        start: entry.start, end: entry.end, startPose: entry.startPose, endPose: pose(element),
        frames: entry.frames, inputs: entry.inputs, commits: light ? null : commits - entry.initialCommits,
        before: entry.before, after: light ? null : inventory(element), workload: entry.workload,
        geometryCompleted: resources.length, geometryBytes: resources.reduce((s, r) => s + r.transferSize, 0),
        longTasks: tasks.filter(([start, duration]) => start < entry.end && start + duration > entry.start),
        browserScale: visualViewport.scale,
      };
    },
    getCommits: () => commits,
  };
  function assertIdle() { if (active) throw Error('Overlapping profile intervals'); }
}

const wantedEvents = new Set(['Paint', 'RasterTask', 'MinorGC', 'MajorGC', 'Layout', 'UpdateLayoutTree', 'PrePaint']);
async function collectTrace(cdp) {
  const events = [];
  const receive = ({ value }) => {
    for (const event of value) if (wantedEvents.has(event.name) || event.name.startsWith('geo2d-')) events.push(event);
  };
  cdp.on('Tracing.dataCollected', receive);
  await cdp.send('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-devtools.timeline,v8,blink.user_timing', transferMode: 'ReportEvents' });
  return async () => {
    const complete = new Promise(resolve => cdp.once('Tracing.tracingComplete', resolve));
    await cdp.send('Tracing.end');
    await complete;
    cdp.off('Tracing.dataCollected', receive);
    return events;
  };
}

function traceSummary(events, id) {
  const start = events.find(e => e.name === 'geo2d-start-' + id);
  const end = events.find(e => e.name === 'geo2d-end-' + id);
  assert.ok(start && end, 'Gesture timing marks absent from browser trace');
  const metrics = {};
  for (const name of wantedEvents) {
    // Count complete trace slices. Raster sums thread time across workers, and GC is renderer-main only.
    const selected = events.filter(e => e.name === name && e.ph === 'X' && e.pid === start.pid &&
      (name === 'RasterTask' || e.tid === start.tid) && e.ts < end.ts && e.ts + e.dur > start.ts);
    metrics[name] = { count: selected.length, ms: round(total(selected.map(e =>
      Math.min(e.ts + e.dur, end.ts) - Math.max(start.ts, e.ts))) / 1000) };
  }
  return metrics;
}

const button = (page, name) => page.getByRole('button', { name, exact: true });
async function settle(page) {
  await page.waitForFunction(() => document.querySelector('.atlas-viewport')?.dataset.flying === 'false');
  await page.waitForTimeout(500); // let the settled-camera LOD debounce run
}
async function prepareHome(page, expected) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await button(page, 'Home territory').click();
  await settle(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const pose = await page.locator('.atlas-viewport').evaluate(element => [
    Number(element.dataset.longitude), Number(element.dataset.latitude), Number(element.dataset.zoom),
  ]);
  if (expected) assert.ok(pose.every((v, i) => Math.abs(v - expected[i]) < .001),
    'Home must return to the same measured pose before each comparison: ' + JSON.stringify({ expected, pose }));
  return pose;
}
async function runGesture(cdp, rect, gesture) {
  const centerX = Math.floor(rect.x + rect.width * .5), centerY = Math.floor(rect.y + rect.height * .45);
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((point, index) => ({ ...point, id: index + 1 })) });
  const drag = gesture.includes('pan') || gesture === 'globe-rotation';
  // Same displacement at both speeds. The requested intervals are minimums; actual delivery times are recorded.
  const length = Math.min(140, rect.width * .38);
  const repetitions = gesture === 'repeated-zoom' ? 4 : 1;
  const steps = gesture === 'fast-pan' ? 8 : repetitions > 1 ? 5 : 18;
  const started = performance.now();
  for (let cycle = 0; cycle < repetitions; cycle++) {
    const points = fraction => {
      if (drag) return [{ x: centerX + length * (fraction - .5), y: centerY }];
      const span = repetitions > 1 ? 32 * (cycle % 2 ? 1.4 - .4 * fraction : 1 + .4 * fraction) : 32 + 28 * fraction;
      return [{ x: centerX - span, y: centerY }, { x: centerX + span, y: centerY }];
    };
    await touch('touchStart', points(0));
    for (let i = 1; i <= steps; i++) {
      const target = started + windowsMs[gesture] * (cycle * steps + i) / (steps * repetitions);
      if (performance.now() < target) await delay(target - performance.now());
      await touch('touchMove', points(i / steps));
    }
    await touch('touchEnd', []);
  }
}

function frameSummary(sample, gesture) {
  const withinWindow = sample.frames.filter(frame => frame[0] >= sample.start && frame[0] <= sample.start + windowsMs[gesture]);
  const intervals = withinWindow.slice(1).map((frame, i) => frame[0] - withinWindow[i][0]);
  const changes = [];
  let prior = sample.startPose;
  for (const [time, ...pose] of sample.frames) {
    if (pose.some((v, i) => v !== prior[i])) {
      changes.push({ time, lon: ((pose[0] - prior[0] + 540) % 360) - 180, logZoom: Math.log(pose[2] / prior[2]) });
      prior = pose;
    }
  }
  const elapsed = total(intervals);
  const firstMove = sample.inputs.find(e => e[1] === 'pointermove')?.[0];
  const expectedZoomFactor = gesture === 'continuous-pinch' ? 60 / 32 : 1;
  const response = changes.find(change => change.time >= firstMove);
  return {
    windowMs: windowsMs[gesture], sampledIntervals: intervals.length, medianMs: percentile(intervals, .5), p95Ms: percentile(intervals, .95), worstMs: percentile(intervals, 1),
    averageRafHz: elapsed ? round(1000 * intervals.length / elapsed) : null,
    intervalsOver33ms: intervals.filter(n => n > 33).length,
    intervalsOver50ms: intervals.filter(n => n > 50).length,
    omitted60HzSlots: total(intervals.map(n => Math.max(0, Math.round(n / (1000 / 60)) - 1))),
    cameraUpdatesObserved: changes.length,
    cameraGapP95Ms: percentile(changes.slice(1).map((c, i) => c.time - changes[i].time), .95),
    endZoomErrorPercent: round(100 * Math.abs(sample.endPose[2] / (sample.startPose[2] * expectedZoomFactor) - 1)),
    endLongitudeChangeDeg: round(((sample.endPose[0] - sample.startPose[0] + 540) % 360) - 180),
    maxPanStepDeg: percentile(changes.map(c => Math.abs(c.lon)), 1),
    maxZoomStepPercent: percentile(changes.map(c => 100 * Math.expm1(Math.abs(c.logZoom))), 1),
    unexpectedDirectionSteps: changes.filter(c => gesture.includes('pan') || gesture === 'globe-rotation'
      ? c.lon > .00001 : gesture === 'continuous-pinch' && c.logZoom < -.00001).length,
    firstResponseMs: response ? round(response.time - firstMove) : null,
  };
}

async function browserMetrics(cdp) {
  return Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
}
function metricDiff(before, after) {
  return {
    layoutCount: after.LayoutCount - before.LayoutCount, styleCount: after.RecalcStyleCount - before.RecalcStyleCount,
    layoutMs: round(1000 * (after.LayoutDuration - before.LayoutDuration)), styleMs: round(1000 * (after.RecalcStyleDuration - before.RecalcStyleDuration)),
    scriptMs: round(1000 * (after.ScriptDuration - before.ScriptDuration)), taskMs: round(1000 * (after.TaskDuration - before.TaskDuration)),
    heapStartMiB: round(before.JSHeapUsedSize / 1048576), heapEndMiB: round(after.JSHeapUsedSize / 1048576),
  };
}

async function measure(page, cdp, id, gesture) {
  const rect = await page.locator('.atlas-viewport').boundingBox();
  const before = await browserMetrics(cdp);
  await page.evaluate(id => window.geo2dProfile.start(id), id);
  await runGesture(cdp, rect, gesture);
  // Capture the final camera commit. Do not mix deferred tile fetches hundreds of ms later into input timing.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const after = await browserMetrics(cdp);
  const sample = await page.evaluate(() => window.geo2dProfile.finish());
  assert.equal(sample.browserScale, 1);
  assert.ok((light || sample.commits > 0) && sample.inputs.length > 0, 'No committed update or native pointer input');
  return { id, gesture, frame: frameSummary(sample, gesture), browser: metricDiff(before, after), sample };
}

async function matrix(browser, report, orientation, roster, repeat) {
  const viewport = orientation === 'portrait' ? { width: 375, height: 667 } : { width: 667, height: 375 };
  const page = await browser.newPage({ viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send('Performance.enable');
    await page.addInitScript(installProbe, light);
    const target = new URL(url);
    if (roster === 90) target.searchParams.set('marker-stress', '90');
    await page.goto(target.href);
    await page.waitForFunction(() => document.querySelector('.atlas-viewport')?.dataset.globeStatus === 'ready');
    const scene = [];
    async function batch(settings, gestures, setup) {
      for (const gesture of gestures) {
        await setup();
        const result = await measure(page, cdp, report.rows.length, gesture);
        Object.assign(result, { repeat, orientation, roster, ...settings });
        report.rows.push(result);
        scene.push(result);
      }
    }
    const finishTrace = light ? null : await collectTrace(cdp);
    if (roster === 15) await batch({ projection: 'globe', terrain: false, orders: false }, ['globe-rotation'],
      async () => { await button(page, 'Reset atlas view').click(); await settle(page); });
    await button(page, 'New game').click();
    await page.getByLabel('Player country', { exact: true }).selectOption('fra');
    await button(page, 'Start local scenario').click();
    await page.waitForFunction(n => Number(document.querySelector('.geo-counters')?.dataset.markerVisible) === n, roster);
    await settle(page);
    await button(page, 'Details').click();
    report.build = await page.locator('.geo-review-build').innerText();
    await button(page, 'Close panel').click();
    const home = await prepareHome(page);
    const mainScript = await page.evaluate(() => document.querySelector('script[type="module"][src]').src);
    report.module = new URL(mainScript).pathname;
    for (const terrain of (quick ? [false] : [false, true])) {
      if ((await button(page, 'Terrain').getAttribute('aria-pressed') === 'true') !== terrain) await button(page, 'Terrain').click();
      for (const orders of (quick ? [false] : [false, true])) {
        if (await button(page, orders ? 'Show orders' : 'Hide orders').count()) await button(page, orders ? 'Show orders' : 'Hide orders').click();
        await batch({ projection: 'detail', terrain, orders }, ['slow-pan', 'fast-pan', 'continuous-pinch', 'repeated-zoom'], async () => {
          await prepareHome(page, home);
          assert.equal(await page.locator('.atlas-viewport').getAttribute('data-projection'), 'flat');
          assert.equal(await page.locator('.geo-orders').count() > 0, orders);
        });
      }
    }
    if (finishTrace) {
      const trace = await finishTrace();
      for (const row of scene) row.trace = traceSummary(trace, row.id);
    }
    console.log(JSON.stringify({ orientation, roster, repeat, cases: scene.length, firstP95: scene[0].frame.p95Ms, module: report.module }));
    await fs.writeFile(filename, JSON.stringify(report));
  } finally { await page.close(); }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.HEARTLAND_CHROMIUM, args: ['--enable-unsafe-swiftshader'] });
  const report = { date: new Date().toISOString(), path: url.pathname, browser: browser.version(), host: os.platform() + ' ' + os.arch(),
    dpr: 2, repeatCount, probes: light ? 'RAF/input control' : 'full', rows: [], definitions: {
      pacing: 'Intervals fully within matched fixed wall-time windows: 300ms fast pan, 900ms other. Touch positions follow an absolute playback schedule; slow browsers can take longer. Other workload metrics include completion and two final frames. Dropped slots are estimates against 60Hz. RAF is not physical presentation.',
      input: 'Trusted Chromium CDP touch; delivery is browser-paced. Camera data reads the shipping renderer DOM once per RAF. firstResponse compares the first move with the next observed changed pose; repeated gestures reverse direction by design.',
      overhead: 'CDP timeline tracing, MutationObserver bookkeeping and a RAF DOM-dataset sampler run on both bundles. GEO_PROFILE_LIGHT=1 disables the trace, mutation observer, DOM inventory and React hook for a paired overhead control. Full timings include workload-dependent observer overhead; browser task/trace categories overlap and must not be added.',
      setup: 'Home uses the supported reduced-motion setting for deterministic setup only. Normal motion is restored for every measured gesture; the harness rejects any unequal starting camera pose.',
      react: 'Actual root commits counted by a preinstalled React DevTools onCommitFiberRoot hook, not DOM mutations.',
      geometry: 'Path d mutations and committed character workload, SVG transform changes, marker DOM changes and before/after geometry inventories. These are DOM work, not JavaScript geometry-call counts.',
      camera: 'Direction reversals count unexpected backward longitude/zoom steps within monotone inputs. For alternating zoom use endZoomErrorPercent, the error returning to the initial zoom. Largest camera step includes intentional motion and coalesced input.',
      trace: 'Renderer-main complete Paint, Layout, PrePaint, UpdateLayoutTree, minor/major GC slices; RasterTask includes renderer worker threads. Concurrent thread durations are not elapsed time.',
      metrics: 'Chromium Performance.getMetrics deltas around each gesture. Heap is JS used heap only. Long tasks at least 50 ms; overlapping resource completions are atlas/geography only.',
      fixture: '15 ordinary French formations or 90 synthetic copies at province-level anchors. Orders enabled uses labelled review fixtures.',
    } };
  try {
    for (let repeat = 1; repeat <= repeatCount; repeat++) {
      for (const orientation of (quick ? [referenceOrientation] : ['portrait', 'landscape'])) {
        for (const roster of (quick ? [referenceRoster] : [15, 90])) await matrix(browser, report, orientation, roster, repeat);
      }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
