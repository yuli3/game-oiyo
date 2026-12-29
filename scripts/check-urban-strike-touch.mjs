// Connect to a running debug browser; never launch or close the person's Chrome app.
// PUPPETEER_MODULE=/absolute/path/to/puppeteer-core/lib/puppeteer/puppeteer-core.js node scripts/check-urban-strike-touch.mjs
import { pathToFileURL } from 'node:url';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const modulePath = process.env.PUPPETEER_MODULE;
const { default: puppeteer } = await import(modulePath ? pathToFileURL(modulePath).href : 'puppeteer-core');
const browser = await puppeteer.connect({ browserURL: process.env.URBAN_BROWSER_URL || 'http://127.0.0.1:9222' });
const context = await browser.createBrowserContext();
const page = await context.newPage();
const base = process.env.URBAN_TEST_URL || 'http://127.0.0.1:4344';
const output = 'docs/evidence/urban-strike-wasm';
await mkdir(output, { recursive: true });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
const results = [];
try {
  await page.setViewport({ width: 375, height: 812, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await page.evaluateOnNewDocument(() => {
    let next = 0, time = 0;
    const queue = new Map();
    window.requestAnimationFrame = callback => { const id = ++next; queue.set(id, callback); return id; };
    window.cancelAnimationFrame = id => queue.delete(id);
    window.advanceUrbanFrames = count => {
      for (let i = 0; i < count; i++) {
        time += 1000 / 60;
        const pending = [...queue.values()]; queue.clear(); for (const callback of pending) callback(time);
      }
    };
    // Screenshot readback otherwise races the compositor on some WebGL drivers.
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, options) {
      return getContext.call(this, type, type === 'webgl2' ? { ...options, preserveDrawingBuffer: true } : options);
    };
    window.urbanTouches = [];
    window.addEventListener('touchstart', event => window.urbanTouches.push({ type: event.type, trusted: event.isTrusted, count: event.touches.length }));
  });
  await page.goto(`${base}/ko/urban-strike/`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('[data-engine="wasm"][data-state="ready"]');
  await page.evaluate(() => { document.querySelector('[data-engine="wasm"]').scrollIntoView({ block: 'center' }); window.advanceUrbanFrames(2); });
  const session = await page.createCDPSession();
  const box = await page.$eval('[data-control="fire"]', el => { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  const hud = () => page.$eval('[data-engine="wasm"] [role="status"]', el => el.textContent);
  const ammo = text => text.match(/· (\d+) \/ (\d+)/)?.[0];
  const before = await hud();
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x, y: box.y, id: 1 }] });
  await page.evaluate(() => window.advanceUrbanFrames(120));
  const held = await hud();
  assert.notEqual(held, before, 'holding a real touch must consume multiple rounds');
  assert.match(held, /6 \/ 120/, 'two seconds of held fire must fire 24 rounds');
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.evaluate(() => window.advanceUrbanFrames(60));
  const released = await hud();
  assert.equal(ammo(released), ammo(held), 'releasing fire must stop consuming rounds');
  const touchEvents = await page.evaluate(() => window.urbanTouches);
  assert.ok(touchEvents.some(event => event.trusted && event.type === 'touchstart'));
  await page.screenshot({ path: `${output}/375-ko.png` });
  results.push({ width: 375, before, held, released, touchEvents });
  // Two real fingers: full movement stick and held fire must still fire rather than sprint.
  const game = await page.$eval('[data-engine="wasm"] canvas', el => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
  const stick = { x: game.x + 55, y: game.y + game.height * .58, id: 2 };
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [stick] });
  await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...stick, y: stick.y - 70 }] });
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...stick, y: stick.y - 70 }, { x: box.x, y: box.y, id: 1 }] });
  await page.evaluate(() => window.advanceUrbanFrames(24));
  const both = await hud();
  assert.match(both, /1 \/ 120/, 'held fire must override a full forward stick');
  await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await page.evaluate(() => window.advanceUrbanFrames(12));
  assert.equal(ammo(await hud()), ammo(both), 'touch cancellation must release both controls');
  results.push({ multiTouch: both });
  for (const locale of ['en', 'ja', 'zh', 'fr', 'es']) {
    await page.goto(`${base}/${locale}/urban-strike/`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('[data-engine="wasm"][data-state="ready"]');
    await page.evaluate(() => window.advanceUrbanFrames(2));
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    assert.equal(overflow, false, `${locale}: horizontal overflow`);
    results.push({ locale, overflow });
  }
  await page.setViewport({ width: 320, height: 740, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await page.goto(`${base}/fr/urban-strike/`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('[data-engine="wasm"][data-state="ready"]');
  await page.evaluate(() => { document.querySelector('[data-engine="wasm"]').scrollIntoView({ block: 'center' }); window.advanceUrbanFrames(2); });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await page.screenshot({ path: `${output}/320-fr.png` });
  results.push({ width: 320, locale: 'fr', overflow: false });
  assert.deepEqual(errors, []);
  await writeFile(`${output}/touch-results.json`, JSON.stringify({ results, errors }, null, 2) + '\n');
  console.log(JSON.stringify({ results, errors }, null, 2));
} finally { await context.close(); await browser.disconnect(); }
