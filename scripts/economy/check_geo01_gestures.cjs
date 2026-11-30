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
  const settle = () => viewport.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const resizeDuringContact = async height => {
    const previousHeight = await viewport.evaluate(node => node.clientHeight);
    await page.setViewportSize({ width: 375, height });
    await page.waitForFunction(h => document.querySelector('.atlas-viewport').clientHeight !== h, previousHeight);
    await settle();
  };

  await settle();
  await touch('touchStart', [point(-50, 1)]);
  await touch('touchMove', [point(-30, 1)]);
  await settle();
  const midPan = await read();
  await resizeDuringContact(617);
  await touch('touchMove', [point(0, 1)]);
  await settle();
  assert.ok((await read()).lon < midPan.lon - 1, 'pan continues with the original finger after resize');
  await touch('touchEnd', []);
  await resizeDuringContact(667);
  await button('Reset atlas view').click();
  await settle();

  await touch('touchStart', [point(-30, 1), point(30, 2)]);
  await touch('touchMove', [point(-45, 1), point(45, 2)]);
  await settle();
  const midPinch = await read();
  await resizeDuringContact(617);
  assert.equal((await read()).zoom, midPinch.zoom);
  await touch('touchMove', [point(-60, 1), point(60, 2)]);
  await settle();
  assert.ok(Math.abs((await read()).zoom / midPinch.zoom - 120 / 90) < .001, 'pinch continues across resize');

  // Lift finger 1, slide the surviving finger, then replace finger 1.
  // The next pinch must begin at the current spacing between the fingers.
  await touch('touchEnd', [point(-60, 1)]);
  await touch('touchMove', [point(90, 2)]);
  await touch('touchStart', [point(30, 3)]);
  await settle();
  const regrip = await read();
  await touch('touchMove', [point(91, 2)]);
  await settle();
  assert.ok(Math.abs((await read()).zoom / regrip.zoom - 61 / 60) < .001, 'regrip uses the current finger position');
  await touch('touchEnd', []);
  await resizeDuringContact(667);
  await button('Reset atlas view').click();
  console.log('PASS continuous held pan and pinch across resize, stable replacement-finger pinch');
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
  await button('Home territory').tap();
  await page.waitForFunction(() => document.querySelector('.atlas-viewport').dataset.flying === 'false' &&
    document.querySelector('.atlas-flat-surface').style.willChange === 'transform');
  await settle();
  const geometry = page.locator('.atlas-camera');
  const before = await geometry.getAttribute('transform');
  await touch('touchStart', [point(-30, 1)]);
  await touch('touchMove', [point(-10, 1)]);
  await settle();
  assert.equal(await geometry.getAttribute('transform'), before, 'a small drag reuses painted geometry');
  const displacement = await viewport.evaluate(n => {
    const rect = n.getBoundingClientRect();
    const center = new DOMPoint(180 + Number(n.dataset.longitude), 90 - Number(n.dataset.latitude));
    const drawn = center.matrixTransform(n.querySelector('.atlas-camera').getScreenCTM());
    return Math.hypot(drawn.x - rect.left - rect.width / 2, drawn.y - rect.top - rect.height / 2);
  });
  assert.ok(displacement < 1, 'painted geographic center follows the live camera');
  await touch('touchEnd', []);
  await page.waitForFunction(old => document.querySelector('.atlas-camera').getAttribute('transform') !== old, before);
  console.log('PASS retained SVG follows the live 2D camera and repaints at rest');
  console.log('PASS native panel scrolling on touch with fixed campaign viewport');
  console.log('PASS native two-contact zoom, stable center, north-up, both hard limits and viewport isolation');
  await page.close();
}
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.HEARTLAND_CHROMIUM, args: ['--enable-unsafe-swiftshader'] });
  try { await check(browser); } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
