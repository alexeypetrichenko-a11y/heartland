// Run against the isolated geo01-local build. It rejects attempts to use browser save storage.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.HEARTLAND_PLAYWRIGHT_MODULE || 'playwright');
const scenario = require('../../scenarios/europe-2023/1.0.0-draft.3/scenario.json');
const url = new URL(process.env.HEARTLAND_PREVIEW_URL || 'http://127.0.0.1:4195/heartland/');
url.searchParams.set('diagnostics', '1');
const sections = ['World', 'Politics', 'Economy', 'Diplomacy', 'Military'];
const french = scenario.regions.filter(r => r.ownerId === 'fra' && r.kind === 'province').flatMap(r =>
  Array.from({ length: scenario.military.placement.byRegion[r.id] }, (_, i) => r.id + '-division-' + (i + 1))).sort();
const button = (frame, name) => frame.getByRole('button', { name, exact: true });

async function touched(page, frame, node) {
  await node.waitFor({ state: 'visible' });
  const point = await node.evaluate(n => {
    const box = n.getBoundingClientRect(), v = visualViewport;
    const x = box.left + box.width / 2, y = box.top + box.height / 2;
    return { x, y, visible: x >= v.offsetLeft && x <= v.offsetLeft + v.width && y >= v.offsetTop && y <= v.offsetTop + v.height,
      hit: n.contains(document.elementFromPoint(x, y)), label: n.getAttribute('aria-label') || n.innerText };
  });
  assert.ok(point.visible && point.hit, 'Control occluded inside browsing context: ' + JSON.stringify(point));
  if (frame !== page.mainFrame()) {
    const host = await frame.frameElement();
    const r = await host.boundingBox();
    point.x += r.x;
    point.y += r.y;
    assert.ok(await host.evaluate((n, p) => n === document.elementFromPoint(p.x, p.y), point),
      'Embedding page intercepts touch on ' + point.label);
  }
  await page.touchscreen.tap(point.x, point.y);
}

async function navigation(frame) {
  const result = await frame.locator('nav.game-nav').evaluate(nav => {
    const v = visualViewport;
    const buttons = [...nav.querySelectorAll('button')];
    return buttons.map(b => {
      const r = b.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      return { label: b.innerText.trim(), inside: r.top >= v.offsetTop - 1 && r.bottom <= v.offsetTop + v.height + 1
        && r.left >= v.offsetLeft - 1 && r.right <= v.offsetLeft + v.width + 1,
        reachable: [r.left + 2, cx, r.right - 2].every(x => b.contains(document.elementFromPoint(x, cy))) };
    });
  });
  assert.deepEqual(result.map(r => r.label), sections);
  assert.ok(result.every(r => r.inside && r.reachable), JSON.stringify(result));
}

async function france(frame) {
  const counters = frame.locator('.geo-counters');
  await counters.waitFor();
  await frame.waitForFunction(() => document.querySelector('.atlas-viewport')?.dataset.flying !== 'true'
    && Number(document.querySelector('.geo-counters')?.dataset.markerVisible) === 15);
  assert.equal(Number(await counters.getAttribute('data-marker-roster')), 15);
  const flags = await counters.locator('[data-geo-counter]').evaluateAll(nodes => nodes.map(n => {
    const r = n.getBoundingClientRect();
    return { ids: n.dataset.members.split(' '), reachable: n.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) };
  }));
  assert.deepEqual(flags.flatMap(f => f.ids).sort(), french);
  assert.ok(flags.every(f => f.reachable), 'Some opening formations are behind controls: ' + JSON.stringify(flags));
}

async function start(page, frame) {
  await touched(page, frame, button(frame, 'New game'));
  await frame.locator('#player-country').selectOption('fra');
  await touched(page, frame, button(frame, 'Start local scenario'));
  await france(frame);
  await navigation(frame);
}

async function go(page, frame, section) {
  await touched(page, frame, button(frame, section));
  await frame.waitForFunction(section => document.querySelector('.game-nav [aria-current="page"]')?.innerText.trim() === section, section);
  await navigation(frame);
}

async function interruptedSession(page, frame) {
  const check = async () => {
    assert.equal((await frame.locator('.game-nav button[aria-current="page"]').innerText()).trim(), 'Military');
    assert.equal(await frame.locator('.geographic-game:visible .brand').innerText(), 'France');
    assert.ok(await button(frame, 'Next week').isVisible());
  };
  await go(page, frame, 'Military');
  await frame.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await frame.evaluate(() => new Promise(requestAnimationFrame));
  await check();
  await go(page, frame, 'World');
}

async function viewportChanges(page, frame) {
  // Reproduce the layout/visual viewport discrepancy directly. The CSS masks act
  // as touch-obstructing browser chrome, while the layout viewport stays 375x667.
  await frame.evaluate(() => {
    const v = visualViewport, rect = { top: 0, height: innerHeight };
    Object.defineProperties(v, { height: { configurable: true, get: () => rect.height },
      offsetTop: { configurable: true, get: () => rect.top }, pageTop: { configurable: true, get: () => rect.top + scrollY } });
    const cover = edge => {
      const n = document.createElement('div');
      document.body.append(n);
      Object.assign(n.style, { position: 'fixed', left: '0', right: '0', [edge]: '0', zIndex: '2147483647', background: '#333' });
      return n;
    };
    const above = cover('top'), below = cover('bottom');
    window.reviewViewport = (top, height, event) => {
      Object.assign(rect, { top, height });
      above.style.height = top + 'px';
      below.style.height = (innerHeight - top - height) + 'px';
      v.dispatchEvent(new Event(event));
    };
  });
  for (const [top, height, event] of [[35, 530, 'scroll'], [12, 570, 'resize'], [0, 667, 'resize']]) {
    await frame.evaluate(([t, h, e]) => window.reviewViewport(t, h, e), [top, height, event]);
    await frame.waitForFunction(() => {
      const shell = document.querySelector('.geographic-game:has(.game-nav)');
      const r = shell.getBoundingClientRect(), v = visualViewport;
      return Math.abs(r.top - v.offsetTop) <= 1 && Math.abs(r.bottom - (v.height + v.offsetTop)) <= 1;
    });
    await navigation(frame);
    for (const section of sections.slice(1)) await go(page, frame, section);
    await go(page, frame, 'World');
    await touched(page, frame, button(frame, 'Details'));
    await touched(page, frame, button(frame, 'Close panel'));
    await touched(page, frame, button(frame, 'Home territory'));
    await france(frame);
  }
}

async function contextLoss(page, frame) {
  await touched(page, frame, button(frame, 'Reset atlas view'));
  await frame.waitForFunction(() => document.querySelector('.atlas-viewport')?.dataset.projection === 'globe');
  await frame.locator('canvas.atlas-globe').evaluate(canvas => {
    const extension = canvas.getContext('webgl')?.getExtension('WEBGL_lose_context');
    if (!extension) throw Error('Unable to exercise native WebGL context loss');
    extension.loseContext();
  });
  await frame.waitForFunction(() => document.querySelector('.atlas-viewport')?.dataset.projection === 'flat-fallback');
  await touched(page, frame, button(frame, 'Home territory'));
  await france(frame);
  await navigation(frame);
  await go(page, frame, 'Military');
  await go(page, frame, 'World');
}

async function markerGestures(page, frame) {
  const cdp = await page.context().newCDPSession(page);
  const start = await frame.locator('[data-geo-counter]').first().evaluate(n => {
    const r = n.getBoundingClientRect(), map = n.closest('.atlas-frame').getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    for (const direction of [1, -1]) for (const span of [48, 58, 68]) {
      const second = x + direction * span;
      if (second < map.left + 15 || second > map.right - 15) continue;
      const hit = document.elementFromPoint(second, y);
      if (hit?.closest('.atlas-viewport') && !hit.closest('button')) return { x, y, span: direction * span };
    }
    throw Error('No clear map background beside the sampled flag');
  });
  const map = frame.locator('.atlas-viewport');
  const event = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  const pinch = async (first, second) => {
    const zoom = Number(await map.getAttribute('data-zoom'));
    const dx = second.x - first.x, dy = second.y - first.y;
    await event('touchStart', [first]);
    await event('touchStart', [first, second]);
    for (const step of [.08, .16, .25]) await event('touchMove', [
      { ...first, x: first.x - dx * step, y: first.y - dy * step },
      { ...second, x: second.x + dx * step, y: second.y + dy * step },
    ]);
    await event('touchEnd', []);
    await frame.waitForFunction(z => Number(document.querySelector('.atlas-viewport')?.dataset.zoom) > z * 1.12, zoom);
    assert.equal(await frame.evaluate(() => visualViewport.scale), 1, 'Pinch must scale only the geographic view');
    assert.equal(await frame.locator('.geo-drawer').count(), 0);
    await touched(page, frame, button(frame, 'Home territory'));
    await france(frame);
  };
  try {
    await pinch({ id: 1, x: start.x, y: start.y }, { id: 2, x: start.x + start.span, y: start.y });
    const pair = await frame.locator('[data-geo-counter]').evaluateAll(flags => {
      const box = flags[0].closest('.atlas-viewport').getBoundingClientRect();
      const points = flags.map(flag => {
        const r = flag.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
        return flag.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
      }).filter(Boolean);
      for (const [index, a] of points.entries()) for (const b of points.slice(index + 1)) {
        const dx = b.x - a.x, dy = b.y - a.y;
        if (Math.hypot(dx, dy) < 45) continue;
        const inside = (x, y) => x > box.left + 4 && x < box.right - 4 && y > box.top + 4 && y < box.bottom - 4;
        if (inside(a.x - dx * .25, a.y - dy * .25) && inside(b.x + dx * .25, b.y + dy * .25)) return [a, b];
      }
      throw Error('Two different hittable formation flags are required');
    });
    await pinch({ id: 1, ...pair[0] }, { id: 2, ...pair[1] });
    const flag = await frame.locator('[data-geo-counter]').first().boundingBox();
    const a = { id: 1, x: flag.x + flag.width / 2, y: flag.y + flag.height / 2 };
    const longitude = Number(await map.getAttribute('data-longitude'));
    await event('touchStart', [a]);
    await event('touchMove', [{ ...a, x: a.x + 32 }]);
    await event('touchEnd', []);
    await frame.waitForFunction(lon => Math.abs(lon - Number(document.querySelector('.atlas-viewport')?.dataset.longitude)) > .1, longitude);
    assert.equal(await frame.locator('.geo-drawer').count(), 0);
  } finally { await cdp.detach(); }
}

async function partialProvinceLoad(browser) {
  const page = await browser.newPage({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true });
  try {
    let attempts = 0;
    await page.route('**/regions/TUR-000.geojson', route => {
      attempts++;
      if (attempts === 1) return route.fulfill({ status: 503, body: 'Temporary fixture failure' });
      return route.continue();
    });
    await page.goto(url.href);
    const frame = page.mainFrame();
    await start(page, frame);
    const retry = button(frame, 'Retry provinces');
    await retry.waitFor();
    assert.equal(attempts, 1);
    const expected = scenario.regions.filter(r => r.kind === 'province' && r.ownerId !== 'tur').map(r => r.id).sort();
    await frame.waitForFunction(count => document.querySelectorAll('[data-province]').length === count, expected.length);
    assert.deepEqual(await frame.locator('[data-province]').evaluateAll(paths => paths.map(p => p.dataset.province).sort()), expected);
    await france(frame);
    await touched(page, frame, retry);
    await frame.waitForFunction(() => document.querySelectorAll('[data-province]').length === 46);
    assert.equal(attempts, 2);
    assert.equal(await retry.count(), 0);
    await france(frame);
    await navigation(frame);
  } finally { await page.close(); }
}

async function missingRenderer(browser) {
  const page = await browser.newPage({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true });
  try {
    let failures = 0;
    await page.route('**/assets/AtlasMap-*.js', route => {
      failures++;
      return route.fulfill({ status: 503, body: 'Renderer unavailable for this test' });
    });
    await page.goto(url.href);
    const frame = page.mainFrame();
    await frame.getByRole('alert').filter({ hasText: 'This screen could not load' }).waitFor();
    await touched(page, frame, button(frame, 'New game'));
    await frame.locator('#player-country').selectOption('fra');
    await touched(page, frame, button(frame, 'Start local scenario'));
    await navigation(frame);
    for (const section of sections.slice(1)) await go(page, frame, section);
    await go(page, frame, 'World');
    assert.ok(failures > 0);
    assert.equal(await frame.locator('[data-geo-counter]').count(), 0);
    await touched(page, frame, button(frame, 'Diagnostics'));
    const report = await frame.getByRole('dialog', { name: 'Review diagnostics' }).locator('pre').innerText();
    for (const expected of [/Campaign fra · week 1/, /Section World/, /hittable 5\/5/,
      /Projection unavailable/, /Owned 15 · anchored 0 · represented at hittable flags 0/]) assert.match(report, expected);
    assert.doesNotMatch(report, /Recent runtime errors · none recorded/);
  } finally { await page.close(); }
}

async function embedded(browser) {
  const page = await browser.newPage({ viewport: { width: 667, height: 375 }, isMobile: true, hasTouch: true });
  try {
    await page.route('**/__geo01_frame__', route => route.fulfill({ contentType: 'text/html',
      body: `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
        <style>html,body{height:100%;margin:0}iframe{position:absolute;inset:20px 0 auto;width:100%;height:calc(100% - 48px);border:0}</style>
        <iframe title="Embedded review" src="${url.href}"></iframe>` }));
    await page.goto(new URL('/__geo01_frame__', url).href);
    const frame = page.frames().find(f => f.parentFrame());
    await start(page, frame);
    // Each touch must clear both the host hit test and the child's hit test.
    for (const section of sections.slice(1)) await go(page, frame, section);
    await go(page, frame, 'World');
    const nav = button(frame, 'Military');
    const r = await nav.boundingBox();
    // Negative control for the host-level probe. A parent surface is invisible
    // to the embedded app's elementFromPoint, but intercepts real screen taps.
    await page.evaluate(r => {
      const mask = document.createElement('div');
      mask.id = 'host-cover';
      Object.assign(mask.style, { position: 'fixed', top: r.y + 'px', left: r.x + 'px', width: r.width + 'px', height: r.height + 'px' });
      document.body.append(mask);
    }, r);
    assert.ok(await nav.evaluate(n => {
      const r = n.getBoundingClientRect();
      return n.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    }));
    const hit = await page.evaluate(r => document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.id, r);
    assert.equal(hit, 'host-cover');
    await page.locator('#host-cover').evaluate(n => n.remove());
    await go(page, frame, 'Military');
  } finally { await page.close(); }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.HEARTLAND_CHROMIUM, args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => {
      window.unexpectedStorage = [];
      for (const key of ['indexedDB', 'localStorage', 'sessionStorage']) {
        Object.defineProperty(window, key, { get() {
          window.unexpectedStorage.push(key);
          throw Error('Unexpected ' + key + ' access');
        } });
      }
    });
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: url.origin });
    await page.goto(url.href);
    const frame = page.mainFrame();
    await start(page, frame);
    await interruptedSession(page, frame);
    console.log('PASS private France Week 1 campaign navigation after a persisted pageshow in Military');
    await markerGestures(page, frame);
    console.log('PASS flag/background pinch, two different flags pinch, page scale 1 and flag-origin drag');
    await viewportChanges(page, frame);
    console.log('PASS visual viewport scroll/resize offsets, actual hit tests, five section taps and 15 formations');
    await contextLoss(page, frame);
    console.log('PASS real WebGL context loss, flat map recovery, 15 French formations and section navigation');
    await touched(page, frame, button(frame, 'Diagnostics'));
    const panel = frame.getByRole('dialog', { name: 'Review diagnostics' });
    const report = await panel.locator('pre').innerText();
    for (const expected of [/Campaign fra · week 1/, /Section World/, /hittable 5\/5/,
      /Owned 15 · anchored 15 · represented at hittable flags 15/, /Province shapes 46\/46/,
      /Projection flat-fallback/, /context losses [1-9]/, /Recent runtime errors/]) assert.match(report, expected);
    const copy = button(frame, 'Copy diagnostics');
    await copy.scrollIntoViewIfNeeded();
    await touched(page, frame, copy);
    await panel.getByText('Copied', { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), report);
    await touched(page, frame, button(frame, 'Close diagnostics'));
    await navigation(frame);
    console.log('PASS diagnostics independently opened, copied and closed after graphics context loss');
    assert.deepEqual(errors, []);
    assert.deepEqual(await page.evaluate(() => window.unexpectedStorage), []);
    await page.close();
    await partialProvinceLoad(browser);
    console.log('PASS one missing Turkish geometry chunk, 15 hittable French formations, 46 province paths after retry');
    await missingRenderer(browser);
    console.log('PASS missing renderer chunk, France Week 1, five section taps, independent diagnostics with zero flags');
    await embedded(browser);
    console.log('PASS short landscape embedded campaign, including negative host-occlusion control');
  } finally { await browser.close(); }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
