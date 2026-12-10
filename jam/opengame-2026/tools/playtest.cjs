// Automated playtest: node tools/playtest.cjs <lantern|ssireum> <baseUrl> <seconds> <outdir> <label>  (NODE_PATH must point at a playwright install)
// usage: node play.cjs <game:lantern|ssireum> <baseUrl> <seconds> <outdir> <label>
const { chromium } = require('playwright');
const fs = require('fs');
const [game, base, secs, outdir, label] = process.argv.slice(2);
const SIZES = [[1920, 1080], [1280, 720], [1000, 1100]];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  fs.mkdirSync(outdir, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors = [], external = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('request', (r) => { const u = new URL(r.url()); if (!['127.0.0.1', 'localhost'].includes(u.hostname) && u.protocol !== 'data:' && u.protocol !== 'blob:') external.push(r.url()); });
  await page.goto(`${base}/${game}/`, { waitUntil: 'load' });
  await sleep(1500);
  await page.evaluate(() => {
    window.__fps = { frames: 0, t0: performance.now(), worst: 0, last: performance.now(), slow: 0 };
    const tick = (now) => { const f = window.__fps; const d = now - f.last; f.last = now; f.frames++; if (d > f.worst) f.worst = d; if (d > 25) f.slow++; requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  await page.screenshot({ path: `${outdir}/${game}-${label}-title-1920x1080.png` });
  const fpsLog = [];
  const readFps = async (tag) => {
    const f = await page.evaluate(() => { const f = window.__fps; const now = performance.now(); const r = { fps: f.frames / ((now - f.t0) / 1000), worstMs: f.worst, slowFrames: f.slow, frames: f.frames }; f.frames = 0; f.t0 = now; f.worst = 0; f.slow = 0; return r; });
    fpsLog.push({ tag, ...f });
  };
  const total = Number(secs) * 1000;
  const start = Date.now();
  const keys = new Set();
  const hold = async (k, on) => { if (on && !keys.has(k)) { keys.add(k); await page.keyboard.down(k); } else if (!on && keys.has(k)) { keys.delete(k); await page.keyboard.up(k); } };
  let sizeIdx = 0, nextSize = start + total / 3, shots = 0;
  const shot = async (what) => { const [w, h] = SIZES[sizeIdx]; await page.screenshot({ path: `${outdir}/${game}-${label}-${what}-${w}x${h}.png` }); shots++; };

  if (game === 'lantern') {
    await page.click('#btnStart');
    await sleep(500);
    await page.evaluate(() => window.__inklight.god(true));
    let lastStage = 1, stageStart = Date.now(), shotDone = {};
    while (Date.now() - start < total) {
      const st = await page.evaluate(() => {
        const g = window.__inklight; if (!g.run) return { state: g.state };
        const p = g.player; const un = g.lanterns.filter((l) => !l.lit);
        let tgt = null, bd = 1e9; for (const l of un) { const d = Math.hypot(l.x - p.x, l.z - p.z); if (d < bd) { bd = d; tgt = l; } }
        if (!tgt && g.gate && g.gate.open) tgt = g.gate;
        let en = null, ed = 1e9; for (const e of g.enemies) { const d = Math.hypot(e.x - p.x, e.z - p.z); if (d < ed) { ed = d; en = e; } }
        if (g.boss) en = g.boss;
        return { state: g.state, stage: g.run.stage, px: p.x, pz: p.z, tx: tgt && tgt.x, tz: tgt && tgt.z, ex: en && en.x, ez: en && en.z, lit: g.lanterns.filter((l) => l.lit).length };
      });
      if (st.state === 'talisman') { await page.keyboard.press('Digit1'); await sleep(300); continue; }
      if (st.state === 'end') { await sleep(1500); await page.click('#btnRetry').catch(() => {}); await sleep(500); await page.evaluate(() => window.__inklight.god(true)); continue; }
      if (st.state !== 'play') { await sleep(200); continue; }
      if (st.stage !== lastStage) { lastStage = st.stage; stageStart = Date.now(); }
      // steer to target with jitter
      let dx = 0, dz = 0;
      if (st.tx != null) { dx = st.tx - st.px; dz = st.tz - st.pz; }
      if (Math.random() < 0.25) { dx += (Math.random() - 0.5) * 20; dz += (Math.random() - 0.5) * 20; }
      await hold('KeyD', dx > 0.8); await hold('KeyA', dx < -0.8); await hold('KeyS', dz > 0.8); await hold('KeyW', dz < -0.8);
      if (Math.random() < 0.05) await page.keyboard.press('Space');
      const [w, h] = SIZES[sizeIdx];
      // aim: enemies are roughly on screen around the player; offset mouse toward them
      const ax = st.ex != null ? Math.max(-1, Math.min(1, (st.ex - st.px) / 14)) : Math.random() - 0.5;
      const az = st.ez != null ? Math.max(-1, Math.min(1, (st.ez - st.pz) / 10)) : Math.random() - 0.5;
      await page.mouse.move(w / 2 + ax * w * 0.4, h * 0.42 + az * h * 0.4);
      if (st.ex != null || Math.random() < 0.3) { await page.mouse.down(); await sleep(60); await page.mouse.up(); }
      // a stuck bot never finishes a night: move on after 50s so every district gets covered
      if (Date.now() - stageStart > 50000) { await page.evaluate(() => window.__inklight.lightAll()); stageStart = Date.now() + 1e9; setTimeout(() => {}, 0); }
      if (st.lit === 0 && !shotDone[`dark${sizeIdx}`] && Date.now() - stageStart > 6000) { shotDone[`dark${sizeIdx}`] = 1; await shot(`night${st.stage}-dark`); }
      if (st.lit > 0 && !shotDone[`lit${sizeIdx}`]) { await sleep(900); shotDone[`lit${sizeIdx}`] = 1; await shot(`night${st.stage}-lit`); }
      if (Date.now() > nextSize && sizeIdx < SIZES.length - 1) { await readFps(`${SIZES[sizeIdx].join('x')}`); sizeIdx++; nextSize += total / 3; await page.setViewportSize({ width: SIZES[sizeIdx][0], height: SIZES[sizeIdx][1] }); await sleep(800); await shot('resized'); }
      await sleep(90);
    }
  } else {
    let lastMode = '', boutEndAt = 0, transitions = [];
    await page.click('#btnTour');
    while (Date.now() - start < total) {
      const st = await page.evaluate(() => { const g = window.__sandpit; const b = g.bout; return { mode: g.mode, phase: b && b.phase, wins: b && b.wins, vsVisible: !document.getElementById('screen-vs').classList.contains('hidden'), endVisible: !document.getElementById('screen-end').classList.contains('hidden'), step: document.getElementById('vsStep').textContent }; });
      if (st.mode !== lastMode) {
        if (st.mode === 'bout-end') boutEndAt = Date.now();
        if (lastMode === 'bout-end') transitions.push({ to: st.mode, ms: Date.now() - boutEndAt, step: st.step });
        lastMode = st.mode;
      }
      if (st.vsVisible) {
        if (!shots) await shot('vs');
        // every other bout: force a player win of the bout to exercise the win path
        await page.click('#btnFight'); await sleep(300);
        if (Math.random() < 0.6) {
          await sleep(2600);
          await page.evaluate(() => { const b = window.__sandpit.bout; if (b) b.wins[0] = 1; });
        }
        continue;
      }
      if (st.endVisible) { await shot('end'); await page.click('#btnAgain'); await sleep(300); continue; }
      if (st.mode === 'bout' && st.phase === 'fight') {
        const r = Math.random();
        await hold('KeyD', r < 0.6); await hold('KeyA', r > 0.85);
        if (Math.random() < 0.12) await page.keyboard.press(['KeyW', 'KeyS', 'KeyE'][(Math.random() * 3) | 0]);
        // sometimes knock the rival over so the player wins rounds too
        if (Math.random() < 0.02) await page.evaluate(() => { const b = window.__sandpit.bout; if (b && b.match) { b.match.w[1].lean = -1.2; b.match.w[1].overT = 1; } });
        if (Math.random() < 0.01) await shot('fight');
      }
      if (Date.now() > nextSize && sizeIdx < SIZES.length - 1) { await readFps(`${SIZES[sizeIdx].join('x')}`); sizeIdx++; nextSize += total / 3; await page.setViewportSize({ width: SIZES[sizeIdx][0], height: SIZES[sizeIdx][1] }); await sleep(800); await shot('resized'); }
      await sleep(80);
    }
    fs.writeFileSync(`${outdir}/${game}-${label}-transitions.json`, JSON.stringify(transitions, null, 1));
  }
  await readFps(`${SIZES[sizeIdx].join('x')}`);
  // layout check: is anything overflowing the viewport at each size?
  const layout = [];
  for (const [w, h] of SIZES) {
    await page.setViewportSize({ width: w, height: h }); await sleep(500);
    layout.push(await page.evaluate(() => ({ w: innerWidth, h: innerHeight, canvas: [document.getElementById('game').clientWidth, document.getElementById('game').clientHeight], scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight })));
  }
  const report = { game, label, seconds: Number(secs), errors: [...new Set(errors)], errorCount: errors.length, external: [...new Set(external)], fps: fpsLog, layout, screenshots: shots };
  fs.writeFileSync(`${outdir}/${game}-${label}-report.json`, JSON.stringify(report, null, 1));
  console.log(JSON.stringify(report, null, 1));
  await browser.close();
})();
