// Records a short play-through of the local mock for the demo video.
import { createRequire } from 'node:module';
import { dailyLevels, dayNumber, parseLevel, solve } from '../src/shared/floe.js';
const { chromium } = createRequire('/')('playwright');
const out = process.argv[2];
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 540, height: 900 }, recordVideo: { dir: out, size: { width: 540, height: 900 } } });
const p = await ctx.newPage();
const t0 = Date.now();
const mark = (n) => console.log(n, ((Date.now() - t0) / 1000).toFixed(1));
await p.goto('http://localhost:5178/');
await p.waitForTimeout(3500);
mark('play');
await p.click('#play');
await p.waitForTimeout(1500);
for (const lv of dailyLevels(dayNumber())) {
  for (const m of solve(parseLevel(lv.code)).solution) {
    await p.keyboard.press({ U: 'ArrowUp', D: 'ArrowDown', L: 'ArrowLeft', R: 'ArrowRight' }[m]);
    await p.waitForTimeout(620);
  }
  await p.waitForTimeout(2300);
}
mark('result');
await p.waitForTimeout(5000);
mark('carve');
await p.click('#carve-open2');
await p.waitForTimeout(1200);
const box = await p.locator('#carve-board').boundingBox();
const cell = (cx, cy) => p.mouse.click(box.x + (cx + 0.5) * box.width / 6, box.y + (cy + 0.5) * box.height / 6);
const pick = (t) => p.click(`[data-tool="${t}"]`);
await pick('P'); await cell(0, 0); await p.waitForTimeout(400);
await pick('#'); for (const [x, y] of [[4, 0], [3, 4], [0, 3], [5, 2]]) { await cell(x, y); await p.waitForTimeout(350); }
await pick('s'); await cell(2, 2); await p.waitForTimeout(350);
await pick('f'); for (const [x, y] of [[3, 0], [3, 3], [0, 2], [4, 5]]) { await cell(x, y); await p.waitForTimeout(450); }
await p.fill('#carve-title', 'Zigzag Bay');
await p.waitForTimeout(3000);
mark('end');
await p.screenshot({ path: out + '/carve.png' });
await ctx.close(); await b.close();
