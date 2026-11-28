// Chromium native touch input. Measure the authoritative geographic camera and the browser viewport.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.HEARTLAND_PLAYWRIGHT_MODULE || 'playwright');
const url = process.env.HEARTLAND_PREVIEW_URL || 'http://127.0.0.1:4195/heartland/';

async function check(browser) {
  const page = await browser.newPage({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true });
  const input = await page.context().newCDPSession(page);
  await page.goto(url);
  await page.locator('.atlas-frame[aria-busy="false"]').waitFor();
  const viewport = page.locator('.atlas-viewport');
  const { x, y, width, height } = await viewport.boundingBox();
  const point = (dx, id) => ({ x: x + width / 2 + dx, y: y + height / 2, id });
  const touch = (type, touchPoints) => input.send('Input.dispatchTouchEvent', { type, touchPoints });
  async function pinch(from, to) {
    await touch('touchStart', [point(-from, 1), point(from, 2)]);
    await touch('touchMove', [point(-to, 1), point(to, 2)]);
    await touch('touchEnd', []);
    await viewport.evaluate(() => new Promise(requestAnimationFrame));
  }
  const read = () => viewport.evaluate(node => ({
    zoom: +node.dataset.zoom, lon: +node.dataset.longitude, lat: +node.dataset.latitude,
    bearing: +node.dataset.bearing, scroll: scrollY, pageZoom: visualViewport.scale,
  }));
  const start = await read();
  for (let n = 0; n < 4; n++) await pinch(55, 18);
  assert.deepEqual(await read(), start);
  await pinch(20, 40);
  const zoomed = await read();
  assert.ok(zoomed.zoom > 1.9 && Math.abs(zoomed.lon - start.lon) < .01 && Math.abs(zoomed.lat - start.lat) < .01);
  const verticalPair = [-40, 40].map((dy, index) => ({ ...point(0, index + 1), y: y + height / 2 + dy }));
  await touch('touchStart', [point(-40, 1), point(40, 2)]);
  await touch('touchMove', verticalPair);
  await touch('touchEnd', []);
  await viewport.evaluate(() => new Promise(requestAnimationFrame));
  const twisted = await read();
  assert.ok(Math.abs(twisted.lon - zoomed.lon) < .01 && Math.abs(twisted.lat - zoomed.lat) < .01);
  assert.equal(twisted.bearing, 0);
  for (let n = 0; n < 7; n++) await pinch(20, 50);
  const maximum = await read();
  assert.equal(maximum.zoom, 128);
  for (let n = 0; n < 3; n++) await pinch(20, 50);
  assert.deepEqual(await read(), maximum);
  assert.equal(maximum.scroll, 0);
  assert.equal(maximum.pageZoom, 1);
  assert.equal(maximum.bearing, 0);
  const button = name => page.getByRole('button', { name, exact: true });
  await button('Reset atlas view').click();
  await button('New game').click();
  await page.getByLabel('Player country', { exact: true }).selectOption('fra');
  await button('Start local scenario').click();
  await page.locator('[data-geo-counter]').first().waitFor();
  await page.locator('[data-geo-counter]').first().tap();
  const sheet = page.locator('.geo-drawer');
  const box = await sheet.boundingBox();
  const finger = yRatio => [{ x: box.x + box.width / 2, y: box.y + box.height * yRatio, id: 1 }];
  await touch('touchStart', finger(.85));
  for (const ratio of [.7, .55, .4, .25]) await touch('touchMove', finger(ratio));
  await touch('touchEnd', []);
  await page.waitForFunction(() => document.querySelector('.geo-drawer').scrollTop > 0);
  assert.equal((await read()).scroll, 0);
  await button('Close panel').tap();
  console.log('PASS native panel scrolling on touch with fixed campaign viewport');
  console.log('PASS native two-contact zoom, stable center, north-up, both hard limits and viewport isolation');
  await page.close();
}
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.HEARTLAND_CHROMIUM, args: ['--enable-unsafe-swiftshader'] });
  try { await check(browser); } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
