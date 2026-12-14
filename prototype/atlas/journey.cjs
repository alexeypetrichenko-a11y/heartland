/*
 * Offline UI exercise using Chromium without WebGL.
 * node journey.cjs path/to/dist [output-directory]
 * HEARTLAND_VIEWPORTS='[[1366,768]]' defaults to a single desktop run.
 * HEARTLAND_PLAYWRIGHT_MODULE and HEARTLAND_CHROMIUM may point outside the repo.
 */
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.HEARTLAND_PLAYWRIGHT_MODULE || 'playwright');
const origin = 'https://heartland.test';
const viewports = JSON.parse(process.env.HEARTLAND_VIEWPORTS || '[[1366,768]]');

async function test(browser, dist, output, [width, height]) {
  const id = width + 'x' + height;
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    serviceWorkers: 'block',
  });
  const errors = [],
    report = { id, errors, checks: [] };
  await context.route('**/*', async (route) => {
    try {
      const url = new URL(route.request().url());
      if (url.origin !== origin) throw Error('External request ' + url.origin);
      const file = await fs.realpath(path.join(dist, decodeURIComponent(url.pathname)));
      const relative = path.relative(dist, file);
      if (relative.startsWith('..') || path.isAbsolute(relative)) throw Error('Outside build');
      await route.fulfill({ path: file });
    } catch (e) {
      errors.push(e.message);
      await route.abort();
    }
  });
  // Read only painted label positions. Click the unmodified map with real mouse events.
  await context.addInitScript(() => {
    const labels = (window.__hlLabels = {});
    const proto = CanvasRenderingContext2D.prototype;
    const { fillText, clearRect } = proto;
    proto.clearRect = function (...args) {
      if (this.canvas.classList.contains('glyphs')) for (const k of Object.keys(labels)) delete labels[k];
      return clearRect.apply(this, args);
    };
    proto.fillText = function (text, x, y, ...args) {
      if (this.canvas.classList.contains('glyphs')) labels[text] = [x, y];
      return fillText.call(this, text, x, y, ...args);
    };
  });
  const page = await context.newPage();
  page.setDefaultTimeout(9000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const q = (s) => page.locator(s);
  const click = (s) => q(s).click();
  const key = (k) => page.keyboard.press(k);
  const shot = (name) => page.screenshot({ path: path.join(output, id + '-' + name + '.png') });
  const wait = (s) => q(s).first().waitFor({ state: 'visible' });
  const done = (name) => {
    report.checks.push(name);
    console.log(id, name);
  };
  const pending = async (n) => assert.equal(await q('.orderCount b').textContent(), String(n));
  const week = (n) => wait('#next[data-week="' + n + '"]');
  const mapClick = async (label, shift = false) => {
    await page.waitForFunction((t) => !!window.__hlLabels[t], label);
    const [x, y] = await page.evaluate((t) => window.__hlLabels[t], label);
    await page.mouse.move(x, y);
    assert.equal((await q('.tip').textContent()).split(' · ')[0], label);
    if (shift) await page.keyboard.down('Shift');
    try {
      await page.mouse.click(x, y);
    } finally {
      if (shift) await page.keyboard.up('Shift');
    }
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
  };
  try {
    await page.goto(origin + '/index.html');
    await wait('#globe[data-renderer="software"]');
    assert.equal(await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')), false);
    await click('#start');
    await key('/');
    await q('.searchbox input').fill('France');
    await page.getByRole('button', { name: 'France', exact: true }).click();
    await wait('.drawer .find');
    report.districts = await q('.drawer .zone').count();
    assert.equal(report.districts, 101);
    await q('.drawer .find').fill('Paris');
    await click('.drawer .zone');
    await wait('#globe[data-zoom="26.0000"]');
    assert.equal(await q('.drawer .notice b').textContent(), 'Paris');
    await page.waitForTimeout(300);
    await shot('france');
    await click('.drawer .secondary');
    await click('.choice:has-text("Belora")');
    await click('#launch');
    await week(1);
    await wait('#globe[data-lon="-43.0000"]');
    assert.equal(await q('.power').textContent(), 'Belora');
    done('WebGL disabled, France > Paris > campaign as Belora');
    await mapClick('Amber Plain');
    assert.equal(await q('.ter-head strong').textContent(), 'Amber Plain');
    await mapClick('Silver Hills', true);
    const comparison = '.ter-panel table[aria-label^="Comparaison"]';
    assert.equal(await q(comparison + ' tbody tr').count(), 2);
    await click(comparison + ' th:nth-child(2) button');
    assert.equal(await q(comparison + ' thead th:nth-child(2)').getAttribute('aria-sort'), 'descending');
    await click('.ter-follow');
    assert.equal(await q('.ter-follow').getAttribute('aria-pressed'), 'true');
    await shot('selection');
    await click('.ter-crisis');
    assert.equal(await q('.ter-brief li').count(), 5);
    assert.equal(await q('.ter-answers button').count(), 3);
    assert.equal(await q('.ter-gauge').count(), 4);
    const answers = new Set();
    for (const option of await q('.ter-answers button').all()) {
      await option.click();
      assert.equal(await option.getAttribute('aria-pressed'), 'true');
      answers.add(await q('.ter-brief [aria-live]').textContent());
    }
    assert.equal(answers.size, 3);
    await shot('crisis');
    await pending(0);
    await week(1);
    done(
      'Map click and Shift+click, two-territory watchlist, sort, four gauges, five demands, three isolated previews',
    );
    await key('F5');
    await click('.mil-modes button:nth-child(2)');
    await click('.mil-tools button:has-text("Toutes aptes")');
    assert.equal(await q('.mil-checked').count(), 4);
    await q('select[aria-label="Ordre collectif fictif"]').selectOption('1');
    assert.equal(await q('.mil-panel .mil-cta:visible').isDisabled(), true);
    await click('.mil-tools button:has-text("Toutes aptes")');
    assert.equal(await q('.mil-checked').count(), 1);
    await click('.mil-panel .mil-cta:visible');
    await click('.mil-panel .mil-cta:visible');
    await wait('.mil-panel [role="status"]');
    await pending(0);
    await week(1);
    await shot('collective');
    await click('.mil-modes button:first-child');
    done('F5 group exercise, ineligible group rejected, demonstration draft does not reach pending orders');
    await key('F3');
    await click('.hrp-tabs button:has-text("Production")');
    report.sectors = await q('.hrp-sheet tbody tr').count();
    assert.ok(report.sectors > 1);
    await click('.hrp-sheet thead th:first-child button');
    assert.equal(await q('.hrp-sheet thead th:first-child').getAttribute('aria-sort'), 'ascending');
    await q('.hrp-filter input[type="search"]').fill('Agriculture');
    assert.equal(await q('.hrp-sheet tbody tr').count(), 1);
    const event = page.waitForEvent('download');
    await click('.hrp-sheet [title="Exporter les lignes en CSV"]');
    const download = await event;
    const csv = await fs.readFile(await download.path(), 'utf8');
    assert.equal(csv.trim().split(/\r?\n/).length, 2);
    assert.match(csv, /Agriculture/);
    report.csv = download.suggestedFilename();
    await click('.hrp-sheet tbody .hrp-link');
    assert.match(await q('.hrp-sheet tbody').textContent(), /Amber Plain/);
    await click('.hrp-tabs button:has-text("Fiscalité")');
    const field = q('input[aria-label="Revenus en pourcentage"]');
    await field.fill('500');
    assert.equal(await field.getAttribute('aria-invalid'), 'true');
    await field.fill('13,5');
    await pending(1);
    await key('Escape');
    done('Economic sort, filter, filtered CSV, sector detail, validation and decimal-comma budget draft');
    await click('[data-section="diplomacy"]');
    await click('.ext-peers button:has-text("Cyrin")');
    await click('.ext-action:has-text("Bonne volonté")');
    await pending(2);
    await click('.orderCount');
    await wait('[role="dialog"]');
    assert.equal(await q('.popup .zone:has-text("1 en attente")').count(), 2);
    await key('Escape');
    await click('#next');
    await week(2);
    await pending(0);
    if (await q('.popup').isVisible()) await key('Escape');
    await q('select[aria-label="Filtrer les échanges"]').selectOption('public');
    await click('.ext-message:has-text("Belora → Cyrin") summary');
    await wait('.ext-message[open] p[title="Player decision."]');
    await shot('diplomacy');
    done('S1 to S2, one fiscal and one diplomatic order resolved together, public message visible');
    await click('.clock button:has-text("4×")');
    await key('Space');
    await wait('.clockplay[aria-label="Pause"]');
    await week(3);
    if (await q('.clockplay[aria-label="Pause"]').isVisible()) await key('Space');
    await wait('.clockplay[aria-label="Lecture"]');
    if (await q('.popup').isVisible()) await key('Escape');
    await click('[data-section="economy"]');
    await q('select[aria-label="Semaine de référence"]').selectOption('1');
    await q('select[aria-label="Puissance du rapport"]').selectOption('cyrin');
    await shot('history');
    await week(3);
    await click('[aria-label="Journal des événements"]');
    await q('.popup input[type="checkbox"]').uncheck();
    report.noticesAtS3 = await q('.popup .notice').count();
    await click('.popup button:has-text("Tout marquer lu")');
    assert.equal(await q('.popup .notice:has-text("Nouveau")').count(), 0);
    await click('.popup .story');
    await wait('.ter-brief');
    await click('.ter-tools button:has-text("Suivi local")');
    assert.equal(await q(comparison + ' tbody tr').count(), 2);
    await click('#home');
    await click('#resume');
    await week(3);
    assert.equal(await q('.power').textContent(), 'Belora');
    await page.waitForTimeout(2200);
    await week(3);
    done(
      '4x, space play and pause, S3 vs S1, journal filters and crisis link, watchlist retained, session resumed',
    );
    // Exercise T07's existing two-week state transition using only the campaign UI.
    // The resulting change in territorial control produces an actual critical notice.
    await key('F5');
    for (const [label, n] of [
      ['Rejoindre Silver Hills', 4],
      ['Attaquer Reed Coast', 5],
    ]) {
      await q('select[aria-label="Ordre de la division"]').selectOption({ label });
      await click('.mil-panel .mil-cta:visible');
      await click('.mil-panel .mil-cta:visible');
      await pending(1);
      if (n === 4) await click('#next');
      else await key('Space');
      await week(n);
      await pending(0);
    }
    await wait('.popup .notice.critical');
    await wait('.clockplay[aria-label="Lecture"]');
    report.critical = await q('.popup .notice.critical b').first().textContent();
    assert.match(report.critical, /Reed Coast/);
    assert.ok(await q('[aria-label="Journal des événements"] em').count());
    await shot('alert');
    await click('.popup button:has-text("Tout marquer lu")');
    assert.equal(await q('[aria-label="Journal des événements"] em').count(), 0);
    await q('.popup .notice.critical button').first().click();
    assert.equal(await q('.ter-head strong').textContent(), 'Reed Coast');
    await week(5);
    done(
      'Campaign orders, real engine critical notification, automatic pause, badge read/unread, deep link to territory',
    );
  } catch (e) {
    errors.push(e.stack);
    await shot('failure').catch(() => {});
  } finally {
    await context.close();
  }
  return report;
}

async function main() {
  if (!process.argv[2]) throw Error('Expected compiled dist directory');
  const dist = await fs.realpath(process.argv[2]);
  const output = process.argv[3] || (await fs.mkdtemp(path.join(os.tmpdir(), 'heartland-journey-')));
  await fs.mkdir(output, { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.HEARTLAND_CHROMIUM,
    headless: true,
    args: ['--disable-webgl'],
  });
  const stats = { chromium: browser.version(), runs: [] };
  try {
    for (const size of viewports) {
      const result = await test(browser, dist, output, size);
      stats.runs.push(result);
      if (result.errors.length) process.exitCode = 1;
      console.log(JSON.stringify(result));
    }
    await fs.writeFile(path.join(output, 'journey.json'), JSON.stringify(stats, null, 2));
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
