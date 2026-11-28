const assert = require('node:assert/strict');
const { mkdir } = require('node:fs/promises');
const { join } = require('node:path');
const { chromium } = require(process.env.HEARTLAND_PLAYWRIGHT_MODULE || 'playwright');

const url = process.env.HEARTLAND_PREVIEW_URL || 'http://127.0.0.1:4195/heartland/';
const screenshotDirectory = process.env.HEARTLAND_BROWSER_OUTPUT;
const button = (page, name) => page.getByRole('button', { name, exact: true });
const wait = (page, expression) => page.waitForFunction(expression, null, { timeout: 30000 });
const screenshot = (page, name) => screenshotDirectory
  ? page.screenshot({ path: join(screenshotDirectory, name + '.png') }) : Promise.resolve();

async function verifyButtons(bar, labels) {
  const targets = await bar.getByRole('button').evaluateAll(nodes => nodes.map(node => {
    const rect = node.getBoundingClientRect();
    return {
      label: node.innerText.replace(/^[▱△⇢⌂ⓘ]\s*/, '').trim(),
      reached: node.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)),
      fits: rect.left >= 0 && rect.right <= innerWidth + 1 && rect.top >= 0 && rect.bottom <= innerHeight + 1,
    };
  }));
  assert.deepEqual(targets.map(target => target.label), labels);
  assert.ok(targets.every(target => target.reached && target.fits), JSON.stringify(targets));
}

// Check actual hit targets before any Playwright action can scroll them into view.
async function checkBars(page, campaign, detailed = false) {
  const map = page.getByRole('navigation', { name: 'Map tools' });
  const expected = ['Map', 'Terrain', 'Orders', 'Home', 'Details'];
  await verifyButtons(map, expected);
  assert.equal(await button(page, 'Show orders').isEnabled(), detailed);
  assert.equal(await button(page, 'Home territory').isEnabled(), campaign);
  if (campaign) await verifyButtons(page.getByRole('navigation', { name: 'Game sections' }),
    ['World', 'Politics', 'Economy', 'Diplomacy', 'Military']);
  assert.ok(await map.evaluate(node => Math.abs(node.getBoundingClientRect().top -
    node.parentElement.querySelector('.atlas-frame').getBoundingClientRect().bottom) <= 1));
  assert.ok(await page.evaluate(() => scrollY === 0 && document.documentElement.scrollHeight <= innerHeight + 1));
}

async function checkResizedBars(page, width, height, campaign, detailed) {
  await checkBars(page, campaign, detailed);
  await page.setViewportSize({ width, height: height - 60 });
  await checkBars(page, campaign, detailed);
  await page.setViewportSize({ width, height });
  await checkBars(page, campaign, detailed);
}

async function run(browser, width, height, rate) {
  const suffix = `${width}x${height}${rate > 1 ? '-slow' : ''}`;
  const page = await browser.newPage({ viewport: { width, height }, isMobile: width < 850, hasTouch: true });
  const cdp = await page.context().newCDPSession(page);
  if (rate > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    for (const name of ['indexedDB', 'localStorage', 'sessionStorage']) {
      Object.defineProperty(window, name, { get() { throw new Error('Unexpected access to ' + name); } });
    }
    let draws = 0;
    const observer = requestAnimationFrame;
    window.requestAnimationFrame = callback => observer(time => { draws++; callback(time); });
    window.geoFrames = () => draws;
    window.geoBlends = [];
    window.projectionSamples = [];
    new MutationObserver(records => {
      for (const { target } of records) {
        const blend = Number(target.dataset.flatBlend);
        window.geoBlends.push(blend);
        window.projectionSamples.push({ time: performance.now(), projection: target.dataset.projection, blend });
      }
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-flat-blend', 'data-projection'] });
  });
  const started = performance.now();
  await page.goto(url);
  await wait(page, () => document.querySelector('.atlas-frame')?.getAttribute('aria-busy') === 'false');
  const initialMs = performance.now() - started;
  const viewport = page.locator('.atlas-viewport');
  const globe = await viewport.elementHandle();
  await checkResizedBars(page, width, height, false, false);
  await screenshot(page, `geo01-initial-${suffix}`);
  await button(page, 'Map').click();
  const names = page.getByLabel('Country names at close zoom');
  await names.uncheck();
  await names.check();
  await button(page, 'Map').click();
  const terrain = button(page, 'Physical terrain');
  await terrain.click();
  assert.equal(await terrain.getAttribute('aria-pressed'), 'true');
  await terrain.click();
  await button(page, 'Details').click();
  assert.ok(await page.getByRole('heading', { name: 'World atlas' }).isVisible());
  await page.locator('#atlas-information summary').click();
  assert.match(await page.locator('#atlas-information').innerText(), /not military ownership/);
  await button(page, 'Close panel').click();
  const firstLon = Number(await viewport.getAttribute('data-longitude'));
  const box = await viewport.boundingBox();
  await page.mouse.move(box.x + box.width * .40, box.y + box.height * .42);
  const rotated = performance.now();
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * .60, box.y + box.height * .42, { steps: 8 });
  await page.mouse.up();
  assert.notEqual(Number(await viewport.getAttribute('data-longitude')), firstLon);
  const dragMs = performance.now() - rotated;
  assert.equal(Number(await viewport.getAttribute('data-bearing')), 0);
  const limit = await viewport.evaluate(node => {
    const before = [node.dataset.longitude, node.dataset.latitude, window.scrollY];
    const events = ['wheel', 'gesturestart', 'gesturechange', 'gestureend', 'touchmove'].map(type => {
      const e = type === 'wheel' ? new WheelEvent(type, { deltaY: 150, cancelable: true }) : new Event(type, { cancelable: true });
      return node.dispatchEvent(e);
    });
    return {before, after: [node.dataset.longitude, node.dataset.latitude, window.scrollY], events};
  });
  assert.deepEqual(limit.before, limit.after);
  assert.ok(limit.events.every(allowed => !allowed));
  const wheelMs = await viewport.evaluate(node => new Promise(resolve => {
    const rect = node.getBoundingClientRect();
    const start = performance.now();
    node.dispatchEvent(new WheelEvent('wheel', { deltaY: -60, clientX: rect.x + rect.width / 2, clientY: rect.y + rect.height / 2, cancelable: true }));
    requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now() - start)));
  }));
  await button(page, 'Reset atlas view').click();

  await button(page, 'New game').click();
  const country = page.getByLabel('Player country', { exact: true });
  await country.locator('option[value=fra]').waitFor({ state: 'attached' });
  await checkResizedBars(page, width, height, false, false);
  const hit = await viewport.evaluate(node => {
    const rect = node.getBoundingClientRect();
    const radians = Math.PI / 180;
    const lon = (2 - Number(node.getAttribute('data-longitude'))) * radians;
    const lat = 46 * radians, focus = Number(node.getAttribute('data-latitude')) * radians;
    const radius = Math.min(rect.width, rect.height) * .42 * Number(node.getAttribute('data-zoom'));
    return { x: rect.x + rect.width / 2 + radius * Math.cos(lat) * Math.sin(lon),
      y: rect.y + rect.height / 2 - radius * (Math.sin(lat) * Math.cos(focus) - Math.cos(lat) * Math.cos(lon) * Math.sin(focus)) };
  });
  await page.touchscreen.tap(hit.x, hit.y);
  await page.waitForFunction(() => document.querySelector('#player-country')?.value === 'fra');
  assert.equal(await viewport.evaluate((node, initial) => node === initial, globe), true);
  const transition = performance.now();
  await button(page, 'Start local scenario').click();
  await page.locator('.europe-provinces path[data-province]').first().waitFor({ state: 'visible' });
  await wait(page, () => document.querySelector('.atlas-viewport')?.getAttribute('data-flat-blend') === '1');
  await page.locator('[data-geo-counter]').first().waitFor();
  const detailMs = performance.now() - transition;
  const dissolveMs = await page.evaluate(() => {
    const first = window.projectionSamples.find(sample => sample.projection === 'flat');
    const last = window.projectionSamples.find(sample => sample.projection === 'flat' && sample.blend === 1);
    return first && last ? last.time - first.time : null;
  });
  const intermediateBlend = await page.evaluate(() => window.geoBlends.some(value => value > 0 && value < 1));
  if (rate === 1) assert.ok(intermediateBlend);
  assert.equal(await page.locator('.europe-provinces path[data-province]').count(), 46);
  assert.equal(await viewport.evaluate((node, initial) => node === initial, globe), true);
  assert.equal(await page.locator('[data-geo-order]').count(), 0);
  assert.equal(await page.locator('[data-geo-counter]').count() > 0, true);
  const bounds = await page.evaluate(() => {
    const rect = selector => document.querySelector(selector).getBoundingClientRect();
    return { pageHeight: document.documentElement.scrollHeight, height: innerHeight,
      navEnd: rect('.geographic-game .game-nav').bottom, map: rect('.campaign-atlas .atlas-frame').height,
      tools: rect('.geo-toolbar').top, mapEnd: rect('.campaign-atlas .atlas-frame').bottom };
  });
  assert.ok(bounds.pageHeight <= bounds.height + 1 && bounds.navEnd <= bounds.height + 1);
  assert.ok(bounds.map > bounds.height * .50 && Math.abs(bounds.tools - bounds.mapEnd) <= 1);
  await checkResizedBars(page, width, height, true, true);
  assert.ok(await button(page, 'Next week').isVisible());
  assert.equal(await page.locator('.geo-drawer').count(), 0);
  const panelStart = performance.now();
  await button(page, 'Details').click();
  await page.locator('.geo-drawer').waitFor();
  const detailsMs = performance.now() - panelStart;
  await screenshot(page, `geo01-details-${suffix}`);
  const closeStart = performance.now();
  await button(page, 'Close panel').click();
  const dismissMs = performance.now() - closeStart;
  await button(page, 'Map').click();
  const layer = page.getByLabel('Territorial control shading');
  await layer.uncheck();
  assert.ok(await page.locator('[data-province][fill-opacity="0"]').count() >= 45);
  await layer.check();
  await button(page, 'Close panel').click();
  await button(page, 'Terrain').click();
  assert.equal(await button(page, 'Terrain').getAttribute('aria-pressed'), 'true');
  await button(page, 'Terrain').click();
  await screenshot(page, `geo01-detail-${suffix}`);

  const tapped = performance.now();
  await page.locator('[data-geo-counter]').first().click();
  await page.locator('.geo-counter-detail').waitFor();
  const selectionMs = performance.now() - tapped;
  const roster = page.locator('.geo-counter-detail li button');
  for (const entry of (await roster.all()).slice(0, 2)) if (await entry.getAttribute('aria-pressed') === 'false') await entry.click();
  const selected = await page.locator('.geo-counter-detail li button[aria-pressed=true]').count();
  assert.ok(selected >= 1);
  await screenshot(page, `geo01-selection-${suffix}`);
  await button(page, 'Close formations').click();
  const firstGroup = page.locator('[data-geo-counter]').first();
  const firstIds = (await firstGroup.getAttribute('data-members')).split(' ');
  const other = page.locator('[data-geo-counter]').nth(1);
  await other.click();
  const another = page.locator('.geo-counter-detail li button').first();
  if (await another.getAttribute('aria-pressed') === 'false') await another.click();
  const selectedInOther = await other.getAttribute('data-representative');
  assert.ok(!firstIds.includes(selectedInOther));
  await button(page, 'Close formations').click();
  await screenshot(page, `geo01-selected-flags-${suffix}`);
  await button(page, 'Home territory').click();
  assert.ok(await page.locator('[data-geo-counter][aria-pressed=true]').count() >= 2);
  const expectedIds = [...firstIds.slice(0, 2), selectedInOther];
  await button(page, 'Show orders').click();
  assert.ok(await page.locator('[data-geo-order=reinforce]').count());
  assert.ok(await page.locator('[data-geo-order=retreat]').count());
  assert.ok(await page.locator('[data-geo-counter]').count());
  await screenshot(page, `geo01-orders-${suffix}`);
  await button(page, 'Hide orders').click();
  assert.equal(await page.locator('[data-geo-order]').count(), 0);

  await page.waitForTimeout(600);
  const beforeIdle = await page.evaluate(() => window.geoFrames());
  await page.waitForTimeout(350);
  const idleFrames = await page.evaluate(() => window.geoFrames()) - beforeIdle;
  const beforeZoom = performance.now();
  while (await viewport.getAttribute('data-projection') === 'flat') await button(page, 'Zoom out atlas').click();
  await wait(page, () => document.querySelector('.atlas-viewport')?.getAttribute('data-flat-blend') === '0');
  const zoomOutMs = performance.now() - beforeZoom;
  assert.equal(await page.locator('[data-geo-counter]').count(), 0);
  await checkBars(page, true, false);
  await screenshot(page, `geo01-globe-near-${suffix}`);
  await button(page, 'Reset atlas view').click();
  await wait(page, () => document.querySelector('.atlas-viewport')?.getAttribute('data-zoom') === '1');
  await screenshot(page, `geo01-globe-${suffix}`);

  const sections = page.getByRole('navigation', { name: 'Game sections' });
  const sectionNames = ['World', 'Politics', 'Economy', 'Diplomacy', 'Military'];
  for (const name of sectionNames.slice(1, 4)) {
    await button(page, name).click();
    assert.equal(await button(page, name).getAttribute('aria-current'), 'page');
    await verifyButtons(sections, sectionNames);
  }
  await button(page, 'Military').click();
  const selectedBefore = await page.locator('.geo-military-selection summary').textContent();
  assert.match(selectedBefore, /[1-9]/);
  await page.locator('.geo-military-selection summary').click();
  const checked = page.locator('.geo-military-selection input:checked');
  assert.equal(await checked.count(), expectedIds.length);
  const actualIds = await checked.evaluateAll(inputs => inputs.map(input => input.value).sort());
  assert.deepEqual(actualIds, expectedIds.sort());
  await screenshot(page, `geo01-military-${suffix}`);
  const toLocate = page.locator('.geo-military-selection li').filter({ has: page.locator(`input[value="${selectedInOther}"]`) });
  await toLocate.getByRole('button').click();
  await wait(page, () => document.querySelector('.atlas-viewport')?.getAttribute('data-flat-blend') === '1');
  await page.locator('[data-geo-counter]').first().waitFor();
  await button(page, 'Details').click();
  assert.equal(await page.locator('[data-located=true]').getAttribute('data-representative'), selectedInOther);
  const currentProvince = await page.getByLabel('Province', { exact: true }).inputValue();
  assert.equal(currentProvince, selectedInOther.split('-division-')[0]);
  const oldWidth = (await viewport.boundingBox()).width;
  const resized = performance.now();
  await page.setViewportSize({ width: height, height: width });
  await page.waitForFunction(width => {
    const rect = document.querySelector('.atlas-viewport')?.getBoundingClientRect();
    return rect && Math.abs(rect.width - width) > 20;
  }, oldWidth);
  const resizeMs = performance.now() - resized;
  assert.equal(await page.getByLabel('Province', { exact: true }).inputValue(), currentProvince);
  await button(page, 'Close panel').click();
  await button(page, 'Military').click();
  assert.equal(await checked.count(), expectedIds.length);
  await checked.first().uncheck();
  assert.equal(await checked.count(), expectedIds.length - 1);
  await button(page, 'Clear selection').click();
  assert.equal(await checked.count(), 0);
  await button(page, 'Return to map').click();
  assert.equal(await page.locator('[data-geo-counter][aria-pressed=true]').count(), 0);
  await button(page, 'Details').click();
  await page.getByRole('button', { name: /Select available divisions/ }).click();
  await button(page, 'Close panel').click();
  assert.ok(await page.locator('[data-geo-counter][aria-pressed=true]').count() >= 1);
  while (Number(await viewport.getAttribute('data-zoom')) < 24) await button(page, 'Zoom in atlas').click();
  const separated = page.locator(`[data-geo-counter][data-members="${selectedInOther}"]`);
  await separated.waitFor();
  assert.equal(await separated.locator('.flag-counter small').count(), 0);
  assert.match(await separated.locator('.flag-counter b').innerText(), /^\d+$/);
  assert.equal(await separated.getAttribute('aria-pressed'), 'true');
  await screenshot(page, `geo01-individual-${suffix}`);
  assert.deepEqual(errors, []);
  const memory = await cdp.send('Runtime.getHeapUsage');
  console.log(JSON.stringify({ width, height, rate, initialMs, dragMs, wheelMs, detailMs, dissolveMs, selectionMs, detailsMs, dismissMs, zoomOutMs, resizeMs, idleFrames,
    intermediateBlend, heapMiB: memory.usedSize / 1048576 }));
  await page.close();
}

(async () => {
  if (screenshotDirectory) await mkdir(screenshotDirectory, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.HEARTLAND_CHROMIUM, args: ['--enable-unsafe-swiftshader'] });
  try {
    await run(browser, 375, 667, 1);
    await run(browser, 667, 375, 1);
    await run(browser, 1280, 800, 1);
    if (process.argv.includes('--throttled')) await run(browser, 375, 667, 6);
    const page = await browser.newPage({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true });
    await page.goto(url + '?marker-stress=90');
    await button(page, 'New game').click();
    await page.getByLabel('Player country', { exact: true }).selectOption('fra');
    const markerStart = performance.now();
    await button(page, 'Start local scenario').click();
    const counters = page.locator('.geo-counters[data-marker-roster="90"]');
    await counters.waitFor();
    await page.waitForFunction(() => Number(document.querySelector('[data-marker-roster="90"]')?.getAttribute('data-marker-visible')) === 90);
    const detailMs = performance.now() - markerStart;
    const markerFramesMs = await counters.evaluate(() => new Promise(resolve => {
      const started = performance.now();
      requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now() - started)));
    }));
    await screenshot(page, 'geo01-marker-stress');
    console.log(JSON.stringify({ stress: 'synthetic 90 markers', detailMs, markerFramesMs,
      visible: Number(await counters.getAttribute('data-marker-visible')) }));
    await page.close();
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
