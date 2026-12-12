#!/usr/bin/env node
// Packages Unity WebGL builds from public/prototypes/ as standalone zips for web game
// portals (CrazyGames, Playgama, Newgrounds, Game Jolt, itch.io, GameDistribution).
// No npm dependencies.
//
//   node scripts/portal/package-portal.mjs [--out dist-portal] [slug ...]
//
// For each game in scripts/portal/portal-catalog.json it writes
//   <out>/<slug>/game/        the build, playable from any static host or zip root
//   <out>/<slug>/<slug>.zip   the same folder zipped (index.html at the zip root)
//   <out>/<slug>/listing.md   title, copy, controls and tags to paste into the portal form
//   <out>/<slug>/cover-*.png  cover images resized from the game's key art (needs ImageMagick)
// and <out>/portal-report.json with sizes and checks against portal limits.
//
// What changes in the copy (the site's own build is untouched):
//   - the game.oiyo.net frame bridge is removed (it only talks to the OIYO page);
//   - the touch pad is copied next to index.html and told the build name, because on a
//     portal the URL no longer contains /prototypes/<build>/;
//   - a self-contained portal-shell.js + loader-bg.jpg replaces the raw Unity loading bar
//     with a branded loading screen, removes window.alert(), locks iframe scrolling on
//     Space/Arrow keys, auto-focuses the canvas, and mirrors Beat Slice keyboard aliases;
//   - " · OIYO" is dropped from the <title>.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const args = process.argv.slice(2);
const outIndex = args.indexOf("--out");
const outDir = resolve(root, outIndex >= 0 ? args[outIndex + 1] : "dist-portal");
const only = args.filter((a, i) => !a.startsWith("--") && (outIndex < 0 || i !== outIndex + 1));

// Portal limits (CrazyGames requirements, checked 2026-11-24): initial download 50 MB,
// total 250 MB, at most 1,500 files. itch.io allows 500 MB / 1,000 files per HTML zip.
const LIMITS = { initialMB: 50, totalMB: 250, files: 1000 };

const catalog = JSON.parse(readFileSync(join(root, "scripts/portal/portal-catalog.json"), "utf8"));
const guides = readFileSync(join(root, "src/data/game-guides.ts"), "utf8");
const art = JSON.parse(readFileSync(join(root, "config/game-art-v1.json"), "utf8")).games;
const magickCmd = (() => {
  for (const bin of ["magick", "convert"]) {
    try { execFileSync(bin, ["-version"], { stdio: "ignore" }); return bin; } catch {}
  }
  return null;
})();

function guideHow(page) {
  const start = guides.indexOf(`"${page}": {`);
  if (start < 0) return null;
  const block = guides.slice(start, start + 6000);
  const how = block.match(/"?how"?:\s*\{[^}]*?"?\ben"?:\s*"((?:[^"\\]|\\.)*)"/);
  return how ? how[1].replace(/\\"/g, '"') : null;
}

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

// Self-contained portal runtime shell: branded loader, no window.alert(), iframe scroll-lock,
// canvas auto-focus, Web Audio unlock, and Beat Slice D/F/J + Arrow key compatibility (2026-12-13).
const PORTAL_SHELL_JS = `(function () {
  var cfg = window.OIYO_PORTAL || {};
  var accent = cfg.accent || "#38bdf8";

  // 1) Prevent Space / Arrow keys from scrolling host portal pages (Newgrounds, itch.io, Playgama, Game Jolt).
  var LOCK_KEYS = { Space: 1, ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1 };
  window.addEventListener("keydown", function (e) {
    if (LOCK_KEYS[e.code]) e.preventDefault();
  }, { passive: false });

  // 2) Focus the Unity canvas on first gesture and safely resume suspended Web Audio contexts.
  function focusAndUnlock() {
    var canvas = document.getElementById("unity-canvas");
    if (canvas && canvas.focus) { try { canvas.focus(); } catch (err) {} }
    try {
      if (window.WEBAudio && window.WEBAudio.audioContext && window.WEBAudio.audioContext.state === "suspended") {
        window.WEBAudio.audioContext.resume();
      }
    } catch (err) {}
  }
  window.addEventListener("pointerdown", focusAndUnlock, { passive: true });
  window.addEventListener("keydown", focusAndUnlock, { passive: true });

  // 3) Beat Slice 3D C# listens to A/S/K/L; mirror D/F/J and Arrow keys so players never hit dead keys.
  if (cfg.build === "beat-slice-unity") {
    var alias = {
      KeyD: [65, "a", "KeyA"], KeyF: [83, "s", "KeyS"], KeyJ: [75, "k", "KeyK"],
      ArrowLeft: [65, "a", "KeyA"], ArrowDown: [83, "s", "KeyS"], ArrowUp: [75, "k", "KeyK"], ArrowRight: [76, "l", "KeyL"]
    };
    ["keydown", "keyup"].forEach(function (type) {
      window.addEventListener(type, function (e) {
        if (e.__oiyoAlias || !alias[e.code]) return;
        var t = alias[e.code];
        var ev = new KeyboardEvent(type, { key: t[1], code: t[2], bubbles: true, cancelable: true });
        Object.defineProperty(ev, "keyCode", { get: function () { return t[0]; } });
        Object.defineProperty(ev, "which", { get: function () { return t[0]; } });
        ev.__oiyoAlias = true;
        (document.getElementById("unity-canvas") || window).dispatchEvent(ev);
      });
    });
  }

  // 4) Branded full-bleed loading overlay & non-blocking error card (replaces raw Unity grey bar & window.alert).
  var style = document.createElement("style");
  style.textContent =
    "#unity-loading-container,#unity-loading-bar,#unity-footer{display:none!important;visibility:hidden!important}" +
    "#oiyo-portal-loader{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;" +
    "background:#070a14;color:#f8fafc;font:500 15px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;" +
    "overflow:hidden;transition:opacity .28s ease}" +
    "#oiyo-portal-loader.oiyo-done{opacity:0;pointer-events:none}" +
    "#oiyo-portal-bg{position:absolute;inset:-24px;background-size:cover;background-position:center;" +
    "filter:blur(14px) brightness(.42) saturate(1.2);transform:scale(1.06)}" +
    "#oiyo-portal-vignette{position:absolute;inset:0;background:radial-gradient(circle at 50% 42%,rgba(7,10,20,.22),rgba(5,7,17,.88) 78%)}" +
    "#oiyo-portal-card{position:relative;z-index:2;width:min(90vw,440px);padding:28px 26px 24px;border-radius:20px;" +
    "background:rgba(10,15,28,.76);border:1px solid rgba(255,255,255,.14);box-shadow:0 24px 64px rgba(0,0,0,.55);" +
    "backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);text-align:center}" +
    "#oiyo-portal-title{margin:0 0 6px;font-size:clamp(22px,4.5vw,30px);font-weight:800;letter-spacing:-.02em;color:#fff}" +
    "#oiyo-portal-sub{margin:0 0 20px;font-size:13.5px;color:rgba(226,232,240,.84)}" +
    "#oiyo-portal-track{width:100%;height:10px;border-radius:999px;background:rgba(255,255,255,.12);overflow:hidden}" +
    "#oiyo-portal-fill{width:6%;height:100%;border-radius:999px;background:linear-gradient(90deg," + accent + ",#f8fafc);transition:width .16s ease}" +
    "#oiyo-portal-meta{margin-top:10px;display:flex;justify-content:space-between;align-items:center;font-size:12px;color:rgba(203,213,225,.78)}" +
    "#oiyo-portal-tip{margin:16px 0 0;padding-top:14px;border-top:1px solid rgba(255,255,255,.1);font-size:12px;color:rgba(203,213,225,.76)}" +
    "#oiyo-portal-err{display:none;margin-top:16px;padding:12px 14px;border-radius:12px;background:rgba(220,38,38,.18);" +
    "border:1px solid rgba(248,113,113,.45);color:#fecaca;font-size:13px;text-align:left}" +
    "#oiyo-portal-retry{margin-top:10px;padding:8px 14px;border:0;border-radius:10px;background:" + accent + ";" +
    "color:#06101d;font-weight:700;cursor:pointer}";
  document.head.appendChild(style);

  var overlay, fillEl, pctEl, errEl, errMsgEl, finished = false;
  function showError(msg) {
    mountOverlay();
    if (errEl && errMsgEl) {
      errMsgEl.textContent = String(msg || "Unable to start WebGL build. Please reload.");
      errEl.style.display = "block";
    }
  }
  window.__oiyoPortalError = showError;

  function mountOverlay() {
    if (overlay || !document.body) return;
    overlay = document.createElement("div");
    overlay.id = "oiyo-portal-loader";
    if (cfg.hasBg) {
      var bg = document.createElement("div");
      bg.id = "oiyo-portal-bg";
      bg.style.backgroundImage = "url('loader-bg.jpg')";
      overlay.appendChild(bg);
    }
    var vig = document.createElement("div");
    vig.id = "oiyo-portal-vignette";
    overlay.appendChild(vig);

    var card = document.createElement("div");
    card.id = "oiyo-portal-card";
    var title = document.createElement("h1");
    title.id = "oiyo-portal-title";
    title.textContent = cfg.title || document.title || "Loading";
    card.appendChild(title);
    if (cfg.short) {
      var sub = document.createElement("p");
      sub.id = "oiyo-portal-sub";
      sub.textContent = cfg.short;
      card.appendChild(sub);
    }
    var track = document.createElement("div");
    track.id = "oiyo-portal-track";
    fillEl = document.createElement("div");
    fillEl.id = "oiyo-portal-fill";
    track.appendChild(fillEl);
    card.appendChild(track);

    var meta = document.createElement("div");
    meta.id = "oiyo-portal-meta";
    var status = document.createElement("span");
    status.textContent = "Loading WebGL...";
    pctEl = document.createElement("span");
    pctEl.textContent = "0%";
    meta.appendChild(status);
    meta.appendChild(pctEl);
    card.appendChild(meta);

    if (cfg.tip) {
      var tip = document.createElement("p");
      tip.id = "oiyo-portal-tip";
      tip.textContent = cfg.tip;
      card.appendChild(tip);
    }

    errEl = document.createElement("div");
    errEl.id = "oiyo-portal-err";
    errMsgEl = document.createElement("div");
    var retry = document.createElement("button");
    retry.id = "oiyo-portal-retry";
    retry.type = "button";
    retry.textContent = "Reload";
    retry.onclick = function () { location.reload(); };
    errEl.appendChild(errMsgEl);
    errEl.appendChild(retry);
    card.appendChild(errEl);

    overlay.appendChild(card);
    document.body.appendChild(overlay);
  }

  function tick() {
    if (finished) return;
    mountOverlay();
    var full = document.getElementById("unity-progress-bar-full");
    var container = document.getElementById("unity-loading-container");
    var bar = document.getElementById("unity-loading-bar");
    if (full && fillEl && pctEl) {
      var pct = Math.max(0, Math.min(100, Math.round(parseFloat(full.style.width) || 0)));
      fillEl.style.width = Math.max(6, pct) + "%";
      pctEl.textContent = pct + "%";
    }
    var done = (container && container.style.display === "none") || (bar && bar.style.display === "none");
    if (done) {
      finished = true;
      if (fillEl && pctEl) { fillEl.style.width = "100%"; pctEl.textContent = "100%"; }
      focusAndUnlock();
      if (overlay) {
        overlay.className = "oiyo-done";
        setTimeout(function () { if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay); }, 320);
      }
      return;
    }
    setTimeout(tick, 90);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", tick);
  else tick();
})();
`;

const touchPad = readFileSync(join(root, "public/prototypes/unity-touch-pad.js"), "utf8");
const padPatched = touchPad.replace(
  "var match = /\\/prototypes\\/([^/]+)\\//.exec(window.location.pathname);",
  "var match = window.OIYO_BUILD ? [null, window.OIYO_BUILD] : /\\/prototypes\\/([^/]+)\\//.exec(window.location.pathname);",
);
if (padPatched === touchPad) throw new Error("unity-touch-pad.js changed: update the build-name patch in package-portal.mjs");

mkdirSync(outDir, { recursive: true });
const report = [];

for (const game of catalog.games) {
  if (only.length && !only.includes(game.slug)) continue;
  const src = join(root, "public/prototypes", game.build);
  if (!existsSync(join(src, "index.html"))) { report.push({ slug: game.slug, error: "build missing" }); continue; }

  const dest = join(outDir, game.slug);
  const gameDir = join(dest, "game");
  rmSync(dest, { recursive: true, force: true });
  mkdirSync(dest, { recursive: true });
  cpSync(src, gameDir, { recursive: true });

  const keyart = game.cover ?? art[game.page];
  const keyartPath = keyart && join(root, "public", keyart);
  let hasLoaderBg = false;
  if (magickCmd && keyartPath && existsSync(keyartPath)) {
    const loaderBgPath = join(gameDir, "loader-bg.jpg");
    execFileSync(magickCmd, [keyartPath, "-resize", "960x540^", "-gravity", "center", "-extent", "960x540", "-quality", "74", "-strip", loaderBgPath]);
    hasLoaderBg = existsSync(loaderBgPath);
  }

  const controls = game.controls ?? guideHow(game.page);
  const tip = game.tip ?? (controls ? controls.split(/(?<=[.!])\s+/)[0].slice(0, 140) : "");

  let html = readFileSync(join(gameDir, "index.html"), "utf8");
  const bridgeTag = '<script src="../unity-frame-bridge.js"></script>';
  const hadBridge = html.includes(bridgeTag);
  // The builds read their language from ?lang= (OiyoLang.Code) and some default to Korean
  // without it. Portals load index.html bare, so pick the player's browser language.
  const langShim = "(function(){try{var u=new URL(location.href);if(u.searchParams.get('lang'))return;" +
    "var l=((navigator.languages&&navigator.languages[0])||navigator.language||'en').toLowerCase().slice(0,2);" +
    "if(['ko','en','ja','zh','fr','es'].indexOf(l)<0)l='en';u.searchParams.set('lang',l);history.replaceState(null,'',u.toString());}catch(e){}})();";
  const portalCfg = JSON.stringify({
    build: game.build,
    title: game.title,
    short: game.short,
    tip,
    accent: game.accent ?? "#38bdf8",
    hasBg: hasLoaderBg,
  });
  html = html.replace(
    bridgeTag,
    `<script>window.OIYO_BUILD=${JSON.stringify(game.build)};window.OIYO_PORTAL=${portalCfg};${langShim}</script>\n    <script src="portal-shell.js"></script>\n    <script src="unity-touch-pad.js"></script>`,
  );
  html = html.replace(/<title>([^<]*?)\s*·\s*OIYO<\/title>/, `<title>${game.title}</title>`);
  // Portal QA (CrazyGames/Playgama): forbid window.alert() (including commented template lines) and remove duplicate mobile viewport / fixed 960x600 desktop overrides.
  html = html.replace(/alert\(message\);/g, "if(window.__oiyoPortalError)window.__oiyoPortalError(message);");
  html = html.replace(/^\s*\/\/.*alert\([^)]*\).*\r?\n/gm, "");
  html = html.replace(/fullscreenContainer\.style\.width\s*=\s*"960px";\s*\n\s*fullscreenContainer\.style\.height\s*=\s*"600px";/g, "");
  if (!html.includes('name="viewport"')) {
    html = html.replace("<head>", '<head>\n    <meta name="viewport" content="width=device-width, initial-scale=1, user-scalable=no">');
  }
  // Avoid appending a second <meta name="viewport"> on mobile when <head> already declares one.
  html = html.replace(
    /var meta = document\.createElement\('meta'\);\s*\n\s*meta\.name = 'viewport';\s*\n\s*meta\.content = [^;]+;\s*\n\s*document\.getElementsByTagName\('head'\)\[0\]\.appendChild\(meta\);/g,
    "// viewport meta already declared in <head>",
  );
  writeFileSync(join(gameDir, "index.html"), html);
  writeFileSync(join(gameDir, "portal-shell.js"), PORTAL_SHELL_JS);
  writeFileSync(join(gameDir, "unity-touch-pad.js"), padPatched);

  const leftovers = /\.\.\/|oiyo\.net|adsbygoogle|googletagmanager/.exec(html);
  const hasAlert = /\balert\s*\(/.test(html);
  const files = walk(gameDir);
  const totalBytes = files.reduce((n, f) => n + statSync(f).size, 0);

  const zipPath = join(dest, `${game.slug}.zip`);
  execFileSync("zip", ["-qr9X", zipPath, "."], { cwd: gameDir });

  const covers = [];
  if (magickCmd && keyartPath && existsSync(keyartPath)) {
    // CrazyGames: 1920x1080 landscape, 800x1200 portrait, 800x800 square. itch.io: 630x500.
    for (const [w, h] of [[1920, 1080], [800, 1200], [800, 800], [630, 500]]) {
      const out = join(dest, `cover-${w}x${h}.png`);
      execFileSync(magickCmd, [keyartPath, "-resize", `${w}x${h}^`, "-gravity", "center", "-extent", `${w}x${h}`, "-strip", out]);
      covers.push(`cover-${w}x${h}.png`);
    }
  }

  const listing = [
    `# ${game.title}`,
    "",
    `- Genre: ${game.genre}`,
    `- Tags: ${game.tags.join(", ")}`,
    `- Orientation: ${game.orientation}`,
    `- Engine: Unity WebGL (gzip build with decompression fallback, works on any static host)`,
    `- Developer: ${catalog.developer}`,
    "",
    "## Short description",
    "",
    game.short,
    "",
    "## Description",
    "",
    game.description,
    "",
    "## Controls",
    "",
    controls ?? "(no guide found; write controls by hand)",
    "",
    "## Files",
    "",
    `- ${game.slug}.zip (${(statSync(zipPath).size / 1048576).toFixed(1)} MB, index.html at the root)`,
    ...covers.map((c) => `- ${c}`),
    "",
  ].join("\n");
  writeFileSync(join(dest, "listing.md"), listing);

  const totalMB = +(totalBytes / 1048576).toFixed(2);
  const checks = {
    bridgeRemoved: hadBridge,
    noExternalRefs: !leftovers,
    noAlert: !hasAlert,
    brandedLoader: hasLoaderBg && html.includes('src="portal-shell.js"'),
    scrollLock: PORTAL_SHELL_JS.includes("LOCK_KEYS"),
    underInitialLimit: totalMB <= LIMITS.initialMB,
    underFileLimit: files.length <= LIMITS.files,
    controlsFound: !!controls,
    covers: covers.length === 4,
  };
  report.push({ slug: game.slug, build: game.build, files: files.length, totalMB, zipMB: +(statSync(zipPath).size / 1048576).toFixed(2), checks, ok: Object.values(checks).every(Boolean) });
}

writeFileSync(join(outDir, "portal-report.json"), JSON.stringify({ generatedAt: new Date().toISOString(), limits: LIMITS, games: report }, null, 2) + "\n");
const bad = report.filter((r) => !r.ok);
for (const r of report) console.log(`${r.ok ? "ok  " : "FAIL"} ${r.slug} ${r.totalMB ?? ""}MB ${r.error ?? Object.entries(r.checks).filter(([, v]) => !v).map(([k]) => k).join(",")}`);
console.log(`${report.length - bad.length}/${report.length} packaged cleanly -> ${outDir}`);
process.exit(bad.length ? 1 : 0);
