/*
 * Isolated desktop review: node benchmark.cjs path/to/dist [output-directory]
 * With an external Playwright installation, set HEARTLAND_PLAYWRIGHT_MODULE
 * and, optionally, HEARTLAND_CHROMIUM. No preview server or outgoing fetch.
 */
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { chromium } = require(process.env.HEARTLAND_PLAYWRIGHT_MODULE || 'playwright');
const { env } = process;
const viewports = JSON.parse(env.HEARTLAND_VIEWPORTS || '[[1366,768],[1920,1080],[2560,1440]]');
const origin = 'https://heartland.test';
const entry = env.HEARTLAND_ENTRY || '/index.html';
const base = env.HEARTLAND_BASE || '/';
const globe = env.HEARTLAND_GLOBE || '#globe';
const start = env.HEARTLAND_START || '#start';
const quality = env.HEARTLAND_QUALITY || 'default';
const flags = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const round = (value) => Math.round(value * 10) / 10;

// Count intervals with actual WebGL draws, independently of the rAF loop.
// This does not measure compositor presentation times or a hardware GPU.
function observe() {
  const renders = new Map();
  const run = { counters: renders, pointerCount: 0 };
  window.__hlBench = run;
  window.addEventListener('pointermove', () => ++run.pointerCount, { capture: true });
  for (const ctor of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    if (!ctor) continue;
    for (const key of [
      'drawArrays',
      'drawElements',
      'drawArraysInstanced',
      'drawElementsInstanced',
      'drawRangeElements',
    ]) {
      const original = ctor.prototype[key];
      if (!original) continue;
      ctor.prototype[key] = function (...args) {
        let stat = renders.get(this);
        if (!stat) {
          const ext = this.getExtension('WEBGL_debug_renderer_info');
          stat = {
            draws: 0,
            renderer: ext ? this.getParameter(ext.UNMASKED_RENDERER_WEBGL) : this.getParameter(this.RENDERER),
          };
          renders.set(this, stat);
        }
        ++stat.draws;
        return original.apply(this, args);
      };
    }
  }
  run.count = () => [...renders.values()].reduce((sum, item) => sum + item.draws, 0);
  run.begin = () =>
    new Promise((resolve) => {
      run.pointerCount = 0;
      run.rows = [];
      function frame() {
        run.rows.push([performance.now(), run.count(), run.pointerCount]);
        run.raf = requestAnimationFrame(frame);
        if (run.rows.length === 1) resolve();
      }
      requestAnimationFrame(frame);
    });
  run.end = () =>
    new Promise((resolve) =>
      requestAnimationFrame(() => {
        cancelAnimationFrame(run.raf);
        resolve({ rows: run.rows, contexts: [...renders.values()] });
      }),
    );
}

function summarize({ rows, contexts }) {
  const intervals = rows.slice(1).map(([time], i) => time - rows[i][0]);
  const sorted = [...intervals].sort((a, b) => a - b);
  const pct = (p) => round(sorted[Math.ceil(sorted.length * p) - 1]);
  const duration = rows.at(-1)[0] - rows[0][0];
  const drawn = rows.slice(1).filter(([, draws], i) => draws > rows[i][1]).length;
  return {
    durationMs: round(duration),
    moves: rows.at(-1)[2],
    intervals: intervals.length,
    medianMs: pct(0.5),
    p95Ms: pct(0.95),
    worstMs: pct(1),
    over50ms: intervals.filter((ms) => ms > 50).length,
    rafPerSecond: round((intervals.length * 1000) / duration),
    intervalsWithDraws: drawn,
    drawnIntervalsPerSecond: round((drawn * 1000) / duration),
    glCalls: rows.at(-1)[1] - rows[0][1],
    contexts,
  };
}

async function settle(page) {
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  );
}

async function camera(page) {
  return page
    .locator(globe)
    .first()
    .evaluate((element) => {
      const { mode, zoom, lon, lat } = element.dataset;
      return { mode, zoom, lon, lat };
    });
}

async function step(page) {
  // Capturing listener: no CDP or actionability delay included in the clock.
  // Stop after the rendered week marker changes and two rAF callbacks pass.
  await page.evaluate(() => {
    const current = () =>
      document.querySelector('#next[data-week], #globe[data-week], [data-week]')?.dataset.week ?? null;
    const state = (window.__hlBench.step = { before: current() });
    document.addEventListener(
      'click',
      function begin(e) {
        if (!e.target.closest('#next')) return;
        document.removeEventListener('click', begin, true);
        const t0 = performance.now();
        const done = () => {
          state.after = current();
          state.commitMs = performance.now() - t0;
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              state.totalMs = performance.now() - t0;
            }),
          );
        };
        if (state.before === null) return queueMicrotask(done);
        const observer = new MutationObserver(() => {
          const next = current();
          if (next === null || state.before === next) return;
          observer.disconnect();
          done();
        });
        observer.observe(document.documentElement, {
          subtree: true,
          childList: true,
          attributes: true,
          attributeFilter: ['data-week'],
        });
      },
      true,
    );
  });
  await page.locator('#next').click();
  await page.waitForFunction(() => window.__hlBench.step.totalMs !== undefined);
  const value = await page.evaluate(() => window.__hlBench.step);
  return { ...value, commitMs: round(value.commitMs), totalMs: round(value.totalMs) };
}

async function exercise(page, report, screenshot, bounds) {
  const { errors } = report;
  const cameraBase = report.zoomed;
  report.layers = [];
  for (let i = 0; i < 10; i++) {
    await page
      .locator('[data-layer="' + i + '"]')
      .first()
      .click();
    await settle(page);
    const snapshot = await camera(page);
    report.layers.push(snapshot.mode);
    for (const key of ['zoom', 'lon', 'lat']) {
      if (snapshot[key] !== cameraBase[key]) errors.push('Camera changed in mode ' + i + ' (' + key + ')');
    }
  }
  if (new Set(report.layers).size !== 10 || report.layers.includes(undefined))
    errors.push('Map did not expose ten distinct modes');
  await page.locator('[data-layer="0"]').first().click();
  report.sections = {};
  for (const section of ['politics', 'economy', 'diplomacy', 'military', 'logistics', 'research', 'world']) {
    await page
      .locator('[data-section="' + section + '"]')
      .first()
      .click();
    await settle(page);
    const dims = await bounds();
    report.sections[section] = [dims.horizontalOverflow, dims.verticalOverflow];
    if (dims.horizontalOverflow || dims.verticalOverflow) errors.push('Document overflow in ' + section);
    if (['politics', 'economy', 'military'].includes(section)) {
      await page.waitForTimeout(250);
      await screenshot(section);
    }
  }
  report.week = await step(page);
  const { before, after } = report.week;
  if (before === null || after === null || Number(after) !== Number(before) + 1)
    errors.push('Unverified single week increment');
  await page.locator('#home').click();
  await page.locator('#resume').click();
  await page.locator('#next').waitFor({ state: 'visible' });
  report.resumedWeek = await page.evaluate(
    () => document.querySelector('#next[data-week], #globe[data-week], [data-week]')?.dataset.week ?? null,
  );
  if (report.resumedWeek !== after) errors.push('Week changed on resume');
}

async function test(browser, dist, output, [width, height]) {
  const id = width + 'x' + height;
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    serviceWorkers: 'block',
  });
  const errors = [],
    loaded = new Map();
  await context.route('**/*', async (route) => {
    try {
      const url = new URL(route.request().url());
      if (url.origin !== origin || !url.pathname.startsWith(base))
        throw Error('External or unexpected URL ' + url.origin + url.pathname);
      const relative = decodeURIComponent(url.pathname.slice(base.length)) || 'index.html';
      const file = await fs.realpath(path.join(dist, relative));
      const target = path.relative(dist, file);
      if (target.startsWith('..') || path.isAbsolute(target)) throw Error('Outside build');
      loaded.set(target, (await fs.stat(file)).size);
      await route.fulfill({ path: file });
    } catch (e) {
      errors.push(e.message);
      await route.abort();
    }
  });
  await context.addInitScript(observe);
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  const screenshot = (label) => page.screenshot({ path: path.join(output, id + '-' + label + '.png') });
  const bounds = () =>
    page.evaluate(() => ({
      horizontalOverflow: document.documentElement.scrollWidth - innerWidth,
      verticalOverflow: document.documentElement.scrollHeight - innerHeight,
      canvases: [...document.querySelectorAll('canvas')]
        .filter((c) => c.clientWidth && c.clientHeight)
        .map((c) => [c.width, c.height]),
    }));
  const report = { id, quality, errors };
  try {
    await page.goto(origin + entry);
    if (start) await page.locator(start).first().waitFor({ state: 'visible' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(600);
    await screenshot('home');
    report.home = await bounds();
    report.fcpMs = await page.evaluate(
      () => performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null,
    );
    await page.locator(start).first().click();
    await page.locator('#launch').waitFor({ state: 'visible' });
    await page.waitForTimeout(800);
    await screenshot('atlas');
    report.globe = await camera(page);
    await page.mouse.move(width * 0.58, height * 0.5);
    await page.mouse.down();
    await page.mouse.move(width * 0.6, height * 0.51, { steps: 5 });
    await page.evaluate(() => window.__hlBench.begin());
    await page.mouse.move(width * 0.73, height * 0.52, { steps: 36 });
    const rotation = await page.evaluate(() => window.__hlBench.end());
    await page.mouse.up();
    report.rotation = summarize(rotation);
    await settle(page);
    if (report.rotation.glCalls === 0 || report.globe.lon === (await camera(page)).lon)
      errors.push('Globe failed to rotate');
    await fs.writeFile(path.join(output, id + '-rotation.json'), JSON.stringify(rotation));
    await page.keyboard.press('r');
    await page.mouse.click(width * 0.58, height * 0.46);
    await page.mouse.click(width * 0.68, height * 0.53);
    if (!/km/.test(await page.locator('.distance').innerText())) errors.push('Distance not shown');
    await page.keyboard.press('Escape');
    await page.locator('#launch').click();
    await page.locator('#next').waitFor({ state: 'visible' });
    if (quality !== 'default') {
      await page.locator('#settings').click();
      await page
        .locator('[data-quality="' + quality + '"]')
        .first()
        .click();
      await page.keyboard.press('Escape');
    }
    const canvas = page.locator(globe).first();
    await canvas.waitFor({ state: 'visible' });
    await page.waitForFunction(() => window.__hlBench.count() > 0);
    await page.waitForTimeout(1150);
    report.world = await bounds();
    await screenshot('world');
    report.initial = await camera(page);
    if ((await page.locator('#globe').getAttribute('data-renderer')) !== 'webgl2') errors.push('WebGL2 expected');
    const box = await canvas.boundingBox();
    const y = Math.round(box.y + box.height * 0.5);
    const x = (fraction) => Math.round(box.x + box.width * fraction);
    report.idleDrawsIn500ms = -(await page.evaluate(() => window.__hlBench.count()));
    await page.waitForTimeout(500);
    report.idleDrawsIn500ms += await page.evaluate(() => window.__hlBench.count());
    // Real Playwright mouse drag. The event delivery rate includes protocol overhead.
    await page.mouse.move(x(0.53), y);
    await page.mouse.down();
    await page.mouse.move(x(0.54), y, { steps: 8 });
    await page.evaluate(() => window.__hlBench.begin());
    await page.mouse.move(x(0.68), y, { steps: 72 });
    const frames = await page.evaluate(() => window.__hlBench.end());
    await page.mouse.up();
    await fs.writeFile(path.join(output, id + '-frames.json'), JSON.stringify(frames));
    report.drag = summarize(frames);
    if (report.drag.glCalls === 0 || !report.drag.moves) errors.push('No WebGL draws or pointer moves during drag');
    await page.waitForTimeout(500);
    await screenshot('rotated');
    report.rotated = await camera(page);
    if (report.initial.lon !== undefined && report.initial.lon === report.rotated.lon)
      errors.push('Longitude unchanged after drag');
    await page.mouse.move(x(0.58), y);
    const before = await page.evaluate(() => window.__hlBench.count());
    await page.mouse.wheel(0, -450);
    await page.waitForTimeout(850);
    report.wheelDraws = (await page.evaluate(() => window.__hlBench.count())) - before;
    if (!report.wheelDraws) errors.push('No WebGL draws after wheel');
    await screenshot('zoom');
    report.zoomed = await camera(page);
    if (report.zoomed.zoom === report.rotated.zoom) errors.push('Zoom unchanged after wheel');
    await exercise(page, report, screenshot, bounds);
    report.uniqueAssetBytes = [...loaded.values()].reduce((a, b) => a + b, 0);
    const hash = createHash('sha256');
    for (const file of [...loaded.keys()].sort()) hash.update(await fs.readFile(path.join(dist, file)));
    report.loadedBytesSha256 = hash.digest('hex');
    if (report.home.horizontalOverflow || report.world.horizontalOverflow)
      errors.push('Document wider than viewport');
  } catch (e) {
    errors.push(e.message);
    await screenshot('failure').catch(() => {});
  } finally {
    await context.close();
  }
  return report;
}

async function main() {
  if (!process.argv[2]) throw Error('Expected path to compiled desktop build');
  const dist = await fs.realpath(process.argv[2]);
  const output = process.argv[3] || (await fs.mkdtemp(path.join(os.tmpdir(), 'heartland-qa-')));
  await fs.mkdir(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: env.HEARTLAND_CHROMIUM, headless: true, args: flags });
  const stats = {
    chromium: browser.version(),
    platform: os.platform(),
    arch: os.arch(),
    node: process.version,
    runs: [],
  };
  try {
    for (const size of viewports) {
      const result = await test(browser, dist, output, size);
      stats.runs.push(result);
      console.log(JSON.stringify(result));
      if (result.errors.length) process.exitCode = 1;
    }
    await fs.writeFile(path.join(output, 'summary.json'), JSON.stringify(stats, null, 2));
    console.log('Reports and captures:', output);
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
