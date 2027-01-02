import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { measure } from './audit-mobile-fit.mjs';

const { chromium } = process.env.MOBILE_FIT_PLAYWRIGHT
  ? await import(pathToFileURL(resolve(process.env.MOBILE_FIT_PLAYWRIGHT)).href)
  : await import('playwright-core');
const executablePath = process.env.MOBILE_FIT_CHROMIUM ?? chromium.executablePath();
if (executablePath.startsWith('/Applications/')) throw new Error('실제 Chrome 앱은 사용하지 않아요.');
const browser = await chromium.launch({ headless: true, executablePath });
try {
  const page = await browser.newPage({ viewport: { width: 320, height: 568 } });
  // A local fixture tests detection without requiring the server port the sandbox blocks.
  await page.setContent(`<style>body{margin:0}button{padding:0;border:0}</style><main>
    <div style="width:400px;height:1px"></div>
    <button style="position:absolute;top:10px;width:20px;height:20px">small</button>
    <button style="position:absolute;top:600px;width:44px;height:44px">below</button>
    <div style="position:absolute;top:60px;width:30px;height:44px;overflow:hidden">
      <button style="width:44px;height:44px">clipped</button>
    </div>
    <button style="position:absolute;top:120px;left:100px;width:44px;height:44px">covered</button>
    <div style="position:absolute;top:120px;left:100px;width:44px;height:44px;z-index:2"></div>
  </main>`);
  const result = await page.evaluate(measure);
  assert.equal(result.overflow, 80);
  assert.equal(result.small, 1);
  assert.equal(result.below, 1);
  assert.equal(result.clipped, 1);
  assert.equal(result.covered, 1);
  assert.equal(result.controls, 4);
  console.log(`Chromium ${browser.version()}: 넘침·아래 단추·잘림·겹침·작은 영역 검출 통과 (게임 화면 검사가 아닌 검사기 시험)`);
} finally { await browser.close(); }
