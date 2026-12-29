import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { staticAudit } from './lib/mobile-fit-static.mjs';

export const VIEWPORTS = [[320, 568], [375, 667], [667, 375], [844, 390]];
export const EXCLUDED = ['star-fleet', 'orbit-fleet', 'isometric-city', 'quake-wave-sim'];
export function catalog(source) {
  const block = source.split('const GAMES: Game[] = [')[1]?.split('\n];')[0];
  if (!block) throw new Error('목록 GAMES를 찾지 못했어요.');
  const entries = [...block.matchAll(/\{ slug: "([^"]+)"(?:, kind: "([^"]+)")?, emoji:/g)]
    .map((m) => ({ slug: m[1], kind: m[2] ?? 'game', excluded: EXCLUDED.includes(m[1]) }));
  if (!entries.length || new Set(entries.map((e) => e.slug)).size !== entries.length) throw new Error('게임 목록이 비었거나 중복이에요.');
  return entries;
}

// Every visible DOM control is kept, including disabled ones: small targets still need review after enabling.
export function measure() {
  const visible = (e) => {
    const s = getComputedStyle(e), r = e.getBoundingClientRect();
    return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) !== 0 && r.width > 0 && r.height > 0;
  };
  const root = document.querySelector('main') ?? document.body;
  const controls = [...root.querySelectorAll('button, input:not([type=hidden]), select, [role=button], a[href]')].filter(visible);
  const details = controls.map((e) => {
    const r = e.getBoundingClientRect();
    let clipped = false;
    for (let parent = e.parentElement; parent; parent = parent.parentElement) {
      const s = getComputedStyle(parent), p = parent.getBoundingClientRect();
      if (/(hidden|clip|auto|scroll)/.test(s.overflowX) && (r.left < p.left - 1 || r.right > p.right + 1)) clipped = true;
      if (/(hidden|clip|auto|scroll)/.test(s.overflowY) && (r.top < p.top - 1 || r.bottom > p.bottom + 1)) clipped = true;
    }
    const onScreen = r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth;
    const top = onScreen ? document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) : null;
    return {
      label: (e.getAttribute('aria-label') || e.textContent || e.getAttribute('type') || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 70),
      tag: e.tagName, width: Math.round(r.width), height: Math.round(r.height), top: Math.round(r.top),
      small: r.width < 44 || r.height < 44, below: r.bottom > innerHeight, clipped,
      covered: onScreen && !!top && !e.contains(top) && !top.contains(e),
    };
  });
  return {
    overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
    controls: details.length, small: details.filter((e) => e.small).length,
    below: details.filter((e) => e.below).length, clipped: details.filter((e) => e.clipped).length,
    covered: details.filter((e) => e.covered).length,
    canvases: root.querySelectorAll('canvas').length,
    hydrated: [...document.querySelectorAll('astro-island[ssr]')].every((e) => {
      const r = e.firstElementChild?.getBoundingClientRect();
      return !r || !r.width || !r.height || r.top >= innerHeight || r.bottom <= 0;
    }),
    details,
  };
}

async function main() {
  const arg = (key, fallback) => process.argv.find((a) => a.startsWith(`--${key}=`))?.slice(key.length + 3) ?? fallback;
  const root = resolve(new URL('..', import.meta.url).pathname);
  const out = resolve(root, arg('out', 'docs/reviews/mobile-fit-audit/latest'));
  await mkdir(out, { recursive: true });
  const ref = arg('ref', '');
  if (ref && !process.argv.includes('--static')) throw new Error('--ref는 정적 검사에만 쓸 수 있어요.');
  const readSource = ref
    ? async (path) => (await promisify(execFile)('git', ['show', `${ref}:${relative(root, path)}`], { cwd: root, maxBuffer: 8 * 1024 * 1024 })).stdout
    : (path) => readFile(path, 'utf8');
  let entries = catalog(await readSource(resolve(root, 'src/pages/[...lang]/index.astro')));
  const slugs = arg('slugs', '').split(',').filter(Boolean);
  if (slugs.length) entries = entries.filter((e) => slugs.includes(e.slug));
  const sizes = arg('sizes', '').split(',').filter(Boolean).map((s) => s.split('x').map(Number));
  const viewports = sizes.length ? sizes : VIEWPORTS;
  const locales = arg('locales', 'ko').split(',');
  const base = arg('base', 'http://127.0.0.1:4321');
  if (process.argv.includes('--static')) {
    await staticAudit(root, entries, viewports, out, arg('reason', '브라우저 실측을 하지 않았어요.'), readSource);
    return;
  }
  const rows = [];
  let server, browser;
  try {
    const modulePath = process.env.MOBILE_FIT_PLAYWRIGHT;
    const { chromium } = modulePath ? await import(pathToFileURL(resolve(modulePath)).href) : await import('playwright-core');
    const executablePath = process.env.MOBILE_FIT_CHROMIUM ?? chromium.executablePath();
    if (!existsSync(executablePath) || executablePath.startsWith('/Applications/')) throw new Error('설치된 Playwright Chromium이 필요해요. 다운로드하거나 실제 Chrome 앱을 열지 않아요.');
    if (process.argv.includes('--serve')) {
      server = spawn(process.execPath, [resolve(root, 'node_modules/astro/bin/astro.mjs'), 'dev', '--ignore-lock', '--host', '127.0.0.1', '--port', '4321'], { cwd: root, stdio: ['ignore', 'inherit', 'inherit'] });
      for (let i = 0; i < 120; i++) {
        if (server.exitCode !== null) throw new Error('로컬 서버 실행 실패. 로그를 확인하고 --static --reason=... 으로 검사하세요.');
        try { if ((await fetch(base)).ok) break; } catch { /* The dev server must be ready before any game is counted. */ }
        if (i === 119) throw new Error('로컬 서버 시작 실패');
        await new Promise((r) => setTimeout(r, 500));
      }
    }
    browser = await chromium.launch({ headless: true, executablePath });
    for (const entry of entries) {
      for (const locale of locales) for (const [width, height] of viewports) {
        const context = await browser.newContext({ viewport: { width, height }, isMobile: width < 1000, hasTouch: true, reducedMotion: 'reduce' });
        // Keep the audit local and avoid ads, analytics, or remote account requests.
        await context.route('**/*', (route) => new URL(route.request().url()).origin === new URL(base).origin || route.request().url().startsWith('data:') ? route.continue() : route.abort());
        const page = await context.newPage();
        const row = { ...entry, locale, size: `${width}x${height}` };
        try {
          const response = await page.goto(`${base}/${locale}/${entry.slug}/`, { waitUntil: 'networkidle', timeout: 60000 });
          if (!response?.ok()) throw new Error(`HTTP ${response?.status()}`);
          await page.locator('astro-island[ssr]').evaluateAll(async (islands) => {
            await Promise.all(islands.map((island) => {
              const r = island.firstElementChild?.getBoundingClientRect();
              if (!r || !r.width || !r.height || r.top >= innerHeight || r.bottom <= 0) return null;
              return island.hasAttribute('ssr') ? new Promise((done) => {
              island.addEventListener('astro:hydrate', done, { once: true }); setTimeout(done, 8000);
            }) : null;
            }));
          });
          await page.evaluate(() => document.fonts.ready);
          await page.waitForTimeout(300);
          Object.assign(row, await page.evaluate(measure));
          if (process.argv.includes('--screenshots')) {
            row.screenshot = `${entry.slug}-${locale}-${width}x${height}.png`;
            await page.screenshot({ path: resolve(out, row.screenshot) });
          }
        } catch (e) { row.error = String(e.message).split('\n')[0]; }
        rows.push(row);
        await context.close();
      }
      await writeFile(resolve(out, 'results.json'), JSON.stringify({ browser: browser.version(), viewports, rows }, null, 2) + '\n');
      console.log(`${entries.indexOf(entry) + 1}/${entries.length} ${entry.slug}`);
    }
  } finally { await browser?.close(); server?.kill('SIGTERM'); }
  const lines = ['# 모바일 화면 검사', '', '각 칸: 가로 넘침 px / 첫 화면 아래 단추 / 가려진 단추(잘림+겹침) / 44px 미만 영역.', '모두 처음 들어온 빈 저장 상태. 캔버스 내부 영역은 미관측. 아래 단추는 검토 대상이며 자동 실패 판정이 아니에요.', '', '| 게임 | 종류 | 수정 제외 | ' + locales.flatMap((l) => viewports.map(([w, h]) => `${l} ${w}×${h}`)).join(' | ') + ' |', '|---|---|---|' + locales.flatMap(() => viewports.map(() => '---')).join('|') + '|'];
  for (const entry of entries) {
    lines.push(`| ${entry.slug} | ${entry.kind} | ${entry.excluded ? '제외' : ''} | ` + rows.filter((r) => r.slug === entry.slug).map((r) => r.error ? `검사 실패: ${r.error}` : `${r.overflow} / ${r.below} / ${r.clipped + r.covered} / ${r.small}${r.hydrated ? '' : ' (로딩 미완료)'}`).join(' | ') + ' |');
  }
  await writeFile(resolve(out, 'table.md'), lines.join('\n') + '\n');
  if (rows.some((r) => r.error || !r.hydrated)) process.exitCode = 1;
}
if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) main().catch((e) => { console.error(e.message); process.exitCode = 1; });
