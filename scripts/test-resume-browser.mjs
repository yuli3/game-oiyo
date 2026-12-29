// Run under heavy-slot with the dev server already running. Uses Playwright's Chromium, never the Chrome app.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const origin = process.env.RESUME_BASE_URL ?? 'http://127.0.0.1:4321';
const out = path.resolve('docs/reviews/resume-audit/screenshots');
const browser = await chromium.launch({ headless: true,
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}) });
fs.mkdirSync(out, { recursive: true });
const keys = { 'tents-and-trees': 'oiyo:tents-and-trees-state:v1', 'minesweeper': 'oiyo:minesweeper-state:v1',
  'aim-trainer': 'oiyo:aim-trainer:run:v1', 'typing-defense': 'oiyo:typing-defense:run:v1:ko', 'speed-skate': 'oiyo:speed-skate:run:v1' };
// Records are sampled by their real keys, not invented sentinel names.
const results = [];
async function store(page) {
  return page.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) =>
    !/muted|sound|haptic|zoom/.test(k))));
}
async function get(page, slug) {
  const value = await page.evaluate(key => localStorage.getItem(key), keys[slug]);
  assert(value, `${slug}: missing active run at ${keys[slug]}`);
  return JSON.parse(value);
}
async function saved(page, slug) {
  await page.waitForFunction(key => localStorage.getItem(key) !== null, keys[slug]);
  return get(page, slug);
}
async function screenshot(page, slug, width, step) {
  await page.locator(`[data-game="${slug}"]`).first().scrollIntoViewIfNeeded().catch(() => {});
  await page.screenshot({ path: path.join(out, `${slug}-${width}-${step}.png`), fullPage: true });
}
async function sequence(locator) {
  // Separate event tasks let React commit between down and click, as on a physical touch.
  await locator.dispatchEvent('pointerdown', { bubbles: true, pointerType: 'touch', pointerId: 1 });
  await locator.dispatchEvent('pointerup', { bubbles: true, pointerType: 'touch', pointerId: 1 });
  await locator.dispatchEvent('click', { bubbles: true, detail: 1 });
}

async function protectedStore(page) {
  const all = await store(page);
  return Object.fromEntries(Object.entries(all).filter(([key]) => /record|daily|streak|best|achievement|last-played|oiyo:stages:/.test(key)));
}
try {
  for (const width of [375, 1280]) for (const slug of Object.keys(keys)) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: true, isMobile: width === 375 });
    await ctx.route(/google-analytics|googletagmanager|googlesyndication|doubleclick/, r => r.abort());
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', e => errors.push(String(e)));
    await page.goto(`${origin}/ko/${slug}/?play=quick`);
    await page.locator('canvas').first().waitFor();
    const baseline = await protectedStore(page);
    let before;
    if (slug === 'tents-and-trees') {
      // The real canvas uses pointerdown alone; the keyboard grid previously also changed on pointerdown + click.
      await page.getByRole('button', { name: /🏕️ 단계/ }).click();
      const cell = page.locator('button[role="gridcell"]').first();
      await sequence(cell);
      await page.waitForTimeout(100);
      before = await saved(page, slug);
      assert.equal(before.marks.flat().filter(m => m !== 'empty').length, 1);
      assert.equal(before.marks.flat().filter(m => m === 'tent').length, 1);
    } else if (slug === 'minesweeper') {
      await page.getByRole('button', { name: '🎯 단계', exact: true }).click();
      // Flag mode gives a non-idempotent action: a duplicate tap would remove the flag again.
      await page.getByRole('button', { name: '파기', exact: true }).click();
      const cell = page.locator('button[role="gridcell"]').first();
      await sequence(cell);
      before = await saved(page, slug);
      assert.equal(before.board.flat().filter(c => c.isFlagged).length, 1);
    } else if (slug === 'typing-defense') {
      await sequence(page.getByRole('button', { name: '시작', exact: true }));
      await page.waitForTimeout(1200);
      await page.getByRole('button', { name: '잠깐 멈춤', exact: true }).click();
      before = await saved(page, slug);
      assert(before.run.state.time > 0);
      assert.equal(await page.locator('input').isDisabled(), true);
    } else if (slug === 'speed-skate') {
      const canvas = page.locator('canvas').first();
      const box = await canvas.boundingBox(); assert(box);
      await page.touchscreen.tap(box.x + box.width * 0.25, box.y + box.height * 0.5);
      await page.waitForTimeout(650);
      before = await saved(page, slug);
      assert.equal(before.run.strokes, 1);
    } else {
      await page.locator('[data-aim-start]').click();
      await page.waitForTimeout(2300);
      const canvas = page.locator('canvas').first();
      const box = await canvas.boundingBox(); assert(box);
      // A blank corner is one miss: duplicate pointerdown/click would count two.
      await page.touchscreen.tap(box.x + 2, box.y + 2);
      await page.waitForTimeout(550);
      before = await saved(page, slug);
      assert.equal(before.run.misses, 1);
    }
    await screenshot(page, slug, width, '01-before-reload');
    // Invoke the lifecycle event synchronously before navigation to capture the latest live frame.
    await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    before = await get(page, slug);
    const protectedBefore = await protectedStore(page);
    assert.deepEqual(protectedBefore, baseline, `${slug}: an unfinished run changed records/daily results`);
    await page.reload();
    await page.locator('canvas, button').first().waitFor();
    await page.waitForTimeout(1000);
    await screenshot(page, slug, width, '02-after-reload');
    const after = await get(page, slug);
    if (slug === 'speed-skate' || slug === 'typing-defense' || slug === 'aim-trainer') {
      assert.deepEqual(after, before, `${slug}: paused reload did not retain exact run`);
    } else if (slug === 'tents-and-trees') {
      assert.deepEqual(after.marks, before.marks);
      assert.equal(after.seed, before.seed);
      await sequence(page.locator('button[role="gridcell"]').first());
      const once = await get(page, slug);
      assert.equal(once.marks.flat().filter(m => m === 'grass').length, 1);
      assert.equal(once.marks.flat().filter(m => m === 'tent').length, 0);
    } else {
      assert.deepEqual(after.board, before.board);
      assert.equal(after.stageIndex, before.stageIndex);
      await sequence(page.locator('button[role="gridcell"]').first());
      await page.waitForTimeout(100);
      const once = await get(page, slug);
      assert.equal(once.board.flat().filter(c => c.isFlagged).length, 0);
    }
    if (slug === 'aim-trainer') {
      await sequence(page.getByRole('button', { name: '계속하기', exact: true }));
      await page.waitForTimeout(100);
      const canvas = page.locator('canvas').first(); const box = await canvas.boundingBox(); assert(box);
      await page.touchscreen.tap(box.x + 2, box.y + 2);
      await page.waitForTimeout(550);
      assert.equal((await get(page, slug)).run.misses, before.run.misses + 1);
    } else if (slug === 'speed-skate') {
      await sequence(page.getByRole('button', { name: '계속하기', exact: true }));
      const box = await page.locator('canvas').first().boundingBox(); assert(box);
      await page.touchscreen.tap(box.x + box.width * 0.75, box.y + box.height * 0.5);
      await page.waitForTimeout(550);
      assert.equal((await get(page, slug)).run.strokes, 2);
    } else if (slug === 'typing-defense') {
      await sequence(page.getByRole('button', { name: '계속하기', exact: true }).first());
      await page.waitForTimeout(100);
      assert.equal(await page.locator('input').isDisabled(), false);
      await sequence(page.getByRole('button', { name: '잠깐 멈춤', exact: true }));
      assert.equal(await page.locator('input').isDisabled(), true);
    }
    await screenshot(page, slug, width, '03-after-one-tap');
    assert.deepEqual(await protectedStore(page), baseline);
    assert.deepEqual(errors, []);
    results.push({ slug, width, result: 'pass' });
    await ctx.close();
  }
} finally {
  fs.writeFileSync(path.join(out, '..', 'browser-results.json'), JSON.stringify(results, null, 2) + '\n');
  await browser.close();
}
