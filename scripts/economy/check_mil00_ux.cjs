// Run against the isolated mil00-ux-local build. All commands go through the public UI.
// HEARTLAND_BROWSER_OUTPUT optionally writes unaltered CSS-resolution screenshots.
// --bench runs the existing 156-week solver benchmarks separately in clean browser pages.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require(process.env.HEARTLAND_PLAYWRIGHT_MODULE || 'playwright');
const url = process.env.HEARTLAND_PREVIEW_URL || 'http://127.0.0.1:4198/heartland/';
const output = process.env.HEARTLAND_BROWSER_OUTPUT;
const layouts = { portrait: [375, 667], landscape: [667, 375], desktop: [1280, 800] };
const button = (page, name) => page.getByRole('button', { name, exact: true });
const ids = { 12: 'fra-ara-division-1', 13: 'fra-ara-division-2', 14: 'fra-se-division-1' };
const checkbox = (page, number) => page.getByRole('checkbox', { name: 'Select division ' + number, exact: true });
async function openDetails(page, title) {
  const summary = page.locator('summary').filter({ hasText: title }).first();
  if (!await summary.evaluate(s => s.parentElement.open)) await summary.click();
}
async function capture(page, name) {
  if (output) await page.screenshot({ path: path.join(output, name + '.png'), scale: 'css' });
}
async function mapPick(page, number) {
  const marker = page.locator('[data-geo-counter][data-members~="' + ids[number] + '"]');
  await marker.tap();
  const pick = page.locator('.geo-counter-detail [data-unit="' + ids[number] + '"]');
  await pick.tap();
  assert.equal(await pick.getAttribute('aria-pressed'), 'true');
  await button(page, 'Close panel').tap();
}
async function formations(page, numbers) {
  await openDetails(page, 'Choose formations');
  for (const n of [12, 13, 14]) assert.equal(await checkbox(page, n).isChecked(), numbers.includes(n), 'Division ' + n);
}
async function selectedFlags(page, numbers) {
  for (const number of numbers) assert.equal(await page.locator('[data-geo-counter][data-members~="' + ids[number] + '"]').getAttribute('aria-pressed'), 'true');
}
async function changeAction(page, kind, target) {
  await page.getByRole('combobox', { name: 'Action', exact: true }).selectOption(kind);
  if (target) await page.getByRole('combobox', { name: 'Destination', exact: true }).selectOption(target);
}
async function overlay(page, kind, minimum = 1) {
  const markers = page.locator('.geo-counters');
  const idsBefore = await markers.getAttribute('data-marker-visible');
  assert.ok(Number(idsBefore) > 0);
  assert.equal(await page.locator('.geo-orders').count(), 0);
  await button(page, 'Show orders').tap();
  await page.waitForFunction(([k, n]) => document.querySelectorAll('[data-geo-order="' + k + '"]').length >= n, [kind, minimum]);
  assert.equal(await page.locator('[data-geo-order][data-fixture]').count(), 0);
  assert.equal(await markers.getAttribute('data-marker-visible'), idsBefore);
  await button(page, 'Hide orders').tap();
  assert.equal(await page.locator('.geo-orders').count(), 0);
  assert.equal(await markers.getAttribute('data-marker-visible'), idsBefore);
}
async function checkOpeningBadges(page) {
  const routes = await page.locator('.geo-orders [data-geo-order=attack]').evaluateAll(nodes => {
    const viewport = document.querySelector('.atlas-viewport').getBoundingClientRect();
    const flags = [...document.querySelectorAll('.geo-counters .flag-counter')].map(node => node.getBoundingClientRect());
    const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    return nodes.map(route => {
      const badge = route.querySelector('[data-route-badge]');
      const arrow = badge?.querySelector('[data-route-direction]')?.getBoundingClientRect();
      if (!badge) return { fullBadge: false, flagCollisions: null, direction: false };
      const box = badge.getBoundingClientRect();
      return {
        fullBadge: box.width > 0 && box.height > 0 && box.left >= viewport.left && box.top >= viewport.top &&
          box.right <= viewport.right && box.bottom <= viewport.bottom,
        flagCollisions: flags.filter(flag => overlaps(box, flag)).length,
        direction: Boolean(arrow && arrow.width > 1 && arrow.height > 1),
      };
    });
  });
  assert.equal(routes.length, 2);
  assert.ok(routes.every(r => r.fullBadge && r.flagCollisions === 0 && r.direction), JSON.stringify(routes));
}
async function report(page, week, expected, screenshotName, open) {
  await button(page, 'Next week').tap();
  await page.getByRole('heading', { name: 'Week ' + week + ' report', exact: true }).waitFor();
  await openDetails(page, 'Military and territorial control');
  const results = page.getByRole('list', { name: 'Military and territorial events' });
  const text = await results.innerText();
  assert.match(text, expected);
  if (screenshotName) {
    await results.scrollIntoViewIfNeeded();
    await capture(page, screenshotName);
  }
  if (open === 'engagement') {
    await results.getByRole('button', { name: 'Inspect engagement', exact: true }).first().tap();
    await page.locator('#section-military:visible details[data-front-id][open]').waitFor();
  } else if (open === 'province') {
    await results.getByRole('button', { name: /^View / }).first().tap();
    await page.waitForFunction(() => document.querySelector('.game-nav [aria-current=page]')?.textContent === 'World');
    await button(page, 'Details').tap();
    assert.match(await page.locator('.geo-drawer').innerText(), /Nord-Ovest/);
    await button(page, 'Close panel').tap();
  } else await button(page, 'Back from Week ' + week + ' report').tap();
  return text;
}
async function start(page) {
  await page.goto(url);
  await button(page, 'New game').tap();
  await page.getByLabel('Player country', { exact: true }).selectOption('fra');
  await button(page, 'Start strategic review match').tap();
  await page.waitForFunction(() => Number(document.querySelector('.geo-counters')?.dataset.markerVisible) === 15);
}

async function scene(browser, name, size) {
  const page = await browser.newPage({ viewport: { width: size[0], height: size[1] }, isMobile: name !== 'desktop', hasTouch: true });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const storageAccesses = [];
  await page.exposeFunction('unexpectedReviewStorage', key => storageAccesses.push(key));
  await page.addInitScript(() => {
    for (const key of ['indexedDB', 'localStorage', 'sessionStorage']) Object.defineProperty(window, key, {
      get() {
        void window.unexpectedReviewStorage(key);
        throw Error('Review accessed ' + key);
      },
    });
  });
  try {
    await start(page);
    await mapPick(page, 12);
    await mapPick(page, 14);
    await selectedFlags(page, [12, 14]);
    await button(page, 'Military').tap();
    await formations(page, [12, 14]);
    assert.ok((await page.locator('.command-roster input').evaluateAll(nodes => nodes.map(n => n.value))).every(id => id.startsWith('fra-')));
    await checkbox(page, 14).scrollIntoViewIfNeeded();
    await capture(page, name + '-formation-picker');
    await button(page, 'Locate Division 12').tap();
    await page.locator('[data-geo-counter][data-located=true][data-representative="' + ids[12] + '"]').waitFor();
    await button(page, 'Home territory').tap();
    await page.waitForFunction(() => Number(document.querySelector('.geo-counters')?.dataset.markerVisible) === 15);
    await button(page, 'Military').tap();
    await formations(page, [12, 14]);
    await checkbox(page, 12).tap();
    await checkbox(page, 13).tap();
    await button(page, 'World').tap();
    await selectedFlags(page, [13, 14]);
    await button(page, 'Military').tap();
    await formations(page, [13, 14]);
    await checkbox(page, 13).tap();
    await checkbox(page, 12).tap();
    await changeAction(page, 'defend');
    await button(page, 'Stage collective order').tap();
    await button(page, 'Cancel pending order').tap();
    assert.equal(await page.locator('[data-bundle-id]').count(), 0);
    await formations(page, [12, 14]);
    await button(page, 'Stage collective order').tap();
    await changeAction(page, 'move', 'fra-cen');
    await formations(page, [12, 14]);
    await checkCommands(page, name);
    assert.deepEqual(errors, []);
    assert.deepEqual(storageAccesses, []);
    console.log('PASS ' + name + ' · shared selection, atomic drafts, all five actions, routes, reports, checkpoint');
  } catch (error) {
    await capture(page, name + '-failure');
    console.error((await page.locator('body').innerText()).slice(-1800));
    throw error;
  } finally { await page.close(); }
}

async function checkCommands(page, name) {
  const bundle = page.locator('[data-bundle-id]');
  const fronts = page.locator('[data-front-id]');
  const stage = button(page, 'Stage collective order');
  const confirm = button(page, 'Confirm replacement');
  assert.equal(await bundle.count(), 1);
  const oldId = await bundle.getAttribute('data-bundle-id');
  assert.match(await bundle.innerText(), /Defend/);
  const restriction = page.getByRole('list', { name: 'Eligibility restrictions' });
  assert.equal(await restriction.locator('li').count(), 1);
  assert.match(await restriction.innerText(), /Division 14/);
  assert.match(await page.locator('.command-total').innerText(), /2 selected.*50,000/);
  await stage.tap();
  assert.match(await page.locator('.command-panel').innerText(), /Order rejected/);
  assert.equal(await bundle.getAttribute('data-bundle-id'), oldId);
  await capture(page, name + '-rejected-bundle');

  await changeAction(page, 'move', 'fra-occ');
  await stage.tap();
  await button(page, 'Keep existing orders').tap();
  assert.equal(await bundle.getAttribute('data-bundle-id'), oldId);
  await stage.tap();
  await confirm.tap();
  assert.equal(await bundle.count(), 1);
  assert.match(await bundle.innerText(), /Move/);
  assert.notEqual(await bundle.getAttribute('data-bundle-id'), oldId);
  await button(page, 'World').tap();
  await overlay(page, 'move', 2);
  await button(page, 'Military').tap();
  await changeAction(page, 'attack', 'ita-no');
  await button(page, 'Select all eligible').tap();
  assert.equal(await page.locator('.command-roster input:checked').count(), 4);
  await button(page, 'Clear selection').tap();
  assert.equal(await page.locator('.command-roster input:checked').count(), 0);
  await checkbox(page, 12).tap();
  await checkbox(page, 14).tap();
  assert.match(await page.locator('.command-confirm').innerText(), /Executes during Week 1/);
  assert.match(await page.locator('.command-confirm').innerText(), /Week 1 report/);
  const members = await page.locator('.command-members').innerText();
  assert.match(members, /Division 12/);
  assert.match(members, /Division 14/);
  const picker = page.locator('.command-picker');
  if (await picker.evaluate(node => node.open)) await picker.locator('summary').tap();
  await stage.tap();
  const moveId = await bundle.getAttribute('data-bundle-id');
  assert.match(await bundle.innerText(), /Move/);
  await confirm.scrollIntoViewIfNeeded();
  await capture(page, name + '-confirmation');
  await confirm.tap();
  assert.equal(await bundle.count(), 1);
  assert.notEqual(await bundle.getAttribute('data-bundle-id'), moveId);
  assert.match(await bundle.innerText(), /Attack/);
  assert.match(await bundle.innerText(), /Division 12, Division 14 · Week 1/);
  await button(page, 'World').tap();
  await button(page, 'Home territory').tap();
  await page.waitForFunction(() => Number(document.querySelector('.geo-counters')?.dataset.markerVisible) === 15 &&
    document.querySelector('.atlas-viewport')?.dataset.flying === 'false');
  await overlay(page, 'attack', 2);
  await button(page, 'Show orders').tap();
  await checkOpeningBadges(page);
  await capture(page, name + '-pending-map');
  if (name === 'portrait') {
    await button(page, 'Military').tap();
    await openDetails(page, 'Choose formations');
    await button(page, 'Locate Division 12').tap();
    await page.waitForFunction(() => document.querySelector('[data-located=true][data-representative="fra-ara-division-1"]') &&
      Number(document.querySelector('.atlas-viewport')?.dataset.zoom) >= 27.99 && document.querySelector('.atlas-viewport').dataset.flying === 'false');
    await button(page, 'Zoom in atlas').tap();
    await page.waitForFunction(() => Number(document.querySelector('.atlas-viewport')?.dataset.zoom) >= 41.9);
    await capture(page, 'portrait-order-detail');
  }
  await button(page, 'Hide orders').tap();
  await report(page, 1, /Active engagement/, undefined, 'engagement');
  await button(page, 'Military').tap();
  assert.equal(await bundle.count(), 0);
  assert.equal(await fronts.count(), 1);
  const id = await fronts.getAttribute('data-front-id');
  assert.match(await fronts.innerText(), /2 friendly.*1 combat week/);
  assert.equal(await fronts.evaluate(node => node.open), true);
  assert.match(await fronts.innerText(), /Continuing at the next settlement/);
  await capture(page, name + '-engagement');
  await button(page, 'Choose reinforcements').tap();
  await button(page, 'Clear selection').tap();
  await checkbox(page, 13).tap();
  await stage.tap();
  assert.match(await bundle.innerText(), /Reinforce/);
  const reinforcementId = await bundle.getAttribute('data-bundle-id');
  await openDetails(page, 'Review checkpoint');
  await button(page, 'Save review checkpoint').tap();
  await page.getByText('Week 2 checkpoint saved for this tab.', { exact: true }).waitFor();
  await button(page, 'World').tap();
  await overlay(page, 'reinforce');
  await report(page, 2, /reinforc/i, name === 'portrait' ? 'portrait-weekly-report' : undefined, 'province');
  await button(page, 'Military').tap();
  assert.equal(await fronts.getAttribute('data-front-id'), id);
  const week3 = await fronts.locator('summary').innerText();
  assert.match(week3, /3 friendly.*2 combat weeks/);
  await openDetails(page, 'Review checkpoint');
  page.once('dialog', d => d.accept());
  await button(page, 'Restore review checkpoint').tap();
  await page.waitForFunction(() => document.querySelector('.game-nav [aria-current=page]')?.textContent === 'World');
  await button(page, 'Military').tap();
  await formations(page, [13]);
  assert.equal(await fronts.getAttribute('data-front-id'), id);
  assert.match(await fronts.innerText(), /2 friendly.*1 combat week/);
  assert.equal(await bundle.getAttribute('data-bundle-id'), reinforcementId);
  await report(page, 2, /reinforc/i);
  await button(page, 'Military').tap();
  assert.equal(await fronts.locator('summary').innerText(), week3);
  await openDetails(page, 'Review checkpoint');
  await button(page, 'Save review checkpoint').tap();
  await page.getByText('Week 3 checkpoint saved for this tab.', { exact: true }).waitFor();
  await fronts.locator('summary').tap();
  await button(page, 'Select all 3 to disengage').tap();
  await formations(page, [12, 13, 14]);
  await checkbox(page, 13).tap();
  await checkbox(page, 14).tap();
  await formations(page, [12]);
  // Opening the engagement shortcut again used to silently reselect divisions 13 and 14.
  await button(page, 'Prepare disengagement').tap();
  await formations(page, [12]);
  assert.equal(await page.locator('.command-roster input:checked').count(), 1);
  assert.equal(await page.locator('.command-confirm small').last().innerText(), 'Withdraw Division 12');
  await page.getByRole('combobox', { name: 'Preferred fallback', exact: true }).selectOption('fra-occ');
  await stage.tap();
  assert.match(await bundle.innerText(), /Disengage/);
  assert.deepEqual((await bundle.innerText()).match(/Division \d+/g), ['Division 12']);
  await button(page, 'World').tap();
  // A checkpoint restore can still be fitting France after returning to World.
  // Compare the same camera footprint before and after toggling the order layer.
  await button(page, 'Home territory').tap();
  await page.waitForFunction(() => Number(document.querySelector('.geo-counters')?.dataset.markerVisible) === 15 &&
    document.querySelector('.atlas-viewport')?.dataset.flying === 'false');
  await overlay(page, 'withdraw');
  const individual = await report(page, 3, /disengaged as ordered/);
  assert.deepEqual(individual.match(/Division \d+ disengaged as ordered/g), ['Division 12 disengaged as ordered']);
  await button(page, 'Military').tap();
  assert.match(await fronts.innerText(), /2 friendly.*3 combat weeks/);
  assert.equal(await fronts.getAttribute('data-front-id'), id);
  await openDetails(page, 'Nord-Ovest');
  assert.deepEqual((await fronts.innerText()).match(/Division \d+/g), ['Division 13', 'Division 14']);
  await formations(page, [12]);
  const withdrew = checkbox(page, 12).locator('..');
  assert.match(await withdrew.innerText(), /recovering/);
  await button(page, 'World').tap();
  await overlay(page, 'retreat');
  await fluidity(page, name);
  await button(page, 'Military').tap();
  await openDetails(page, 'Review checkpoint');
  page.once('dialog', d => d.accept());
  await button(page, 'Restore review checkpoint').tap();
  await page.waitForFunction(() => document.querySelector('.game-nav [aria-current=page]')?.textContent === 'World');
  await button(page, 'Main menu').tap();
  await button(page, 'Weekly report').tap();
  await page.getByRole('heading', { name: 'Week 2 report', exact: true }).waitFor();
  await openDetails(page, 'Recent reports');
  await button(page, 'Week 1').tap();
  await page.getByRole('heading', { name: 'Week 1 report', exact: true }).waitFor();
  await openDetails(page, 'Military and territorial control');
  const historical = page.getByRole('list', { name: 'Military and territorial events' });
  assert.match(await historical.innerText(), /2 friendly formations/);
  assert.equal(await historical.getByRole('button', { name: 'Inspect engagement' }).count(), 0);
  await button(page, 'Back from Week 1 report').tap();
  await button(page, 'Military').tap();
  await openDetails(page, 'Nord-Ovest');
  await button(page, 'Select all 3 to disengage').tap();
  await formations(page, [12, 13, 14]);
  await stage.tap();
  assert.deepEqual((await bundle.innerText()).match(/Division \d+/g), ['Division 12', 'Division 13', 'Division 14']);
  const collective = await report(page, 3, /Engagement ended at Nord-Ovest/);
  assert.deepEqual(collective.match(/Division \d+ disengaged as ordered/g).sort(),
    [12, 13, 14].map(n => 'Division ' + n + ' disengaged as ordered'));
  await button(page, 'Military').tap();
  assert.equal(await fronts.count(), 0);
  if (name === 'portrait') {
    await page.reload();
    await button(page, 'New game').waitFor();
    assert.equal(await button(page, 'Resume game').count(), 0);
    await start(page);
    await button(page, 'Military').tap();
    await openDetails(page, 'Review checkpoint');
    assert.equal(await button(page, 'Restore review checkpoint').isDisabled(), true);
  }
}

async function tapLatency(page, control) {
  await page.evaluate(() => {
    window.commandLatency = null;
    document.addEventListener('click', () => {
      const start = performance.now();
      requestAnimationFrame(() => requestAnimationFrame(() => { window.commandLatency = performance.now() - start; }));
    }, { once: true, capture: true });
  });
  await control.tap();
  await page.waitForFunction(() => window.commandLatency !== null);
  return page.evaluate(() => Math.round(window.commandLatency * 10) / 10);
}
async function fluidity(page, name) {
  const overlayMs = await tapLatency(page, button(page, 'Show orders'));
  const group = page.locator('.atlas-viewport');
  const rect = await group.boundingBox();
  const before = await group.getAttribute('data-longitude');
  const cdp = await page.context().newCDPSession(page);
  await page.evaluate(() => {
    window.navigationFrames = [];
    function frame(t) { window.navigationFrames.push(t); window.navRequest = requestAnimationFrame(frame); }
    window.navRequest = requestAnimationFrame(frame);
  });
  const point = step => [{ x: rect.x + rect.width * (.3 + step * .025), y: rect.y + rect.height * .45, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(0) });
  for (let step = 1; step <= 14; step++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(step) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const gaps = await page.evaluate(() => {
    cancelAnimationFrame(window.navRequest);
    return window.navigationFrames.slice(1).map((t, i) => t - window.navigationFrames[i]).sort((a,b) => a-b);
  });
  assert.notEqual(await group.getAttribute('data-longitude'), before);
  assert.ok(gaps.length && await page.locator('[data-geo-order=active]').count());
  await button(page, 'Home territory').tap();
  await page.waitForFunction(() => +document.querySelector('.geo-counters')?.dataset.markerVisible === 15);
  await selectedFlags(page, [12]);
  await page.waitForFunction(() => document.querySelector('.atlas-viewport').dataset.flying === 'false');
  await page.locator('[data-geo-counter][data-members~="' + ids[12] + '"]').tap();
  const choice = page.locator('.geo-counter-detail [data-unit="' + ids[12] + '"]');
  assert.equal(await choice.getAttribute('aria-pressed'), 'true');
  const selectionMs = await tapLatency(page, choice);
  assert.equal(await choice.getAttribute('aria-pressed'), 'false');
  await choice.tap();
  await button(page, 'Close panel').tap();
  await cdp.detach();
  console.log(JSON.stringify({ kind: 'touch pan with active fronts and flags', layout: name, samples: gaps.length, overlayMs, selectionMs,
    medianMs: +gaps[Math.ceil(gaps.length/2)-1].toFixed(1), p95Ms: +gaps[Math.ceil(.95*gaps.length)-1].toFixed(1), maxMs: +gaps.at(-1).toFixed(1) }));
}

async function benchmarks(browser) {
  const { buildSync } = require('esbuild');
  const code = buildSync({ entryPoints: [path.resolve(__dirname, 'bench_mil00.ts')], bundle: true, minify: true,
    write: false, format: 'iife', globalName: 'Mil00Benchmark', target: 'safari16' }).outputFiles[0].text;
  for (const heavy of [false, true]) {
    const page = await browser.newPage({ viewport: { width: 375, height: 667 }, isMobile: true });
    try {
      // The temporary runner has the review artifact's origin and base URL, with no game UI or animation competing.
      await page.route(url, route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Local performance test</title>' }));
      await page.goto(url);
      await page.addScriptTag({ content: code });
      const rules = process.argv.includes('--land-v2') ? 'strategic-land-v2' : 'strategic-land-v1';
      const [result] = await page.evaluate(([mode, id]) => Mil00Benchmark.browserBenchmarkStrategicLand(mode, id), [heavy, rules]);
      assert.equal(result.rules, rules);
      assert.equal(result.weeks, 156);
      assert.equal(result.zones, 61);
      assert.equal(result.divisions, 90);
      console.log(JSON.stringify({ browser: browser.version(), host: 'Linux Chromium', ...result }));
      assert.ok(result.passed, 'A published simulation threshold was exceeded');
    } finally { await page.close(); }
  }
}

(async () => {
  if (output) await fs.mkdir(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.HEARTLAND_CHROMIUM, args: ['--enable-unsafe-swiftshader'] });
  try {
    if (process.argv.includes('--bench')) await benchmarks(browser);
    else for (const [name, size] of Object.entries(layouts)) await scene(browser, name, size);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
