#!/usr/bin/env node
// game.oiyo.net 출시 게임 15초 세로 홍보 숏폼(1080x1920, 9:16) 렌더러 (2026-12-18).
// 입력: company-brain/projects/content-factory/batches/<주>/game-promo.json 의 short_15s.beats
// 원칙:
//   1) 실제 페이지의 「3D로 플레이」(Unity 3D 본판) 화면을 녹화한다.
//   2) 음악·효과음 권리 확인 전까지 게임 소리는 끈다(-an).
//   3) landscape-only 게임은 16:9로 녹화해 9:16 중앙에 배치하고 상·하단 자막 띠를 올린다.
//
// 사용:
//   node scripts/promo/render-game-promo.mjs snowman-stack iron-tempest \
//     --input ../company-brain/projects/content-factory/batches/2026-W51/game-promo.json \
//     --base https://game.oiyo.net \
//     --out /Users/seuncho/coding/_outbox/game-promo-2026-12-18
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";

const TOTAL_SEC = 15.0;

function parseRange(spec) {
  const m = String(spec || "").match(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/);
  if (!m) return [0, TOTAL_SEC];
  return [Number(m[1]), Number(m[2])];
}

function escapeHtml(text) {
  return String(text || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("\n", "<br>");
}

async function renderCaptionOverlay(browser, { text, sub, isEnd, outPath }) {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  const html = `<!doctype html><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0;padding:0}
    html,body{width:1080px;height:1920px;background:transparent;font-family:"Apple SD Gothic Neo","Pretendard","Noto Sans KR",sans-serif;overflow:hidden}
    .top{position:absolute;left:56px;right:56px;top:148px;text-align:center}
    .pill{display:inline-block;background:rgba(15,23,42,0.86);color:#f8fafc;border:3px solid rgba(56,189,248,0.75);
      border-radius:28px;padding:26px 40px;font-size:52px;font-weight:800;line-height:1.35;letter-spacing:-0.02em;
      box-shadow:0 18px 44px rgba(0,0,0,0.45);word-break:keep-all}
    .badge{display:inline-block;margin-bottom:18px;background:#0ea5e9;color:#082f49;font-size:28px;font-weight:800;
      padding:8px 22px;border-radius:999px;letter-spacing:0.04em}
    .bottom{position:absolute;left:56px;right:56px;bottom:168px;text-align:center}
    .cta{display:inline-block;background:rgba(2,6,23,0.88);color:#e2e8f0;border:2px solid rgba(148,163,184,0.45);
      border-radius:22px;padding:20px 34px;font-size:34px;font-weight:700;line-height:1.4;word-break:keep-all}
    .cta b{color:#38bdf8}
  </style>
  <div class="top">
    <div><span class="badge">OIYO 3D GAME</span></div>
    <div class="pill">${escapeHtml(text)}</div>
  </div>
  ${isEnd ? `<div class="bottom"><div class="cta"><b>무료 · 설치 없이 바로 플레이</b><br>${escapeHtml(sub)}</div></div>` : ""}`;
  await page.setContent(html, { waitUntil: "load" });
  await page.screenshot({ path: outPath, omitBackground: true });
  await page.close();
}

async function simulateGameplay(page, slug, landscape) {
  const vp = page.viewportSize();
  const cx = Math.round(vp.width / 2);
  const cy = Math.round(vp.height / 2);
  // Click center to focus Unity canvas and dismiss any initial Start button.
  await page.mouse.click(cx, cy);
  await page.waitForTimeout(800);
  await page.mouse.click(cx, Math.round(vp.height * 0.62));
  await page.waitForTimeout(600);

  if (slug === "snowman-stack") {
    // Periodic taps to drop snow blocks on the rocking snowman.
    for (let i = 0; i < 9; i++) {
      await page.mouse.click(cx, cy);
      await page.keyboard.press("Space");
      await page.waitForTimeout(1550);
    }
  } else if (slug === "iron-tempest") {
    // Run-and-gun movement + fire inputs for Mission 1 showcase.
    for (let i = 0; i < 6; i++) {
      await page.keyboard.down("KeyD");
      await page.mouse.down();
      await page.waitForTimeout(1100);
      await page.keyboard.press("Space");
      await page.waitForTimeout(900);
      await page.mouse.up();
      await page.keyboard.up("KeyD");
      await page.waitForTimeout(350);
    }
  } else {
    // Generic gentle interaction for any other game in game-promo.json.
    for (let i = 0; i < 7; i++) {
      await page.mouse.click(cx, landscape ? cy : Math.round(vp.height * 0.55));
      await page.keyboard.press("Space");
      await page.waitForTimeout(1900);
    }
  }
}

async function renderGame(entry, { base, outDir, chromium }) {
  const slug = entry.slug;
  const short = entry.short_15s || {};
  const beats = Array.isArray(short.beats) ? short.beats : [];
  const landscape = /landscape/i.test(short.orientation_note || "");
  const viewport = landscape ? { width: 960, height: 540 } : { width: 540, height: 960 };

  const workDir = join(outDir, `_work_${slug}`);
  rmSync(workDir, { recursive: true, force: true });
  mkdirSync(workDir, { recursive: true });

  const launchOpts = {
    headless: true,
    args: ["--enable-webgl", "--ignore-gpu-blocklist", "--mute-audio"],
  };
  if (process.env.CHROMIUM_PATH) launchOpts.executablePath = process.env.CHROMIUM_PATH;

  const browser = await chromium.launch(launchOpts);
  let rawVideoPath = null;
  let trimStartSec = 0;

  try {
    const context = await browser.newContext({
      viewport,
      locale: "ko-KR",
      recordVideo: { dir: workDir, size: viewport },
    });
    const page = await context.newPage();
    const recordEpoch = Date.now();

    const url = `${base.replace(/\/$/, "")}/ko/${slug}/`;
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 90000 });
    await page.waitForTimeout(1500);

    // Prefer "3D로 플레이" tab/button if the page has a Quick-Play / 3D switcher.
    const play3d = page.getByRole("button", { name: /3D 본편|3D로 플레이|Play 3D/i }).first();
    if (await play3d.isVisible().catch(() => false)) {
      await play3d.click();
      await page.waitForTimeout(1200);
    }

    // Isolate the 3D game iframe/canvas full-bleed so site header, banners, and Space-scroll never intrude on the promo.
    await page.evaluate(() => {
      document.documentElement.style.overflow = "hidden";
      document.body.style.overflow = "hidden";
      window.addEventListener("keydown", (e) => {
        if (["Space", "ArrowUp", "ArrowDown"].includes(e.code)) e.preventDefault();
      }, { passive: false });
      const target = document.querySelector("iframe") || document.querySelector("canvas");
      if (target) {
        Object.assign(target.style, {
          position: "fixed",
          inset: "0",
          width: "100vw",
          height: "100vh",
          maxWidth: "100vw",
          maxHeight: "100vh",
          zIndex: "99999",
          border: "0",
          background: "#070b14",
        });
      }
    });
    // Unity WebGL (.wasm + splash) needs ~18s on cold load before live gameplay appears.
    await page.waitForTimeout(Number(process.env.UNITY_BOOT_MS || 18000));

    trimStartSec = Math.max(0, (Date.now() - recordEpoch) / 1000);
    await simulateGameplay(page, slug, landscape);
    await page.waitForTimeout(1500);

    const video = page.video();
    await context.close();
    rawVideoPath = await video.path();

    // Render crisp transparent PNG overlays for each beat in short_15s.beats.
    const overlays = [];
    for (let i = 0; i < beats.length; i++) {
      const b = beats[i];
      const [start, end] = parseRange(b.t);
      const ovPath = join(workDir, `beat_${i}.png`);
      await renderCaptionOverlay(browser, {
        text: b.text_ko || b.text_en || slug,
        sub: `game.oiyo.net/ko/${slug}`,
        isEnd: i === beats.length - 1,
        outPath: ovPath,
      });
      overlays.push({ path: ovPath, start, end });
    }

    // Build ffmpeg filter_complex: frame 9:16 (portrait scale or 16:9 centered with dark bands) + timed beat overlays.
    const baseFilter = landscape
      ? "[0:v]scale=1080:-2:flags=lanczos,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=#070b14,fps=30,format=rgba[v0]"
      : "[0:v]scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920,fps=30,format=rgba[v0]";

    const inputs = ["-ss", trimStartSec.toFixed(2), "-t", TOTAL_SEC.toFixed(2), "-i", rawVideoPath];
    const filterSteps = [baseFilter];
    let prev = "v0";
    overlays.forEach((ov, idx) => {
      inputs.push("-loop", "1", "-t", TOTAL_SEC.toFixed(2), "-i", ov.path);
      const next = idx === overlays.length - 1 ? "vout" : `v${idx + 1}`;
      filterSteps.push(`[${prev}][${idx + 1}:v]overlay=0:0:enable='between(t,${ov.start},${ov.end})'[${next}]`);
      prev = next;
    });
    if (overlays.length === 0) filterSteps.push("[v0]copy[vout]");

    const outMp4 = join(outDir, `${slug}-15s.mp4`);
    execFileSync(
      "ffmpeg",
      [
        "-y",
        "-loglevel",
        "error",
        ...inputs,
        "-filter_complex",
        `${filterSteps.join(";")};[vout]format=yuv420p[final]`,
        "-map",
        "[final]",
        "-an", // 게임 소리는 음악 권리 확인 전 끔 (handoff-oiyo-2026-12-17.md #4)
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "20",
        "-movflags",
        "+faststart",
        "-t",
        TOTAL_SEC.toFixed(2),
        outMp4,
      ],
      { stdio: "inherit" }
    );

    // Extract 3 QA preview frames (2s, 7s, 13s) for visual inspection.
    for (const sec of [2, 7, 13]) {
      execFileSync(
        "ffmpeg",
        ["-y", "-loglevel", "error", "-ss", String(sec), "-i", outMp4, "-frames:v", "1", join(outDir, `${slug}-qa-${sec}s.png`)],
        { stdio: "ignore" }
      );
    }
    console.log(outMp4, `${TOTAL_SEC.toFixed(1)}s`, landscape ? "16:9->9:16" : "9:16", "muted(-an)");
  } finally {
    await browser.close();
    rmSync(workDir, { recursive: true, force: true });
  }
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
  const inputPath = resolve(opt("--input", "../company-brain/projects/content-factory/batches/2026-W51/game-promo.json"));
  const base = opt("--base", "https://game.oiyo.net");
  const outDir = resolve(opt("--out", ".tmp/game-promo"));
  const slugs = args.filter((a, i) => !a.startsWith("--") && !(i > 0 && args[i - 1].startsWith("--")));

  const catalog = JSON.parse(readFileSync(inputPath, "utf-8"));
  const bySlug = new Map(catalog.map((g) => [g.slug, g]));
  const targets = slugs.length ? slugs : ["snowman-stack", "iron-tempest"];

  const { chromium } = createRequire(import.meta.url)("playwright");
  mkdirSync(outDir, { recursive: true });
  for (const slug of targets) {
    const entry = bySlug.get(slug);
    if (!entry) throw new Error(`game-promo.json에 없는 게임: ${slug}`);
    await renderGame(entry, { base, outDir, chromium });
  }
}

await main();
