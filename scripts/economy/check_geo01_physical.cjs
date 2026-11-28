// Physical acceptance reproductions. Touch input in a browser is distinct from an iPhone device run.
const assert = require('node:assert/strict');
const { mkdir } = require('node:fs/promises');
const path = require('node:path');
const playwright = require(process.env.HEARTLAND_PLAYWRIGHT_MODULE || 'playwright');
const { countries } = require('../../public/atlas/political.json');
const base = process.env.HEARTLAND_PREVIEW_URL || 'http://127.0.0.1:4195/heartland/';
const output = process.env.HEARTLAND_BROWSER_OUTPUT;
const engine = process.env.HEARTLAND_BROWSER || 'chromium';
const button = (page, name) => page.getByRole('button', { name, exact: true });
const camera = page => page.locator('.atlas-viewport');
const screens = [
  { name: 'portrait', width: 375, height: 667 },
  { name: 'landscape', width: 667, height: 375 },
  { name: 'desktop', width: 1280, height: 800 },
];
const ids = ['deu', 'gbr', 'ita', 'pol', 'tur', 'fra'];

async function capture(page, name) {
  if (output) await page.screenshot({ path: path.join(output, `${name}.png`), scale: 'css' });
}

// Coordinate taps catch pointer capture and overlapping siblings. They never scroll a control into view.
async function tap(page, locator, scrollPanel = false) {
  await locator.waitFor({ state: 'visible' });
  if (scrollPanel) await locator.scrollIntoViewIfNeeded();
  const target = await locator.evaluate(node => {
    const rect = node.getBoundingClientRect();
    const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
    const top = document.elementFromPoint(x, y);
    return { x, y, reached: node.contains(top), label: node.innerText || node.getAttribute('aria-label'), hit: top?.outerHTML.slice(0, 120) };
  });
  assert.ok(target.reached, JSON.stringify(target));
  await page.touchscreen.tap(target.x, target.y);
}

async function layout(page, campaign) {
  const state = await page.locator('.atlas-view').evaluate((atlas, playing) => {
    const bar = atlas.querySelector('.geo-toolbar');
    const frame = atlas.querySelector('.atlas-frame').getBoundingClientRect();
    const shell = bar.closest('.game-shell');
    const buttons = [...bar.querySelectorAll('button')];
    const geometry = buttons.map(node => {
      const r = node.getBoundingClientRect(), css = getComputedStyle(node);
      return { width: r.width, height: r.height, left: r.left, right: r.right, radius: parseFloat(css.borderRadius),
        border: parseFloat(css.borderTopWidth), background: css.backgroundColor };
    });
    const all = [...buttons, ...shell.querySelectorAll('.game-topbar button, .game-nav button')].filter(n => n.getClientRects().length);
    const hits = all.map(node => { const r = node.getBoundingClientRect(); return node.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); });
    return { geometry, hits, fits: !scrollY && !scrollX && document.documentElement.scrollHeight <= innerHeight + 1,
      nav: playing ? [...shell.querySelectorAll('.game-nav button')].map(n => n.innerText.trim()) : [],
      labels: buttons.map(n => n.innerText.replace(/^[^A-Za-z]+/, '').trim()),
      mapHeight: frame.height, viewportHeight: innerHeight,
      adjacent: Math.abs(frame.bottom - bar.getBoundingClientRect().top) <= 1 };
  }, campaign);
  assert.deepEqual(state.labels, ['Map', 'Terrain', 'Orders', 'Home', 'Details']);
  assert.ok(state.fits && state.adjacent && state.hits.every(Boolean), JSON.stringify(state));
  assert.ok(state.mapHeight > state.viewportHeight * .35, JSON.stringify(state));
  if (campaign) assert.deepEqual(state.nav, ['World', 'Politics', 'Economy', 'Diplomacy', 'Military']);
  for (const [i, g] of state.geometry.entries()) {
    assert.ok(g.width >= 44 && g.height >= 44 && Math.abs(state.geometry[0].width - g.width) <= 1 && state.geometry[0].height === g.height);
    assert.ok(g.border > 0 && g.radius > 0 && !['transparent', 'rgba(0, 0, 0, 0)'].includes(g.background), JSON.stringify(g));
    if (i) assert.ok(state.geometry[i - 1].right < g.left, 'toolbar blocks have a visible gap');
  }
}

// Change the actual browser viewport during an animated command, as when browser chrome reappears.
async function interruptFlight(page, control, settled) {
  const original = page.viewportSize();
  await tap(page, control);
  await page.waitForFunction(() => document.querySelector('.atlas-viewport')?.dataset.flying === 'true');
  await page.evaluate(() => {
    window.geoResizeDuringFlight = null;
    window.addEventListener('resize', () => {
      window.geoResizeDuringFlight = document.querySelector('.atlas-viewport')?.dataset.flying === 'true';
    }, { once: true });
  });
  await page.setViewportSize({ width: original.width, height: original.height - 60 });
  await page.waitForFunction(() => window.geoResizeDuringFlight !== null);
  assert.equal(await page.evaluate(() => window.geoResizeDuringFlight), true, 'Resize must interrupt a flight');
  await settled();
  await page.setViewportSize(original);
  await settled();
}

async function fit(page, id) {
  const record = countries.find(c => c.id === `ne:admin0:${id.toUpperCase()}`);
  const [west, south, east, north] = record.mainBounds;
  const focus = [(west + east) / 2, (north + south) / 2];
  await page.waitForFunction(([lon, lat]) => {
    const d = document.querySelector('.atlas-viewport').dataset;
    return d.flying !== 'true' && d.projection === 'flat' && +d.flatBlend === 1 && Math.abs(+d.longitude - lon) < .25 && Math.abs(+d.latitude - lat) < .25;
  }, focus);
  const { xScale, yScale, width, height, lon, lat } = await camera(page).evaluate(n => {
    const r = n.getBoundingClientRect(), m = n.querySelector('.atlas-camera').getScreenCTM();
    return { xScale: m.a, yScale: m.d, width: r.width, height: r.height, lon: +n.dataset.longitude, lat: +n.dataset.latitude };
  });
  const insets = [width / 2 + (west - lon) * xScale, width / 2 - (east - lon) * xScale,
    height / 2 - (north - lat) * yScale, height / 2 - (lat - south) * yScale];
  assert.ok(insets.every(n => n >= 3), `${id} focus or extent clipped: ${JSON.stringify(insets)}`);
  assert.ok(Math.max((east - west) * xScale / width, (north - south) * yScale / height) > .45, `${id} zoom too distant`);
}

async function start(page, screen) {
  await page.goto(base + '?orders=live');
  await page.locator('.atlas-frame[aria-busy="false"]').waitFor();
  await layout(page, false);
  await capture(page, `${screen.name}-globe`);
  await tap(page, button(page, 'New game'));
  for (const id of screen.name === 'desktop' ? ['fra'] : ids) {
    await page.locator('#player-country').selectOption(id);
    await tap(page, button(page, 'Regions'));
    await fit(page, id);
    const outlines = page.locator(`[data-region-country="ne:admin0:${id.toUpperCase()}"] path[data-region-id]`);
    await outlines.first().waitFor({ state: 'attached' });
    assert.ok(await outlines.count() > 1, `Expected internal boundaries in ${id}`);
    if ((screen.name === 'portrait' && id === 'gbr') || (screen.name === 'landscape' && id === 'tur')) await capture(page, `${screen.name}-regions-${id}`);
    console.log(`PASS ${screen.name} Regions ${id}`);
  }
  await tap(page, button(page, 'Start local scenario'));
  await page.locator('[data-geo-counter]').first().waitFor();
  await fit(page, 'fra');
  await layout(page, true);
  await capture(page, `${screen.name}-home`);
}

async function homeFromElsewhere(page) {
  await tap(page, button(page, 'Details'));
  await page.locator('#europe-map-view').selectOption('tur');
  if (await page.locator('.geo-drawer').isVisible()) await tap(page, page.locator('.geo-drawer header button'));
  await fit(page, 'tur');
  await tap(page, button(page, 'Home territory'));
  await fit(page, 'fra');
  await tap(page, button(page, 'Reset atlas view'));
  await page.waitForFunction(() => +document.querySelector('.atlas-viewport').dataset.flatBlend === 0);
  if (engine === 'chromium') {
    const session = await page.context().newCDPSession(page);
    const r = await camera(page).boundingBox();
    for (let i = 0; i < 5 && Math.abs(Number(await camera(page).getAttribute('data-longitude'))) < 70; i++) {
      const x = r.x + r.width / 2, y = r.y + r.height / 2, step = Math.min(r.width, r.height) * .36;
      for (const [kind, fraction] of [['touchStart', -.5], ['touchMove', 0], ['touchMove', .5]]) {
        await session.send('Input.dispatchTouchEvent', { type: kind, touchPoints: [{ x: x + step * fraction, y, id: 1 }] });
      }
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.evaluate(() => new Promise(requestAnimationFrame));
    }
    await session.detach();
    assert.ok(Math.abs(Number(await camera(page).getAttribute('data-longitude'))) > 60, 'Globe panned to a distant longitude');
  }
  assert.ok(await button(page, 'Show orders').isDisabled());
  await interruptFlight(page, button(page, 'Home territory'), () => fit(page, 'fra'));
}

async function selectFormations(page, screen) {
  const groups = page.locator('[data-geo-counter]');
  const selected = [];
  for (const marker of await groups.all()) {
    const rep = await marker.getAttribute('data-representative');
    const province = rep.split('-division-')[0];
    if (selected.some(u => u.province === province)) continue;
    const number = (await marker.locator('.flag-counter b').innerText()).trim();
    const flagBox = await marker.locator('.flag-counter').boundingBox();
    const hitBox = await marker.boundingBox();
    assert.ok(hitBox.width >= 44 && hitBox.height >= 44 && flagBox.width > 37 && flagBox.height > 25);
    const digitSize = await marker.locator('.flag-counter b').evaluate(n => parseFloat(getComputedStyle(n).fontSize));
    assert.ok(digitSize > 19, 'Formation number larger than the reviewed 19px');
    const members = (await marker.getAttribute('data-members')).split(' ');
    if (members.length > 1) assert.equal(await marker.locator('.flag-counter small').innerText(), '×' + members.length);
    await tap(page, marker);
    const row = page.locator(`.geo-counter-detail button[data-unit="${rep}"]`);
    await row.waitFor();
    assert.equal(await row.locator('.flag-counter b').innerText(), number);
    const enlarged = await row.locator('.flag-counter').boundingBox();
    assert.ok(enlarged.width > flagBox.width && enlarged.height > flagBox.height, 'Larger individual flag in the formation list');
    assert.equal(await row.getAttribute('aria-pressed'), 'false');
    await tap(page, row, true);
    assert.equal(await row.getAttribute('aria-pressed'), 'true');
    if (!selected.length && screen.name === 'portrait') await capture(page, 'portrait-expanded-formations');
    selected.push({ id: rep, province, number });
    await tap(page, page.locator('.geo-drawer header button'));
    if (selected.length === 2) break;
  }
  assert.equal(selected.length, 2, 'Two different province selections');
  const roster = page.locator('.geo-military-selection');
  await tap(page, button(page, 'Military'));
  const checked = roster.locator('input:checked');
  const expected = selected.map(u => u.id).sort();
  assert.deepEqual((await checked.evaluateAll(inputs => inputs.map(i => i.value))).sort(), expected);
  assert.match(await roster.innerText(), /2 selected[^\n]*50,000/i);
  for (const unit of selected) {
    const row = roster.locator('li').filter({ has: page.locator(`input[value="${unit.id}"]`) });
    assert.ok(await row.isVisible());
    assert.match(await row.innerText(), new RegExp(`Division\\s+${unit.number}\\b`, 'i'));
  }
  await capture(page, `${screen.name}-military-selection`);
  const removed = selected[0], kept = selected[1];
  await tap(page, roster.locator(`input[value="${removed.id}"]`));
  assert.match(await roster.innerText(), /1 selected[^\n]*25,000/i);
  await tap(page, button(page, 'World'));
  const marked = page.locator('[data-geo-counter][aria-pressed=true]');
  assert.equal(await marked.count(), 1);
  assert.ok((await marked.getAttribute('data-members')).split(' ').includes(kept.id));
  assert.equal(await marked.locator('.flag-counter b').innerText(), kept.number);
  const selectedStyle = await marked.locator('.flag-counter').evaluate(n => getComputedStyle(n).outlineWidth);
  assert.ok(parseFloat(selectedStyle) > 0, 'Selected flag has a visible outline');
  await tap(page, button(page, 'Reset atlas view'));
  await page.waitForFunction(() => +document.querySelector('.atlas-viewport').dataset.flatBlend === 0);
  await tap(page, button(page, 'Military'));
  const locate = roster.locator('li').filter({ has: page.locator(`input[value="${kept.id}"]`) }).getByRole('button');
  await interruptFlight(page, locate, () => page.waitForFunction(id => {
    const n = document.querySelector('.atlas-viewport'), d = n.dataset;
    const pin = n.closest(".atlas-frame").querySelector('[data-located=true]');
    if (d.flying === 'true' || +d.flatBlend !== 1 || pin?.dataset.representative !== id) return false;
    const path = n.querySelector(`[data-province="${id.split('-division-')[0]}"]`);
    const r = n.getBoundingClientRect();
    const center = new DOMPoint(r.x + r.width / 2, r.y + r.height / 2).matrixTransform(path.getScreenCTM().inverse());
    const marker = pin.getBoundingClientRect();
    return path.isPointInFill(center) && Math.abs(marker.x + marker.width / 2 - (r.x + r.width / 2)) < 2
      && Math.abs(marker.y + marker.height / 2 - (r.y + r.height / 2)) < 2;
  }, kept.id));
  assert.equal(await page.locator('[data-located=true] .flag-counter b').innerText(), kept.number);
  assert.match(await page.locator('[data-located=true]').innerText(), new RegExp('Located.*Division ' + kept.number));
  await capture(page, `${screen.name}-locate`);
  // Locating an unselected formation must not implicitly add or replace a selection.
  await tap(page, button(page, 'Military'));
  await tap(page, roster.locator('summary'), true);
  const unselected = roster.locator('li').filter({ has: page.locator(`input[value="${removed.id}"]`) });
  await tap(page, unselected.getByRole('button'), true);
  await page.waitForFunction(id => {
    const marker = document.querySelector('[data-located=true]');
    return marker?.dataset.representative === id && document.querySelector('.atlas-viewport').dataset.flying !== 'true';
  }, removed.id);
  await tap(page, button(page, 'Home territory'));
  await fit(page, 'fra');
  assert.equal(await marked.count(), 1);
  assert.ok((await marked.getAttribute('data-members')).split(' ').includes(kept.id));
  await tap(page, button(page, 'Military'));
  assert.deepEqual(await checked.evaluateAll(inputs => inputs.map(i => i.value)), [kept.id]);
  await tap(page, button(page, 'World'));
}

async function orders(page, screen) {
  await tap(page, button(page, 'Home territory'));
  await fit(page, 'fra');
  const count = await page.locator('[data-geo-counter]').count();
  const inactiveColor = await button(page, 'Show orders').evaluate(n => getComputedStyle(n).backgroundColor);
  await tap(page, button(page, 'Show orders'));
  await page.getByText(/no (?:current |authorized |visible )?(?:military )?orders/i).first().waitFor();
  assert.equal(await page.locator('[data-geo-counter]').count(), count);
  assert.equal(await button(page, 'Hide orders').getAttribute('aria-pressed'), 'true');
  assert.notEqual(await button(page, 'Hide orders').evaluate(n => getComputedStyle(n).backgroundColor), inactiveColor);
  await tap(page, button(page, 'Hide orders'));
  await tap(page, button(page, 'Military'));
  await tap(page, page.locator('button[aria-controls=orders-details]'), true);
  // This reviewed opening pair is adjacent and both formations survive the first weekly settlement.
  await page.locator('#military-division').selectOption('fra-ne-division-1');
  await page.locator('#military-order').selectOption('attack');
  await page.locator('#military-target').selectOption('deu-bw');
  await tap(page, button(page, 'Stage military order'), true);
  await tap(page, button(page, 'World'));
  await tap(page, button(page, 'Show orders'));
  const line = page.locator('[data-geo-order=attack]:not([data-fixture]) path').first();
  await line.waitFor({ state: 'attached' });
  assert.ok(await line.evaluate(n => {
    const r = n.ownerSVGElement.getBoundingClientRect();
    const line = n.getBoundingClientRect();
    return line.width + line.height > 2 && line.right > r.left && line.bottom > r.top && line.left < r.right && line.top < r.bottom;
  }));
  assert.match(await page.locator('.geo-order-feedback').innerText(), /pending attack/i);
  assert.equal(await page.locator('[data-geo-counter]').count(), count);
  await capture(page, `${screen.name}-pending-order`);
  const pendingStyle = await page.locator('[data-geo-order=attack] path').first().getAttribute('stroke-dasharray');
  await tap(page, button(page, 'Hide orders'));
  assert.equal(await page.locator('[data-geo-order]').count(), 0);
  assert.equal(await page.locator('[data-geo-counter]').count(), count);
  await tap(page, button(page, 'Next week'));
  await tap(page, button(page, 'Back from Week 1 report'));
  await tap(page, button(page, 'Show orders'));
  const active = page.locator('[data-geo-order=active]');
  await active.first().waitFor({ state: 'attached' });
  assert.equal(await page.locator('[data-geo-order=attack]').count(), 0);
  assert.match(await page.locator('.geo-order-feedback').innerText(), /active engagement/i);
  assert.notEqual(await active.locator('path').first().getAttribute('stroke-dasharray'), pendingStyle);
  if (screen.name === 'desktop') await capture(page, 'desktop-active-order');
  await tap(page, button(page, 'Hide orders'));
}

async function detailsAndResize(page, screen) {
  for (const h of [screen.height - 60, screen.height]) {
    await page.setViewportSize({ width: screen.width, height: h });
    // The browser delivers the visual viewport resize separately from the layout viewport.
    await page.waitForFunction(height => Math.abs(document.querySelector('.geo-toolbar').closest('.game-shell').getBoundingClientRect().height - height) <= 1 &&
      Math.abs(visualViewport.height - height) <= 1, h);
    await layout(page, true);
    const before = await camera(page).getAttribute('data-longitude');
    await tap(page, button(page, 'Details'));
    const drawer = page.locator('.geo-drawer');
    await drawer.waitFor();
    const scrolled = await drawer.evaluate(node => {
      node.scrollTop = node.scrollHeight;
      return node.scrollHeight <= node.clientHeight || node.scrollTop > 0;
    });
    assert.ok(scrolled);
    if (h < screen.height) await capture(page, `${screen.name}-short-details`);
    await tap(page, drawer.locator('header button'));
    await drawer.waitFor({ state: 'hidden' });
    assert.equal(await camera(page).getAttribute('data-longitude'), before);
    await layout(page, true);
  }
}

(async () => {
  if (output) await mkdir(output, { recursive: true });
  const browser = await playwright[engine].launch(engine === 'chromium' ? {
    executablePath: process.env.HEARTLAND_CHROMIUM, args: ['--enable-unsafe-swiftshader'],
  } : {});
  try {
    for (const screen of screens) {
      const page = await browser.newPage({ viewport: { width: screen.width, height: screen.height }, hasTouch: true, isMobile: screen.name !== 'desktop' });
      page.setDefaultTimeout(12000);
      const errors = [];
      const consoleErrors = [];
      page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(() => {
        for (const name of ['indexedDB', 'localStorage', 'sessionStorage']) Object.defineProperty(window, name, { get() { throw Error(`Unexpected ${name} access`); } });
      });
      try {
        await start(page, screen);
        await homeFromElsewhere(page);
        await selectFormations(page, screen);
        await orders(page, screen);
        await detailsAndResize(page, screen);
        assert.deepEqual(errors, []);
        console.log(`PASS ${engine} ${screen.name} · controls, touch selection and removal, Locate, Home, live Orders, Details, reduced height`);
      } catch (error) {
        if (output) await page.screenshot({ path: path.join(require('node:os').tmpdir(), `geo01-failed-${screen.name}.png`) }).catch(() => {});
        console.error(screen.name, 'page errors', errors, 'console errors', consoleErrors,
          'URL', page.url(), 'visible screen', (await page.locator('body').innerText()).slice(0, 1200));
        throw error;
      } finally { await page.close(); }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
